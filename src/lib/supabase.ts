import { createClient, type User } from "@supabase/supabase-js";
import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { App as CapacitorApp } from "@capacitor/app";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://pfqlpmvwpsfpuxwunnpz.supabase.co";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_48cPYVmkUvyciTujd5YKkA_IFnWn6zn";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

// Google scopes your app needs for Drive/Gmail/Calendar/Tasks/Fit features.
// These are requested through Supabase's Google provider (configured in the Supabase dashboard).
const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/drive",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/spreadsheets",
  // gmail.modify = leer + enviar + modificar labels/archivar/papelera (todo salvo el borrado
  // permanente que se salta la Papelera, que esta app no usa) — superset de gmail.readonly +
  // gmail.send por separado, así que reemplaza a los dos en vez de sumarse como un tercer scope.
  "https://www.googleapis.com/auth/gmail.modify",
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/tasks",
  "https://www.googleapis.com/auth/documents",
  "https://www.googleapis.com/auth/fitness.activity.read",
  "https://www.googleapis.com/auth/fitness.location.read",
  "https://www.googleapis.com/auth/user.birthday.read",
].join(" ");

// En la web, Supabase redirige el login a esta misma URL (window.location.origin) y nosotros
// la leemos de vuelta de window.location.href. Adentro del APK no hay ninguna URL http a la que
// volver — Android no "es" fsrworkspace.netlify.app — así que en su lugar se usa este esquema
// propio, registrado como intent-filter en AndroidManifest.xml (acción VIEW, scheme
// "com.fsrworkspace.app", host "login-callback"). Hay que agregar esta misma URL como "Redirect
// URL" en el dashboard de Supabase (Authentication > URL Configuration) para que Google/Supabase
// acepten redirigir ahí.
const NATIVE_GOOGLE_REDIRECT_URL = "com.fsrworkspace.app://login-callback";

export const googleSignIn = async () => {
  if (Capacitor.isNativePlatform()) {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        scopes: GOOGLE_SCOPES,
        queryParams: {
          access_type: "offline",
          prompt: "consent",
        },
        redirectTo: NATIVE_GOOGLE_REDIRECT_URL,
        // Sin esto, el SDK intenta navegar window.location acá mismo, adentro del WebView de la
        // app — y ESE es justamente el contexto que Google bloquea ("disallowed_useragent"). Con
        // skipBrowserRedirect devuelve la URL sin navegar, y la abrimos nosotros en el navegador
        // in-app de Capacitor (Browser.open), que Google sí reconoce como un navegador real.
        skipBrowserRedirect: true,
      },
    });
    if (error) throw error;
    if (data.url) {
      await Browser.open({ url: data.url });
    }
    return data;
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      scopes: GOOGLE_SCOPES,
      queryParams: {
        access_type: "offline", // needed to get a refresh token for Drive/Gmail
        prompt: "consent",
      },
      redirectTo: window.location.origin,
    },
  });
  if (error) throw error;
  return data;
};

// Se llama una sola vez al arrancar la app empaquetada (ver App.tsx) para capturar la vuelta del
// navegador in-app tras el login: Android entrega la URL de NATIVE_GOOGLE_REDIRECT_URL completa,
// con los tokens en el fragmento (#access_token=...&refresh_token=...), igual que hace Supabase
// en la web dentro de window.location.hash — acá simplemente no hay un window.location que leer,
// así que se arma la sesión a mano con esos mismos tokens.
export const initNativeGoogleAuthListener = () => {
  if (!Capacitor.isNativePlatform()) return;
  CapacitorApp.addListener("appUrlOpen", async ({ url }) => {
    if (!url.startsWith(NATIVE_GOOGLE_REDIRECT_URL)) return;
    try {
      const [beforeFragment, fragment = ""] = url.split("#");
      const queryString = beforeFragment.includes("?") ? beforeFragment.split("?")[1] : "";
      const fragmentParams = new URLSearchParams(fragment);
      const queryParams = new URLSearchParams(queryString);

      // Un refresco silencioso (prompt=none) que Google no puede resolver sin interacción real
      // vuelve con un error acá en vez de tokens — sin detectarlo, triggerSilentReauth lo
      // reintentaría cada 2 minutos en loop, abriendo y cerrando el navegador in-app sin parar.
      const oauthError = fragmentParams.get("error") || queryParams.get("error");
      if (oauthError) {
        try {
          localStorage.setItem(REAUTH_BLOCKED_KEY, String(Date.now()));
          localStorage.setItem(REAUTH_NOTICE_PENDING_KEY, "1");
          sessionStorage.removeItem(REDIRECT_PENDING_KEY);
        } catch (_) {}
        return;
      }

      const access_token = fragmentParams.get("access_token");
      const refresh_token = fragmentParams.get("refresh_token");
      if (access_token && refresh_token) {
        await supabase.auth.setSession({ access_token, refresh_token });
      }
      // setSession() arma la sesión de Supabase a mano a partir de access_token/refresh_token,
      // pero NO acepta provider_token como parámetro, así que el valor que onAuthStateChange
      // emite después nunca lo trae (ver GoTrueClient: provider_token solo se emite en el
      // flujo de detección automática por URL, no al reconstruir una sesión con setSession).
      // Sin esto, en nativo el token de Google (Drive/Calendar/Facultad) nunca se cacheaba —
      // ni al conectar por primera vez ni al reconectar — y todo lo que depende de él fallaba
      // siempre, no solo cuando vencía.
      cacheProviderToken(fragmentParams.get("provider_token"));
    } finally {
      await Browser.close().catch(() => {});
    }
  });
};

export const emailLogin = async (email: string, password: string) => {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user;
};

export const emailRegister = async (email: string, password: string) => {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  return data.user;
};

export const sendVerificationEmail = async (): Promise<void> => {
  const { data } = await supabase.auth.getUser();
  if (!data.user?.email) throw new Error("No hay usuario autenticado en Supabase.");
  const { error } = await supabase.auth.resend({ type: "signup", email: data.user.email });
  if (error) throw error;
};

export const logout = async () => {
  await supabase.auth.signOut();
};

// The Google access token (for Drive/Gmail/Calendar calls) lives on the session's provider_token
// Google access tokens expire (~1 hour) and Supabase doesn't refresh them automatically.
// Supabase's provider_token is ALSO only returned right after the OAuth redirect — on
// any later page load or session refresh it comes back empty, even if the token itself
// is technically still valid. We cache it in localStorage so it survives reloads for the
// rest of its natural lifetime, instead of silently disappearing on every refresh.
const GOOGLE_TOKEN_CACHE_KEY = "liquid_google_access_token";
const GOOGLE_TOKEN_FETCHED_AT_KEY = "liquid_google_access_token_fetched_at";

const cacheProviderToken = (token: string | null | undefined) => {
  try {
    if (token) {
      localStorage.setItem(GOOGLE_TOKEN_CACHE_KEY, token);
      localStorage.setItem(GOOGLE_TOKEN_FETCHED_AT_KEY, String(Date.now()));
      // Un token fresco significa que Google volvió a confiar en nosotros (ya sea por un
      // refresco silencioso que sí funcionó, o porque el usuario reconectó la cuenta a mano) —
      // se levanta el bloqueo de reintentos silenciosos si había uno puesto.
      localStorage.removeItem(REAUTH_BLOCKED_KEY);
    }
  } catch (_) {}
};

const readCachedProviderToken = (): string | null => {
  try {
    return localStorage.getItem(GOOGLE_TOKEN_CACHE_KEY);
  } catch (_) {
    return null;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  const { data } = await supabase.auth.getSession();
  return data.session?.provider_token ?? readCachedProviderToken();
};

// Versión síncrona: solo el valor cacheado (el provider_token "vivo" de la sesión únicamente
// está disponible justo después del redirect de OAuth, así que para una lectura inmediata sin
// esperar un round-trip async el caché es la única fuente posible — y es además la fuente que
// ya usa el resto de la app para sobrevivir recargas, según el comentario de arriba). Pensada
// para inicializar el estado de un componente (useState(() => getAccessTokenSync())) sin la
// ventana de carga de esperar la promesa de getAccessToken().
export const getAccessTokenSync = (): string | null => {
  return readCachedProviderToken();
};

// Google access tokens expire (~1 hour) and Supabase doesn't refresh them automatically.
// This silently re-runs the Google OAuth flow with prompt=none, so if the browser still
// has an active Google session it comes back with a fresh token without showing any
// consent screen — no need to manually log out and back in.
export const silentGoogleReauth = async (): Promise<void> => {
  // Esto lo dispara tanto el camino reactivo (un 401 real de Drive detectado mientras el
  // usuario está mirando esa pantalla — ver triggerSilentReauth en workspace.ts/
  // DriveFolderVisualizer.tsx/AppointmentsView.tsx) como el chequeo periódico de
  // ensureBackgroundTokenRefresh, que en nativo también corre con la app visible (no solo
  // oculta, como en la web). En ambos casos el navegador in-app que se abre acá es breve (con
  // prompt=none, Google ni muestra la pantalla de consentimiento si la sesión sigue activa) y
  // mejor que fallar y mandar a reconectar a mano desde Ajustes — pero por eso mismo
  // ensureBackgroundTokenRefresh evita a propósito disparar esto en el instante exacto en que
  // el usuario reabre la app (ver el comentario junto a su listener de "visibilitychange"): ni
  // el camino reactivo ni el chequeo periódico corren justo ahí.
  if (Capacitor.isNativePlatform()) {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        scopes: GOOGLE_SCOPES,
        queryParams: {
          access_type: "offline",
          prompt: "none",
        },
        redirectTo: NATIVE_GOOGLE_REDIRECT_URL,
        skipBrowserRedirect: true,
      },
    });
    if (error) throw error;
    if (data.url) {
      await Browser.open({ url: data.url });
    }
    return;
  }
  await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      scopes: GOOGLE_SCOPES,
      queryParams: {
        access_type: "offline",
        prompt: "none",
      },
      // Mismo redirectTo exacto que usa el login normal (googleSignIn, más abajo): si el
      // allow-list de Supabase solo tiene registrado el origin (sin barra final ni query),
      // usar window.location.href acá podía no calzar y hacer que el round-trip fallara en
      // silencio, sin refrescar nada.
      redirectTo: window.location.origin,
    },
  });
};

const TOKEN_MAX_AGE_MS = 50 * 60 * 1000; // refrescar antes de los ~60 min reales de vida
const REDIRECT_PENDING_KEY = "google_silent_reauth_pending";
const LAST_ATTEMPT_KEY = "google_silent_reauth_last_attempt";
// Si Google no puede renovar en silencio (por ejemplo, exige elegir cuenta o volver a dar
// consentimiento), reintentarlo sin pausa recargaría la página en loop sin arreglar nada. Este
// enfriamiento evita ese loop: después de un intento, hay que esperar este tiempo antes de
// volver a probar uno nuevo.
const REAUTH_COOLDOWN_MS = 2 * 60 * 1000;
// Si Google ya contestó una vez con "interaction_required" (el usuario tiene que elegir cuenta o
// volver a dar consentimiento a mano), reintentar con prompt=none está condenado a fallar de
// nuevo — sin esto, cada 2 minutos (o apenas se detecta un 401 de Drive) la pestaña entera se
// navegaba sola hacia Google y volvía con un error en la URL, interrumpiendo al usuario sin
// arreglar nada. Con este flag, en vez de reintentar en loop, se corta ahí y se deja el cartel
// normal de "Iniciar sesión con Google" para que lo resuelva con un clic cuando quiera. El
// bloqueo expira solo (ver REAUTH_BLOCKED_TTL_MS): un "interaction_required" de una sola vez
// (p. ej. un hipo transitorio del navegador in-app) no debe dejar los reintentos automáticos
// apagados para siempre — eso era lo que, combinado con el refresco en segundo plano restringido
// a la pestaña oculta, terminaba obligando a reconectar a mano una y otra vez en sesiones largas.
const REAUTH_BLOCKED_KEY = "google_silent_reauth_blocked";
const REAUTH_BLOCKED_TTL_MS = 30 * 60 * 1000;
const REAUTH_NOTICE_PENDING_KEY = "google_silent_reauth_notice_pending";

// Google puede devolver el refresco silencioso con un error en la URL (?error=interaction_required
// y/o #error=interaction_required) en vez de un token. Si eso queda sin consumir, el usuario ve
// una URL rota y, peor, cada intento posterior repite el mismo ida-y-vuelta fallido. Se corre una
// sola vez, al cargar este módulo (antes de que React pinte nada), para limpiar la URL y cortar
// los reintentos silenciosos hasta que el usuario reconecte la cuenta a mano.
const consumeOAuthErrorFromUrl = () => {
  if (typeof window === "undefined") return;
  try {
    const hasError = /[?&#]error=/.test(window.location.search) || /[?&#]error=/.test(window.location.hash);
    if (!hasError) return;
    localStorage.setItem(REAUTH_BLOCKED_KEY, String(Date.now()));
    localStorage.setItem(REAUTH_NOTICE_PENDING_KEY, "1");
    sessionStorage.removeItem(REDIRECT_PENDING_KEY);
    window.history.replaceState(null, "", window.location.pathname);
  } catch (_) {}
};
consumeOAuthErrorFromUrl();

// Para que la UI (App.tsx) avise una sola vez que hace falta reconectar Google, en vez de que el
// usuario note que Drive dejó de funcionar sin ninguna explicación.
export const consumeGoogleReauthNotice = (): boolean => {
  try {
    if (localStorage.getItem(REAUTH_NOTICE_PENDING_KEY)) {
      localStorage.removeItem(REAUTH_NOTICE_PENDING_KEY);
      return true;
    }
  } catch (_) {}
  return false;
};

const tokenAgeMs = (): number => {
  try {
    const fetchedAt = Number(localStorage.getItem(GOOGLE_TOKEN_FETCHED_AT_KEY) || 0);
    return fetchedAt ? Date.now() - fetchedAt : Infinity;
  } catch {
    return Infinity;
  }
};

// Exportada para que quien detecte un 401 de Google en una llamada puntual (por ejemplo,
// WorkspaceService.uploadFileToDrive) pueda disparar el refresco ahora mismo en vez de
// esperar al próximo chequeo periódico, aunque la llamada en curso ya no se pueda completar
// (la pestaña va a navegar y volver). Devuelve false si no disparó nada (ya hay uno en curso,
// o ya se intentó hace poco y no ayudó) — en ese caso el que llama debería ofrecer reconectar
// a mano en vez de asumir que esto lo va a arreglar solo.
//
// Un 401 reactivo (detectado en medio de una llamada mientras el usuario está mirando esa
// misma pantalla) es justo el peor momento para esto: en la web, silentGoogleReauth navega la
// pestaña ACTUAL a Google y vuelve — el usuario lo percibe como que "la página se reinició
// sola"; en nativo, abre un navegador in-app (Browser.open) que, aunque sea breve, el usuario
// ve aparecer y tiene que esperar a que cierre. Reportado varias veces como molesto. El chequeo
// periódico (ensureBackgroundTokenRefresh más abajo) ya corre este mismo refresco de forma
// seguramente invisible (nativo con la app visible pero fuera de una interacción puntual del
// usuario, o web solo con la pestaña oculta) bastante antes de que el token llegue a vencer, así
// que es la única llamada que puede pedir el disparo real pasando allowVisible — todo el resto
// (un 401 reactivo) se queda solo con el cartel de "reconectá tu cuenta" en vez de intentar algo
// que el usuario va a notar.
export const triggerSilentReauth = (opts?: { allowVisible?: boolean }): boolean => {
  if (!opts?.allowVisible) return false;
  try {
    const blockedAt = Number(localStorage.getItem(REAUTH_BLOCKED_KEY) || 0);
    if (blockedAt && Date.now() - blockedAt < REAUTH_BLOCKED_TTL_MS) return false; // Google pidió interacción manual hace poco
    if (sessionStorage.getItem(REDIRECT_PENDING_KEY)) return false; // ya hay uno en curso
    const lastAttempt = Number(sessionStorage.getItem(LAST_ATTEMPT_KEY) || 0);
    if (Date.now() - lastAttempt < REAUTH_COOLDOWN_MS) return false; // ya se probó hace poco
    sessionStorage.setItem(REDIRECT_PENDING_KEY, "1");
    sessionStorage.setItem(LAST_ATTEMPT_KEY, String(Date.now()));
  } catch {}
  silentGoogleReauth().catch(() => {
    try {
      sessionStorage.removeItem(REDIRECT_PENDING_KEY);
    } catch {}
  });
  return true;
};

let backgroundRefreshStarted = false;
// El access token de Google (provider_token) dura ~1 hora y Supabase no lo renueva solo, así
// que sin esto cualquier llamada a Drive después de esa hora fallaba con 401 y obligaba a
// reconectar la cuenta a mano. Esto arranca (una sola vez) un chequeo periódico que lo refresca
// en segundo plano antes de que venza. En la web, SOLO mientras la pestaña está oculta — ahí
// silentGoogleReauth navega la propia pestaña, y antes había un "respaldo" que, pasados ~55 min
// sin pasar a segundo plano ni una vez, forzaba esa misma recarga igual con la pestaña visible,
// interrumpiendo al usuario a mitad de uso. En nativo (la app empaquetada) silentGoogleReauth NO
// recarga nada — abre y cierra un navegador in-app aparte sin tocar la pantalla actual — así que
// ahí el refresco corre también con la app visible: sin esto, una sección que se usa de forma
// continua durante más de una hora (como leer apuntes en "Facultad") vencía el token en plena
// vista sin que este chequeo lo salvara, dejando todo en manos del camino reactivo justo en el
// peor momento (una sesión larga y activa). Si el token igual se vence sin haber podido
// renovarse acá, queda en manos del camino reactivo (triggerSilentReauth llamado por quien
// detecta un 401 real de Drive, en workspace.ts/DriveFolderVisualizer.tsx/AppointmentsView.tsx).
const ensureBackgroundTokenRefresh = () => {
  if (backgroundRefreshStarted || typeof window === "undefined") return;
  backgroundRefreshStarted = true;

  const maybeRefresh = () => {
    if (!readCachedProviderToken()) return;
    if (!Capacitor.isNativePlatform() && document.visibilityState !== "hidden") return;
    if (tokenAgeMs() > TOKEN_MAX_AGE_MS) {
      triggerSilentReauth({ allowVisible: true });
    }
  };

  // En nativo, "visibilitychange" dispara apenas el usuario vuelve a abrir la app — si el token
  // ya estaba vencido, eso significa abrir el navegador in-app (Browser.open, ver
  // silentGoogleReauth) en el instante exacto en que la app recién aparece en pantalla: un
  // flash de una pantalla de Google/Supabase sin ninguna explicación, reportado por el usuario
  // como molesto. El chequeo periódico de abajo (cada 5 min) ya corre igual con la app visible
  // en nativo (ver el comentario de arriba) y suele adelantarse a esto; si igual llega a
  // vencerse mientras la app estuvo en segundo plano, se refresca en el próximo tick en vez de
  // justo al reabrir, bastante antes de que el token realmente se necesite para algo. En la web
  // sí hace falta reaccionar a este evento (es la única señal de "la pestaña se ocultó").
  document.addEventListener("visibilitychange", () => {
    if (Capacitor.isNativePlatform()) return;
    maybeRefresh();
  });
  setInterval(maybeRefresh, 5 * 60 * 1000);
};

// Firebase's `User` object exposes uid/displayName/photoURL. The app has ~70 call sites
// relying on that exact shape, so instead of touching every file we adapt the Supabase
// user into the same shape. `FirebaseLikeUser` is what the rest of the app should keep using.
export type FirebaseLikeUser = User & {
  uid: string;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
};

const toFirebaseLikeUser = (user: User): FirebaseLikeUser => ({
  ...user,
  uid: user.id,
  displayName: (user.user_metadata?.full_name || user.user_metadata?.name || null) as string | null,
  photoURL: (user.user_metadata?.avatar_url || user.user_metadata?.picture || null) as string | null,
  emailVerified: !!user.email_confirmed_at,
});

// Lightweight stand-in for Firebase's `auth.currentUser`, kept in sync via initAuth below.
export const auth: { currentUser: FirebaseLikeUser | null } = { currentUser: null };

// En el Electron de escritorio, cuando Windows arranca y abre la app solo (ver electron/main.cjs,
// app.setLoginItemSettings), la red todavía puede no estar lista en el primer instante. Sin esto,
// el primer getSession() de más abajo podía intentar refrescar un token vencido, fallar por falta
// de red, y terminar mostrando la pantalla de login aunque la sesión guardada siguiera siendo
// válida — el usuario lo reportó como "la sesión se cierra sola" al reiniciar la PC.
function waitForNetworkIfElectron(timeoutMs: number): Promise<void> {
  const isElectron = typeof window !== "undefined" && Boolean((window as unknown as { FSR_ELECTRON?: boolean }).FSR_ELECTRON);
  if (!isElectron || typeof navigator === "undefined" || navigator.onLine) return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.removeEventListener("online", finish);
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    window.addEventListener("online", finish);
  });
}

export const initAuth = (
  onAuthSuccess?: (user: FirebaseLikeUser, token: string | null) => void,
  onAuthFailure?: () => void
) => {
  // Se llega hasta acá después de cualquier redirect (incluido el del refresco silencioso), así
  // que esta primera resolución de la sesión siempre libera el flag de "hay uno en curso",
  // haya salido bien o mal, para no dejar el refresco bloqueado el resto de la pestaña.
  try {
    sessionStorage.removeItem(REDIRECT_PENDING_KEY);
  } catch {}

  waitForNetworkIfElectron(15000).then(() =>
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        const u = toFirebaseLikeUser(data.session.user);
        auth.currentUser = u;
        cacheProviderToken(data.session.provider_token);
        ensureBackgroundTokenRefresh();
        onAuthSuccess?.(u, data.session.provider_token ?? readCachedProviderToken());
      } else {
        auth.currentUser = null;
        onAuthFailure?.();
      }
    })
  );

  const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
    if (session?.user) {
      const u = toFirebaseLikeUser(session.user);
      auth.currentUser = u;
      cacheProviderToken(session.provider_token);
      ensureBackgroundTokenRefresh();
      onAuthSuccess?.(u, session.provider_token ?? readCachedProviderToken());
    } else {
      auth.currentUser = null;
      onAuthFailure?.();
    }
  });

  return () => listener.subscription.unsubscribe();
};
