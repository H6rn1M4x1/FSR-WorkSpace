import React, { useCallback, useEffect, useRef, useState } from "react";
import { Mail, Inbox, Star, Send as SendIcon, RefreshCw, ChevronLeft, Loader2 } from "lucide-react";
import { getAccessToken, initAuth, triggerSilentReauth } from "../lib/supabase";
import { fetchGmailMessages, fetchGmailMessageFull, GmailApiError } from "../lib/gmailService";
import type { GmailMessageFull, GmailMessageSummary } from "../types";
import { useIsMobile } from "../hooks/useIsMobile";

interface GmailViewProps {
  darkMode: boolean;
}

// Mismos helpers de estilo que EventsView.tsx (otro sub-tab de "Notas") para que esta sección se
// sienta parte del mismo conjunto en vez de un agregado con su propio criterio visual.
const SECTION_CARD = (darkMode: boolean) =>
  `rounded-3xl border flex flex-col shadow-xs ${
    darkMode ? "bg-zinc-900 border-zinc-800 text-white shadow-lg" : "bg-white border-zinc-200 text-zinc-800 shadow-sm"
  }`;
const PICK_BTN = (active: boolean) =>
  `flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-bold text-left cursor-pointer transition-all shrink-0 ${
    active
      ? "bg-primary/10 border-primary text-primary"
      : "bg-slate-50 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300"
  }`;

const LABELS: { id: string; label: string; icon: typeof Inbox }[] = [
  { id: "INBOX", label: "Recibidos", icon: Inbox },
  { id: "STARRED", label: "Destacados", icon: Star },
  { id: "SENT", label: "Enviados", icon: SendIcon },
];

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

function MessageListItem({
  message,
  isSelected,
  onClick,
  darkMode,
}: {
  message: GmailMessageSummary;
  isSelected: boolean;
  onClick: () => void;
  darkMode: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left p-3 rounded-2xl border transition-all cursor-pointer ${
        isSelected
          ? "bg-primary/10 border-primary"
          : darkMode
            ? "bg-zinc-950 border-zinc-800/80 hover:bg-zinc-800/60"
            : "bg-slate-50 border-slate-100 hover:bg-slate-100"
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className={`flex items-center gap-1.5 min-w-0 text-xs truncate ${message.isUnread ? "font-extrabold" : "font-semibold text-zinc-600 dark:text-zinc-300"}`}>
          {message.isUnread && <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />}
          <span className="truncate">{message.from}</span>
        </span>
        <span className="text-[10px] text-slate-400 dark:text-zinc-500 shrink-0 font-semibold">
          {formatListDate(message.date)}
        </span>
      </div>
      <p className={`text-xs truncate mb-0.5 ${message.isUnread ? "font-bold" : "font-medium text-zinc-600 dark:text-zinc-300"}`}>
        {message.subject}
      </p>
      <p className="text-[11px] text-slate-400 dark:text-zinc-500 truncate">{message.snippet}</p>
    </button>
  );
}

function MessageReader({
  message,
  isLoading,
  darkMode,
}: {
  message: GmailMessageFull | null;
  isLoading: boolean;
  darkMode: boolean;
}) {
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
        <p>{formatFullDate(message.date)}</p>
      </div>
      <div className={`border-t pt-4 ${darkMode ? "border-zinc-800" : "border-slate-100"}`}>
        <GmailMessageBody html={message.bodyHtml} text={message.bodyText} darkMode={darkMode} />
      </div>
    </div>
  );
}

export default function GmailView({ darkMode }: GmailViewProps) {
  const isMobile = useIsMobile();
  const [accessToken, setAccessToken] = useState<string | null>(null);

  const [labelId, setLabelId] = useState("INBOX");
  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedMessage, setSelectedMessage] = useState<GmailMessageFull | null>(null);
  const [isLoadingMessage, setIsLoadingMessage] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);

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

  const loadMessages = useCallback(async (label: string, token: string, pageToken?: string) => {
    if (pageToken) setIsLoadingMore(true);
    else setIsLoading(true);
    setListError(null);
    try {
      const { messages: fetched, nextPageToken: newNextPageToken } = await fetchGmailMessages(token, {
        labelId: label,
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
    loadMessages(labelId, accessToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, labelId]);

  const openMessage = async (id: string) => {
    if (!accessToken) return;
    setSelectedId(id);
    setSelectedMessage(null);
    setIsLoadingMessage(true);
    setMessageError(null);
    try {
      const full = await fetchGmailMessageFull(accessToken, id);
      setSelectedMessage(full);
      // Solo un reflejo visual local (el scope es de solo lectura, no hay forma — ni se pidió—
      // de marcarlo como leído del lado de Gmail): no persiste a un reload ni a otro dispositivo.
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, isUnread: false } : m)));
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

  const header = (
    <div className="flex items-center justify-between gap-2 flex-wrap mb-4">
      <h3 className="font-extrabold text-sm flex items-center gap-2 shrink-0">
        <Mail className="w-5 h-5 text-primary" />
        <span>Gmail</span>
      </h3>
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {LABELS.map((l) => (
          <button key={l.id} type="button" onClick={() => setLabelId(l.id)} className={PICK_BTN(labelId === l.id)}>
            <l.icon className="w-3.5 h-3.5 shrink-0" />
            {l.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => accessToken && loadMessages(labelId, accessToken)}
          disabled={isLoading || !accessToken}
          className="p-1.5 rounded-lg bg-zinc-500/10 hover:bg-zinc-500/20 text-primary cursor-pointer transition-colors disabled:opacity-40 shrink-0"
          title="Actualizar"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
        </button>
      </div>
    </div>
  );

  const list = (
    <div className="flex flex-col gap-2 min-w-0">
      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-slate-400 dark:text-zinc-500">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : listError ? (
        <div
          className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs font-medium ${
            darkMode ? "bg-zinc-950 border-zinc-800 text-zinc-300" : "bg-slate-50 border-slate-200 text-zinc-600"
          }`}
        >
          <span>{listError}</span>
          <button
            type="button"
            onClick={() => accessToken && loadMessages(labelId, accessToken)}
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-primary text-white hover:bg-primary/90 transition-all cursor-pointer shrink-0"
          >
            Reintentar
          </button>
        </div>
      ) : messages.length === 0 ? (
        <div className="py-16 text-center text-sm text-slate-400 dark:text-zinc-500">No hay mensajes acá.</div>
      ) : (
        <>
          {messages.map((m) => (
            <MessageListItem key={m.id} message={m} isSelected={selectedId === m.id} onClick={() => openMessage(m.id)} darkMode={darkMode} />
          ))}
          {nextPageToken && (
            <button
              type="button"
              onClick={() => accessToken && loadMessages(labelId, accessToken, nextPageToken)}
              disabled={isLoadingMore}
              className="mt-1 py-2 rounded-xl text-xs font-bold text-primary hover:bg-primary/10 transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {isLoadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Cargar más
            </button>
          )}
        </>
      )}
    </div>
  );

  if (isMobile) {
    // En mobile, leer un mensaje reemplaza la lista entera (pantalla completa) en vez de partir
    // la pantalla en dos — mismo criterio que ya usa NotesView.tsx para sus propios paneles.
    if (selectedId) {
      return (
        <div className="space-y-4 animate-fade-in px-3 pt-1 pb-6">
          <button
            type="button"
            onClick={() => {
              setSelectedId(null);
              setSelectedMessage(null);
            }}
            className="flex items-center gap-1.5 text-xs font-bold text-primary cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Volver
          </button>
          <div className={`${SECTION_CARD(darkMode)} p-4`}>
            {messageError ? (
              <div className="py-10 text-center text-sm text-slate-400 dark:text-zinc-500">{messageError}</div>
            ) : (
              <MessageReader message={selectedMessage} isLoading={isLoadingMessage} darkMode={darkMode} />
            )}
          </div>
        </div>
      );
    }
    return (
      <div className="space-y-4 animate-fade-in px-3 pt-1 pb-6">
        {header}
        {list}
      </div>
    );
  }

  return (
    <div className="animate-fade-in px-3 sm:px-6 pt-1 sm:pt-1.5 pb-6">
      {header}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className={`${SECTION_CARD(darkMode)} p-4 lg:col-span-5 max-h-[70vh] overflow-y-auto`}>{list}</div>
        <div className={`${SECTION_CARD(darkMode)} p-5 lg:col-span-7 max-h-[70vh]`}>
          {messageError ? (
            <div className="flex-1 flex items-center justify-center py-16 text-center text-sm text-slate-400 dark:text-zinc-500 px-6">
              {messageError}
            </div>
          ) : (
            <MessageReader message={selectedMessage} isLoading={isLoadingMessage} darkMode={darkMode} />
          )}
        </div>
      </div>
    </div>
  );
}
