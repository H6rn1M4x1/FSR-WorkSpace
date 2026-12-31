import React, { useState } from "react";
import { Highlighter, Underline, Strikethrough, Loader2, FileDown, Type } from "lucide-react";
import { StudyPlanTreeAnnotation, StudyPlanTreeAnnotationType } from "../types";

const TEXT_COLOR_PALETTE: { name: string; value: string }[] = [
  { name: "Amarillo", value: "#facc15" },
  { name: "Verde", value: "#4ade80" },
  { name: "Celeste", value: "#38bdf8" },
  { name: "Rosa", value: "#f472b6" },
  { name: "Naranja", value: "#fb923c" },
  { name: "Violeta", value: "#a78bfa" },
  { name: "Rojo", value: "#f87171" },
];

const FONT_FAMILIES: { label: string; value: string }[] = [
  { label: "Sistema", value: "ui-sans-serif, system-ui, sans-serif" },
  { label: "Serif", value: "Georgia, 'Times New Roman', serif" },
  { label: "Monoespaciada", value: "'Courier New', monospace" },
];

export type SummaryStyle = { fontFamily: string; fontSize: number; color: string };

export const DEFAULT_SUMMARY_STYLE: SummaryStyle = {
  fontFamily: FONT_FAMILIES[0].value,
  fontSize: 14,
  color: "#facc15",
};

const TYPE_ICON: Record<StudyPlanTreeAnnotationType, typeof Highlighter> = {
  highlight: Highlighter,
  underline: Underline,
  strikethrough: Strikethrough,
};

export interface SummaryEntry {
  annotation: StudyPlanTreeAnnotation;
  fileId: string;
  fileName: string;
}

export function MateriaSummaryPanel({
  darkMode,
  materiaName,
  entries,
  style,
  onStyleChange,
  onEntryClick,
  onSaveAsPdf,
  isSavingPdf,
}: {
  darkMode: boolean;
  materiaName: string;
  entries: SummaryEntry[];
  style: SummaryStyle;
  onStyleChange: (style: SummaryStyle) => void;
  onEntryClick: (entry: SummaryEntry) => void;
  onSaveAsPdf: () => void;
  isSavingPdf: boolean;
}) {
  const [styleOpen, setStyleOpen] = useState(false);

  const sorted = [...entries].sort((a, b) => {
    if (a.fileName !== b.fileName) return a.fileName.localeCompare(b.fileName);
    if (a.annotation.page !== b.annotation.page) return a.annotation.page - b.annotation.page;
    return (a.annotation.rects[0]?.y ?? 0) - (b.annotation.rects[0]?.y ?? 0);
  });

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
            {sorted.length === 0
              ? "Todavía no hay nada marcado"
              : `${sorted.length} ${sorted.length === 1 ? "marca" : "marcas"}`}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title="Estilo del texto"
            onClick={() => setStyleOpen((v) => !v)}
            className={`${btnClass} ${styleOpen ? "bg-primary/15 text-primary" : ""}`}
          >
            <Type className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Guardar como PDF en Drive"
            disabled={isSavingPdf || sorted.length === 0}
            onClick={onSaveAsPdf}
            className={`${btnClass} disabled:opacity-30 disabled:cursor-not-allowed`}
          >
            {isSavingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {styleOpen && (
        <div
          className={`flex items-center gap-3 px-3 py-2 border-b flex-wrap shrink-0 ${
            darkMode ? "border-zinc-800 bg-zinc-900/60" : "border-zinc-150 bg-slate-50"
          }`}
        >
          <select
            value={style.fontFamily}
            onChange={(e) => onStyleChange({ ...style, fontFamily: e.target.value })}
            className={`text-[10px] font-semibold rounded-md px-1.5 py-1 cursor-pointer ${
              darkMode ? "bg-zinc-800 text-zinc-200" : "bg-white text-zinc-700 border border-zinc-200"
            }`}
          >
            {FONT_FAMILIES.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className={btnClass}
              onClick={() => onStyleChange({ ...style, fontSize: Math.max(10, style.fontSize - 1) })}
            >
              −
            </button>
            <span className={`text-[10px] font-bold w-5 text-center ${darkMode ? "text-zinc-300" : "text-zinc-600"}`}>
              {style.fontSize}
            </span>
            <button
              type="button"
              className={btnClass}
              onClick={() => onStyleChange({ ...style, fontSize: Math.min(28, style.fontSize + 1) })}
            >
              +
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            {TEXT_COLOR_PALETTE.map((c) => (
              <button
                key={c.value}
                type="button"
                title={c.name}
                onClick={() => onStyleChange({ ...style, color: c.value })}
                className="w-5 h-5 rounded-full shrink-0 cursor-pointer transition-transform hover:scale-110"
                style={{
                  backgroundColor: c.value,
                  outline: style.color === c.value ? `2px solid ${darkMode ? "#fff" : "#18181b"}` : "none",
                  outlineOffset: 2,
                }}
              />
            ))}
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-2">
        {sorted.length === 0 ? (
          <p className={`text-xs ${darkMode ? "text-zinc-500" : "text-slate-400"}`}>
            Elegí resaltar, subrayar o tachar una parte del documento para que se transcriba automáticamente acá.
          </p>
        ) : (
          sorted.map((entry) => {
            const Icon = TYPE_ICON[entry.annotation.type];
            return (
              <button
                key={entry.annotation.id}
                type="button"
                onClick={() => onEntryClick(entry)}
                className={`w-full text-left rounded-lg border-l-4 px-2.5 py-2 transition-colors cursor-pointer ${
                  darkMode ? "bg-zinc-900 hover:bg-zinc-800" : "bg-white hover:bg-slate-50 shadow-sm"
                }`}
                style={{ borderLeftColor: entry.annotation.color }}
              >
                <p
                  style={{ fontFamily: style.fontFamily, fontSize: style.fontSize, color: style.color }}
                  className="leading-snug break-words"
                >
                  {entry.annotation.text || "(imagen/diagrama sin texto)"}
                </p>
                <p
                  className={`mt-1 flex items-center gap-1 text-[10px] font-semibold ${
                    darkMode ? "text-zinc-500" : "text-slate-400"
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {entry.fileName} · pág. {entry.annotation.page}
                  </span>
                </p>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export default MateriaSummaryPanel;
