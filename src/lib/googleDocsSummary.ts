// "Resumen" de cada materia = un Google Doc real (no un clon hecho por nosotros), creado dentro
// de la misma carpeta de Drive de la materia la primera vez que hace falta, y de ahí en más
// editable con el editor nativo de Google (se embebe en MateriaSummaryPanel). Cada vez que se
// resalta algo en el documento de origen, el texto se inserta acá vía la API real de Google Docs
// (batchUpdate), con el mismo color de fondo que el resaltado y un link de vuelta al archivo.

function hexToRgbFloat(hex: string): { red: number; green: number; blue: number } {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const num = parseInt(full, 16) || 0;
  return {
    red: ((num >> 16) & 255) / 255,
    green: ((num >> 8) & 255) / 255,
    blue: (num & 255) / 255,
  };
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, ...(init?.headers || {}) },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Google API ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

// Crea el Google Doc del "Resumen" de una materia, adentro de su misma carpeta de Drive.
export async function createMateriaSummaryDoc(
  materiaName: string,
  folderId: string,
  accessToken: string,
): Promise<string> {
  const data = await driveFetch("https://www.googleapis.com/drive/v3/files?fields=id", accessToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: `Resumen - ${materiaName}`,
      mimeType: "application/vnd.google-apps.document",
      parents: [folderId],
    }),
  });
  return data.id as string;
}

// URL de Drive al archivo de origen de un resaltado — se usa como link del texto insertado. Para
// PDFs, el visor de Drive respeta el fragmento #page=N y salta directo a esa página.
function sourceFileUrl(fileId: string, page?: number): string {
  const base = `https://drive.google.com/file/d/${fileId}/view`;
  return page ? `${base}#page=${page}` : base;
}

// Inserta un resaltado nuevo al final del documento: un párrafo con el texto resaltado (mismo
// color de fondo que en el documento de origen) convertido en link al archivo de origen — para que
// clickearlo desde el editor de Google abra ese archivo (no el punto exacto dentro del visor de la
// app, que un Doc real no puede disparar, pero sí el archivo y, en PDFs, la página).
export async function appendHighlightToDoc(
  docId: string,
  entry: { text: string; color: string; sourceFileId: string; page?: number },
  accessToken: string,
): Promise<void> {
  const current = await driveFetch(
    `https://docs.googleapis.com/v1/documents/${docId}?fields=body(content(endIndex))`,
    accessToken,
  );
  const content = current.body?.content || [];
  const lastEndIndex = content.length ? content[content.length - 1].endIndex : 1;
  const startIndex = Math.max(1, lastEndIndex - 1);
  const text = (entry.text || "(imagen/diagrama sin texto)").trim();

  await driveFetch(`https://docs.googleapis.com/v1/documents/${docId}:batchUpdate`, accessToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: [
        {
          insertText: { endOfSegmentLocation: { segmentId: "" }, text: `${text}\n` },
        },
        {
          updateTextStyle: {
            range: { startIndex, endIndex: startIndex + text.length },
            textStyle: {
              backgroundColor: { color: { rgbColor: hexToRgbFloat(entry.color) } },
              link: { url: sourceFileUrl(entry.sourceFileId, entry.page) },
            },
            fields: "backgroundColor,link",
          },
        },
      ],
    }),
  });
}

// Primera vez que se abre el Resumen de una materia que ya tenía contenido del editor viejo
// (HTML casero, pre-Google Doc): se vuelca como texto plano al pie del Doc recién creado, para no
// perder lo que ya había, aunque se pierda el formato/color original de esa parte.
export async function seedDocWithLegacyHtml(docId: string, legacyHtml: string, accessToken: string): Promise<void> {
  const plain = new DOMParser().parseFromString(legacyHtml, "text/html").body.textContent?.trim();
  if (!plain) return;
  await driveFetch(`https://docs.googleapis.com/v1/documents/${docId}:batchUpdate`, accessToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: [
        {
          insertText: {
            endOfSegmentLocation: { segmentId: "" },
            text: `${plain}\n`,
          },
        },
      ],
    }),
  });
}

// Exporta el Google Doc como PDF (igual contenido/formato que ves en el editor de Google, no una
// reconstrucción aproximada) y lo sube a la misma carpeta de la materia, reemplazando el anterior.
export async function exportDocAsPdfToFolder(
  docId: string,
  fileName: string,
  folderId: string,
  accessToken: string,
): Promise<void> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${docId}/export?mimeType=application/pdf`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error("No se pudo exportar el Resumen como PDF.");
  const blob = await res.blob();

  const escaped = fileName.replace(/'/g, "\\'");
  const q = encodeURIComponent(`name='${escaped}' and '${folderId}' in parents and trashed=false`);
  const existing = await driveFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)`, accessToken);
  const existingId: string | null = existing.files?.[0]?.id ?? null;

  if (existingId) {
    const upd = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=media`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/pdf" },
      body: blob,
    });
    if (!upd.ok) throw new Error("No se pudo actualizar el PDF del resumen en Drive.");
  } else {
    const metadata = { name: fileName, parents: [folderId] };
    const form = new FormData();
    form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
    form.append("file", blob, fileName);
    const created = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    });
    if (!created.ok) throw new Error("No se pudo guardar el PDF del resumen en Drive.");
  }
}
