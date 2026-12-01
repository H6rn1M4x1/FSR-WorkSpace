import type { GmailMessageFull, GmailMessageSummary } from "../types";

const GMAIL_API_BASE = "https://gmail.googleapis.com/gmail/v1/users/me";

// Quien llama (GmailView.tsx) necesita saber si una falla fue un 401 puntual (ahí dispara
// triggerSilentReauth, igual que DriveFolderVisualizer.tsx) o cualquier otro error — un Error
// plano no alcanza para esa distinción.
export class GmailApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function authHeaders(accessToken: string): HeadersInit {
  return { Authorization: `Bearer ${accessToken}` };
}

type GmailHeader = { name: string; value: string };

function findHeader(headers: GmailHeader[] | undefined, name: string): string {
  return headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || "";
}

// El header "From" de Gmail siempre viene en formato crudo RFC 2822 ("Nombre" <email@x.com>, o
// directo email@x.com sin nombre) — nunca separado en campos, hay que partirlo a mano.
function parseFromHeader(raw: string): { name: string; email: string } {
  const match = raw.match(/^(.*)<(.+)>\s*$/);
  if (match) {
    const name = match[1].trim().replace(/^"|"$/g, "");
    const email = match[2].trim();
    return { name: name || email, email };
  }
  return { name: raw, email: raw };
}

// atob() decodifica a latin1 — cualquier tilde/emoji del cuerpo original (UTF-8) sale roto sin
// este paso extra de reinterpretar esos bytes como UTF-8 real.
function decodeBase64Url(data: string): string {
  const base64 = data.replace(/-/g, "+").replace(/_/g, "/");
  try {
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder("utf-8").decode(bytes);
  } catch {
    return "";
  }
}

interface GmailApiPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailApiPart[];
}

// Las partes MIME pueden venir anidadas (ej. multipart/alternative con texto+html adentro de un
// multipart/mixed que además tiene un adjunto) — se recorre recursivamente buscando la primera
// ocurrencia de cada tipo. Se prioriza html (preserva el formato que armó el remitente) con
// texto plano como respaldo si el mensaje no tiene versión html.
function extractBody(part: GmailApiPart | undefined): { html?: string; text?: string } {
  if (!part) return {};
  if (part.mimeType === "text/html" && part.body?.data) {
    return { html: decodeBase64Url(part.body.data) };
  }
  if (part.mimeType === "text/plain" && part.body?.data) {
    return { text: decodeBase64Url(part.body.data) };
  }
  if (part.parts) {
    let html: string | undefined;
    let text: string | undefined;
    for (const sub of part.parts) {
      const found = extractBody(sub);
      html = html ?? found.html;
      text = text ?? found.text;
    }
    return { html, text };
  }
  return {};
}

async function gmailFetch(accessToken: string, path: string, failureMessage: string): Promise<any> {
  const res = await fetch(`${GMAIL_API_BASE}${path}`, { headers: authHeaders(accessToken) });
  if (!res.ok) throw new GmailApiError(res.status, failureMessage);
  return res.json();
}

export async function fetchGmailMessages(
  accessToken: string,
  options: { labelId?: string; pageToken?: string; maxResults?: number } = {}
): Promise<{ messages: GmailMessageSummary[]; nextPageToken?: string }> {
  const { labelId = "INBOX", pageToken, maxResults = 20 } = options;
  const listParams = new URLSearchParams({ maxResults: String(maxResults), labelIds: labelId });
  if (pageToken) listParams.set("pageToken", pageToken);

  const listData = await gmailFetch(accessToken, `/messages?${listParams}`, "No se pudieron listar los mensajes de Gmail.");
  const refs: { id: string }[] = listData.messages || [];
  if (refs.length === 0) return { messages: [], nextPageToken: listData.nextPageToken };

  // Un fetch por mensaje, en paralelo: la API de Gmail no tiene forma de traer metadata de varios
  // mensajes en un solo pedido liviano (messages.list solo da id+threadId). Para una página chica
  // (20 por defecto) el paralelismo del browser lo resuelve en la práctica como un solo
  // round-trip, sin la fragilidad de armar a mano el protocolo de batch multipart de Gmail.
  const metaParams = "format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date";
  const messages = await Promise.all(
    refs.map(async (ref) => {
      const msg = await gmailFetch(accessToken, `/messages/${ref.id}?${metaParams}`, "No se pudo leer un mensaje de Gmail.");
      const headers: GmailHeader[] | undefined = msg.payload?.headers;
      const { name, email } = parseFromHeader(findHeader(headers, "From"));
      const summary: GmailMessageSummary = {
        id: msg.id,
        threadId: msg.threadId,
        from: name,
        fromEmail: email,
        subject: findHeader(headers, "Subject") || "(sin asunto)",
        date: findHeader(headers, "Date"),
        snippet: msg.snippet || "",
        isUnread: (msg.labelIds || []).includes("UNREAD"),
      };
      return summary;
    })
  );

  return { messages, nextPageToken: listData.nextPageToken };
}

export async function fetchGmailMessageFull(accessToken: string, messageId: string): Promise<GmailMessageFull> {
  const msg = await gmailFetch(accessToken, `/messages/${messageId}?format=full`, "No se pudo abrir el mensaje de Gmail.");
  const headers: GmailHeader[] | undefined = msg.payload?.headers;
  const { name, email } = parseFromHeader(findHeader(headers, "From"));
  const { html, text } = extractBody(msg.payload);
  return {
    id: msg.id,
    threadId: msg.threadId,
    from: name,
    fromEmail: email,
    to: findHeader(headers, "To"),
    subject: findHeader(headers, "Subject") || "(sin asunto)",
    date: findHeader(headers, "Date"),
    snippet: msg.snippet || "",
    isUnread: (msg.labelIds || []).includes("UNREAD"),
    bodyHtml: html,
    bodyText: text,
  };
}
