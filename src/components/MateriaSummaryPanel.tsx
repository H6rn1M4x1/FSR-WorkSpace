import React, { useRef } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { RichTextEditor } from "./RichTextEditor";

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Un bloque por marca: el "chip" de arriba (no editable — contenteditable="false" lo saca del
// flujo de edición normal así se puede seguir escribiendo/borrando el resto del documento sin
// que se interponga) es lo único que dispara el salto al archivo de origen; el texto de abajo
// queda como contenido normal, libre para que el usuario lo edite o lo borre como cualquier otro
// párrafo. `data-entry-id` en el contenedor es lo que permite borrar el bloque entero si se
// elimina la marca correspondiente en el visor de la izquierda.
export function buildSummaryEntryHtml(entry: {
  annotationId: string;
  fileId: string;
  fileName: string;
  locationLabel: string;
  color: string;
  text: string;
}): string {
  const text = escapeHtml(entry.text || "(imagen/diagrama sin texto)").replace(/\n/g, "<br>");
  const label = escapeHtml(`${entry.fileName} · ${entry.locationLabel}`);
  return (
    `<div data-entry-id="${entry.annotationId}" style="border-left:3px solid ${entry.color};padding:1px 0 10px 10px;margin:6px 0;">` +
    `<span contenteditable="false" data-jump-file="${entry.fileId}" data-jump-ann="${entry.annotationId}" style="cursor:pointer;font-size:10px;font-weight:700;opacity:0.55;user-select:none;display:inline-block;margin-bottom:3px;">📍 ${label}</span>` +
    `<div>${text}</div>` +
    `</div>`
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
