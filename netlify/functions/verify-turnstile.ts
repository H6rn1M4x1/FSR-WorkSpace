import type { Handler } from "@netlify/functions";

// La app empaquetada (Android/Electron, ver src/lib/apiBase.ts) llama a esta función con la URL
// absoluta de Netlify en vez de una ruta relativa, porque ahí el WebView no está parado en ese
// dominio — eso hace que el fetch sea cross-origin, y el navegador manda un preflight OPTIONS
// antes del POST real. Sin estos headers (y sin responder ese OPTIONS), el preflight fallaba, el
// fetch nunca llegaba a mandar el token, y el catch de abajo lo trataba como "no verificado" —
// reseteando el widget de Turnstile en un bucle infinito. En la web no se nota porque ahí el
// fetch es mismo-origen y el navegador ni manda el preflight.
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

// Valida del lado del servidor el token que entrega el widget de Cloudflare Turnstile en el
// login (src/components/Captcha.tsx). Sin esto, "verificado" era un booleano puramente
// client-side: cualquiera con las devtools abiertas podía llamar a onVerify(true) a mano sin
// haber resuelto nada real, dejando a Turnstile como pura decoración. La secret key SOLO vive acá
// (variable de entorno de Netlify) — nunca se expone al cliente, a diferencia del site key.
export const handler: Handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: CORS_HEADERS, body: "" };
  }

  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers: CORS_HEADERS,
      body: JSON.stringify({ success: false, error: "method_not_allowed" }),
    };
  }

  const TURNSTILE_SECRET_KEY = process.env.TURNSTILE_SECRET_KEY;
  if (!TURNSTILE_SECRET_KEY) {
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({ success: false, error: "server_misconfigured" }),
    };
  }

  let token: string | undefined;
  try {
    token = JSON.parse(event.body || "{}").token;
  } catch {
    return {
      statusCode: 400,
      headers: CORS_HEADERS,
      body: JSON.stringify({ success: false, error: "invalid_body" }),
    };
  }
  if (!token || typeof token !== "string") {
    return {
      statusCode: 400,
      headers: CORS_HEADERS,
      body: JSON.stringify({ success: false, error: "missing_token" }),
    };
  }

  // La IP del visitante (si Netlify la expone) ayuda a Cloudflare a detectar abuso, pero no es
  // obligatoria para que siteverify funcione.
  const remoteIp = event.headers["x-nf-client-connection-ip"] || event.headers["client-ip"];

  try {
    const verifyRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: TURNSTILE_SECRET_KEY,
        response: token,
        ...(remoteIp ? { remoteip: remoteIp } : {}),
      }),
    });
    const data = await verifyRes.json();
    if (data.success) {
      return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ success: true }) };
    }
    return {
      statusCode: 200,
      headers: CORS_HEADERS,
      body: JSON.stringify({ success: false, error: "verification_failed", codes: data["error-codes"] || [] }),
    };
  } catch (err: any) {
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({ success: false, error: err?.message || String(err) }),
    };
  }
};
