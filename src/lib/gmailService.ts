import type { GmailLabel, GmailMessageFull, GmailMessageSummary } from "../types";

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

// Inversa de decodeBase64Url: UTF-8 -> base64 estándar, para armar el MIME crudo de un mensaje
// saliente (subject codificado RFC 2047, cuerpo en base64 estándar) antes del base64url final que
// exige el campo "raw" de la API.
function utf8ToBase64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function encodeBase64Url(input: string): string {
  return utf8ToBase64(input).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// RFC 2047: un subject con tildes/emoji no puede ir crudo en un header de email — se envuelve en
// un "encoded-word" =?UTF-8?B?...?=. Si ya es ASCII puro (el caso común) se deja tal cual, más
// legible en cualquier cliente que no entienda encoded-words.
function encodeSubjectHeader(subject: string): string {
  // eslint-disable-next-line no-control-regex
  if (/^[\x00-\x7F]*$/.test(subject)) return subject;
  return `=?UTF-8?B?${utf8ToBase64(subject)}?=`;
}

// Un "To"/"Cc"/"Bcc" con un salto de línea pegado por error rompería el mensaje entero (headers de
// email separados por \r\n) — se sanea antes de usarlo, nunca se confía en texto tipeado a mano.
function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

// RFC 2045 exige líneas de a lo sumo 76 caracteres en un cuerpo base64 — varios parsers de email
// (no Gmail, que es tolerante) rechazan o cortan una sola línea gigante.
function wrapBase64Body(b64: string): string {
  return b64.replace(/.{1,76}/g, (line) => `${line}\r\n`).trimEnd();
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

async function gmailFetch(accessToken: string, path: string, failureMessage: string, init?: RequestInit): Promise<any> {
  const res = await fetch(`${GMAIL_API_BASE}${path}`, { ...init, headers: { ...authHeaders(accessToken), ...(init?.headers || {}) } });
  if (!res.ok) throw new GmailApiError(res.status, failureMessage);
  if (res.status === 204) return null;
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

function toSummary(msg: any): GmailMessageSummary {
  const headers: GmailHeader[] | undefined = msg.payload?.headers;
  const { name, email } = parseFromHeader(findHeader(headers, "From"));
  const labelIds: string[] = msg.labelIds || [];
  return {
    id: msg.id,
    threadId: msg.threadId,
    from: name,
    fromEmail: email,
    subject: findHeader(headers, "Subject") || "(sin asunto)",
    date: findHeader(headers, "Date"),
    snippet: msg.snippet || "",
    isUnread: labelIds.includes("UNREAD"),
    isStarred: labelIds.includes("STARRED"),
    labelIds,
  };
}

export async function fetchGmailLabels(accessToken: string): Promise<GmailLabel[]> {
  const data = await gmailFetch(accessToken, "/labels", "No se pudieron cargar las etiquetas de Gmail.");
  const labels: { id: string; name: string; type: string }[] = data?.labels || [];
  return labels.map((l) => ({ id: l.id, name: l.name, type: l.type === "system" ? "system" : "user" }));
}

export async function fetchGmailMessages(
  accessToken: string,
  options: { labelIds?: string[]; query?: string; pageToken?: string; maxResults?: number } = {}
): Promise<{ messages: GmailMessageSummary[]; nextPageToken?: string }> {
  const { labelIds, query, pageToken, maxResults = 25 } = options;
  const listParams = new URLSearchParams({ maxResults: String(maxResults) });
  (labelIds || []).forEach((id) => listParams.append("labelIds", id));
  if (query) listParams.set("q", query);
  if (pageToken) listParams.set("pageToken", pageToken);

  const listData = await gmailFetch(accessToken, `/messages?${listParams}`, "No se pudieron listar los mensajes de Gmail.");
  const refs: { id: string }[] = listData.messages || [];
  if (refs.length === 0) return { messages: [], nextPageToken: listData.nextPageToken };

  // Un fetch por mensaje, en paralelo: la API de Gmail no tiene forma de traer metadata de varios
  // mensajes en un solo pedido liviano (messages.list solo da id+threadId). Para una página chica
  // (25 por defecto) el paralelismo del browser lo resuelve en la práctica como un solo
  // round-trip, sin la fragilidad de armar a mano el protocolo de batch multipart de Gmail.
  const metaParams = "format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date";
  const messages = await Promise.all(
    refs.map(async (ref) => toSummary(await gmailFetch(accessToken, `/messages/${ref.id}?${metaParams}`, "No se pudo leer un mensaje de Gmail.")))
  );

  return { messages, nextPageToken: listData.nextPageToken };
}

export async function fetchGmailMessageFull(accessToken: string, messageId: string): Promise<GmailMessageFull> {
  const msg = await gmailFetch(accessToken, `/messages/${messageId}?format=full`, "No se pudo abrir el mensaje de Gmail.");
  const headers: GmailHeader[] | undefined = msg.payload?.headers;
  const { html, text } = extractBody(msg.payload);
  return {
    ...toSummary(msg),
    to: findHeader(headers, "To"),
    cc: findHeader(headers, "Cc") || undefined,
    messageIdHeader: findHeader(headers, "Message-ID") || undefined,
    bodyHtml: html,
    bodyText: text,
  };
}

export interface GmailContact {
  name: string;
  email: string;
}

// Autocompletar destinatarios (GmailView.tsx): busca mensajes que mencionen el fragmento tipeado
// (Gmail decide en qué campo calzó — remitente, destinatario, asunto, cuerpo) y junta tanto el
// remitente COMO el/los destinatario(s) de cada resultado como candidatos. Mirar solo el
// remitente (como hacía una versión anterior de esto) se perdía justo el caso más común al
// buscar a alguien con quien ya se habló: si el mensaje encontrado es uno que el usuario le
// ESCRIBIÓ a esa persona, el remitente de ese mensaje es el usuario mismo, no ella.
export async function searchGmailContacts(
  accessToken: string,
  query: string,
  selfEmail: string | undefined,
  maxResults = 8
): Promise<GmailContact[]> {
  const listParams = new URLSearchParams({ q: query, maxResults: String(maxResults) });
  const listData = await gmailFetch(accessToken, `/messages?${listParams}`, "No se pudo buscar contactos.");
  const refs: { id: string }[] = listData.messages || [];
  if (refs.length === 0) return [];

  const metaParams = "format=metadata&metadataHeaders=From&metadataHeaders=To";
  const perMessage = await Promise.all(
    refs.map(async (ref) => {
      const msg = await gmailFetch(accessToken, `/messages/${ref.id}?${metaParams}`, "No se pudo leer un mensaje de Gmail.");
      const headers: GmailHeader[] | undefined = msg.payload?.headers;
      const from = parseFromHeader(findHeader(headers, "From"));
      const toRaw = findHeader(headers, "To");
      // División simple por coma: alcanza para esto (encontrar candidatos, no para armar
      // destinatarios reales de un envío), sin la complejidad de respetar comas dentro de un
      // nombre entre comillas que sí hace falta en GmailView.tsx para "Responder a todos".
      const toEntries = toRaw ? toRaw.split(",").map((s) => parseFromHeader(s.trim())) : [];
      return [from, ...toEntries];
    })
  );

  const selfLower = selfEmail?.toLowerCase();
  const map = new Map<string, GmailContact>();
  for (const entry of perMessage.flat()) {
    const emailLower = entry.email.toLowerCase();
    if (!entry.email || emailLower === selfLower) continue;
    map.set(emailLower, { name: entry.name, email: entry.email });
  }
  return Array.from(map.values());
}

// Cambia labels de un mensaje — mismo endpoint para marcar leído/no leído (UNREAD), destacar
// (STARRED) y archivar (sacarle INBOX): son todas la misma operación modify con distintos ids.
export async function modifyGmailMessage(
  accessToken: string,
  messageId: string,
  changes: { addLabelIds?: string[]; removeLabelIds?: string[] }
): Promise<void> {
  await gmailFetch(accessToken, `/messages/${messageId}/modify`, "No se pudo actualizar el mensaje.", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
}

export async function trashGmailMessage(accessToken: string, messageId: string): Promise<void> {
  await gmailFetch(accessToken, `/messages/${messageId}/trash`, "No se pudo eliminar el mensaje.", { method: "POST" });
}

export interface GmailAttachmentInput {
  filename: string;
  mimeType: string;
  /** Base64 ESTÁNDAR (no base64url), sin el prefijo "data:...;base64," de FileReader. */
  data: string;
}

export interface GmailComposeInput {
  to: string;
  cc?: string;
  bcc?: string;
  subject: string;
  bodyHtml: string;
  threadId?: string;
  // Header "Message-ID" (GmailMessageFull.messageIdHeader) del mensaje que se está respondiendo —
  // sin esto el hilo igual se arma bien en Gmail (vía threadId), pero no en otros clientes de mail
  // que abran el mismo hilo, que dependen de In-Reply-To/References para agruparlo.
  inReplyTo?: string;
  references?: string;
  attachments?: GmailAttachmentInput[];
}

// Un filename puede traer comillas que rompen el name="..."/filename="..." del header, o (muy
// improbable, pero gratis de prevenir) un salto de línea — se sanea antes de interpolarlo.
function sanitizeFilename(name: string): string {
  return sanitizeHeaderValue(name).replace(/"/g, "");
}

function buildMimePart(headers: string[], base64Body: string): string {
  return [...headers, "", wrapBase64Body(base64Body)].join("\r\n");
}

// Arma el mensaje RFC 2822 crudo a mano (sin libs: no hay ninguna de MIME en este proyecto). Sin
// adjuntos es un solo part text/html (el compose de GmailView usa RichTextEditor, que ya produce
// HTML); con adjuntos pasa a multipart/mixed, con el html como primer part y cada archivo como un
// part attachment aparte.
function buildRawMessage(input: GmailComposeInput): string {
  const headerLines = [`To: ${sanitizeHeaderValue(input.to)}`];
  if (input.cc) headerLines.push(`Cc: ${sanitizeHeaderValue(input.cc)}`);
  if (input.bcc) headerLines.push(`Bcc: ${sanitizeHeaderValue(input.bcc)}`);
  headerLines.push(`Subject: ${encodeSubjectHeader(sanitizeHeaderValue(input.subject))}`);
  if (input.inReplyTo) headerLines.push(`In-Reply-To: ${sanitizeHeaderValue(input.inReplyTo)}`);
  if (input.references) headerLines.push(`References: ${sanitizeHeaderValue(input.references)}`);
  headerLines.push("MIME-Version: 1.0");

  const attachments = input.attachments || [];
  if (attachments.length === 0) {
    headerLines.push('Content-Type: text/html; charset="UTF-8"');
    headerLines.push("Content-Transfer-Encoding: base64");
    return `${headerLines.join("\r\n")}\r\n\r\n${wrapBase64Body(utf8ToBase64(input.bodyHtml))}`;
  }

  const boundary = `fsrws_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
  headerLines.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);

  const parts = [
    buildMimePart(['Content-Type: text/html; charset="UTF-8"', "Content-Transfer-Encoding: base64"], utf8ToBase64(input.bodyHtml)),
    ...attachments.map((att) => {
      const filename = sanitizeFilename(att.filename) || "adjunto";
      return buildMimePart(
        [
          `Content-Type: ${att.mimeType || "application/octet-stream"}; name="${filename}"`,
          `Content-Disposition: attachment; filename="${filename}"`,
          "Content-Transfer-Encoding: base64",
        ],
        att.data
      );
    }),
  ];

  const body = parts.map((p) => `--${boundary}\r\n${p}`).join("\r\n") + `\r\n--${boundary}--`;
  return `${headerLines.join("\r\n")}\r\n\r\n${body}`;
}

export async function sendGmailMessage(accessToken: string, input: GmailComposeInput): Promise<void> {
  const raw = buildRawMessage(input);
  await gmailFetch(accessToken, "/messages/send", "No se pudo enviar el mensaje.", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ raw: encodeBase64Url(raw), threadId: input.threadId }),
  });
}
