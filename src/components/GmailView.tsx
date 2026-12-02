import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useDragControls } from "motion/react";
import {
  Mail,
  Inbox,
  Star,
  Send as SendIcon,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Search,
  Menu,
  X,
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
  FileText,
  Calendar,
  DollarSign,
  GraduationCap,
  HeartPulse,
  UtensilsCrossed,
  StickyNote as StickyNoteIcon,
} from "lucide-react";
import { getAccessToken, initAuth, triggerSilentReauth } from "../lib/supabase";
import { subscribeToCategory } from "../lib/firestoreSyncService";
import { useNotes } from "../hooks/useNotes";
import { useLockBodyScroll } from "../hooks/useLockBodyScroll";
import {
  fetchGmailMessages,
  fetchGmailMessageFull,
  fetchGmailLabels,
  modifyGmailMessage,
  trashGmailMessage,
  sendGmailMessage,
  searchGmailContacts,
  GmailApiError,
  type GmailContact,
} from "../lib/gmailService";
import type {
  AcademicTask,
  DetailedPayment,
  ExamenItem,
  GmailLabel,
  GmailMessageFull,
  GmailMessageSummary,
  HorarioItem,
  MateriaInfo,
  MealPlan,
  MedicalRecord,
  TurnoCompromiso,
} from "../types";
import { getLocalDateString } from "../utils/date";
import { PillFilterBar } from "./PillFilterBar";
import AnimatedList from "./AnimatedList";
import type { AddressEntry } from "./AddressBookModal";
import { useIsMobile } from "../hooks/useIsMobile";
import { RichTextEditor } from "./RichTextEditor";
import { useToast } from "../context/ToastContext";

interface GmailViewProps {
  darkMode: boolean;
  userEmail?: string;
  turnosCompromisos?: TurnoCompromiso[];
  detailedPayments?: DetailedPayment[];
  materiasInfo?: MateriaInfo[];
  examenes?: ExamenItem[];
  horarios?: HorarioItem[];
  tasks?: AcademicTask[];
  medicalRecords?: MedicalRecord[];
  meals?: MealPlan[];
  /** Cambia (nonce distinto cada vez) para abrir "Redactar" vacío — usado por el "+" de la barra
   *  inferior en mobile cuando ya se está parado en Gmail (ver TAB_TO_QUICK_ADD_CATEGORY/
   *  handleQuickAdd en App.tsx, mismo mecanismo que autoOpenCompose de NotesView.tsx). */
  autoOpenCompose?: number;
  /** Avisa que ya se consumió autoOpenCompose, para que App.tsx lo vuelva a dejar en undefined. */
  onComposeHandled?: () => void;
}

// Tope prudente por debajo del límite real de Gmail (~25MB del mensaje entero, de por sí ya
// inflado ~33% por la codificación base64) — mejor avisar acá con un mensaje claro que dejar que
// falle el envío sin explicación.
const MAX_ATTACHMENTS_BYTES = 18 * 1024 * 1024;

// Un ítem elegible para "Adjuntar de la app" — cualquier sección produce esta misma forma, así el
// picker y el buscador no necesitan saber nada de cada tipo de dato en particular.
interface AttachableItem {
  id: string;
  title: string;
  subtitle: string;
  html: string;
  /** Fecha ISO del ítem, si tiene una sola fecha representativa — se usa para ubicarlo en el día
   * del calendario que le corresponde. Ausente en ítems sin un "cuándo" concreto (notas, comidas,
   * materias): esos quedan siempre visibles, sin importar el día elegido. */
  date?: string;
  /** Para ítems que se repiten cada semana en un día fijo (p. ej. una clase de la facultad) en vez
   * de tener una fecha puntual — "Lunes", "Martes", etc., igual que HorarioItem.dia. */
  recurringDay?: string;
  /** Indicador visual de "ya venció"/"ya se pagó o realizó" — mayormente para Finanzas/Turnos/
   * Universidad, que son los que tienen un estado así de concreto. */
  status?: { label: string; tone: "success" | "danger" };
}

function isPastDate(dateStr: string): boolean {
  const d = new Date(dateStr);
  return !isNaN(d.getTime()) && d.getTime() < Date.now();
}

// Mismo arreglo de nombres que ya usa MonthlyExamScheduler.tsx, acá copiado (no exportado desde
// allá) para el calendario y la fecha "linda" del picker de "Adjuntar de la app".
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const DIAS_SEMANA_CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const NOMBRES_DIA = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

// Misma forma de armar la grilla de un mes (con huecos iniciales en null para alinear el día 1 con
// su columna real) que ya usa el Calendario Unificado de Inicio (HomeView.tsx) — es local a ese
// componente, no exportada, así que se copia acá para el calendario de este picker.
function getDaysInMonthGrid(date: Date): (number | null)[] {
  const year = date.getFullYear();
  const month = date.getMonth();
  const startDay = new Date(year, month, 1).getDay();
  const totalDays = new Date(year, month + 1, 0).getDate();
  const days: (number | null)[] = [];
  for (let i = 0; i < startDay; i++) days.push(null);
  for (let i = 1; i <= totalDays; i++) days.push(i);
  return days;
}

function dayNameOf(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return "";
  return NOMBRES_DIA[new Date(y, m - 1, d).getDay()] || "";
}

// Misma forma "Martes 01 de Diciembre de 2026" que ya usa el encabezado de "Día Seleccionado" de
// Agenda Central Integrada (HomeView.tsx).
function formatDateFriendlyEs(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dateObj = new Date(y, m - 1, d);
  return `${NOMBRES_DIA[dateObj.getDay()]} ${String(d).padStart(2, "0")} de ${MESES[m - 1]} de ${y}`;
}

// Misma extracción de componentes de fecha LOCALES (no un slice crudo del string ISO) que ya usa
// formatFullDate más abajo — un ítem guardado con hora de la noche (ej. 21hs Argentina) puede caer
// medianoche pasada en UTC, y ahí el string ISO completo ya dice el día SIGUIENTE; sin pasarlo por
// `new Date(...)` y leer sus componentes locales, un ítem de "hoy a la noche" terminaba cayendo en
// la casilla de "mañana" del calendario (apareciendo en el día equivocado).
function dateKeyOf(raw: string): string {
  const d = new Date(raw);
  if (isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Un ítem aparece en un día si cae justo esa fecha, o — para lo que se repite cada semana en un
// día fijo, como una clase de la facultad — si ese día cae en la semana (sin fecha puntual, los
// ítems quedan siempre visibles, como las notas o los menúes de comida).
function itemMatchesDate(item: AttachableItem, dateStr: string, dName: string): boolean {
  if (item.date) return dateKeyOf(item.date) === dateStr;
  if (item.recurringDay) return item.recurringDay === dName;
  return true;
}

// Id especial para el filtro extra "Todo" del picker de adjuntar (a la derecha de las categorías
// reales) — combina los ítems de TODAS las categorías del día elegido en una sola lista.
const ATTACH_ALL_ID = "__todos__";

interface AttachCategory {
  id: string;
  label: string;
  icon: typeof Inbox;
  items: AttachableItem[];
}

function stripHtml(html: string): string {
  return (html || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Tarjeta de info para insertar en el cuerpo del mail — SIEMPRE con colores propios (fondo claro,
// texto oscuro), nunca heredados del tema de la app: esto se vuelve parte de un email real, que
// cualquier destinatario puede abrir en cualquier cliente de correo (no solo en el lector oscuro
// de esta app) — depender del tema causaba la tarjeta ilegible reportada (texto claro sin fondo
// oscuro real detrás, por la cascada del iframe).
function buildInfoCard(title: string, lines: string[], extraHtml?: string): string {
  const linesHtml = lines.filter(Boolean).map((l) => escapeHtml(l)).join(" · ");
  return `<div style="border:1px solid #e2e8f0;border-radius:10px;padding:12px;margin:10px 0;font-family:sans-serif;background:#f8fafc">
    <p style="margin:0 0 4px;font-weight:bold;color:#1f2937">${escapeHtml(title)}</p>
    ${linesHtml ? `<p style="margin:0;font-size:12px;color:#64748b">${linesHtml}</p>` : ""}
    ${extraHtml ? `<div style="margin-top:6px;font-size:13px;color:#334155">${extraHtml}</div>` : ""}
  </div>`;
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
  accessToken,
  selfEmail,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  contacts: GmailContact[];
  darkMode: boolean;
  accessToken: string | null;
  selfEmail?: string;
}) {
  const [focused, setFocused] = useState(false);
  const [liveContacts, setLiveContacts] = useState<GmailContact[]>([]);
  const currentFragment = value.split(",").pop()?.trim().toLowerCase() || "";

  // "contacts" (prop) solo cubre lo que ya está cargado en la sesión actual (la página de la
  // bandeja que se esté viendo) — alguien con quien se habló hace tiempo, o que no aparece ahí,
  // nunca salía como sugerencia. searchGmailContacts busca en el propio Gmail (debounced, para no
  // pegarle a la API en cada tecla) y mira From Y To de cada resultado — mirar solo From (como
  // hacía una versión anterior de este fix) se perdía justo el caso de haberle escrito VOS a esa
  // persona, donde el remitente del mensaje sos vos, no ella.
  useEffect(() => {
    if (!accessToken || currentFragment.length < 3) {
      setLiveContacts([]);
      return;
    }
    const timer = setTimeout(() => {
      searchGmailContacts(accessToken, currentFragment, selfEmail)
        .then(setLiveContacts)
        .catch(() => setLiveContacts([]));
    }, 350);
    return () => clearTimeout(timer);
  }, [accessToken, currentFragment, selfEmail]);

  const mergedContacts = useMemo(() => {
    const map = new Map<string, GmailContact>();
    for (const c of contacts) if (c.email) map.set(c.email.toLowerCase(), c);
    for (const c of liveContacts) if (c.email) map.set(c.email.toLowerCase(), c);
    return Array.from(map.values());
  }, [contacts, liveContacts]);

  const suggestions =
    focused && currentFragment.length > 0
      ? mergedContacts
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
  // Mismo shape nativo de RichTextEditor ({name,url}, url = data: URL completo de FileReader) —
  // se le pasa directo como sus props attachments/onAttachmentsChange, sin adaptador intermedio;
  // solo se convierte a lo que espera gmailService (filename/mimeType/data en base64) al enviar.
  attachments: { name: string; url: string }[];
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
//
// Fondo del body SIEMPRE blanco/claro, sin importar el tema oscuro/claro de la app: un email real
// (sobre todo uno con estilos propios, como los que arma este mismo compose) está pensado para
// leerse sobre fondo claro, y "transparent" acá no cascadea de forma confiable hasta el panel
// oscuro de atrás (quedaba texto claro sin fondo oscuro real detrás = ilegible). Gmail real hace
// lo mismo: aun en modo oscuro, el cuerpo del mensaje se ve sobre una superficie clara.
function GmailMessageBody({ html, text }: { html?: string; text?: string }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const resize = useCallback(() => {
    const doc = iframeRef.current?.contentWindow?.document;
    if (doc?.body) {
      iframeRef.current!.style.height = `${doc.body.scrollHeight + 24}px`;
    }
  }, []);

  if (html) {
    const srcDoc = `<!doctype html><html><head><meta charset="utf-8" /><base target="_blank" /><style>
      body { margin: 0; padding: 12px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; word-wrap: break-word; overflow-wrap: break-word; color: #1f2937; background: #ffffff; }
      img { max-width: 100%; height: auto; }
      a { color: #4f46e5; }
      blockquote { margin-left: 8px; }
    </style></head><body>${html}</body></html>`;
    return (
      <iframe
        ref={iframeRef}
        title="Cuerpo del mensaje"
        srcDoc={srcDoc}
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        onLoad={resize}
        className="w-full border-0 rounded-xl bg-white"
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
        isMobile ? "rounded-2xl border border-zinc-200 dark:border-zinc-800" : ""
      } ${
        isSelected
          ? "bg-primary/10"
          : isMobile
            ? "bg-white dark:bg-black/85 hover:bg-zinc-50 dark:hover:bg-zinc-900"
            : "hover:bg-slate-50 dark:hover:bg-zinc-800/50"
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
  isMobile,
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
  isMobile?: boolean;
}) {
  // En mobile: dos filas separadas por una línea propia (Responder/Reenviar a todo ancho, sin "A
  // todos" — no entra cómodo en una pantalla angosta) en vez de la fila única con wrap de desktop;
  // el borde de arriba de todo el bloque es el que lo separa del botón "Volver".
  if (isMobile) {
    return (
      <div className={`pt-3 pb-3 mb-3 border-t border-b ${darkMode ? "border-zinc-800" : "border-slate-100"}`}>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onReply}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-primary/10 text-primary hover:bg-primary/20 cursor-pointer transition-all"
          >
            <Reply className="w-4 h-4" /> Responder
          </button>
          <button
            type="button"
            onClick={onForward}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-primary/10 text-primary hover:bg-primary/20 cursor-pointer transition-all"
          >
            <Forward className="w-4 h-4" /> Reenviar
          </button>
        </div>
        <div className={`flex items-center justify-end gap-0.5 pt-3 mt-3 border-t ${darkMode ? "border-zinc-800" : "border-slate-100"}`}>
          <RowActionButton onClick={onMarkUnread} title="Marcar como no leído" Icon={MailOpen} />
          {canArchive && <RowActionButton onClick={onArchive} title="Archivar" Icon={Archive} />}
          {canDelete && <RowActionButton onClick={onDelete} title="Eliminar" danger Icon={Trash2} />}
        </div>
      </div>
    );
  }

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

// Mismo patrón de skeleton que ya usa el resto de la app (AcademicView.tsx): bloques sólidos con
// animate-pulse, sin pretender imitar líneas de texto — simple y consistente con lo existente.
function MessageListSkeleton({ darkMode }: { darkMode: boolean }) {
  return (
    <div className="p-3 space-y-2">
      {Array.from({ length: 7 }).map((_, i) => (
        <div key={i} className={`h-16 rounded-2xl animate-pulse ${darkMode ? "bg-zinc-800/60" : "bg-slate-100"}`} />
      ))}
    </div>
  );
}

function MessageReaderSkeleton({ darkMode }: { darkMode: boolean }) {
  const block = darkMode ? "bg-zinc-800/60" : "bg-slate-100";
  return (
    <div className="flex-1 p-1 space-y-3">
      <div className={`h-5 w-2/3 rounded-lg animate-pulse ${block}`} />
      <div className={`h-3 w-2/5 rounded-lg animate-pulse ${block}`} />
      <div className={`h-3 w-1/4 rounded-lg animate-pulse ${block}`} />
      <div className={`h-40 rounded-2xl animate-pulse ${block} mt-4`} />
    </div>
  );
}

function MessageReader({ message, isLoading, darkMode }: { message: GmailMessageFull | null; isLoading: boolean; darkMode: boolean }) {
  if (isLoading) {
    return <MessageReaderSkeleton darkMode={darkMode} />;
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
      <GmailMessageBody html={message.bodyHtml} text={message.bodyText} />
    </div>
  );
}

export default function GmailView({
  darkMode,
  userEmail,
  turnosCompromisos,
  detailedPayments,
  materiasInfo,
  examenes,
  horarios,
  tasks,
  medicalRecords,
  meals,
  autoOpenCompose,
  onComposeHandled,
}: GmailViewProps) {
  const isMobile = useIsMobile();
  const { showToast } = useToast();
  const { notes: quickNotes } = useNotes(userEmail);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [labels, setLabels] = useState<GmailLabel[]>([]);
  const [addressBookEntries, setAddressBookEntries] = useState<AddressEntry[]>([]);
  const [attachAppPickerOpen, setAttachAppPickerOpen] = useState(false);
  const [attachCategoryId, setAttachCategoryId] = useState<string | null>(null);
  // Mismo par de estados independientes que usa el Calendario Unificado de Inicio: el mes que se
  // está mirando (navegable con las flechas) no tiene por qué ser el mes del día elegido.
  const [attachCalendarMonth, setAttachCalendarMonth] = useState(() => new Date());
  const [attachSelectedDate, setAttachSelectedDate] = useState<string | null>(null);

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

  // El fondo (todo lo que queda detrás del modal de redactar) no debe poder scrollear mientras
  // está abierto — mismo hook que ya usan los demás modales de la app (AddressBookModal, etc.).
  useLockBodyScroll(composeState !== null);
  // Contador global independiente del de arriba (ver useLockBodyScroll): el fondo debe quedar
  // quieto también mientras este drawer lateral está abierto, sin pisar el bloqueo del compose.
  useLockBodyScroll(sidebarDrawerOpen);

  // Alto real del bloque de mensajes (mobile), MEDIDO en vez de propagado por flex/min-h-full a
  // través de componentes compartidos (motion.div de App.tsx, SectionTransition/AsciiReveal — eso
  // no anduvo). Mismo mecanismo que navbarHeight en App.tsx: getBoundingClientRect + remedidas.
  // cardTop es la posición actual del card en el viewport; cardHeight es el espacio real desde ahí
  // hasta justo encima del menú inferior — el padding-bottom de <main> YA reserva exactamente ese
  // espacio (ver App.tsx), así que no hace falta conocer navbarHeight acá, solo leerlo de vuelta
  // desde el DOM. El drawer lateral usa ESTE MISMO valor (ver mobileSidebarDrawer) para quedar
  // pixel-idéntico en tamaño y posición, en vez de reconstruir la cuenta por su lado.
  const mobileCardRef = useRef<HTMLDivElement>(null);
  const mobileListPanelRef = useRef<HTMLDivElement>(null);
  const [cardMetrics, setCardMetrics] = useState<{ top: number; height: number } | null>(null);
  const [listPanelHeight, setListPanelHeight] = useState<number | null>(null);

  useEffect(() => {
    if (!isMobile) return;
    const measure = () => {
      const card = mobileCardRef.current;
      const wrapper = card?.parentElement;
      const mainEl = card?.closest("main");
      if (!card || !wrapper || !mainEl) return;
      const mainRect = mainEl.getBoundingClientRect();
      const mainPaddingBottom = parseFloat(getComputedStyle(mainEl).paddingBottom) || 0;
      const wrapperPaddingBottom = parseFloat(getComputedStyle(wrapper).paddingBottom) || 0;
      const safeBottom = mainRect.bottom - mainPaddingBottom - wrapperPaddingBottom;
      const top = card.getBoundingClientRect().top;
      const height = Math.max(240, safeBottom - top);
      setCardMetrics((prev) => (prev && prev.top === top && prev.height === height ? prev : { top, height }));
      // Alto real del panel de la lista (card completo menos el header), MEDIDO directamente en
      // vez de confiar en que un h-full en cascada resuelva contra un ancestro cuyo alto sale de
      // flex-grow: eso fue justo lo que dejaba la lista clippeada por el overflow-hidden del panel
      // sin que su propio scroll interno llegara a activarse (nada por lo que scrollear, desde su
      // punto de vista, aunque hubiera más mensajes cargados). Con un número real en px,
      // --scroll-list-max-height dejar de ser un "none" optimista y vuelve a ser un tope real.
      const listPanel = mobileListPanelRef.current;
      if (listPanel) {
        const h = listPanel.getBoundingClientRect().height;
        if (h > 0) setListPanelHeight((prev) => (prev === h ? prev : h));
      }
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    const ro = new ResizeObserver(measure);
    if (mobileCardRef.current) ro.observe(mobileCardRef.current);
    const mainEl = mobileCardRef.current?.closest("main");
    if (mainEl) ro.observe(mainEl);
    if (mobileListPanelRef.current) ro.observe(mobileListPanelRef.current);
    // El padding-bottom de <main> depende de navbarHeight (App.tsx), que termina de asentarse un
    // instante después del primer render — un par de remedidas diferidas alcanza para capturarlo.
    const t1 = setTimeout(measure, 150);
    const t2 = setTimeout(measure, 450);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
      ro.disconnect();
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isMobile, selectedId]);

  const userLabelFolders: FolderEntry[] = useMemo(
    () =>
      labels
        .filter((l) => l.type === "user")
        .map((l) => ({ id: l.id, name: l.name, icon: Tag, labelIds: [l.id] }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [labels]
  );

  // Fuentes de "Adjuntar de la app": cada sección que tenga datos cargados aparece como su propia
  // categoría en el picker — si una sección está vacía (nunca se usó / sin datos todavía), su
  // categoría directamente no se muestra, en vez de ofrecer una lista vacía sin sentido.
  const attachCategories: AttachCategory[] = useMemo(() => {
    const categories: AttachCategory[] = [];
    if (turnosCompromisos?.length) {
      categories.push({
        id: "turnos",
        label: "Turnos",
        icon: Calendar,
        items: turnosCompromisos.map((t) => ({
          id: t.id,
          title: t.descripcion,
          subtitle: `${t.categoria} · ${formatFullDate(t.fecha)}${t.lugar ? ` · ${t.lugar}` : ""}`,
          html: buildInfoCard(t.descripcion, [t.categoria, formatFullDate(t.fecha), t.lugar, t.doctor ? `Profesional: ${t.doctor}` : ""]),
          date: t.fecha,
          status: t.estatus
            ? { label: "Realizado", tone: "success" as const }
            : isPastDate(t.fecha)
              ? { label: "Vencido", tone: "danger" as const }
              : undefined,
        })),
      });
    }
    if (quickNotes?.length) {
      categories.push({
        id: "notas",
        label: "Notas",
        icon: StickyNoteIcon,
        items: quickNotes.map((n) => {
          const title = n.title?.trim() || "(sin título)";
          return {
            id: n.id,
            title,
            subtitle: stripHtml(n.text).slice(0, 90),
            html: buildInfoCard(title, [], n.text),
          };
        }),
      });
    }
    if (detailedPayments?.length) {
      categories.push({
        id: "finanzas",
        label: "Finanzas",
        icon: DollarSign,
        items: detailedPayments.map((p) => ({
          id: p.id,
          title: p.descripcion,
          subtitle: `${p.categoria} · $${p.montoAPagar.toLocaleString("es-AR")} · vence ${formatFullDate(p.fechaVencimiento)}`,
          html: buildInfoCard(p.descripcion, [p.categoria, `$${p.montoAPagar.toLocaleString("es-AR")}`, `Vence: ${formatFullDate(p.fechaVencimiento)}`]),
          date: p.fechaVencimiento,
          status: p.pago
            ? { label: "Pagado", tone: "success" as const }
            : isPastDate(p.fechaVencimiento)
              ? { label: "Vencido", tone: "danger" as const }
              : undefined,
        })),
      });
    }
    if (examenes?.length || horarios?.length || tasks?.length) {
      // Universidad acá SOLO muestra lo que tiene un "cuándo" concreto (clases, exámenes,
      // trabajos) — a pedido explícito, no el listado completo de materias/plan de estudio (eso
      // vive en MateriaInfo, que se deja afuera de este picker). materiasInfo igual se usa como
      // referencia, para resolver el nombre de la materia de cada trabajo (AcademicTask.subjectId).
      const materiaById = new Map((materiasInfo || []).map((m) => [m.id, m.materia]));
      const items: AttachableItem[] = [
        // "Días que tengo que cursar" (clases semanales fijas) — mismo HorarioItem que arma el
        // Calendario Académico, acá como ítem recurrente por día de semana (ver recurringDay).
        ...(horarios || []).map((h) => ({
          id: `horario-${h.id}`,
          title: h.materia,
          subtitle: `Clase · ${h.dia} ${h.horaInicio}-${h.horaFin}${h.aulas ? ` · Aula ${h.aulas}` : ""}`,
          html: buildInfoCard(`${h.materia} — Clase`, [h.dia, `${h.horaInicio} - ${h.horaFin}`, h.aulas ? `Aula ${h.aulas}` : "", h.profesores || ""]),
          recurringDay: h.dia,
        })),
        ...(examenes || []).map((e) => ({
          id: `examen-${e.id}`,
          title: `${e.materia} (${e.estado})`,
          subtitle: `${formatFullDate(e.fecha)}${e.hora ? ` ${e.hora}` : ""} · Aula ${e.aula}`,
          html: buildInfoCard(`${e.materia} — ${e.estado}`, [formatFullDate(e.fecha), e.hora || "", `Aula ${e.aula}`]),
          date: e.fecha,
          status: isPastDate(e.fecha) ? { label: "Realizado", tone: "success" as const } : undefined,
        })),
        // Trabajos prácticos/tareas con fecha de entrega — mismo AcademicTask del Calendario
        // Académico (distinto de ExamenItem: ahí solo se cargan parciales/finales).
        ...(tasks || []).map((t) => ({
          id: `trabajo-${t.id}`,
          title: t.title,
          subtitle: `${t.type || "Trabajo"}${materiaById.get(t.subjectId) ? ` · ${materiaById.get(t.subjectId)}` : ""} · Entrega ${formatFullDate(t.dueDate)}`,
          html: buildInfoCard(`${t.title} (${t.type || "Trabajo"})`, [materiaById.get(t.subjectId) || "", `Entrega: ${formatFullDate(t.dueDate)}`]),
          date: t.dueDate,
          status: t.completed
            ? { label: "Entregado", tone: "success" as const }
            : isPastDate(t.dueDate)
              ? { label: "Vencido", tone: "danger" as const }
              : undefined,
        })),
      ];
      categories.push({ id: "universidad", label: "Universidad", icon: GraduationCap, items });
    }
    if (medicalRecords?.length) {
      categories.push({
        id: "salud",
        label: "Salud",
        icon: HeartPulse,
        items: medicalRecords.map((r) => ({
          id: r.id,
          title: `${r.type} — ${r.patient}`,
          subtitle: `${formatFullDate(r.studyDate)} · ${r.location}`,
          html: buildInfoCard(`${r.type} — ${r.patient}`, [formatFullDate(r.studyDate), r.location, r.doctorId]),
          date: r.studyDate,
        })),
      });
    }
    if (meals?.length) {
      categories.push({
        id: "comidas",
        label: "Comidas",
        icon: UtensilsCrossed,
        items: meals.map((m) => ({
          id: m.id,
          title: `Menú del ${m.day}`,
          subtitle: `Desayuno: ${m.breakfast} · Almuerzo: ${m.lunch} · Cena: ${m.dinner}`,
          html: buildInfoCard(`Menú del ${m.day}`, [`Desayuno: ${m.breakfast}`, `Almuerzo: ${m.lunch}`, `Cena: ${m.dinner}`, m.snack ? `Merienda: ${m.snack}` : ""]),
        })),
      });
    }
    return categories;
  }, [turnosCompromisos, quickNotes, detailedPayments, materiasInfo, examenes, horarios, tasks, medicalRecords, meals]);

  const isAttachAllMode = attachCategoryId === ATTACH_ALL_ID;
  const activeAttachCategory = isAttachAllMode
    ? undefined
    : attachCategories.find((c) => c.id === attachCategoryId) || attachCategories[0];
  // Mismo patrón que selectedDateStr en HomeView.tsx: sin selección propia, el día "elegido" es hoy.
  const effectiveAttachDate = attachSelectedDate || getLocalDateString();
  const effectiveAttachDayName = dayNameOf(effectiveAttachDate);

  // Cada ítem lleva el ícono de SU categoría de origen — en modo "Todo" se mezclan ítems de
  // categorías distintas, así que no alcanza con el ícono de una sola activeAttachCategory.
  const itemsForSelectedDate = useMemo(() => {
    const withIcon = isAttachAllMode
      ? attachCategories.flatMap((cat) => cat.items.map((it) => ({ ...it, _icon: cat.icon })))
      : (activeAttachCategory?.items || []).map((it) => ({ ...it, _icon: activeAttachCategory!.icon }));
    return withIcon.filter((it) => itemMatchesDate(it, effectiveAttachDate, effectiveAttachDayName));
  }, [isAttachAllMode, attachCategories, activeAttachCategory, effectiveAttachDate, effectiveAttachDayName]);

  // Para el puntito del calendario: si ALGUNA categoría tiene algo puntual ese día — a diferencia
  // del filtro de la derecha, acá no cuentan los ítems "siempre visibles" (notas, comidas, materias
  // sin fecha), porque marcarían todos los días por igual y el punto perdería sentido.
  const attachDayHasItems = useCallback(
    (dateStr: string) => {
      const dName = dayNameOf(dateStr);
      return attachCategories.some((cat) =>
        cat.items.some((it) => (it.date && dateKeyOf(it.date) === dateStr) || (it.recurringDay && it.recurringDay === dName))
      );
    },
    [attachCategories]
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
      // Con una búsqueda de texto activa, igual que el buscador real de Gmail: se busca en TODO
      // el correo, no solo en la carpeta que se estaba mirando — así un mensaje archivado o
      // guardado bajo una etiqueta (fuera de Recibidos) también aparece. Mandar labelIds Y query
      // juntos los combina como un Y lógico, así que un resultado que ya no está en esa carpeta
      // quedaba afuera aunque calzara con el texto buscado.
      const { messages: fetched, nextPageToken: newNextPageToken } = await fetchGmailMessages(token, {
        labelIds: query ? undefined : folder.labelIds,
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

  // Mismo mecanismo que autoOpenCompose en NotesView.tsx: el "+" de la barra inferior en mobile
  // dispara esto cuando ya se está parado en Gmail, en vez de crear una nota nueva.
  useEffect(() => {
    if (autoOpenCompose) {
      openNewCompose();
      onComposeHandled?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenCompose]);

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

  // Un único ítem (de cualquier categoría) elegido en "Adjuntar de la app": se agrega como bloque
  // al final del cuerpo (no como archivo adjunto aparte) — así quien lo recibe lo ve directo en
  // el mail, sin tener que abrir nada.
  const insertAttachableItem = (item: AttachableItem) => {
    // El <p><br></p> final no es decorativo: sin un párrafo editable DESPUÉS de la tarjeta
    // insertada, el navegador no tiene dónde ubicar el cursor para seguir escribiendo abajo (el
    // último nodo del contenido quedaba siendo la tarjeta misma, que no es texto editable normal).
    setComposeState((prev) => (prev ? { ...prev, body: `${prev.body}${item.html}<p><br></p>` } : prev));
    setAttachAppPickerOpen(false);
  };

  // FileReader (vía RichTextEditor, que es quien maneja el picker de archivos) da un data: URL
  // completo ("data:<mime>;base64,<...>") — gmailService solo quiere filename/mimeType/base64
  // sueltos (arma sus propios headers MIME), así que se parsea recién acá, al enviar.
  function parseDataUrlAttachment(entry: { name: string; url: string }): { filename: string; mimeType: string; data: string } {
    const match = entry.url.match(/^data:([^;,]*)(?:;[^,]*)?,(.*)$/s);
    return { filename: entry.name, mimeType: match?.[1] || "application/octet-stream", data: match?.[2] || "" };
  }

  const handleSend = async () => {
    if (!accessToken || !composeState) return;
    if (!composeState.to.trim()) {
      showToast("Ingresá al menos un destinatario.", "error");
      return;
    }
    const parsedAttachments = composeState.attachments.map(parseDataUrlAttachment);
    const totalBytes = parsedAttachments.reduce((sum, a) => sum + Math.ceil((a.data.length * 3) / 4), 0);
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
        attachments: parsedAttachments,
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
      <h2 className="px-1 font-extrabold text-base flex items-center gap-2">
        <Mail className="w-4 h-4 text-primary shrink-0" />
        Bandeja de Correo
      </h2>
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
          <div className="space-y-0.5">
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
    // pt-2 extra en mobile: el p-2.5 del card contenedor (OUTER_GLASS) no alcanza para despegar
    // esta fila del borde redondeado grande (rounded-[2rem]) de esa esquina — quedaban pegados.
    <div className={`flex items-center gap-2 mb-3 pb-3 border-b ${isMobile ? "pt-2" : ""} ${darkMode ? "border-zinc-800/60" : "border-zinc-200/60"}`}>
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
      <h3 className="hidden sm:flex font-extrabold text-sm items-center gap-2 shrink-0">
        <Mail className="w-5 h-5 text-primary" />
        <span>Gmail</span>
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
        <MessageListSkeleton darkMode={darkMode} />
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
      ) : isMobile ? (
        // Hasta 5 correos a la vista, el resto con scroll propio sin barra visible y el mismo
        // degradé de aparición/desaparición que ya usan otras listas de la app (AnimatedList).
        // "Cargar más" va DENTRO de esa misma lista (último ítem), no como botón aparte debajo del
        // contenedor con scroll — así solo se ve al llegar al final de lo ya cargado, en vez de
        // quedar siempre visible justo debajo de la ventana recortada de 5 ítems.
        <div className="px-0.5 h-full flex flex-col min-h-0">
          <AnimatedList
            items={nextPageToken ? [...messages, "LOAD_MORE" as const] : messages}
            showGradients={true}
            enableArrowNavigation={false}
            displayScrollbar={false}
            className="h-full"
            // Tope real en px (listPanelHeight, medido más arriba con getBoundingClientRect sobre
            // el panel que lo contiene) en vez de "none": un "none" dejaba que .scroll-list creciera
            // a su alto de contenido, y el overflow-hidden del panel contenedor recortaba en
            // silencio lo que sobraba — sin que el propio overflow-y:auto de .scroll-list llegara
            // a activarse (desde su punto de vista no había nada por lo que scrollear), por eso no
            // se podía bajar para ver el resto de los mensajes. Con un número real, el tope es
            // real y el scroll interno vuelve a funcionar. Antes de medir (null), usa el tope fijo
            // de siempre (420px) como red de contención.
            style={{
              "--gradient-color": darkMode ? "#18181b" : "#ffffff",
              "--scroll-list-max-height": listPanelHeight ? `${listPanelHeight}px` : "420px",
            } as React.CSSProperties}
            renderItem={(item) =>
              item === "LOAD_MORE" ? (
                <button
                  type="button"
                  onClick={() => accessToken && loadMessages(activeFolder, accessToken, searchQuery, nextPageToken)}
                  disabled={isLoadingMore}
                  className="w-full py-2.5 rounded-xl text-xs font-bold text-primary hover:bg-primary/10 transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  {isLoadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Cargar más
                </button>
              ) : (
                <MessageRow
                  message={item}
                  isSelected={selectedId === item.id}
                  isMobile={isMobile}
                  canArchive={canArchiveMessage(item)}
                  canDelete={canDeleteMessage(item)}
                  onOpen={() => openMessage(item.id)}
                  onToggleStar={() => toggleStar(item)}
                  onArchive={() => archiveMessage(item.id)}
                  onDelete={() => deleteMessage(item.id)}
                />
              )
            }
          />
        </div>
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
          isMobile={isMobile}
        />
      )}
      {messageError ? (
        <div className="flex-1 flex items-center justify-center py-16 text-center text-sm text-slate-400 dark:text-zinc-500 px-6">{messageError}</div>
      ) : (
        <MessageReader message={selectedMessage} isLoading={isLoadingMessage} darkMode={darkMode} />
      )}
    </>
  );

  // Animación de apertura/cierre (fondo con fade + panel con pop) vía AnimatePresence — mismo
  // mecanismo que ya usa mobileSidebarDrawer más abajo en este archivo: createPortal queda
  // siempre montado, y es AnimatePresence quien recién desmonta el contenido después de que la
  // transición de salida termina — antes, al pasar composeState a null, el modal desaparecía de
  // golpe sin animar el cierre.
  const composeDragControls = useDragControls();
  const composeModal = createPortal(
    <AnimatePresence>
      {composeState && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
          onClick={() => setComposeState(null)}
        >
          <motion.div
            initial={isMobile ? { opacity: 0, y: "100%" } : { opacity: 0, y: 24, scale: 0.97 }}
            animate={isMobile ? { opacity: 1, y: 0 } : { opacity: 1, y: 0, scale: 1 }}
            exit={isMobile ? { opacity: 0, y: "100%" } : { opacity: 0, y: 24, scale: 0.97 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            // En mobile, además de tocar afuera, se puede cerrar arrastrando la hoja hacia abajo
            // desde el agarre (ver más abajo) — dragListener={false} + dragControls: solo ESE
            // agarre puede iniciar el arrastre, nunca un touch cualquiera sobre el resto de la
            // hoja (si no, cualquier scroll interno del formulario se interpretaría como un intento
            // de cerrar). dragElastic en 0 para arriba (no se puede "abrir de más") y en 1 para
            // abajo (sigue el dedo 1 a 1, sin resistencia, como cualquier hoja inferior real).
            drag={isMobile ? "y" : false}
            dragListener={false}
            dragControls={composeDragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 1 }}
            onDragEnd={(_e, info) => {
              if (info.offset.y > 120 || info.velocity.y > 500) setComposeState(null);
            }}
            className={`w-full sm:max-w-xl max-h-[92vh] sm:max-h-[85vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border force-solid-bg ${
              darkMode ? "bg-zinc-900 border-zinc-800" : "bg-white border-slate-200"
            }`}
          >
          {isMobile && (
            <div
              onPointerDown={(e) => composeDragControls.start(e)}
              className="flex justify-center pt-2.5 pb-1 cursor-grab active:cursor-grabbing shrink-0 touch-none"
            >
              <div className={`w-10 h-1.5 rounded-full ${darkMode ? "bg-zinc-700" : "bg-slate-300"}`} />
            </div>
          )}
          <div className={`flex items-center justify-between px-4 sm:px-6 py-4 border-b shrink-0 ${darkMode ? "border-zinc-800" : "border-slate-100"}`}>
            <h3 className="font-extrabold text-sm">
              {composeState.mode === "new" ? "Mensaje nuevo" : composeState.mode === "forward" ? "Reenviar" : "Responder"}
            </h3>
            {/* En mobile se abre como bottom sheet: se cierra tocando afuera o con "Cancelar" más
                abajo, sin una X (mismo criterio ya aplicado a las otras hojas inferiores de la app). */}
            {!isMobile && (
              <button
                type="button"
                onClick={() => setComposeState(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-zinc-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <RecipientInput
                  value={composeState.to}
                  onChange={(to) => setComposeState({ ...composeState, to })}
                  placeholder="Para"
                  contacts={knownContacts}
                  darkMode={darkMode}
                  accessToken={accessToken}
                  selfEmail={userEmail}
                />
              </div>
              {!showCcBcc && (
                <button
                  type="button"
                  onClick={() => setShowCcBcc(true)}
                  className="shrink-0 px-2 text-[11px] font-bold text-primary cursor-pointer whitespace-nowrap"
                >
                  + Cc/Cco
                </button>
              )}
            </div>
            {showCcBcc && (
              <>
                <RecipientInput
                  value={composeState.cc}
                  onChange={(cc) => setComposeState({ ...composeState, cc })}
                  placeholder="Cc"
                  contacts={knownContacts}
                  darkMode={darkMode}
                  accessToken={accessToken}
                  selfEmail={userEmail}
                />
                <RecipientInput
                  value={composeState.bcc}
                  onChange={(bcc) => setComposeState({ ...composeState, bcc })}
                  placeholder="Cco"
                  contacts={knownContacts}
                  darkMode={darkMode}
                  accessToken={accessToken}
                  selfEmail={userEmail}
                />
              </>
            )}
            <input
              value={composeState.subject}
              onChange={(e) => setComposeState({ ...composeState, subject: e.target.value })}
              placeholder="Asunto"
              className={INPUT_CLS(darkMode)}
            />
            <RichTextEditor
              value={composeState.body}
              onChange={(body) => setComposeState({ ...composeState, body })}
              placeholder="Escribí tu mensaje..."
              attachments={composeState.attachments}
              onAttachmentsChange={(attachments) => setComposeState((prev) => (prev ? { ...prev, attachments } : prev))}
              extraToolbarActions={
                attachCategories.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAttachCategoryId(attachCategories[0]?.id ?? null);
                      setAttachCalendarMonth(new Date());
                      setAttachSelectedDate(null);
                      setAttachAppPickerOpen(true);
                    }}
                    className="p-2 rounded-lg transition-colors text-slate-700 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-800"
                    title="Adjuntar de la app"
                  >
                    <FileText className="w-4 h-4" />
                  </button>
                ) : undefined
              }
            />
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
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );

  // Picker de "Adjuntar de la app": mismo layout y estilo exactos que Calendario Unificado +
  // Agenda Central Integrada de Inicio (HomeView.tsx) — calendario a la izquierda, agenda del día
  // elegido a la derecha — con un único título para el conjunto ("Selector de Fechas e Información
  // a Compartir" en vez de los dos títulos originales) y las categorías de siempre como filtro.
  const attachDragControls = useDragControls();
  const attachAppPickerModal = createPortal(
    <AnimatePresence>
      {attachAppPickerOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[96] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
          onClick={() => setAttachAppPickerOpen(false)}
        >
          <motion.div
            initial={isMobile ? { opacity: 0, y: "100%" } : { opacity: 0, y: 16, scale: 0.97 }}
            animate={isMobile ? { opacity: 1, y: 0 } : { opacity: 1, y: 0, scale: 1 }}
            exit={isMobile ? { opacity: 0, y: "100%" } : { opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            // Mismo agarre-para-arrastrar que composeModal: solo el grip de abajo puede iniciar
            // el gesto (dragListener={false}), así que el calendario y la lista de la derecha
            // siguen scrolleando/tocándose normal.
            drag={isMobile ? "y" : false}
            dragListener={false}
            dragControls={attachDragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 1 }}
            onDragEnd={(_e, info) => {
              if (info.offset.y > 120 || info.velocity.y > 500) setAttachAppPickerOpen(false);
            }}
            className={`w-full sm:max-w-5xl max-h-[90vh] sm:max-h-[85vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border force-solid-bg ${
              darkMode ? "bg-zinc-900 border-zinc-800" : "bg-white border-slate-200"
            }`}
          >
          {isMobile && (
            <div
              onPointerDown={(e) => attachDragControls.start(e)}
              className="flex justify-center pt-2.5 pb-1 cursor-grab active:cursor-grabbing shrink-0 touch-none"
            >
              <div className={`w-10 h-1.5 rounded-full ${darkMode ? "bg-zinc-700" : "bg-slate-300"}`} />
            </div>
          )}
          <div className={`flex items-center justify-between px-5 py-4 border-b shrink-0 ${darkMode ? "border-zinc-800" : "border-slate-100"}`}>
            <h3 className="font-extrabold text-sm flex items-center gap-2">
              <Calendar className="w-4 h-4 text-primary" /> Selector de Fechas e Información a Compartir
            </h3>
            {/* En mobile se abre como bottom sheet: se cierra tocando afuera, sin una X (mismo
                criterio ya aplicado a las otras hojas inferiores de la app). */}
            {!isMobile && (
              <button
                type="button"
                onClick={() => setAttachAppPickerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-zinc-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* IZQUIERDA: calendario — copiado de Calendario Unificado */}
              <div className="lg:col-span-5">
                <div className="flex items-center justify-between mb-4">
                  <button
                    type="button"
                    onClick={() => setAttachCalendarMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
                    className="p-1.5 rounded-xl bg-zinc-500/10 hover:bg-zinc-500/20 text-primary cursor-pointer transition-colors"
                    title="Mes Anterior"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-center font-extrabold text-xs text-slate-800 dark:text-zinc-200 uppercase tracking-widest">
                    {MESES[attachCalendarMonth.getMonth()]} {attachCalendarMonth.getFullYear()}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAttachCalendarMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
                    className="p-1.5 rounded-xl bg-zinc-500/10 hover:bg-zinc-500/20 text-primary cursor-pointer transition-colors"
                    title="Mes Siguiente"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className={`p-4 rounded-3xl ${darkMode ? "bg-zinc-950 shadow-sm" : "bg-white shadow-sm border border-slate-100"}`}>
                  <div className="grid grid-cols-7 gap-1 text-center font-bold text-[10px] text-zinc-400 dark:text-zinc-500 uppercase tracking-widest mb-2">
                    {DIAS_SEMANA_CORTO.map((wd) => (
                      <div key={wd} className="py-1">{wd}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {getDaysInMonthGrid(attachCalendarMonth).map((day, idx) => {
                      if (day === null) return <div key={`empty-${idx}`} className="p-1" />;
                      const dateStr = `${attachCalendarMonth.getFullYear()}-${String(attachCalendarMonth.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                      const isSelected = effectiveAttachDate === dateStr;
                      const isToday = getLocalDateString() === dateStr;
                      const hasItems = attachDayHasItems(dateStr);
                      return (
                        <button
                          key={`day-${day}`}
                          type="button"
                          onClick={() => setAttachSelectedDate(isSelected ? null : dateStr)}
                          className={`p-1.5 rounded-full flex flex-col items-center justify-center relative cursor-pointer transition-all h-9 w-full font-bold text-xs ${
                            isSelected
                              ? "border-2 border-primary text-primary dark:text-primary bg-primary/10 scale-105 shadow-sm"
                              : isToday
                                ? "bg-primary text-white dark:text-blue-950 shadow-md font-bold"
                                : "hover:bg-primary/10 text-slate-700 dark:text-zinc-300"
                          }`}
                        >
                          <span>{day}</span>
                          {hasItems && (
                            <span
                              className={`absolute bottom-1 w-1 h-1 rounded-full ${isSelected ? "bg-primary" : "bg-primary animate-pulse"}`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-zinc-800/10 dark:border-zinc-800/40">
                  <div className="flex items-center gap-x-2.5 gap-y-1 text-[10px] text-zinc-500 font-bold uppercase tracking-wider overflow-x-auto no-scrollbar">
                    {attachCategories.map((c) => (
                      <span key={c.id} className="flex items-center gap-1 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                        <span>{c.label}</span>
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setAttachCalendarMonth(new Date());
                        setAttachSelectedDate(getLocalDateString());
                      }}
                      className="ml-auto pl-2 shrink-0 text-primary hover:underline cursor-pointer font-bold lowercase normal-case"
                    >
                      Ir a Hoy
                    </button>
                  </div>
                </div>
              </div>

              {/* DERECHA: agenda del día elegido — copiado de Agenda Central Integrada */}
              <div className="lg:col-span-7 flex flex-col gap-3 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-2.5 px-4 bg-slate-50 dark:bg-black/40 border border-slate-150 dark:border-zinc-800/50 rounded-2xl">
                  <div>
                    <p className="text-[9px] text-zinc-400 font-bold uppercase tracking-widest">Día Seleccionado</p>
                    <p className="text-xs md:text-sm font-extrabold text-black dark:text-zinc-200 mt-0.5" style={{ color: darkMode ? undefined : "#222222" }}>
                      {formatDateFriendlyEs(effectiveAttachDate)}
                    </p>
                  </div>
                  {attachSelectedDate && (
                    <button
                      type="button"
                      onClick={() => setAttachSelectedDate(null)}
                      className="px-2 py-1 text-[10px] text-primary font-bold hover:underline cursor-pointer self-start sm:self-auto shrink-0"
                    >
                      Hoy
                    </button>
                  )}
                </div>

                {attachCategories.length > 1 && (
                  <div className="flex items-center gap-2">
                    <PillFilterBar
                      options={attachCategories.map((c) => ({ id: c.id, label: c.label }))}
                      activeValue={isAttachAllMode ? "" : activeAttachCategory?.id || attachCategories[0]?.id || ""}
                      onChange={(id) => setAttachCategoryId(id)}
                      layoutIdPrefix="attachCategoryFilter"
                      className="flex-1 min-w-0"
                    />
                    {/* Filtro extra, deliberadamente con otra forma (contorno, no la píldora
                        deslizante de arriba) para que se note que es un control aparte: no es
                        "una categoría más", es "todas juntas". */}
                    <button
                      type="button"
                      onClick={() => setAttachCategoryId(ATTACH_ALL_ID)}
                      className={`shrink-0 px-3 py-1.5 rounded-xl text-[10px] font-extrabold uppercase tracking-wide border transition-colors cursor-pointer ${
                        isAttachAllMode
                          ? "border-primary bg-primary text-white dark:text-blue-950"
                          : "border-slate-300 dark:border-zinc-700 text-slate-500 dark:text-zinc-400 hover:border-primary/60 hover:text-primary"
                      }`}
                    >
                      Todo
                    </button>
                  </div>
                )}

                {itemsForSelectedDate.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-14 text-center">
                    <p className="text-slate-400 dark:text-zinc-500 text-xs font-semibold max-w-sm italic">
                      {attachCategories.length > 0 ? "Nada para compartir acá este día." : "Todavía no hay nada guardado en ninguna sección."}
                    </p>
                  </div>
                ) : (
                  // Hasta 3 ítems a la vista, scroll propio sin barra visible y con el mismo
                  // degradé de aparición/desaparición que ya usan las listas de Académico/Salud/
                  // Comidas (AnimatedList con showGradients, acá en vez del contenedor manual).
                  <AnimatedList
                    items={itemsForSelectedDate}
                    showGradients={true}
                    enableArrowNavigation={true}
                    displayScrollbar={false}
                    onItemSelect={(item) => insertAttachableItem(item)}
                    className="max-h-[240px]"
                    style={{ "--gradient-color": darkMode ? "#18181b" : "#ffffff" } as React.CSSProperties}
                    renderItem={(item) => (
                      <div className="w-full p-3.5 rounded-2xl border transition-all flex items-start gap-3 cursor-pointer text-left border-zinc-200 dark:border-zinc-800 bg-white dark:bg-black/85 hover:bg-zinc-50 dark:hover:bg-zinc-900">
                        <div className="p-2 bg-primary/10 text-primary rounded-xl shrink-0">
                          <item._icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-extrabold text-xs truncate">{item.title}</p>
                            {item.status && (
                              <span
                                className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  item.status.tone === "success"
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                    : "bg-red-500/10 text-red-600 dark:text-red-400"
                                }`}
                              >
                                {item.status.label}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 dark:text-zinc-500 mt-1 truncate">{item.subtitle}</p>
                        </div>
                      </div>
                    )}
                  />
                )}
              </div>
            </div>
          </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );

  // Arrastre horizontal para cerrar (mismo patrón que composeDragControls/attachDragControls,
  // pero en "x" en vez de "y" porque este panel se abre desde la izquierda, no desde abajo): solo
  // el agarre de la derecha puede iniciar el gesto (dragListener={false}), así los taps sobre las
  // carpetas/etiquetas siguen funcionando normal en el resto del panel.
  const sidebarDragControls = useDragControls();

  // Pedido explícito: a diferencia del drawer de carpetas de NotesView.tsx (que sí se deja
  // traslúcido), este queda sólido (force-solid-bg) y el fondo detrás se desenfoca (backdrop-blur)
  // en vez de solo oscurecerse — para que se note que es un panel aparte, no un overlay liviano.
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
              className="fixed inset-0 z-[150] bg-black/50"
              onClick={() => setSidebarDrawerOpen(false)}
            />
            <motion.div
              key="gmail-sidebar-drawer"
              initial={{ x: "-110%" }}
              animate={{ x: 0 }}
              exit={{ x: "-110%" }}
              transition={{ type: "spring", stiffness: 380, damping: 32, mass: 0.8 }}
              // Sin botón de cerrar: se cierra arrastrando desde el agarre de la derecha (ver
              // más abajo) — mismo principio que los paneles con grip de Notas Rápidas, adaptado
              // a que este panel se abre/cierra en horizontal, no en vertical. dragListener={false}
              // + un agarre dedicado para que arrastrar NO rompa los taps sobre carpetas/etiquetas.
              drag="x"
              dragListener={false}
              dragControls={sidebarDragControls}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={{ left: 1, right: 0 }}
              onDragEnd={(_e, info) => {
                if (info.offset.x < -100 || info.velocity.x < -500) setSidebarDrawerOpen(false);
              }}
              // Mismo tamaño y posición EXACTOS que el bloque de mensajes de atrás: top/height se
              // toman de cardMetrics (medido más arriba sobre ese bloque), no de clases estáticas
              // — así el drawer nunca se solapa con el menú inferior en ningún dispositivo, sea
              // alto o bajo, y queda pixel-idéntico al card en vez de una aproximación. Mientras
              // cardMetrics todavía no se midió (instante inicial), cae a un valor estático
              // equivalente al de antes como red de contención.
              className={`fixed left-3 right-3 z-[151] rounded-[2rem] border p-2.5 shadow-2xl force-solid-bg ${
                darkMode ? "bg-zinc-900 border-zinc-800" : "bg-white border-slate-200"
              }`}
              style={cardMetrics ? { top: cardMetrics.top, height: cardMetrics.height } : { top: 4, bottom: 24 }}
            >
              <div
                onPointerDown={(e) => sidebarDragControls.start(e)}
                className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center w-5 h-16 cursor-grab active:cursor-grabbing touch-none z-10"
                title="Deslizar para cerrar"
              >
                <div className={`w-1.5 h-10 rounded-full ${darkMode ? "bg-zinc-700" : "bg-slate-300"}`} />
              </div>
              {/* El scroll interno queda en ESTE wrapper (no en el motion.div arrastrable de
                  arriba): así el agarre de la derecha, posicionado absolute, se queda fijo en su
                  lugar en vez de desplazarse con el contenido al scrollear. */}
              <div className="h-full overflow-y-auto pr-4">{renderSidebarContent()}</div>
            </motion.div>
          </>
        )}
      </AnimatePresence>,
      document.body
    );

  if (isMobile) {
    // Alto medido (no propagado por flex): el card recibe un alto explícito en px, calculado en
    // cardMetrics más arriba, que llega siempre hasta justo encima del menú inferior sin importar
    // el tamaño real del dispositivo. Se aplica siempre (lista Y lector), así el bloque nunca
    // cambia de tamaño al abrir un mail, y el drawer lateral (mismo cardMetrics) queda idéntico.
    return (
      <div className="animate-fade-in px-3 pt-1 pb-1">
        <div
          ref={mobileCardRef}
          className={`${OUTER_GLASS(darkMode)} flex flex-col`}
          style={cardMetrics ? { height: cardMetrics.height } : undefined}
        >
          {header}
          {selectedId ? (
            <div className={`${PANEL(darkMode)} flex-1 min-h-0 overflow-y-auto p-4`}>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  setSelectedMessage(null);
                }}
                className="flex items-center gap-1.5 text-xs font-bold text-primary cursor-pointer mb-2.5"
              >
                <ChevronLeft className="w-4 h-4" />
                Volver
              </button>
              {reader}
            </div>
          ) : (
            <div ref={mobileListPanelRef} className={`${PANEL(darkMode)} flex-1 min-h-0 overflow-hidden`}>{list}</div>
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
