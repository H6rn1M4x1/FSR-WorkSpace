// Convierte un Word/PowerPoint (.docx/.pptx) a un PDF real dentro de Drive, para poder meterlo en
// el mismo pipeline de resaltado que ya existe para PDF nativo (PdfHighlightViewer): a diferencia
// de `officeTextExtract.ts` (que solo saca texto plano, sin posición), esto da un archivo que
// pdf.js puede renderizar con su propia capa de texto seleccionable.
//
// La API de Drive no "exporta a PDF" un .docx/.pptx directo — primero hay que copiarlo convirtiendo
// el tipo a un formato nativo de Google (Doc/Slides), y RECIÉN a esa copia nativa pedirle el export
// a PDF. El resultado de `export` son bytes de PDF sueltos (no quedan guardados en Drive solos), así
// que se vuelven a subir como un archivo real en la misma carpeta — eso le da un fileId normal que
// `files/{id}?alt=media` sí puede descargar (un Google Doc/Slide nativo NO se puede descargar así,
// solo "exportar"). La copia nativa intermedia se borra enseguida, ya no hace falta.
const GOOGLE_NATIVE_MIME_BY_OFFICE_MIME: Record<string, string> = {
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "application/vnd.google-apps.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "application/vnd.google-apps.presentation",
};

export function isOfficeMimeTypeConvertibleToPdf(mimeType: string): boolean {
  return mimeType in GOOGLE_NATIVE_MIME_BY_OFFICE_MIME;
}

function stripExtension(fileName: string): string {
  return fileName.replace(/\.(docx|pptx)$/i, "");
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: { ...(init?.headers || {}), Authorization: `Bearer ${accessToken}` },
  });
  return res;
}

export async function convertOfficeFileToPdf(
  fileId: string,
  fileName: string,
  mimeType: string,
  parentFolderId: string,
  accessToken: string,
): Promise<{ pdfFileId: string }> {
  const nativeMimeType = GOOGLE_NATIVE_MIME_BY_OFFICE_MIME[mimeType];
  if (!nativeMimeType) throw new Error("Este tipo de archivo de Office no se puede convertir a PDF.");

  // 1) Copia convirtiendo a formato nativo de Google (temporal).
  const copyRes = await driveFetch(`https://www.googleapis.com/drive/v3/files/${fileId}/copy`, accessToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mimeType: nativeMimeType, name: `(conversión temporal) ${fileName}` }),
  });
  if (!copyRes.ok) throw new Error("No se pudo convertir el archivo a un formato de Google para exportarlo.");
  const copyData = await copyRes.json();
  const nativeCopyId = copyData.id as string;

  try {
    // 2) Export de esa copia nativa a bytes de PDF.
    const exportRes = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${nativeCopyId}/export?mimeType=application/pdf`,
      accessToken,
    );
    if (!exportRes.ok) throw new Error("No se pudo exportar el archivo convertido como PDF.");
    const pdfBlob = await exportRes.blob();

    // 3) Subida del PDF ya exportado como archivo real, en la misma carpeta que el original —
    // mismo patrón multipart que uploadPdfToDrive (DriveFolderVisualizer.tsx).
    const pdfName = `${stripExtension(fileName)}.pdf`;
    const metadata = { name: pdfName, parents: [parentFolderId] };
    const form = new FormData();
    form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
    form.append("file", pdfBlob, pdfName);
    const uploadRes = await driveFetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",
      accessToken,
      { method: "POST", body: form },
    );
    if (!uploadRes.ok) throw new Error("No se pudo guardar el PDF convertido en Drive.");
    const uploadData = await uploadRes.json();
    return { pdfFileId: uploadData.id as string };
  } finally {
    // Limpieza de la copia nativa temporal — best-effort, no debería tirar si falla (p.ej. ya se
    // había borrado): no es motivo para que la conversión completa se reporte como fallida.
    try {
      await driveFetch(`https://www.googleapis.com/drive/v3/files/${nativeCopyId}`, accessToken, { method: "DELETE" });
    } catch {
      // ignorar
    }
  }
}
