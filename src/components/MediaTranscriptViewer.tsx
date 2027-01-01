import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, AlertCircle, Highlighter, FileText } from "lucide-react";
import { StudyPlanTreeAnnotation } from "../types";
import { GeminiService } from "../lib/gemini";
import { uiSounds } from "../lib/sounds";

// Mismos 7 colores que PdfHighlightViewer/ImageHighlightViewer (paleta elegida por el usuario) —
// copiada acá en vez de importada, mismo criterio que ImageHighlightViewer: no acoplar estos
// visores entre sí por una constante que ninguno expone.
const COLOR_PALETTE: { name: string; value: string }[] = [
  { name: "Amarillo", value: "#facc15" },
  { name: "Verde", value: "#4ade80" },
  { name: "Celeste", value: "#38bdf8" },
  { name: "Rosa", value: "#f472b6" },
  { name: "Naranja", value: "#fb923c" },
  { name: "Violeta", value: "#a78bfa" },
  { name: "Rojo", value: "#f87171" },
];

function newAnnotationId(): string {
  return `ann_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatSecondsLabel(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export type MediaTranscript = { text: string; segments: { startSec: number; endSec: number; text: string }[] };
type JobStatus = "idle" | "uploading" | "processing" | "done" | "error";

export function MediaTranscriptViewer({
  fileId,
  mimeType,
  accessToken,
  darkMode,
  cachedTranscript,
  onTranscriptReady,
  annotations,
  onAnnotationAdded,
  onAnnotationRemoved,
  onAnnotationJump,
  focusAnnotationId,
  onChromeHeightChange,
}: {
  fileId: string;
  mimeType: string;
  accessToken: string | null;
  darkMode: boolean;
  cachedTranscript?: MediaTranscript;
  onTranscriptReady: (transcript: MediaTranscript) => void;
  annotations: StudyPlanTreeAnnotation[];
  onAnnotationAdded: (annotation: StudyPlanTreeAnnotation) => void;
  onAnnotationRemoved: (id: string) => void;
  // Clic simple (no doble) sobre una marca ya existente: en vez de borrarla, pide llevar el panel
  // de Resumen de la derecha a su párrafo correspondiente (ver DriveFolderVisualizer).
  onAnnotationJump?: (annotation: StudyPlanTreeAnnotation) => void;
  focusAnnotationId?: string | null;
  // Alto real (medido, no estimado) de la fila de herramientas de arriba — lo usa el panel de
  // Resumen para que la hoja del Doc arranque a la misma altura que este visor (ver
  // MateriaSummaryPanel / DriveFolderVisualizer).
  onChromeHeightChange?: (px: number) => void;
}) {
  const [jobStatus, setJobStatus] = useState<JobStatus>(cachedTranscript ? "done" : "idle");
  const [jobError, setJobError] = useState<string | null>(null);
  const [activeColor, setActiveColor] = useState(COLOR_PALETTE[0].value);
  // Clic solo (confirmado a los 250ms, para distinguirlo del primer clic de un doble clic) salta
  // al Resumen; doble clic muestra la opción de eliminar, para que borrar sea un paso deliberado.
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; x: number; y: number } | null>(null);
  const clickTimerRef = useRef<number | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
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
  const startedForFileRef = useRef<string | null>(null);

  const runTranscriptionPipeline = (isCancelled: () => boolean) => {
    if (!accessToken) {
      setJobStatus("error");
      setJobError("Hace falta iniciar sesión con Google para transcribir este archivo.");
      return;
    }
    setJobStatus("uploading");
    setJobError(null);
    (async () => {
      try {
        const jobId = await GeminiService.startMediaTranscription(fileId, accessToken);
        if (isCancelled()) return;
        pollRef.current = setInterval(async () => {
          try {
            const job = await GeminiService.checkMediaTranscriptionStatus(jobId);
            if (isCancelled()) return;
            if (job.status === "done" && job.transcript) {
              if (pollRef.current) clearInterval(pollRef.current);
              setJobStatus("done");
              onTranscriptReady(job.transcript);
            } else if (job.status === "error") {
              if (pollRef.current) clearInterval(pollRef.current);
              setJobStatus("error");
              setJobError(job.error || "No se pudo transcribir el archivo.");
            } else {
              setJobStatus(job.status);
            }
          } catch (err: any) {
            if (isCancelled()) return;
            if (pollRef.current) clearInterval(pollRef.current);
            setJobStatus("error");
            setJobError(err?.message || "No se pudo consultar la transcripción.");
          }
        }, 4000);
      } catch (err: any) {
        if (isCancelled()) return;
        setJobStatus("error");
        setJobError(err?.message || "No se pudo iniciar la transcripción.");
      }
    })();
  };

  useEffect(() => {
    let cancelled = false;
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    if (cachedTranscript) {
      setJobStatus("done");
      setJobError(null);
    } else if (startedForFileRef.current !== fileId) {
      startedForFileRef.current = fileId;
      runTranscriptionPipeline(() => cancelled);
    }
    return () => {
      cancelled = true;
      if (pollRef.current) clearInterval(pollRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileId, accessToken, cachedTranscript]);

  useEffect(() => {
    if (!focusAnnotationId) return;
    const el = containerRef.current?.querySelector(`[data-mark-id="${focusAnnotationId}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusAnnotationId]);

  const handleRetry = () => {
    startedForFileRef.current = fileId;
    runTranscriptionPipeline(() => false);
  };

  const handleTextMouseUp = () => {
    const selection = window.getSelection();
    const text = selection?.toString().trim();
    if (!selection || !text || text.length < 2 || selection.rangeCount === 0 || !cachedTranscript) return;
    const anchor = selection.anchorNode;
    const anchorEl = anchor instanceof Element ? anchor : anchor?.parentElement;
    const segmentEl = anchorEl?.closest<HTMLElement>("[data-segment-idx]");
    const idx = segmentEl ? parseInt(segmentEl.getAttribute("data-segment-idx") || "0", 10) : NaN;
    const segment = cachedTranscript.segments[idx];
    selection.removeAllRanges();
    if (!segment) return;

    uiSounds.click();
    onAnnotationAdded({
      id: newAnnotationId(),
      type: "highlight",
      color: activeColor,
      page: 0,
      rects: [],
      text,
      startSec: segment.startSec,
      endSec: segment.endSec,
    });
    uiSounds.success();
  };

  // Pinta como <mark> la porción de cada párrafo que ya está resaltada — se ubica por coincidencia
  // de texto dentro del párrafo (las marcas no guardan offsets de caracter, alcanza con esto para
  // texto plano). Si por normalización de espacios no matchea exacto, la marca sigue existiendo
  // igual (ya se agregó al Resumen), simplemente no se ve pintada acá.
  const renderSegmentText = (segmentText: string, segAnnotations: StudyPlanTreeAnnotation[]) => {
    if (segAnnotations.length === 0) return segmentText;
    const ranges: { start: number; end: number; ann: StudyPlanTreeAnnotation }[] = [];
    for (const ann of segAnnotations) {
      if (!ann.text) continue;
      const idx = segmentText.indexOf(ann.text);
      if (idx !== -1) ranges.push({ start: idx, end: idx + ann.text.length, ann });
    }
    if (ranges.length === 0) return segmentText;
    ranges.sort((a, b) => a.start - b.start);
    const nodes: React.ReactNode[] = [];
    let cursor = 0;
    for (const r of ranges) {
      if (r.start < cursor) continue;
      if (r.start > cursor) nodes.push(segmentText.slice(cursor, r.start));
      nodes.push(
        <mark
          key={r.ann.id}
          data-mark-id={r.ann.id}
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
              onAnnotationJump?.(r.ann);
            }, 250);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (clickTimerRef.current) {
              window.clearTimeout(clickTimerRef.current);
              clickTimerRef.current = null;
            }
            setConfirmDelete({ id: r.ann.id, x: e.clientX, y: e.clientY });
          }}
          style={{ backgroundColor: r.ann.color }}
          className="rounded-sm px-0.5 cursor-pointer text-zinc-900"
        >
          {segmentText.slice(r.start, r.end)}
        </mark>,
      );
      cursor = r.end;
    }
    if (cursor < segmentText.length) nodes.push(segmentText.slice(cursor));
    return nodes;
  };

  const isAudio = mimeType.startsWith("audio/");

  return (
    <div className="w-full h-full flex flex-col min-h-0">
      <div ref={chromeRef}>
      {/* Reproductor: el mismo iframe de Drive que ya se usa en toda la app para ver video/audio.
          Es de otro origen (drive.google.com), así que no hay forma de controlarlo por JS — por
          eso resaltar un párrafo no hace saltar el video a ese punto, solo queda la marca de
          tiempo como referencia para ubicarlo a mano. */}
      <div className={`shrink-0 border-b ${darkMode ? "border-zinc-800" : "border-zinc-150"}`} style={{ height: isAudio ? 80 : 260 }}>
        <iframe
          src={`https://drive.google.com/file/d/${fileId}/preview`}
          className="w-full h-full"
          style={{ border: "none" }}
          allow="autoplay"
        />
      </div>

      <div className={`flex items-center gap-3 px-2.5 py-1.5 border-b shrink-0 ${darkMode ? "border-zinc-800" : "border-zinc-150"}`}>
        <div className={`flex items-center gap-1.5 text-[10px] font-bold ${darkMode ? "text-zinc-400" : "text-zinc-500"}`}>
          <Highlighter className="w-3.5 h-3.5" />
          <span>Seleccioná texto de la transcripción para resaltarlo</span>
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
      </div>
      </div>

      <div
        ref={containerRef}
        className={`flex-1 min-h-0 overflow-y-auto px-4 py-3 ${darkMode ? "bg-zinc-950" : "bg-zinc-100"}`}
        onMouseUp={handleTextMouseUp}
      >
        {jobStatus === "uploading" || jobStatus === "processing" ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-center px-4">
            <Loader2 className="w-6 h-6 text-primary animate-spin" />
            <p className={`text-xs font-semibold ${darkMode ? "text-zinc-400" : "text-zinc-500"}`}>
              {jobStatus === "uploading" ? "Subiendo el archivo para transcribirlo…" : "Transcribiendo…"}
              <br />
              Puede tardar varios minutos en clases largas.
            </p>
          </div>
        ) : jobStatus === "error" ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-center px-4">
            <AlertCircle className="w-6 h-6 text-red-500" />
            <p className="text-xs text-red-500 font-semibold">{jobError}</p>
            <button type="button" onClick={handleRetry} className="text-xs font-bold text-primary hover:underline cursor-pointer">
              Reintentar
            </button>
          </div>
        ) : cachedTranscript && cachedTranscript.segments.length > 0 ? (
          <div className="space-y-3">
            {cachedTranscript.segments.map((seg, idx) => {
              const segAnnotations = annotations.filter((a) => a.startSec === seg.startSec);
              return (
                <p key={idx} data-segment-idx={idx} className="text-sm leading-relaxed">
                  <span className={`mr-2 select-none text-[10px] font-bold align-top ${darkMode ? "text-zinc-500" : "text-zinc-400"}`}>
                    {formatSecondsLabel(seg.startSec)}
                  </span>
                  <span className={darkMode ? "text-zinc-200" : "text-zinc-800"}>{renderSegmentText(seg.text, segAnnotations)}</span>
                </p>
              );
            })}
          </div>
        ) : (
          <div className={`flex items-center justify-center h-full gap-1.5 text-xs font-semibold ${darkMode ? "text-zinc-500" : "text-zinc-400"}`}>
            <FileText className="w-4 h-4" /> Sin transcripción todavía.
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

export default MediaTranscriptViewer;
