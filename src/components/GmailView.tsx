import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import {
  Mail,
  Inbox,
  Star,
  Send as SendIcon,
  RefreshCw,
  ChevronLeft,
  Loader2,
  Search,
  Menu,
  X,
  SquarePen,
  Reply,
  ReplyAll,
  Forward,
  Archive,
  Trash2,
  AlertTriangle,
  Users,
  Megaphone,
  Bell,
  MessagesSquare,
  Tag,
  Flag,
  MailOpen,
  Paperclip,
  FileText,
  Calendar,
} from "lucide-react";
import { getAccessToken, initAuth, triggerSilentReauth } from "../lib/supabase";
import { subscribeToCategory } from "../lib/firestoreSyncService";
import {
  fetchGmailMessages,
  fetchGmailMessageFull,
  fetchGmailLabels,
  modifyGmailMessage,
  trashGmailMessage,
  sendGmailMessage,
  GmailApiError,
} from "../lib/gmailService";
import type { GmailLabel, GmailMessageFull, GmailMessageSummary, TurnoCompromiso } from "../types";
import type { AddressEntry } from "./AddressBookModal";
import { useIsMobile } from "../hooks/useIsMobile";
import { RichTextEditor } from "./RichTextEditor";
import { useToast } from "../context/ToastContext";

interface GmailViewProps {
  darkMode: boolean;
  userEmail?: string;
  turnosCompromisos?: TurnoCompromiso[];
}

interface ComposeAttachment {
  filename: string;
  mimeType: string;
  /** Base64 estándar (sin el prefijo data:...;base64, de FileReader), tal como lo espera gmailService. */
  data: string;
  size: number;
}

// Tope prudente por debajo del límite real de Gmail (~25MB del mensaje entero, de por sí ya
// inflado ~33% por la codificación base64) — mejor avisar acá con un mensaje claro que dejar que
// falle el envío sin explicación.
const MAX_ATTACHMENTS_BYTES = 18 * 1024 * 1024;

interface GmailContact {
  name: string;
  email: string;
}

interface FolderEntry {
  id: string;
  name: string;
  icon: typeof Inbox;
  labelIds: string[];
}

const SYSTEM_FOLDERS: FolderEntry[] = [
  { id: "inbox", name: "Recibidos", icon: Inbox, labelIds: ["INBOX", "CATEGORY_PERSONAL"] },
  { id: "starred", name: "Destacados", icon: Star, labelIds: ["STARRED"] },
  { id: "important", name: "Importantes", icon: Flag, labelIds: ["IMPORTANT"] },
  { id: "sent", name: "Enviados", icon: SendIcon, labelIds: ["SENT"] },
  { id: "spam", name: "Spam", icon: AlertTriangle, labelIds: ["SPAM"] },
  { id: "trash", name: "Papelera", icon: Trash2, labelIds: ["TRASH"] },
];

const CATEGORY_FOLDERS: FolderEntry[] = [
  { id: "social", name: "Social", icon: Users, labelIds: ["INBOX", "CATEGORY_SOCIAL"] },
  { id: "promotions", name: "Promociones", icon: Megaphone, labelIds: ["INBOX", "CATEGORY_PROMOTIONS"] },
  { id: "updates", name: "Actualizaciones", icon: Bell, labelIds: ["INBOX", "CATEGORY_UPDATES"] },
  { id: "forums", name: "Foros", icon: MessagesSquare, labelIds: ["INBOX", "CATEGORY_FORUMS"] },
];

// Mismo mecanismo que .force-solid-bg (index.css): un bloque "englobe" traslúcido (glass, vía la
// regla automática que ya intercepta bg-white/bg-zinc-900 en toda la app) conteniendo sub-bloques
// sólidos (PANEL, con force-solid-bg) — pedido explícito de diseño, no inventa un mecanismo nuevo.
const OUTER_GLASS = (darkMode: boolean) =>
  `rounded-[2rem] border p-2.5 sm:p-3.5 ${darkMode ? "bg-zinc-900 border-zinc-800/60" : "bg-white border-zinc-200/60"}`;

const PANEL = (darkMode: boolean) =>
  `rounded-3xl border flex flex-col force-solid-bg ${
    darkMode ? "bg-zinc-900 border-zinc-800 text-white" : "bg-white border-zinc-200 text-zinc-800"
  }`;

const SIDEBAR_ROW = (active: boolean) =>
  `w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-left cursor-pointer transition-all ${
    active ? "bg-primary/10 text-primary" : "text-zinc-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800/70"
  }`;

const INPUT_CLS = (darkMode: boolean) =>
  `w-full px-3 py-2 rounded-xl text-xs font-medium force-solid-input-bg border focus:outline-none focus:ring-1 focus:ring-primary ${
    darkMode ? "bg-zinc-950 border-zinc-800 text-zinc-100" : "bg-slate-50 border-slate-200 text-zinc-800"
  }`;

// En la lista se ve la hora si llegó hoy (lo más útil ahí es "¿cuánto hace?"), y la fecha corta
// para cualquier otro día — mismo criterio que usa Gmail/la mayoría de los clientes de mail.
function formatListDate(raw: string): string {
  const d = new Date(raw);
  if (isNaN(d.getTime())) return "";
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("es-AR", { day: "2-digit", month: "short" });
}

function formatFullDate(raw: string): string {
  const d = new Date(raw);
  if (isNaN(d.getTime())) return raw;
  return d.toLocaleString("es-AR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Divide una lista de direcciones tipo header ("To"/"Cc" crudo) respetando comas DENTRO de un
// nombre entre comillas (ej. `"Pérez, Juan" <juan@x.com>, otro@x.com`) — una división ingenua por
// coma rompería ese caso.
function splitAddressList(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function extractEmail(raw: string): string {
  const m = raw.match(/<(.+)>\s*$/);
  return (m ? m[1] : raw).trim().toLowerCase();
}

// "Responder a todos": arma el Cc combinando el To+Cc originales, sacando el remitente original
// (que ya va en el To de la respuesta) y, si se conoce, la propia dirección del usuario.
function buildReplyAllCc(original: GmailMessageFull, selfEmail?: string): string {
  const combined = [...splitAddressList(original.to), ...splitAddressList(original.cc || "")];
  const selfLower = selfEmail?.toLowerCase();
  const senderLower = original.fromEmail.toLowerCase();
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of combined) {
    const email = extractEmail(entry);
    if (!email || email === selfLower || email === senderLower || seen.has(email)) continue;
    seen.add(email);
    result.push(entry);
  }
  return result.join(", ");
}

function buildQuotedBody(original: GmailMessageFull): string {
  const headerLine = `El ${escapeHtml(formatFullDate(original.date))}, ${escapeHtml(original.from)} &lt;${escapeHtml(original.fromEmail)}&gt; escribió:`;
  const content = original.bodyHtml || `<div>${escapeHtml(original.bodyText || "").replace(/\n/g, "<br>")}</div>`;
  return `<br><br><div style="border-left:2px solid #999;margin-left:4px;padding-left:12px;color:#888">${headerLine}<br>${content}</div>`;
}

// Input de destinatarios con sugerencias — el texto después de la ÚLTIMA coma es lo que se está
// escribiendo "ahora" (lo que permite sugerir sin romper una lista de varios destinatarios ya
// cargada); al elegir una sugerencia, reemplaza solo ese último fragmento por "Nombre <email>" y
// deja la coma puesta para seguir agregando.
function RecipientInput({
  value,
  onChange,
  placeholder,
  contacts,
  darkMode,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  contacts: GmailContact[];
  darkMode: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const currentFragment = value.split(",").pop()?.trim().toLowerCase() || "";
  const suggestions =
    focused && currentFragment.length > 0
      ? contacts
          .filter((c) => c.email.toLowerCase().includes(currentFragment) || c.name.toLowerCase().includes(currentFragment))
          .slice(0, 6)
      : [];

  const pick = (c: GmailContact) => {
    const parts = value.split(",");
    parts[parts.length - 1] = ` ${c.name} <${c.email}>`;
    onChange(`${parts.join(",").trim()}, `);
  };

  return (
    <div className="relative">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 150)}
        placeholder={placeholder}
        className={INPUT_CLS(darkMode)}
      />
      {suggestions.length > 0 && (
        <div
          className={`absolute z-20 top-full left-0 right-0 mt-1 p-1 rounded-xl border shadow-lg max-h-40 overflow-y-auto force-solid-bg ${
            darkMode ? "bg-zinc-950 border-zinc-800" : "bg-white border-slate-200"
          }`}
        >
          {suggestions.map((c) => (
            <button
              key={c.email}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(c)}
              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer truncate"
            >
              <span className="font-bold">{c.name}</span>{" "}
              <span className="text-slate-400 dark:text-zinc-500">{c.email}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type ComposeMode = "new" | "reply" | "replyAll" | "forward";
interface ComposeState {
  mode: ComposeMode;
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  body: string;
  attachments: ComposeAttachment[];
  threadId?: string;
  inReplyTo?: string;
  references?: string;
}

// El cuerpo html de un mensaje es contenido ajeno sin confiar — se renderiza adentro de un
// iframe sandboxeado (sin allow-scripts, así que no hay forma de que corra JS) en vez de con
// dangerouslySetInnerHTML directo en la página. allow-same-origin sin allow-scripts es seguro acá
// (sin scripts no hay nada que pueda leer esa "misma procedencia") y evita las restricciones
// raras de un origen "null" al pintar fuentes/imágenes. allow-popups + ...-to-escape-sandbox deja
// que los links del mail (siempre con target="_blank" vía <base> de abajo) abran una pestaña
// real en vez de intentar navegar el propio iframe, que no tiene a dónde ir.
function GmailMessageBody({ html, text, darkMode }: { html?: string; text?: string; darkMode: boolean }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const resize = useCallback(() => {
    const doc = iframeRef.current?.contentWindow?.document;
    if (doc?.body) {
      iframeRef.current!.style.height = `${doc.body.scrollHeight + 24}px`;
    }
  }, []);

  if (html) {
    const srcDoc = `<!doctype html><html><head><meta charset="utf-8" /><base target="_blank" /><style>
      body { margin: 0; padding: 12px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; word-wrap: break-word; overflow-wrap: break-word; color: ${darkMode ? "#e4e4e7" : "#1f2937"}; background: transparent; }
      img { max-width: 100%; height: auto; }
      a { color: ${darkMode ? "#a5b4fc" : "#4f46e5"}; }
      blockquote { margin-left: 8px; }
    </style></head><body>${html}</body></html>`;
    return (
      <iframe
        ref={iframeRef}
        title="Cuerpo del mensaje"
        srcDoc={srcDoc}
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        onLoad={resize}
        className="w-full border-0 rounded-xl bg-transparent"
        style={{ minHeight: 120 }}
      />
    );
  }

  return (
    <div className="whitespace-pre-wrap break-words text-sm leading-relaxed p-1">
      {text || <span className="text-slate-400 dark:text-zinc-500">Este mensaje no tiene contenido para mostrar.</span>}
    </div>
  );
}

function RowActionButton({
  onClick,
  title,
  danger,
  Icon,
}: {
  onClick: (e: React.MouseEvent) => void;
  title: string;
  danger?: boolean;
  Icon: typeof Archive;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`p-1 rounded-lg cursor-pointer transition-colors ${
        danger
          ? "text-slate-400 dark:text-zinc-500 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15"
          : "text-slate-400 dark:text-zinc-500 hover:text-primary hover:bg-primary/10"
      }`}
    >
      <Icon className="w-3.5 h-3.5" />
    </button>
  );
}

function MessageRow({
  message,
  isSelected,
  isMobile,
  canArchive,
  canDelete,
  onOpen,
  onToggleStar,
  onArchive,
  onDelete,
}: {
  message: GmailMessageSummary;
  isSelected: boolean;
  isMobile: boolean;
  canArchive: boolean;
  canDelete: boolean;
  onOpen: () => void;
  onToggleStar: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const actions = (
    <>
      {canArchive && <RowActionButton onClick={(e) => { e.stopPropagation(); onArchive(); }} title="Archivar" Icon={Archive} />}
      {canDelete && <RowActionButton onClick={(e) => { e.stopPropagation(); onDelete(); }} title="Eliminar" danger Icon={Trash2} />}
    </>
  );

  return (
    <div
      onClick={onOpen}
      className={`group relative flex items-start gap-2 px-3 py-2.5 cursor-pointer transition-colors ${
        isSelected ? "bg-primary/10" : "hover:bg-slate-50 dark:hover:bg-zinc-800/50"
      }`}
    >
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onToggleStar(); }}
        className="shrink-0 mt-0.5 p-0.5 cursor-pointer"
        title={message.isStarred ? "Quitar destacado" : "Destacar"}
      >
        <Star className={`w-4 h-4 ${message.isStarred ? "fill-current text-primary" : "text-slate-300 dark:text-zinc-600"}`} />
      </button>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`flex items-center gap-1.5 min-w-0 text-xs truncate ${
              message.isUnread ? "font-extrabold" : "font-semibold text-zinc-600 dark:text-zinc-300"
            }`}
          >
            {message.isUnread && <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />}
            <span className="truncate">{message.from}</span>
          </span>
          <span className={`text-[10px] text-slate-400 dark:text-zinc-500 shrink-0 font-semibold ${!isMobile ? "group-hover:hidden" : ""}`}>
            {formatListDate(message.date)}
          </span>
          {!isMobile && (canArchive || canDelete) && <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">{actions}</div>}
        </div>
        <p className={`text-xs truncate mb-0.5 ${message.isUnread ? "font-bold" : "font-medium text-zinc-600 dark:text-zinc-300"}`}>
          {message.subject}
        </p>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-slate-400 dark:text-zinc-500 truncate">{message.snippet}</p>
          {isMobile && (canArchive || canDelete) && <div className="flex items-center gap-0.5 shrink-0">{actions}</div>}
        </div>
      </div>
    </div>
  );
}

function ReaderActionBar({
  canArchive,
  canDelete,
  onReply,
  onReplyAll,
  onForward,
  onArchive,
  onDelete,
  onMarkUnread,
  darkMode,
}: {
  canArchive: boolean;
  canDelete: boolean;
  onReply: () => void;
  onReplyAll: () => void;
  onForward: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onMarkUnread: () => void;
  darkMode: boolean;
}) {
  return (
    <div className={`flex items-center flex-wrap gap-1.5 pb-3 mb-3 border-b ${darkMode ? "border-zinc-800" : "border-slate-100"}`}>
      <button
        type="button"
        onClick={onReply}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-primary/10 text-primary hover:bg-primary/20 cursor-pointer transition-all"
      >
        <Reply className="w-3.5 h-3.5" /> Responder
      </button>
      <button
        type="button"
        onClick={onReplyAll}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-primary/10 text-primary hover:bg-primary/20 cursor-pointer transition-all"
      >
        <ReplyAll className="w-3.5 h-3.5" /> A todos
      </button>
      <button
        type="button"
        onClick={onForward}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-primary/10 text-primary hover:bg-primary/20 cursor-pointer transition-all"
      >
        <Forward className="w-3.5 h-3.5" /> Reenviar
      </button>
      <div className="flex-1" />
      <RowActionButton onClick={onMarkUnread} title="Marcar como no leído" Icon={MailOpen} />
      {canArchive && <RowActionButton onClick={onArchive} title="Archivar" Icon={Archive} />}
      {canDelete && <RowActionButton onClick={onDelete} title="Eliminar" danger Icon={Trash2} />}
    </div>
  );
}

function MessageReader({ message, isLoading, darkMode }: { message: GmailMessageFull | null; isLoading: boolean; darkMode: boolean }) {
  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center py-16 text-slate-400 dark:text-zinc-500">
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
    );
  }
  if (!message) {
    return (
      <div className="flex-1 flex items-center justify-center py-16 text-center text-sm text-slate-400 dark:text-zinc-500 px-6">
        Elegí un mensaje de la lista para leerlo.
      </div>
    );
  }
  return (
    <div className="flex-1 min-w-0 overflow-y-auto p-1">
      <h3 className="font-extrabold text-base mb-2 break-words">{message.subject}</h3>
      <div className="text-xs text-slate-500 dark:text-zinc-400 font-medium mb-4 space-y-0.5">
        <p className="truncate">
          <span className="font-bold text-zinc-700 dark:text-zinc-200">{message.from}</span>{" "}
          <span className="text-slate-400 dark:text-zinc-500">&lt;{message.fromEmail}&gt;</span>
        </p>
        {message.to && <p className="truncate">Para: {message.to}</p>}
        {message.cc && <p className="truncate">Cc: {message.cc}</p>}
        <p>{formatFullDate(message.date)}</p>
      </div>
      <GmailMessageBody html={message.bodyHtml} text={message.bodyText} darkMode={darkMode} />
    </div>
  );
}

export default function GmailView({ darkMode, userEmail, turnosCompromisos }: GmailViewProps) {
  const isMobile = useIsMobile();
  const { showToast } = useToast();
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [labels, setLabels] = useState<GmailLabel[]>([]);
  const [addressBookEntries, setAddressBookEntries] = useState<AddressEntry[]>([]);
  const [attachAppPickerOpen, setAttachAppPickerOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeFolder, setActiveFolder] = useState<FolderEntry>(SYSTEM_FOLDERS[0]);
  const [searchDraft, setSearchDraft] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedMessage, setSelectedMessage] = useState<GmailMessageFull | null>(null);
  const [isLoadingMessage, setIsLoadingMessage] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);

  const [sidebarDrawerOpen, setSidebarDrawerOpen] = useState(false);
  const [composeState, setComposeState] = useState<ComposeState | null>(null);
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const userLabelFolders: FolderEntry[] = useMemo(
    () =>
      labels
        .filter((l) => l.type === "user")
        .map((l) => ({ id: l.id, name: l.name, icon: Tag, labelIds: [l.id] }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [labels]
  );

  // El Libro de Direcciones (AddressBookModal.tsx) es en general de lugares (consultorios,
  // hospitales), no de personas — pero algunas entradas sí tienen un email cargado, y esas sirven
  // como sugerencia de destinatario acá. Misma categoría/patrón de Firestore que ya usa ese modal.
  useEffect(() => {
    const activeUserId = (userEmail || "hernanmaximiliano10@gmail.com").toLowerCase().trim();
    const unsubscribe = subscribeToCategory(activeUserId, "address_book", (items: AddressEntry[]) => setAddressBookEntries(items));
    return () => unsubscribe();
  }, [userEmail]);

  // Mismo patrón que DriveFolderVisualizer.tsx: cada vista que necesita el token de Google
  // registra su propia instancia de initAuth (además de la global de App.tsx), así no depende de
  // que el componente padre se lo pase como prop.
  useEffect(() => {
    getAccessToken().then(setAccessToken);
    const unsubscribe = initAuth(
      (_user, token) => setAccessToken(token || null),
      () => setAccessToken(null)
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    fetchGmailLabels(accessToken)
      .then(setLabels)
      .catch(() => {
        /* la lista de etiquetas es un extra sobre las carpetas fijas — si falla, el sidebar sigue andando sin la sección "Etiquetas" */
      });
  }, [accessToken]);

  const loadMessages = useCallback(async (folder: FolderEntry, token: string, query: string, pageToken?: string) => {
    if (pageToken) setIsLoadingMore(true);
    else setIsLoading(true);
    setListError(null);
    try {
      const { messages: fetched, nextPageToken: newNextPageToken } = await fetchGmailMessages(token, {
        labelIds: folder.labelIds,
        query: query || undefined,
        pageToken,
      });
      setMessages((prev) => (pageToken ? [...prev, ...fetched] : fetched));
      setNextPageToken(newNextPageToken);
    } catch (err) {
      if (err instanceof GmailApiError && err.status === 401) {
        setListError(
          triggerSilentReauth()
            ? "Tu sesión de Google se está renovando sola. Probá de nuevo en un instante."
            : "Tu acceso a Gmail expiró. Reconectá tu cuenta desde Configuración."
        );
      } else {
        setListError("No se pudieron cargar los mensajes de Gmail.");
      }
    } finally {
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    setSelectedId(null);
    setSelectedMessage(null);
    loadMessages(activeFolder, accessToken, searchQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, activeFolder, searchQuery]);

  // Sugerencias de destinatario para el compose: combina el Libro de Direcciones (solo entradas
  // con email cargado) con los remitentes de los mensajes ya traídos en esta sesión — no hay un
  // endpoint de "todos mis contactos" en el scope actual, así que esto es lo más parecido sin
  // pedir un permiso nuevo (gente con la que ya te escribiste, más lo que vos mismo guardaste).
  const knownContacts: GmailContact[] = useMemo(() => {
    const map = new Map<string, GmailContact>();
    for (const entry of addressBookEntries) {
      if (entry.email) map.set(entry.email.toLowerCase(), { name: entry.name, email: entry.email });
    }
    for (const m of messages) {
      if (m.fromEmail && !map.has(m.fromEmail.toLowerCase())) map.set(m.fromEmail.toLowerCase(), { name: m.from, email: m.fromEmail });
    }
    if (selectedMessage?.fromEmail && !map.has(selectedMessage.fromEmail.toLowerCase())) {
      map.set(selectedMessage.fromEmail.toLowerCase(), { name: selectedMessage.from, email: selectedMessage.fromEmail });
    }
    return Array.from(map.values());
  }, [addressBookEntries, messages, selectedMessage]);

  const openMessage = async (id: string) => {
    if (!accessToken) return;
    setSelectedId(id);
    setSelectedMessage(null);
    setIsLoadingMessage(true);
    setMessageError(null);
    try {
      const full = await fetchGmailMessageFull(accessToken, id);
      setSelectedMessage(full);
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, isUnread: false } : m)));
      if (full.isUnread) {
        modifyGmailMessage(accessToken, id, { removeLabelIds: ["UNREAD"] }).catch(() => {});
      }
    } catch (err) {
      if (err instanceof GmailApiError && err.status === 401) {
        setMessageError(
          triggerSilentReauth()
            ? "Tu sesión de Google se está renovando sola. Probá de nuevo en un instante."
            : "Tu acceso a Gmail expiró. Reconectá tu cuenta desde Configuración."
        );
      } else {
        setMessageError("No se pudo abrir este mensaje.");
      }
    } finally {
      setIsLoadingMessage(false);
    }
  };

  const toggleStar = async (message: GmailMessageSummary) => {
    if (!accessToken) return;
    const next = !message.isStarred;
    setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, isStarred: next } : m)));
    setSelectedMessage((prev) => (prev && prev.id === message.id ? { ...prev, isStarred: next } : prev));
    try {
      await modifyGmailMessage(accessToken, message.id, next ? { addLabelIds: ["STARRED"] } : { removeLabelIds: ["STARRED"] });
    } catch {
      setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, isStarred: !next } : m)));
      setSelectedMessage((prev) => (prev && prev.id === message.id ? { ...prev, isStarred: !next } : prev));
      showToast("No se pudo actualizar el destacado.", "error");
    }
  };

  const archiveMessage = async (id: string) => {
    if (!accessToken) return;
    try {
      await modifyGmailMessage(accessToken, id, { removeLabelIds: ["INBOX"] });
      setMessages((prev) => prev.filter((m) => m.id !== id));
      if (selectedId === id) {
        setSelectedId(null);
        setSelectedMessage(null);
      }
      showToast("Mensaje archivado.", "success");
    } catch {
      showToast("No se pudo archivar el mensaje.", "error");
    }
  };

  const deleteMessage = async (id: string) => {
    if (!accessToken) return;
    try {
      await trashGmailMessage(accessToken, id);
      setMessages((prev) => prev.filter((m) => m.id !== id));
      if (selectedId === id) {
        setSelectedId(null);
        setSelectedMessage(null);
      }
      showToast("Mensaje eliminado.", "success");
    } catch {
      showToast("No se pudo eliminar el mensaje.", "error");
    }
  };

  const markUnread = async (id: string) => {
    if (!accessToken) return;
    try {
      await modifyGmailMessage(accessToken, id, { addLabelIds: ["UNREAD"] });
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, isUnread: true } : m)));
      setSelectedId(null);
      setSelectedMessage(null);
      showToast("Marcado como no leído.", "success");
    } catch {
      showToast("No se pudo marcar como no leído.", "error");
    }
  };

  const openNewCompose = () => {
    setShowCcBcc(false);
    setComposeState({ mode: "new", to: "", cc: "", bcc: "", subject: "", body: "", attachments: [] });
  };

  const openReply = (all: boolean) => {
    if (!selectedMessage) return;
    const m = selectedMessage;
    const subjectBase = m.subject.replace(/^\s*(re|fwd?):\s*/i, "");
    setShowCcBcc(all);
    setComposeState({
      mode: all ? "replyAll" : "reply",
      to: `${m.from} <${m.fromEmail}>`,
      cc: all ? buildReplyAllCc(m, userEmail) : "",
      bcc: "",
      subject: `Re: ${subjectBase}`,
      body: buildQuotedBody(m),
      attachments: [],
      threadId: m.threadId,
      inReplyTo: m.messageIdHeader,
      references: m.messageIdHeader,
    });
  };

  const openForward = () => {
    if (!selectedMessage) return;
    const m = selectedMessage;
    const subjectBase = m.subject.replace(/^\s*(re|fwd?):\s*/i, "");
    setShowCcBcc(false);
    setComposeState({ mode: "forward", to: "", cc: "", bcc: "", subject: `Fwd: ${subjectBase}`, body: buildQuotedBody(m), attachments: [] });
  };

  // FileReader da un data: URL completo ("data:<mime>;base64,<...>") — gmailService solo quiere la
  // parte base64 (arma sus propios headers MIME con el mimeType real del File).
  const handleFilesPicked = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const readFile = (file: File) =>
      new Promise<ComposeAttachment>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result as string;
          resolve({
            filename: file.name,
            mimeType: file.type || "application/octet-stream",
            data: result.slice(result.indexOf(",") + 1),
            size: file.size,
          });
        };
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
    try {
      const picked = await Promise.all(Array.from(files).map(readFile));
      setComposeState((prev) => (prev ? { ...prev, attachments: [...prev.attachments, ...picked] } : prev));
    } catch {
      showToast("No se pudo leer uno de los archivos.", "error");
    }
  };

  const removeAttachment = (index: number) => {
    setComposeState((prev) => (prev ? { ...prev, attachments: prev.attachments.filter((_, i) => i !== index) } : prev));
  };

  // Inserta un resumen del turno/compromiso elegido como un bloque al final del cuerpo (no como
  // archivo adjunto aparte) — así quien lo recibe lo ve directo en el mail, sin tener que abrir nada.
  const insertTurnoIntoCompose = (t: TurnoCompromiso) => {
    const block = `<div style="border:1px solid #ccc;border-radius:10px;padding:12px;margin:10px 0;font-family:sans-serif">
      <p style="margin:0 0 4px;font-weight:bold">${escapeHtml(t.descripcion)}</p>
      <p style="margin:0;font-size:12px;color:#777">${escapeHtml(t.categoria)} · ${escapeHtml(formatFullDate(t.fecha))}${t.lugar ? ` · ${escapeHtml(t.lugar)}` : ""}</p>
      ${t.doctor ? `<p style="margin:4px 0 0;font-size:12px;color:#777">Profesional: ${escapeHtml(t.doctor)}</p>` : ""}
    </div>`;
    setComposeState((prev) => (prev ? { ...prev, body: prev.body + block } : prev));
  };

  const handleSend = async () => {
    if (!accessToken || !composeState) return;
    if (!composeState.to.trim()) {
      showToast("Ingresá al menos un destinatario.", "error");
      return;
    }
    const totalBytes = composeState.attachments.reduce((sum, a) => sum + a.size, 0);
    if (totalBytes > MAX_ATTACHMENTS_BYTES) {
      showToast("Los adjuntos superan el límite de Gmail (~18 MB en total). Sacá alguno para poder enviar.", "error");
      return;
    }
    setIsSending(true);
    try {
      await sendGmailMessage(accessToken, {
        to: composeState.to,
        cc: composeState.cc || undefined,
        bcc: composeState.bcc || undefined,
        subject: composeState.subject,
        bodyHtml: composeState.body,
        threadId: composeState.threadId,
        inReplyTo: composeState.inReplyTo,
        references: composeState.references,
        attachments: composeState.attachments.map((a) => ({ filename: a.filename, mimeType: a.mimeType, data: a.data })),
      });
      showToast("Mensaje enviado.", "success");
      setComposeState(null);
      if (activeFolder.id === "sent") loadMessages(activeFolder, accessToken, searchQuery);
    } catch (err) {
      if (err instanceof GmailApiError && err.status === 401) {
        showToast(
          triggerSilentReauth()
            ? "Tu sesión de Google se está renovando sola. Probá de nuevo en un instante."
            : "Tu acceso a Gmail expiró. Reconectá tu cuenta desde Configuración.",
          "info"
        );
      } else {
        showToast("No se pudo enviar el mensaje.", "error");
      }
    } finally {
      setIsSending(false);
    }
  };

  // Por mensaje, no por carpeta: un mensaje destacado o con etiqueta propia puede o no seguir
  // estando en la bandeja de entrada (archivar = sacarle la label INBOX), y puede o no estar ya
  // en la papelera — mirar la carpeta activa en vez del mensaje mostraría acciones que no aplican
  // (ej. "Archivar" en Destacados para un mensaje que ya no está en Recibidos).
  const canArchiveMessage = (m: GmailMessageSummary | GmailMessageFull) => m.labelIds.includes("INBOX");
  const canDeleteMessage = (m: GmailMessageSummary | GmailMessageFull) => !m.labelIds.includes("TRASH");

  const renderSidebarContent = () => (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => {
          openNewCompose();
          setSidebarDrawerOpen(false);
        }}
        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-full bg-primary text-white font-bold text-xs hover:bg-primary-hover transition-all cursor-pointer shadow-sm"
      >
        <SquarePen className="w-4 h-4" /> Redactar
      </button>
      <div className="space-y-0.5">
        {SYSTEM_FOLDERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => {
              setActiveFolder(f);
              setSidebarDrawerOpen(false);
            }}
            className={SIDEBAR_ROW(activeFolder.id === f.id)}
          >
            <f.icon className={`w-4 h-4 shrink-0 ${f.id === "starred" && activeFolder.id === f.id ? "fill-current" : ""}`} />
            <span className="truncate">{f.name}</span>
          </button>
        ))}
      </div>
      <div>
        <p className="px-3 mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400 dark:text-zinc-500">Categorías</p>
        <div className="space-y-0.5">
          {CATEGORY_FOLDERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setActiveFolder(f);
                setSidebarDrawerOpen(false);
              }}
              className={SIDEBAR_ROW(activeFolder.id === f.id)}
            >
              <f.icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{f.name}</span>
            </button>
          ))}
        </div>
      </div>
      {userLabelFolders.length > 0 && (
        <div>
          <p className="px-3 mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400 dark:text-zinc-500">Etiquetas</p>
          <div className="space-y-0.5 max-h-48 overflow-y-auto">
            {userLabelFolders.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setActiveFolder(f);
                  setSidebarDrawerOpen(false);
                }}
                className={SIDEBAR_ROW(activeFolder.id === f.id)}
              >
                <f.icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{f.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const header = (
    <div className={`flex items-center gap-2 mb-3 pb-3 border-b ${darkMode ? "border-zinc-800/60" : "border-zinc-200/60"}`}>
      {isMobile && (
        <button
          type="button"
          onClick={() => setSidebarDrawerOpen(true)}
          className="p-2 rounded-xl text-zinc-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
          title="Carpetas"
        >
          <Menu className="w-4 h-4" />
        </button>
      )}
      <h3 className="font-extrabold text-sm flex items-center gap-2 shrink-0">
        <Mail className="w-5 h-5 text-primary" />
        <span className="hidden sm:inline">Gmail</span>
      </h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSearchQuery(searchDraft.trim());
        }}
        className="flex-1 min-w-0 relative"
      >
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 pointer-events-none" />
        <input
          value={searchDraft}
          onChange={(e) => setSearchDraft(e.target.value)}
          placeholder="Buscar en Gmail..."
          className={`${INPUT_CLS(darkMode)} pl-8`}
        />
      </form>
      <button
        type="button"
        onClick={() => accessToken && loadMessages(activeFolder, accessToken, searchQuery)}
        disabled={isLoading || !accessToken}
        className="p-2 rounded-xl bg-zinc-500/10 hover:bg-zinc-500/20 text-primary cursor-pointer transition-colors disabled:opacity-40 shrink-0"
        title="Actualizar"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
      </button>
    </div>
  );

  const list = (
    <div className="flex flex-col min-w-0">
      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-slate-400 dark:text-zinc-500">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : listError ? (
        <div className="p-3.5 m-2 rounded-2xl border flex items-center justify-between gap-3 text-xs font-medium border-slate-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300">
          <span>{listError}</span>
          <button
            type="button"
            onClick={() => accessToken && loadMessages(activeFolder, accessToken, searchQuery)}
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-primary text-white hover:bg-primary/90 transition-all cursor-pointer shrink-0"
          >
            Reintentar
          </button>
        </div>
      ) : messages.length === 0 ? (
        <div className="py-16 text-center text-sm text-slate-400 dark:text-zinc-500">No hay mensajes acá.</div>
      ) : (
        <div className={`divide-y ${darkMode ? "divide-zinc-800/70" : "divide-slate-100"}`}>
          {messages.map((m) => (
            <MessageRow
              key={m.id}
              message={m}
              isSelected={selectedId === m.id}
              isMobile={isMobile}
              canArchive={canArchiveMessage(m)}
              canDelete={canDeleteMessage(m)}
              onOpen={() => openMessage(m.id)}
              onToggleStar={() => toggleStar(m)}
              onArchive={() => archiveMessage(m.id)}
              onDelete={() => deleteMessage(m.id)}
            />
          ))}
          {nextPageToken && (
            <button
              type="button"
              onClick={() => accessToken && loadMessages(activeFolder, accessToken, searchQuery, nextPageToken)}
              disabled={isLoadingMore}
              className="w-full py-2.5 text-xs font-bold text-primary hover:bg-primary/10 transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {isLoadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Cargar más
            </button>
          )}
        </div>
      )}
    </div>
  );

  const reader = (
    <>
      {selectedId && selectedMessage && !isLoadingMessage && !messageError && (
        <ReaderActionBar
          canArchive={canArchiveMessage(selectedMessage)}
          canDelete={canDeleteMessage(selectedMessage)}
          onReply={() => openReply(false)}
          onReplyAll={() => openReply(true)}
          onForward={openForward}
          onArchive={() => archiveMessage(selectedMessage.id)}
          onDelete={() => deleteMessage(selectedMessage.id)}
          onMarkUnread={() => markUnread(selectedMessage.id)}
          darkMode={darkMode}
        />
      )}
      {messageError ? (
        <div className="flex-1 flex items-center justify-center py-16 text-center text-sm text-slate-400 dark:text-zinc-500 px-6">{messageError}</div>
      ) : (
        <MessageReader message={selectedMessage} isLoading={isLoadingMessage} darkMode={darkMode} />
      )}
    </>
  );

  const composeModal =
    composeState &&
    createPortal(
      <div
        className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
        onClick={() => setComposeState(null)}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className={`w-full sm:max-w-xl max-h-[92vh] sm:max-h-[85vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border force-solid-bg ${
            darkMode ? "bg-zinc-900 border-zinc-800" : "bg-white border-slate-200"
          }`}
        >
          <div className={`flex items-center justify-between px-4 sm:px-6 py-4 border-b shrink-0 ${darkMode ? "border-zinc-800" : "border-slate-100"}`}>
            <h3 className="font-extrabold text-sm">
              {composeState.mode === "new" ? "Mensaje nuevo" : composeState.mode === "forward" ? "Reenviar" : "Responder"}
            </h3>
            <button
              type="button"
              onClick={() => setComposeState(null)}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-zinc-400 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-2.5">
            <RecipientInput
              value={composeState.to}
              onChange={(to) => setComposeState({ ...composeState, to })}
              placeholder="Para"
              contacts={knownContacts}
              darkMode={darkMode}
            />
            {!showCcBcc ? (
              <button type="button" onClick={() => setShowCcBcc(true)} className="text-[11px] font-bold text-primary cursor-pointer">
                + Cc/Cco
              </button>
            ) : (
              <>
                <RecipientInput
                  value={composeState.cc}
                  onChange={(cc) => setComposeState({ ...composeState, cc })}
                  placeholder="Cc"
                  contacts={knownContacts}
                  darkMode={darkMode}
                />
                <RecipientInput
                  value={composeState.bcc}
                  onChange={(bcc) => setComposeState({ ...composeState, bcc })}
                  placeholder="Cco"
                  contacts={knownContacts}
                  darkMode={darkMode}
                />
              </>
            )}
            <input
              value={composeState.subject}
              onChange={(e) => setComposeState({ ...composeState, subject: e.target.value })}
              placeholder="Asunto"
              className={INPUT_CLS(darkMode)}
            />
            <RichTextEditor value={composeState.body} onChange={(body) => setComposeState({ ...composeState, body })} placeholder="Escribí tu mensaje..." />

            <div className="flex items-center gap-2 flex-wrap">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  handleFilesPicked(e.target.files);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer transition-colors"
              >
                <Paperclip className="w-3.5 h-3.5" /> Adjuntar archivo
              </button>
              {!!turnosCompromisos?.length && (
                <button
                  type="button"
                  onClick={() => setAttachAppPickerOpen(true)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer transition-colors"
                >
                  <FileText className="w-3.5 h-3.5" /> Adjuntar de la app
                </button>
              )}
            </div>
            {composeState.attachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {composeState.attachments.map((a, i) => (
                  <span
                    key={`${a.filename}-${i}`}
                    className="flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                  >
                    <Paperclip className="w-3 h-3 shrink-0" />
                    <span className="truncate max-w-[160px]">{a.filename}</span>
                    <button
                      type="button"
                      onClick={() => removeAttachment(i)}
                      className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                      title="Quitar adjunto"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className={`flex items-center justify-end gap-2 px-4 sm:px-6 py-3 border-t shrink-0 ${darkMode ? "border-zinc-800" : "border-slate-100"}`}>
            <button
              type="button"
              onClick={() => setComposeState(null)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-zinc-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSend}
              disabled={isSending || !composeState.to.trim()}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-primary text-white hover:bg-primary-hover disabled:opacity-50 cursor-pointer transition-all"
            >
              {isSending && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Enviar
            </button>
          </div>
        </div>
      </div>,
      document.body
    );

  const attachAppPickerModal =
    attachAppPickerOpen &&
    createPortal(
      <div
        className="fixed inset-0 z-[96] flex items-center justify-center bg-black/50 p-4"
        onClick={() => setAttachAppPickerOpen(false)}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className={`w-full max-w-md max-h-[80vh] flex flex-col overflow-hidden rounded-3xl border force-solid-bg ${
            darkMode ? "bg-zinc-900 border-zinc-800" : "bg-white border-slate-200"
          }`}
        >
          <div className={`flex items-center justify-between px-5 py-4 border-b shrink-0 ${darkMode ? "border-zinc-800" : "border-slate-100"}`}>
            <h3 className="font-extrabold text-sm flex items-center gap-2">
              <Calendar className="w-4 h-4 text-primary" /> Adjuntar un turno/compromiso
            </h3>
            <button
              type="button"
              onClick={() => setAttachAppPickerOpen(false)}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-zinc-400 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2.5 space-y-0.5">
            {(turnosCompromisos || []).length === 0 ? (
              <p className="text-center text-sm text-slate-400 dark:text-zinc-500 py-10 px-4">No tenés turnos o compromisos guardados.</p>
            ) : (
              turnosCompromisos!.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    insertTurnoIntoCompose(t);
                    setAttachAppPickerOpen(false);
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-zinc-800/60 cursor-pointer transition-colors"
                >
                  <p className="text-xs font-bold truncate">{t.descripcion}</p>
                  <p className="text-[11px] text-slate-400 dark:text-zinc-500 truncate">
                    {t.categoria} · {formatFullDate(t.fecha)}
                    {t.lugar ? ` · ${t.lugar}` : ""}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      </div>,
      document.body
    );

  // El drawer de carpetas en mobile se deja traslúcido (glass), no force-solid-bg: es un panel
  // flotante por encima del contenido (igual que el drawer de carpetas de NotesView.tsx), no una
  // página de pantalla completa — ahí sí hace falta forzar sólido.
  const mobileSidebarDrawer =
    isMobile &&
    createPortal(
      <AnimatePresence>
        {sidebarDrawerOpen && (
          <>
            <motion.div
              key="gmail-sidebar-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-[90] bg-black/50"
              onClick={() => setSidebarDrawerOpen(false)}
            />
            <motion.div
              key="gmail-sidebar-drawer"
              initial={{ x: "-110%" }}
              animate={{ x: 0 }}
              exit={{ x: "-110%" }}
              transition={{ type: "spring", stiffness: 380, damping: 32, mass: 0.8 }}
              className={`fixed left-3 top-16 bottom-20 z-[91] w-[72vw] max-w-[280px] rounded-3xl border p-4 overflow-y-auto shadow-2xl ${
                darkMode ? "bg-zinc-900/60 border-zinc-800" : "bg-white/80 border-slate-200"
              }`}
            >
              <div className="flex justify-end mb-2">
                <button
                  type="button"
                  onClick={() => setSidebarDrawerOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-zinc-400 cursor-pointer"
                  title="Cerrar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderSidebarContent()}
            </motion.div>
          </>
        )}
      </AnimatePresence>,
      document.body
    );

  if (isMobile) {
    return (
      <div className="animate-fade-in px-3 pt-1 pb-6">
        <div className={OUTER_GLASS(darkMode)}>
          {header}
          {selectedId ? (
            <div className={`${PANEL(darkMode)} p-4`}>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  setSelectedMessage(null);
                }}
                className="flex items-center gap-1.5 text-xs font-bold text-primary cursor-pointer mb-1"
              >
                <ChevronLeft className="w-4 h-4" />
                Volver
              </button>
              {reader}
            </div>
          ) : (
            <div className={`${PANEL(darkMode)} overflow-hidden`}>{list}</div>
          )}
        </div>
        {composeModal}
        {attachAppPickerModal}
        {mobileSidebarDrawer}
      </div>
    );
  }

  return (
    <div className="animate-fade-in px-3 sm:px-6 pt-1 sm:pt-1.5 pb-6">
      <div className={OUTER_GLASS(darkMode)}>
        {header}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className={`${PANEL(darkMode)} p-3 lg:col-span-2 max-h-[70vh] overflow-y-auto`}>{renderSidebarContent()}</div>
          <div className={`${PANEL(darkMode)} lg:col-span-4 max-h-[70vh] overflow-y-auto`}>{list}</div>
          <div className={`${PANEL(darkMode)} p-5 lg:col-span-6 max-h-[70vh]`}>{reader}</div>
        </div>
      </div>
      {composeModal}
      {attachAppPickerModal}
    </div>
  );
}
