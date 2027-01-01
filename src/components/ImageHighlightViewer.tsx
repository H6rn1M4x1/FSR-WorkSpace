import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, AlertCircle, Highlighter } from "lucide-react";
import { StudyPlanTreeAnnotation } from "../types";
import { GeminiService } from "../lib/gemini";
import { uiSounds } from "../lib/sounds";

// Mismos 7 colores que PdfHighlightViewer (paleta elegida por el usuario) — copiada acá en vez de
// importada para no acoplar este visor de imágenes a los internos de aquel componente, que no
// expone la constante.
const COLOR_PALETTE: { name: string; value: string }[] = [
  { name: "Amarillo", value: "#facc15" },
  { name: "Verde", value: "#4ade80" },
  { name: "Celeste", value: "#38bdf8" },
  { name: "Rosa", value: "#f472b6" },
  { name: "Naranja", value: "#fb923c" },
  { name: "Violeta", value: "#a78bfa" },
  { name: "Rojo", value: "#f87171" },
];

type NormRect = { x: number; y: number; width: number; height: number };

function newAnnotationId(): string {
  return `ann_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// A una imagen no se le puede "seleccionar texto" como a un PDF — la única forma de transcribirla
// es mandarle a Gemini el recorte de la zona marcada y pedirle que transcriba lo que haya ahí (o
// que lo describa, si no hay texto). Mismo patrón de llamada que studyPlanTree.ts.
async function transcribeImageRegion(base64Png: string): Promise<string> {
  const prompt =
    "Esta es una recorte de una imagen de material de estudio. Si contiene texto, transcribilo " +
    "textualmente tal cual aparece. Si no contiene texto (es un diagrama, gráfico o dibujo), " +
    "describí en una oración breve y concreta qué muestra. Respondé solo con la transcripción o " +
    "la descripción, sin comentarios adicionales ni introducciones.";
  const res = await GeminiService.sendChatMessage(prompt, [], {
    files: [{ mimeType: "image/png", data: base64Png }],
  });
  return res.text.trim();
}

export function ImageHighlightViewer({
  fileId,
  accessToken,
  darkMode,
  annotations,
  onAnnotationAdded,
  onAnnotationRemoved,
  onAnnotationJump,
  focusAnnotationId,
  onChromeHeightChange,
}: {
  fileId: string;
  accessToken: string | null;
  darkMode: boolean;
  annotations: StudyPlanTreeAnnotation[];
  onAnnotationAdded: (annotation: StudyPlanTreeAnnotation) => void;
  onAnnotationRemoved: (id: string) => void;
  // Clic simple (no doble) sobre una marca ya existente: en vez de borrarla, pide llevar el panel
  // de Resumen de la derecha a su párrafo correspondiente (ver DriveFolderVisualizer).
  onAnnotationJump?: (annotation: StudyPlanTreeAnnotation) => void;
  focusAnnotationId?: string | null;
  // Alto real (medido, no estimado) de la fila de herramientas de arriba — lo usa el panel de
  // Resumen para que la hoja del Doc arranque a la misma altura que la imagen de este visor (ver
  // MateriaSummaryPanel / DriveFolderVisualizer).
  onChromeHeightChange?: (px: number) => void;
}) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [drawingRect, setDrawingRect] = useState<NormRect | null>(null);
  const [activeColor, setActiveColor] = useState(COLOR_PALETTE[0].value);
  const [transcribing, setTranscribing] = useState(false);
  // Clic solo (confirmado a los 250ms, para distinguirlo del primer clic de un doble clic) salta
  // al Resumen; doble clic muestra la opción de eliminar, para que borrar sea un paso deliberado.
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; x: number; y: number } | null>(null);
  const clickTimerRef = useRef<number | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const drawStartRef = useRef<{ x: number; y: number } | null>(null);
  const chromeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!onChromeHeightChange || !chromeRef.current) return;
    const el = chromeRef.current;
    const report = () => onChromeHeightChange(el.offsetHeight);
    report();
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => observer.disconnect();
  }, [onChromeHeightChange]);

  useEffect(() => {
    if (!accessToken) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!res.ok) throw new Error(`No se pudo descargar la imagen (${res.status}).`);
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setImageUrl(objectUrl);
      } catch (err: any) {
        if (!cancelled) setError(err?.message || "No se pudo abrir la imagen.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileId, accessToken]);

  useEffect(() => {
    if (!focusAnnotationId) return;
    const el = containerRef.current?.querySelector(`[data-mark-id="${focusAnnotationId}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusAnnotationId]);

  const toNormPoint = (e: React.MouseEvent) => {
    const rect = containerRef.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleDrawStart = (e: React.MouseEvent) => {
    if (!containerRef.current || transcribing) return;
    const p = toNormPoint(e);
    drawStartRef.current = p;
    setDrawingRect({ x: p.x, y: p.y, width: 0, height: 0 });
  };

  const handleDrawMove = (e: React.MouseEvent) => {
    if (!drawStartRef.current || !containerRef.current) return;
    const p = toNormPoint(e);
    const start = drawStartRef.current;
    setDrawingRect({
      x: Math.min(start.x, p.x),
      y: Math.min(start.y, p.y),
      width: Math.abs(p.x - start.x),
      height: Math.abs(p.y - start.y),
    });
  };

  const handleDrawEnd = async () => {
    const rect = drawingRect;
    drawStartRef.current = null;
    setDrawingRect(null);
    if (!rect || rect.width < 0.01 || rect.height < 0.01 || !imgRef.current) return;
    uiSounds.click();

    const annotation: StudyPlanTreeAnnotation = {
      id: newAnnotationId(),
      type: "highlight",
      color: activeColor,
      page: 1,
      rects: [rect],
      text: undefined,
    };

    setTranscribing(true);
    try {
      const canvas = document.createElement("canvas");
      const nw = naturalSize.width || imgRef.current.naturalWidth;
      const nh = naturalSize.height || imgRef.current.naturalHeight;
      canvas.width = Math.max(1, Math.round(rect.width * nw));
      canvas.height = Math.max(1, Math.round(rect.height * nh));
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(
          imgRef.current,
          rect.x * nw,
          rect.y * nh,
          rect.width * nw,
          rect.height * nh,
          0,
          0,
          canvas.width,
          canvas.height,
        );
        const dataUrl = canvas.toDataURL("image/png");
        const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
        annotation.text = await transcribeImageRegion(base64);
      }
    } catch (err: any) {
      annotation.text = "No se pudo transcribir esta zona automáticamente.";
    } finally {
      setTranscribing(false);
    }
    uiSounds.success();
    onAnnotationAdded(annotation);
  };

  return (
    <div className="w-full h-full flex flex-col min-h-0">
      <div
        ref={chromeRef}
        className={`flex items-center gap-3 px-2.5 py-1.5 border-b shrink-0 ${
          darkMode ? "border-zinc-800" : "border-zinc-150"
        }`}
      >
        <div className={`flex items-center gap-1.5 text-[10px] font-bold ${darkMode ? "text-zinc-400" : "text-zinc-500"}`}>
          <Highlighter className="w-3.5 h-3.5" />
          <span>Marcá un recuadro para transcribirlo</span>
        </div>
        <div className="flex items-center gap-1.5">
          {COLOR_PALETTE.map((c) => (
            <button
              key={c.value}
              type="button"
              title={c.name}
              onClick={() => setActiveColor(c.value)}
              className="w-5 h-5 rounded-full shrink-0 cursor-pointer transition-transform hover:scale-110"
              style={{
                backgroundColor: c.value,
                outline: activeColor === c.value ? `2px solid ${darkMode ? "#fff" : "#18181b"}` : "none",
                outlineOffset: 2,
              }}
            />
          ))}
        </div>
        {transcribing && (
          <span className={`flex items-center gap-1 text-[10px] font-semibold ${darkMode ? "text-zinc-400" : "text-zinc-500"}`}>
            <Loader2 className="w-3 h-3 animate-spin" /> Transcribiendo…
          </span>
        )}
      </div>

      <div className={`flex-1 min-h-0 overflow-auto flex items-start justify-center p-4 ${darkMode ? "bg-zinc-950" : "bg-zinc-200"}`}>
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="w-6 h-6 text-primary animate-spin" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-center px-4">
            <AlertCircle className="w-6 h-6 text-red-500" />
            <p className="text-xs text-red-500 font-semibold">{error}</p>
          </div>
        ) : (
          <div
            ref={containerRef}
            className="relative shadow-lg shrink-0 cursor-crosshair"
            onMouseDown={handleDrawStart}
            onMouseMove={handleDrawMove}
            onMouseUp={handleDrawEnd}
          >
            <img
              ref={imgRef}
              src={imageUrl || undefined}
              alt=""
              draggable={false}
              className="block max-w-full select-none"
              onLoad={(e) => {
                const img = e.currentTarget;
                setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
              }}
            />
            {drawingRect && (
              <div
                className="absolute border-2 border-primary bg-primary/20 pointer-events-none"
                style={{
                  left: `${drawingRect.x * 100}%`,
                  top: `${drawingRect.y * 100}%`,
                  width: `${drawingRect.width * 100}%`,
                  height: `${drawingRect.height * 100}%`,
                }}
              />
            )}
            {annotations.map((ann) => {
              const r = ann.rects[0];
              if (!r) return null;
              return (
                <div
                  key={ann.id}
                  data-mark-id={ann.id}
                  title="Clic: ir al Resumen · Doble clic: eliminar"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (clickTimerRef.current) {
                      window.clearTimeout(clickTimerRef.current);
                      clickTimerRef.current = null;
                      return;
                    }
                    clickTimerRef.current = window.setTimeout(() => {
                      clickTimerRef.current = null;
                      onAnnotationJump?.(ann);
                    }, 250);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (clickTimerRef.current) {
                      window.clearTimeout(clickTimerRef.current);
                      clickTimerRef.current = null;
                    }
                    setConfirmDelete({ id: ann.id, x: e.clientX, y: e.clientY });
                  }}
                  className="absolute rounded-sm cursor-pointer"
                  style={{
                    left: `${r.x * 100}%`,
                    top: `${r.y * 100}%`,
                    width: `${r.width * 100}%`,
                    height: `${r.height * 100}%`,
                    backgroundColor: ann.color,
                    opacity: 0.38,
                  }}
                />
              );
            })}
          </div>
        )}
      </div>
      {confirmDelete &&
        createPortal(
          // Portal directo a document.body: esta app envuelve casi todo en motion.div que animan
          // `y` (Framer Motion), y eso les deja un `transform` puesto incluso ya terminada la
          // animación — lo que convierte a ese ancestro en el "contenedor" de cualquier
          // `position: fixed` de adentro, en vez de la ventana. Sin el portal este cartelito
          // terminaba dibujándose en un lugar incorrecto de la pantalla.
          <div
            className="fixed z-[9999] flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl shadow-2xl border bg-black border-zinc-700 text-white text-xs font-semibold"
            style={{ left: confirmDelete.x, top: confirmDelete.y }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                onAnnotationRemoved(confirmDelete.id);
                setConfirmDelete(null);
              }}
              className="text-red-400 hover:text-red-300 cursor-pointer"
            >
              Eliminar marca
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(null)}
              className="text-zinc-400 hover:text-zinc-300 cursor-pointer pl-1.5 border-l border-zinc-700"
            >
              Cancelar
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}

export default ImageHighlightViewer;
