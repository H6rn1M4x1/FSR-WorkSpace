import React, { useEffect, useRef, useState } from "react";
import { ExternalLink, FileDown, Loader2 } from "lucide-react";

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
  leftChromeHeightPx,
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
  // Alto real (medido, no estimado) de TODO lo que el visor de la izquierda tiene arriba de su
  // página (franja "Resaltado automático" + herramientas propias del visor) — para que la hoja del
  // Doc arranque a la misma altura que esa página (ver DriveFolderVisualizer).
  leftChromeHeightPx?: number;
}) {
  const btnClass = `p-1.5 rounded-full transition-all cursor-pointer ${
    darkMode ? "text-zinc-300 hover:bg-zinc-700" : "text-zinc-600 hover:bg-zinc-200"
  }`;

  // Alto real del propio header de acá (para el cálculo del espaciador de abajo).
  const headerRef = useRef<HTMLDivElement>(null);
  const [headerH, setHeaderH] = useState(0);
  useEffect(() => {
    if (!headerRef.current) return;
    const el = headerRef.current;
    const report = () => setHeaderH(el.offsetHeight);
    report();
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Google no tiene ningún parámetro de URL para que el editor arranque en un zoom puntual, ni el
  // iframe (de otro sitio) deja inyectarle CSS para ocultarle solo las reglas — así que se escala
  // el iframe ENTERO (texto, menú, barra, regla, todo) a `DOC_ZOOM` y se lo recorta con un
  // contenedor más chico, desplazándolo hacia arriba/izquierda lo suficiente como para tapar esa
  // franja. Acá se recorta SOLO el título y el menú (File/Edit/View/...) — la barra de herramientas
  // (fuente, tamaño, color, negrita, etc.) se deja visible a pedido, así que la regla, al estar
  // pegada justo debajo de esa barra, también queda visible: no hay forma de recortar una tira del
  // medio sin recortar también lo que está arriba de ella. `DOC_CHROME_TOP_PX`/`DOC_CHROME_LEFT_PX`
  // son una estimación del alto/ancho de esa franja al 100% nativo de Google — no algo medido en
  // esta sesión, así que puede necesitar un ajuste fino después de verlo en vivo.
  const DOC_ZOOM = 0.75;
  const DOC_CHROME_TOP_PX = 78;
  const DOC_CHROME_LEFT_PX = 22;
  const DOC_SIZE_BUFFER_PX = 40; // margen de sobra para no dejar un huequito si la estimación se queda corta
  // Como este panel ocupa solo la mitad de la pantalla, el ancho VISIBLE no alcanza para que Google
  // muestre la barra de herramientas completa — la colapsa (negrita, color, alineación, listas, etc.
  // quedan escondidos detrás del botón "⋮" de más opciones). El ancho nativo del iframe (antes de
  // escalarlo) ya es más grande que el panel visible por el zoom de abajo, pero no lo suficiente —
  // se le pone un piso generoso para que Google tenga lugar de sobra y no colapse nada, sea cual sea
  // el ancho real del panel (lo que sobra a la derecha simplemente no se ve, tapado por el recorte).
  const DOC_MIN_NATIVE_WIDTH_PX = 1600;

  // Para que la hoja del Doc arranque a la misma altura que la página del visor de la izquierda:
  // `leftChromeHeightPx` (medido de verdad, ver DriveFolderVisualizer) menos lo que este panel YA
  // tiene arriba (su propio header, medido acá arriba, más la franja de Google que queda visible —
  // toolbar+regla, esta última sí una ESTIMACIÓN porque Google es de otro origen y no se puede medir
  // desde acá) da lo que falta agregar como espacio vacío antes del iframe.
  const DOC_VISIBLE_CHROME_PX = 39;
  const spacerPx = Math.max(0, (leftChromeHeightPx || 0) - headerH - DOC_VISIBLE_CHROME_PX);

  return (
    <div className="w-full h-full flex flex-col min-h-0">
      <div
        ref={headerRef}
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

      {spacerPx > 0 && <div className="shrink-0" style={{ height: spacerPx }} />}

      <div className="flex-1 min-h-0 relative overflow-hidden">
        {googleDocFileId ? (
          <iframe
            key={`${googleDocFileId}-${jumpSeq || 0}`}
            src={`https://docs.google.com/document/d/${googleDocFileId}/edit?chrome=false&embedded=true${
              jumpHeadingId ? `#heading=${jumpHeadingId}` : ""
            }`}
            title={`Resumen — ${materiaName}`}
            style={{
              position: "absolute",
              border: "none",
              top: -(DOC_CHROME_TOP_PX * DOC_ZOOM),
              left: -(DOC_CHROME_LEFT_PX * DOC_ZOOM),
              width: `max(calc(${100 / DOC_ZOOM}% + ${DOC_CHROME_LEFT_PX + DOC_SIZE_BUFFER_PX}px), ${DOC_MIN_NATIVE_WIDTH_PX}px)`,
              height: `calc(${100 / DOC_ZOOM}% + ${DOC_CHROME_TOP_PX + DOC_SIZE_BUFFER_PX}px)`,
              transformOrigin: "top left",
              transform: `scale(${DOC_ZOOM})`,
            }}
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
  );
}

export default MateriaSummaryPanel;
