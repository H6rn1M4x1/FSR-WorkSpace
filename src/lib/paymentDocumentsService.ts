// ---------------------------------------------------------------------------------------------
// Almacenamiento de los dos únicos adjuntos de "Agregar Pago" que van a Supabase Storage:
// Comprobante de Pago y Factura Emitida. El resto de los archivos de la app (Turnos, estudios
// médicos, etc.) sigue usando el flujo existente (Google Drive / base64) — esto es específico
// para estos dos campos de Finanzas, con el mismo bucket-por-feature que ya se usa para los
// adjuntos del chat (ver chatService.ts / migración create_chat_attachments_bucket).
// ---------------------------------------------------------------------------------------------

import { supabase } from "./supabase";
import { compressImageFile } from "./chatService";

const PAYMENT_DOCUMENTS_BUCKET = "payment-documents";
const UPLOAD_TIMEOUT_MS = 25000;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} tardó demasiado. Revisá tu conexión a internet.`));
    }, ms);
    promise.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (err) => { clearTimeout(timer); reject(err); }
    );
  });
}

/**
 * Sube el Comprobante de Pago o la Factura Emitida a Supabase Storage y devuelve su URL pública.
 * Si el archivo es una imagen (la mayoría de los casos: una foto del comprobante) se recomprime
 * antes de subir para que pese bastante menos; los PDF se suben tal cual, ya livianos de por sí.
 *
 * `desiredFileName` (opcional, con extensión incluida) reemplaza el nombre original del archivo
 * subido en la URL pública — así, al abrir/descargar el archivo más adelante, el navegador lo
 * guarda con ESE nombre (p. ej. "Noviembre 2026 - Claude Code.pdf") en vez del nombre que traía
 * el archivo original (algo tipo "IMG_20261103.pdf", imposible de identificar después).
 */
export async function uploadPaymentDocument(folder: string, file: File, desiredFileName?: string): Promise<string> {
  const fileToUpload = await compressImageFile(file);
  // Solo se sacan los caracteres realmente inválidos en un nombre de archivo — espacios y
  // paréntesis se dejan tal cual para que el nombre descargado se vea igual al elegido (antes
  // CUALQUIER caracter fuera de [a-zA-Z0-9._-] se convertía en "_", así que "Factura Emitida)"
  // terminaba como "_Factura_Emitida_"). El timestamp para que no choque con otro archivo va en
  // su PROPIA carpeta, no pegado al nombre — el navegador solo usa el último tramo de la URL como
  // nombre sugerido al descargar, así que de esta forma no aparece ningún número delante del
  // nombre. Los acentos y demás caracteres no-ASCII (í, ñ, ó...) SÍ hay que sacarlos de acá —
  // a diferencia de los otros, Supabase Storage rechaza la key entera con "Invalid key" si los
  // tiene — por eso se normalizan a su letra base (í -> i, ñ -> n) en vez de dejarlos: esto solo
  // afecta el nombre del archivo dentro del bucket, categoría/descripción se siguen mostrando
  // con acentos en el resto de la app.
  const safeName = (desiredFileName || fileToUpload.name)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[\\/:*?"<>|#%]/g, "")
    .trim();
  const path = `${folder}/${Date.now()}/${safeName}`;
  try {
    const { error: uploadError } = await withTimeout(
      supabase.storage.from(PAYMENT_DOCUMENTS_BUCKET).upload(path, fileToUpload, {
        contentType: fileToUpload.type || undefined,
        upsert: false,
      }),
      UPLOAD_TIMEOUT_MS,
      "La subida del archivo"
    );
    if (uploadError) throw uploadError;
    const { data } = supabase.storage.from(PAYMENT_DOCUMENTS_BUCKET).getPublicUrl(path);
    if (!data?.publicUrl) throw new Error("No se pudo obtener el link del archivo subido.");
    return data.publicUrl;
  } catch (error: any) {
    throw new Error(`No se pudo subir el archivo: ${error?.message || "error desconocido"}.`);
  }
}
