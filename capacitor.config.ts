import type { CapacitorConfig } from "@capacitor/cli";

// App empaquetada para Android (y eventualmente iOS) a partir del mismo build web (dist/) que
// despliega Netlify — ver src/lib/apiBase.ts para el detalle de por qué las llamadas a las
// funciones de Netlify necesitan la URL absoluta del sitio acá adentro.
const config: CapacitorConfig = {
  appId: "com.fsrworkspace.app",
  appName: "FSR Workspace",
  webDir: "dist",
  android: {
    allowMixedContent: false,
  },
  plugins: {
    // Capacitor 8 trae su propio plugin nativo SystemBars que, por defecto ("css"), acolchona
    // el WebView lejos de la barra de estado y la de gestos y pinta ese hueco con el fondo gris
    // del tema Android — "native" deja que el WebView (y su fondo animado) se extienda debajo de
    // ambas barras de verdad, confiando en env(safe-area-inset-*) (ya usado en la app) en vez de
    // las variables CSS propias que inyecta el modo "css".
    SystemBars: {
      insetsHandling: "native",
    },
    // Sin esto, los recordatorios locales (ver src/lib/localReminders.ts) salen con el ícono
    // genérico de Android en vez del logo de la app. ic_stat_notify es la silueta monocromática
    // (mismo archivo que ya usa el launcher como "ic_launcher_monochrome", copiada a res/drawable
    // porque Android exige ese ícono chico ahí, no en res/mipmap) — es lo que se ve en la barra de
    // estado y en el encabezado de la notificación. No se fija iconColor: el acento de la app es
    // elegible por el usuario (--color-primary), no hay un color fijo "propio" que tenga sentido
    // hardcodear acá — Android ya se encarga de un tinte legible por su cuenta.
    LocalNotifications: {
      smallIcon: "ic_stat_notify",
    },
  },
};

export default config;
