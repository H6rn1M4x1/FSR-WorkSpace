import React from "react";
import { ExternalLink, FileDown, Loader2 } from "lucide-react";

// Una marca del documento de origen, para el punto clickeable de la franja lateral (ver
// `markers` más abajo) — alcanza con lo necesario para mostrar de qué archivo/texto es y para que
// DriveFolderVisualizer sepa a qué archivo + marca saltar al lado izquierdo.
export interface ResumenMarker {
  annotationId: string;
  fileId: string;
  fileName: string;
  text?: string;
}

// El "Resumen" de cada materia es un Google Doc real, no un documento casero: se crea solo la
// primera vez que hace falta (ver ensureSummaryGoogleDoc en DriveFolderVisualizer.tsx) adentro de
// la misma carpeta de Drive de la materia, y acá se embebe con el editor nativo de Google — se
// edita con el mismo editor de Google Docs (no un clon propio), y cada marca nueva que se hace en
// el documento de origen se inserta ahí mismo vía la API real de Google Docs.
export function MateriaSummaryPanel({
  darkMode,
  materiaName,
  googleDocFileId,
  isCreatingDoc,
  entryCount,
  onSaveAsPdf,
  isSavingPdf,
  jumpHeadingId,
  jumpSeq,
  markers,
  activeMarkerId,
  onMarkerClick,
}: {
  darkMode: boolean;
  materiaName: string;
  googleDocFileId: string | null;
  isCreatingDoc: boolean;
  entryCount: number;
  onSaveAsPdf: () => void;
  isSavingPdf: boolean;
  // Pide saltar a un párrafo puntual del Doc (clic en una marca del lado izquierdo, ver
  // DriveFolderVisualizer) — `jumpSeq` cambia en cada pedido nuevo así, aunque se pida saltar dos
  // veces seguidas al mismo lugar, el iframe igual se refresca para efectivamente saltar ahí (ver
  // el `key` de abajo).
  jumpHeadingId?: string | null;
  jumpSeq?: number;
  // Franja de puntitos a la izquierda del Doc — uno por cada marca de la materia (de cualquiera
  // de sus archivos), en el mismo orden en que aparecen en el documento. Cubre la otra dirección
  // de navegación (desde el Resumen hacia el archivo de origen): el iframe de Google Docs es de
  // otro sitio, así que no hay forma de interceptar un clic ahí adentro para mandar al usuario de
  // vuelta; esta franja vive en nuestro propio DOM y sí puede.
  markers?: ResumenMarker[];
  activeMarkerId?: string | null;
  onMarkerClick?: (marker: ResumenMarker) => void;
}) {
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
            {entryCount === 0 ? "Resaltá el documento de la izquierda para ir completando esto" : `${entryCount} ${entryCount === 1 ? "marca agregada" : "marcas agregadas"}`}
          </p>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          {googleDocFileId && (
            <a
              href={`https://docs.google.com/document/d/${googleDocFileId}/edit`}
              target="_blank"
              rel="noopener noreferrer"
              title="Abrir en Google Docs"
              className={btnClass}
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <button
            type="button"
            title="Guardar como PDF en Drive"
            disabled={isSavingPdf || !googleDocFileId}
            onClick={onSaveAsPdf}
            className={`${btnClass} disabled:opacity-30 disabled:cursor-not-allowed`}
          >
            {isSavingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex">
        {markers && markers.length > 0 && (
          <div
            className={`w-6 shrink-0 flex flex-col items-center gap-2 overflow-y-auto py-2.5 border-r ${
              darkMode ? "border-zinc-800" : "border-zinc-150"
            }`}
          >
            {markers.map((m, i) => (
              <button
                key={m.annotationId}
                type="button"
                onClick={() => onMarkerClick?.(m)}
                title={`${m.fileName}${m.text ? ` — "${m.text.slice(0, 80)}${m.text.length > 80 ? "…" : ""}"` : ""}`}
                aria-label={`Ir a la marca ${i + 1} (${m.fileName})`}
                className={`w-2 h-2 rounded-full shrink-0 transition-colors cursor-pointer ${
                  m.annotationId === activeMarkerId
                    ? "bg-primary"
                    : darkMode
                      ? "bg-zinc-700 hover:bg-zinc-500"
                      : "bg-slate-300 hover:bg-slate-400"
                }`}
              />
            ))}
          </div>
        )}
        <div className="flex-1 min-w-0 h-full">
          {googleDocFileId ? (
            <iframe
              key={`${googleDocFileId}-${jumpSeq || 0}`}
              src={`https://docs.google.com/document/d/${googleDocFileId}/edit?chrome=false&embedded=true${
                jumpHeadingId ? `#heading=${jumpHeadingId}` : ""
              }`}
              className="w-full h-full border-none"
              title={`Resumen — ${materiaName}`}
            />
          ) : (
            <div className={`w-full h-full flex flex-col items-center justify-center gap-2 text-center px-4 ${darkMode ? "text-zinc-500" : "text-zinc-400"}`}>
              {isCreatingDoc && <Loader2 className="w-5 h-5 animate-spin text-primary" />}
              <p className="text-xs font-semibold">
                {isCreatingDoc ? "Creando el Google Doc del Resumen…" : "Abrí un archivo y resaltá algo para empezar el Resumen"}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default MateriaSummaryPanel;
