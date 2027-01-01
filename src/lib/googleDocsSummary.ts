// "Resumen" de cada materia = un Google Doc real (no un clon hecho por nosotros), creado dentro
// de la misma carpeta de Drive de la materia la primera vez que hace falta (recién cuando se hace
// el primer resaltado, no al abrir la carpeta), y de ahí en más editable con el editor nativo de
// Google (se embebe en MateriaSummaryPanel). Cada vez que se resalta algo en el documento de
// origen, el texto se inserta acá vía la API real de Google Docs (batchUpdate):
// - Sin el aspecto de hipervínculo (azul + subrayado): ese look lo pone Google Docs solo por tener
//   un `link`, así que se lo neutraliza a propósito con un color/subrayado/negrita explícitos en
//   la MISMA llamada (se aplican después, pisando el default). Sigue siendo un link de verdad por
//   abajo (Ctrl+click en el editor de Google lo abre), solo que ya no se ve como uno.
// - Como encabezado invisible (HEADING_6, con tipografía igualada a la del cuerpo para que no se
//   note): Google le asigna un `headingId` estable a todo encabezado, navegable después con el
//   fragmento #heading=<id> en la URL del Doc — así el panel de la izquierda puede pedirle al
//   iframe que salte justo ahí.
// - Envuelto en un "named range" (nombrado con el mismo id de la marca de origen): a diferencia de
//   un rango de índices fijo, Google reubica solo un named range cuando se edita el resto del
//   documento alrededor, así se lo puede volver a encontrar con precisión para borrarlo si se
//   borra la marca del lado del documento de origen.
// Google Docs no tiene forma de aplicarle un estilo "al pasar el mouse" a un rango de texto (no es
// una función que exponga ni por su editor ni por su API), así que ese efecto hover puntual que se
// pidió no es algo que se pueda construir acá.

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
      name: `${materiaName} - Resumen`,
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

// Inserta un resaltado nuevo al final del documento (ver comentario de arriba para el porqué de
// cada pieza) y devuelve el `headingId` que Google le asignó al párrafo recién creado, para poder
// pedirle después al iframe que salte ahí — `undefined` si no se pudo leer (no rompe el guardado
// del resaltado en sí, que ya se hizo).
export async function appendHighlightToDoc(
  docId: string,
  entry: { annotationId: string; text: string; sourceFileId: string; page?: number },
  accessToken: string,
): Promise<{ headingId?: string }> {
  const current = await driveFetch(
    `https://docs.googleapis.com/v1/documents/${docId}?fields=body(content(startIndex,endIndex))`,
    accessToken,
  );
  const content = current.body?.content || [];
  const last = content.length ? content[content.length - 1] : null;
  const lastEndIndex = last ? last.endIndex : 1;
  // Si el usuario editó el Doc a mano y dejó texto propio en el último párrafo (sin un Enter
  // después), insertar nuestra marca ahí mismo la mezclaría en ESE mismo párrafo — y como más
  // abajo el rango de `updateParagraphStyle` tiene que cubrir un párrafo completo, terminaría
  // pisando también el texto del usuario (o, si el rango queda inválido, Google rechaza el
  // batchUpdate ENTERO, insertText incluido, que es justo el bug: "no se agrega automáticamente").
  // Por eso, si el último párrafo no está vacío, se antepone un salto de línea propio para cerrarlo
  // y que la marca nueva arranque siempre en un párrafo propio, sin tocar lo que el usuario escribió.
  const lastIsEmpty = !last || last.endIndex - last.startIndex <= 1;
  const startIndex = lastIsEmpty ? Math.max(1, lastEndIndex - 1) : lastEndIndex;
  // Una sola marca puede venir con saltos de línea adentro (p. ej. si en el PDF el texto
  // seleccionado ocupaba más de un renglón, `Selection.toString()` del navegador separa cada
  // renglón con un "\n") — acá se aplanan a un espacio para que la marca quede como un único
  // párrafo continuo en el Resumen, en vez de partirse en varios con un salto entre medio.
  const text = (entry.text || "(imagen/diagrama sin texto)").replace(/\s*\n+\s*/g, " ").trim();
  const endIndex = startIndex + text.length;

  await driveFetch(`https://docs.googleapis.com/v1/documents/${docId}:batchUpdate`, accessToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: [
        {
          insertText: {
            endOfSegmentLocation: { segmentId: "" },
            text: `${lastIsEmpty ? "" : "\n"}${text}\n`,
          },
        },
        {
          updateParagraphStyle: {
            range: { startIndex, endIndex: endIndex + 1 },
            paragraphStyle: { namedStyleType: "HEADING_6" },
            fields: "namedStyleType",
          },
        },
        {
          createNamedRange: {
            name: entry.annotationId,
            range: { startIndex, endIndex },
          },
        },
        {
          // Va DESPUÉS del cambio a encabezado a propósito: dentro del mismo batchUpdate, cada
          // request se aplica sobre el resultado del anterior, así que esto pisa la tipografía que
          // el encabezado acaba de aplicar y deja el texto igual al resto del cuerpo.
          updateTextStyle: {
            range: { startIndex, endIndex },
            textStyle: {
              foregroundColor: { color: { rgbColor: { red: 0, green: 0, blue: 0 } } },
              underline: false,
              bold: false,
              fontSize: { magnitude: 11, unit: "PT" },
              link: { url: sourceFileUrl(entry.sourceFileId, entry.page) },
            },
            fields: "foregroundColor,underline,bold,fontSize,link",
          },
        },
      ],
    }),
  });

  try {
    const after = await driveFetch(
      `https://docs.googleapis.com/v1/documents/${docId}?fields=body(content(paragraph(paragraphStyle(headingId))))`,
      accessToken,
    );
    const paragraphs = after.body?.content || [];
    // El último elemento es el párrafo final vacío que Google Docs siempre deja al pie (donde
    // quedó "parado" el cursor tras el \n insertado) — el nuestro es el anterior a ese.
    const ours = paragraphs[paragraphs.length - 2];
    return { headingId: ours?.paragraph?.paragraphStyle?.headingId };
  } catch {
    return {};
  }
}

// Borra del Doc el texto que había insertado un resaltado puntual (ver `appendHighlightToDoc`):
// ubica su named range por nombre (el mismo id de la marca de origen) y borra exactamente ese
// rango + su salto de línea. Si ya no existe (por ejemplo, el usuario lo borró a mano en el Doc)
// no hace nada — no es un error, solo ya no hay nada que borrar.
export async function removeHighlightFromDoc(docId: string, annotationId: string, accessToken: string): Promise<void> {
  const data = await driveFetch(`https://docs.googleapis.com/v1/documents/${docId}?fields=namedRanges`, accessToken);
  const range = data.namedRanges?.[annotationId]?.namedRanges?.[0]?.ranges?.[0];
  if (!range) return;
  await driveFetch(`https://docs.googleapis.com/v1/documents/${docId}:batchUpdate`, accessToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: [
        { deleteContentRange: { range: { startIndex: range.startIndex, endIndex: range.endIndex + 1 } } },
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
