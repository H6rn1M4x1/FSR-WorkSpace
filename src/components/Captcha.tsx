import React, { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { netlifyFn } from "../lib/apiBase";

interface CaptchaProps {
  onVerify: (isValid: boolean) => void;
  darkMode?: boolean;
}

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement | string,
        options: {
          sitekey: string;
          callback: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
          theme?: "light" | "dark" | "auto";
        }
      ) => string;
      reset: (widgetId: string) => void;
    };
  }
}

const SITE_KEY = "0x4AAAAAAEDEtN-bEdb8eioL";

// Valida el token contra la API siteverify de Cloudflare del lado del servidor (función de
// Netlify, con la secret key — nunca expuesta acá) antes de confiar en la verificación. Sin
// esto, alcanzaba con llamar a onVerify(true) a mano desde las devtools, sin haber resuelto nada
// real, para saltearse el captcha por completo.
async function verifyTokenServerSide(token: string): Promise<boolean> {
  try {
    const res = await fetch(netlifyFn("/.netlify/functions/verify-turnstile"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return !!data.success;
  } catch {
    return false;
  }
}

// La app de escritorio (Electron) sirve el contenido bajo su propio esquema de protocolo
// (app://-, ver electron/main.cjs) en vez de un dominio https real — Cloudflare Turnstile valida
// el origen contra los dominios permitidos del sitekey, y un esquema de protocolo propio nunca
// puede matchear ahí (no es un tema de configuración: Turnstile no tiene forma de permitir
// "app://" como dominio). Intentar cargarlo ahí siempre termina en "no se pudo cargar la
// verificación" sin ningún reintento posible, así que directamente no se renderiza el widget en
// ese contexto — queda la verificación de Google en el propio login con Google como única
// barrera, igual que en cualquier app de escritorio instalada directamente por su dueño.
const isElectron =
  typeof window !== "undefined" &&
  Boolean((window as unknown as { FSR_ELECTRON?: boolean }).FSR_ELECTRON);

export default function Captcha({ onVerify, darkMode = true }: CaptchaProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const resolveTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [verifying, setVerifying] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  // DIAGNÓSTICO TEMPORAL (sacar en el próximo commit real): cuenta cuántas veces se crea el
  // widget y hace tictac desde la última vez, para ver en video si Turnstile se recrea solo
  // (algo lo remonta) o si se queda colgado en un único intento sin nunca resolver.
  const [debugAttempts, setDebugAttempts] = useState(0);
  const [debugSecondsSinceAttempt, setDebugSecondsSinceAttempt] = useState(0);
  const debugTickRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  const clearResolveTimeout = () => {
    if (resolveTimeoutRef.current) {
      clearTimeout(resolveTimeoutRef.current);
      resolveTimeoutRef.current = undefined;
    }
  };

  const renderTurnstile = () => {
    if (!containerRef.current || !window.turnstile) {
      setLoadFailed(true);
      return;
    }
    try {
      setLoadFailed(false);
      clearResolveTimeout();
      // DIAGNÓSTICO TEMPORAL
      setDebugAttempts((n) => n + 1);
      setDebugSecondsSinceAttempt(0);
      if (debugTickRef.current) clearInterval(debugTickRef.current);
      debugTickRef.current = setInterval(() => setDebugSecondsSinceAttempt((s) => s + 1), 1000);
      containerRef.current.innerHTML = "";
      const id = window.turnstile.render(containerRef.current, {
        sitekey: SITE_KEY,
        theme: darkMode ? "dark" : "light",
        callback: async (token: string) => {
          if (!token) return;
          clearResolveTimeout();
          setVerifying(true);
          const ok = await verifyTokenServerSide(token);
          setVerifying(false);
          onVerify(ok);
          // Un token que no pasó siteverify (vencido, reusado, o un valor inventado a mano) no
          // sirve para un segundo intento — hay que resolver el widget de nuevo.
          if (!ok) window.turnstile?.reset(id);
        },
        "expired-callback": () => {
          clearResolveTimeout();
          onVerify(false);
        },
        "error-callback": () => {
          clearResolveTimeout();
          setLoadFailed(true);
        },
      });
      // El widget puede quedar mostrando su "Verifying..." interno para siempre sin llamar a
      // ningún callback (visto en Android, probablemente con redes móviles lentas/inestables) —
      // sin este límite, el botón de Google queda deshabilitado para siempre sin ninguna forma
      // de recuperarse.
      resolveTimeoutRef.current = setTimeout(() => setLoadFailed(true), 20000);
    } catch {
      setLoadFailed(true);
    }
  };

  useEffect(() => {
    if (isElectron) {
      onVerify(true);
      return;
    }

    let isMounted = true;
    let pollInterval: ReturnType<typeof setInterval> | undefined;
    let giveUpTimer: ReturnType<typeof setTimeout> | undefined;

    const tryNow = (): boolean => {
      if (!isMounted || !window.turnstile || !containerRef.current) return false;
      renderTurnstile();
      return true;
    };

    if (!tryNow()) {
      // El script (cargado en index.html) puede tardar en llegar — se reintenta cada 300ms en
      // vez de chequear una sola vez, para no depender de que justo esté listo en el primer
      // render. Si a los 8s sigue sin aparecer, recién ahí se asume que falló.
      pollInterval = setInterval(() => {
        if (tryNow() && pollInterval) clearInterval(pollInterval);
      }, 300);
      giveUpTimer = setTimeout(() => {
        if (pollInterval) clearInterval(pollInterval);
        if (isMounted && !window.turnstile) setLoadFailed(true);
      }, 8000);
    }

    return () => {
      isMounted = false;
      if (pollInterval) clearInterval(pollInterval);
      if (giveUpTimer) clearTimeout(giveUpTimer);
      clearResolveTimeout();
      if (debugTickRef.current) clearInterval(debugTickRef.current); // DIAGNÓSTICO TEMPORAL
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [darkMode]);

  if (isElectron) {
    return (
      <p className="w-full text-center text-[10px] text-slate-400 dark:text-zinc-500 font-medium">
        La verificación de seguridad no aplica en la app de escritorio.
      </p>
    );
  }

  return (
    <div className="w-full flex flex-col items-center justify-center">
      {!loadFailed ? (
        <div className="w-full flex flex-col items-center gap-1.5">
          <div className="w-full min-h-[65px] flex items-center justify-center">
            <div ref={containerRef} className="w-full flex justify-center" />
          </div>
          {verifying && (
            <div className="flex items-center gap-1.5 text-[10px] text-slate-400 dark:text-zinc-500">
              <Loader2 className="w-3 h-3 animate-spin" />
              Verificando...
            </div>
          )}
          {/* DIAGNÓSTICO TEMPORAL — sacar en el próximo commit real */}
          <div className="text-[10px] text-slate-400 dark:text-zinc-500 font-mono font-bold">
            [debug] intento #{debugAttempts} · {debugSecondsSinceAttempt}s desde el último intento
          </div>
        </div>
      ) : (
        <div
          className={`w-full p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 shadow-xs select-none ${
            darkMode
              ? "bg-[#18181b]/90 border-zinc-800 text-zinc-100"
              : "bg-white border-slate-200 text-slate-800"
          }`}
        >
          <div>
            <span className="block text-xs font-bold">No se pudo completar la verificación</span>
            <span className="block text-[10px] text-slate-400 dark:text-zinc-500 font-medium">
              Revisá tu conexión e intentá de nuevo
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setLoadFailed(false);
              renderTurnstile();
            }}
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-primary text-white hover:bg-primary/90 transition-all cursor-pointer shrink-0"
          >
            Reintentar
          </button>
        </div>
      )}
    </div>
  );
}
