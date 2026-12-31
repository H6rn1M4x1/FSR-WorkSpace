import React, { useRef } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { RichTextEditor } from "./RichTextEditor";

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Cada marca se pega como texto resaltado DENTRO del párrafo (mismo color con el que se
// resaltó en el documento de origen — misma idea que pegar un recorte ya marcado en un Google
// Doc), no como un bloque con su propia tarjeta/chip — así el Resumen se lee como una página
// continua, no como una lista de notas. El texto resaltado en sí queda 100% editable letra
// por letra (sin contenteditable="false" — se puede corregir/acortar/reescribir como cualquier
// otro texto del documento); la referencia al archivo de origen vive aparte, en un pin chiquito
// (📍, no editable) pegado adelante — clickearlo es lo que salta al archivo/página, así nunca
// se confunde con un click para editar el texto. El archivo/página completos quedan como
// tooltip nativo (hover) del pin, no como texto siempre visible. `data-entry-id` en el párrafo
// es lo que permite borrar la marca entera si se elimina la marca correspondiente en el visor
// de la izquierda.
export function buildSummaryEntryHtml(entry: {
  annotationId: string;
  fileId: string;
  fileName: string;
  locationLabel: string;
  color: string;
  text: string;
}): string {
  const text = escapeHtml(entry.text || "(imagen/diagrama sin texto)").replace(/\n/g, "<br>");
  const title = escapeHtml(`Ir a ${entry.fileName} · ${entry.locationLabel}`);
  return (
    `<p data-entry-id="${entry.annotationId}" style="margin:4px 0;">` +
    `<span contenteditable="false" data-jump-file="${entry.fileId}" data-jump-ann="${entry.annotationId}" title="${title}" style="cursor:pointer;opacity:0.5;font-size:9px;user-select:none;margin-right:2px;">📍</span>` +
    `<span style="background-color:${entry.color}61;border-radius:2px;padding:0.5px 2px;">${text}</span>` +
    `</p>`
  );
}

export function appendSummaryEntryHtml(prevContent: string, entry: Parameters<typeof buildSummaryEntryHtml>[0]): string {
  return (prevContent || "") + buildSummaryEntryHtml(entry);
}

// Al borrar una marca en el visor de la izquierda, se quita el bloque entero que había agregado
// (si el usuario no lo tocó — si lo editó o borró a mano, el selector simplemente no encuentra
// nada y esto queda como no-op).
export function removeSummaryEntryHtml(prevContent: string, annotationId: string): string {
  if (!prevContent || !prevContent.includes(annotationId)) return prevContent;
  try {
    const doc = new DOMParser().parseFromString(prevContent, "text/html");
    const block = doc.querySelector(`[data-entry-id="${CSS.escape(annotationId)}"]`);
    if (!block) return prevContent;
    block.remove();
    return doc.body.innerHTML;
  } catch {
    return prevContent;
  }
}

export function MateriaSummaryPanel({
  darkMode,
  materiaName,
  content,
  onContentChange,
  entryCount,
  onEntryClick,
  onSaveAsPdf,
  isSavingPdf,
}: {
  darkMode: boolean;
  materiaName: string;
  content: string;
  onContentChange: (html: string) => void;
  entryCount: number;
  onEntryClick: (fileId: string, annotationId: string) => void;
  onSaveAsPdf: () => void;
  isSavingPdf: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const handleClickCapture = (e: React.MouseEvent) => {
    const chip = (e.target as HTMLElement).closest<HTMLElement>("[data-jump-ann]");
    if (!chip) return;
    const fileId = chip.getAttribute("data-jump-file");
    const annotationId = chip.getAttribute("data-jump-ann");
    if (fileId && annotationId) onEntryClick(fileId, annotationId);
  };

  const btnClass = `p-1.5 rounded-full transition-all cursor-pointer ${
    darkMode ? "text-zinc-300 hover:bg-zinc-700" : "text-zinc-600 hover:bg-zinc-200"
  }`;

  return (
    <div className="w-full h-full flex flex-col min-h-0">
      <div
        className={`flex items-center justify-between gap-2 px-3 py-2 border-b shrink-0 ${
          darkMode ? "border-zinc-800" : "border-zinc-150"
        }`}
      >
        <div className="min-w-0">
          <p className="text-xs font-bold text-primary truncate">Resumen — {materiaName}</p>
          <p className={`text-[10px] font-semibold ${darkMode ? "text-zinc-400" : "text-zinc-500"}`}>
            {entryCount === 0 ? "Escribí libre, o resaltá el documento para ir completando esto" : `${entryCount} ${entryCount === 1 ? "marca agregada" : "marcas agregadas"}`}
          </p>
        </div>
        <button
          type="button"
          title="Guardar como PDF en Drive"
          disabled={isSavingPdf || !content}
          onClick={onSaveAsPdf}
          className={`${btnClass} disabled:opacity-30 disabled:cursor-not-allowed shrink-0`}
        >
          {isSavingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto" onClickCapture={handleClickCapture}>
        <RichTextEditor
          flush
          value={content}
          onChange={onContentChange}
          placeholder="Escribí lo que quieras, o resaltá/subrayá el documento de la izquierda para que se vaya agregando acá…"
        />
      </div>
    </div>
  );
}

export default MateriaSummaryPanel;
