const { app, BrowserWindow, shell, ipcMain, Tray, Menu, screen, nativeImage, session, globalShortcut, dialog } = require("electron");
const path = require("path");
const fs = require("fs");
const { execFile } = require("child_process");
// "electron-serve" es un paquete ESM puro ("type": "module") — al bundlearlo con esbuild a CJS,
// un require() directo trae el namespace del módulo (con el export default colgando de
// ".default"), no la función en sí, a diferencia de un "import serve from" en código ESM real.
const serve = require("electron-serve").default;
const { autoUpdater } = require("electron-updater");

// Sirve el mismo dist/ que genera "vite build" (el que también sube a Netlify) detrás de un
// protocolo local (app://-) en vez de file://, así las rutas absolutas ("/assets/...") del build
// resuelven igual que en la web real.
const loadURL = serve({ directory: path.join(__dirname, "..", "dist") });

let mainWindow;
let dockWindow;
let tray;

// Por default, cerrar la ventana principal (la X) la esconde en vez de cerrar la app entera —
// así el dock flotante y el ícono de la bandeja siguen vivos. Solo "Salir" del menú de la bandeja
// (o quitAndInstall de una actualización) debe cerrar todo de verdad.
app.isQuitting = false;

// Sin esto, dos lanzamientos casi simultáneos (típico al reiniciar Windows: el arranque
// automático via setLoginItemSettings puede solaparse con un doble-click manual, un acceso
// directo viejo, o el propio Windows disparando el inicio dos veces) terminan siendo DOS
// procesos completos, cada uno con su PROPIO cliente de Supabase apuntando al mismo
// localStorage — ambos arrancan intentando refrescar el mismo refresh token guardado al mismo
// tiempo, y como Supabase rota el refresh token (de un solo uso), el segundo en llegar pisa al
// primero con un error de "token ya usado", invalidando la sesión de verdad. Esto es la MISMA
// carrera que ya se había identificado y resuelto a nivel de ventanas (el dock no tiene su
// propio cliente, ver src/main.tsx) pero a nivel de PROCESO seguía abierta, porque nada impedía
// que arrancara una segunda instancia completa. Quedarse con el lock de instancia única la cierra
// del todo: la segunda instancia se aborta antes de tocar Supabase o crear ninguna ventana.
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

// Busca actualizaciones contra el "generic" feed de package.json#build.publish (los archivos
// latest.yml + instalador que sube cada build a public/downloads/win/, servidos por Netlify) —
// ver electron:build:win en package.json. No instala sola: descarga y avisa, y el usuario decide
// desde Configuración cuándo reiniciar para aplicarla (quitAndInstall).
autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = false;

function sendUpdateStatus(status, extra) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("app-update-status", { status, ...extra });
  }
}

autoUpdater.on("checking-for-update", () => sendUpdateStatus("checking"));
autoUpdater.on("update-available", (info) => sendUpdateStatus("available", { version: info.version }));
autoUpdater.on("update-not-available", () => sendUpdateStatus("not-available"));
autoUpdater.on("error", (err) => sendUpdateStatus("error", { message: String(err && err.message ? err.message : err) }));
autoUpdater.on("download-progress", (p) => sendUpdateStatus("downloading", { percent: Math.round(p.percent) }));
autoUpdater.on("update-downloaded", (info) => sendUpdateStatus("downloaded", { version: info.version }));

ipcMain.handle("app-check-for-updates", () => autoUpdater.checkForUpdates().catch((err) => sendUpdateStatus("error", { message: String(err) })));
ipcMain.handle("app-quit-and-install", () => {
  app.isQuitting = true;
  autoUpdater.quitAndInstall();
});
ipcMain.handle("app-get-version", () => app.getVersion());

// ---------------------------------------------------------------------------------------------
// Dock flotante (ver src/components/DockApp.tsx, src/lib/dockSnapshot.ts y
// src/services/notificationService.ts). Es una segunda BrowserWindow, sin bordes y transparente,
// que carga la MISMA app (mismo dist/, mismo origen "app://-") con "?mode=dock" en la URL — así
// comparte sesión/localStorage con la ventana principal sin tener que duplicar el login.
// ---------------------------------------------------------------------------------------------
const DOCK_DEFAULT_SIZE = { width: 200, height: 40 };

// En qué monitor va el dock (punto 6 pedido por el usuario) — se guarda en un JSON propio en vez
// de depender de localStorage (eso vive del lado del renderer, y acá hace falta leerlo ANTES de
// crear la ventana, desde el proceso principal). getPath() necesita que la app ya esté lista, así
// que la ruta se arma recién cuando hace falta en vez de una sola vez al cargar el archivo.
function getDockPrefsPath() {
  return path.join(app.getPath("userData"), "dock-prefs.json");
}

function readDockPrefs() {
  try {
    return JSON.parse(fs.readFileSync(getDockPrefsPath(), "utf-8"));
  } catch {
    return {};
  }
}

function writeDockPrefs(prefs) {
  try {
    const prefsPath = getDockPrefsPath();
    fs.mkdirSync(path.dirname(prefsPath), { recursive: true });
    fs.writeFileSync(prefsPath, JSON.stringify(prefs));
  } catch {
    // Si no se pudo guardar, el dock simplemente vuelve al monitor principal la próxima vez —
    // no es crítico como para interrumpir nada.
  }
}

function getDockDisplay() {
  const prefs = readDockPrefs();
  const displays = screen.getAllDisplays();
  const found = prefs.displayId ? displays.find((d) => d.id === prefs.displayId) : null;
  return found || screen.getPrimaryDisplay();
}

// Siempre pegado al borde superior (y=0), colapsado o expandido — el panel expandido es "el dock
// cerrado, pero más grande", no una tarjeta aparte flotando con un margen debajo (ver DockApp.tsx).
function positionDockWindow(win, width, height) {
  const display = getDockDisplay();
  const { x: areaX, y: areaY, width: areaWidth } = display.workArea;
  const x = Math.round(areaX + (areaWidth - width) / 2);
  win.setBounds({ x, y: areaY, width, height }, true);
}

// Reintenta un rato antes de resignarse a la pantalla principal — SOLO para el posicionamiento
// de arranque (ver positionDockWindowOnStartup). Un monitor externo (HDMI/DisplayPort, dock de
// notebook) puede tardar varios segundos más que la propia app en aparecer para Windows después
// de un reinicio real: si la app arranca sola con el inicio de sesión (ver openAtLogin más abajo)
// y se posiciona apenas arranca Electron, screen.getAllDisplays() todavía no incluye ese monitor
// y la preferencia guardada (punto 6 pedido por el usuario) se pierde en silencio, aunque el
// archivo de prefs siga teniendo el id correcto. Elegir la pantalla A MANO después (dock-set-display
// más abajo) nunca pasa por acá: en ese momento los monitores ya están listos, por eso "funciona
// hasta que reinicio".
function waitForPreferredDisplay(displayId, retriesLeft = 16) {
  return new Promise((resolve) => {
    const tryFind = (remaining) => {
      const found = screen.getAllDisplays().find((d) => d.id === displayId);
      if (found || remaining <= 0) {
        resolve(found || null);
        return;
      }
      setTimeout(() => tryFind(remaining - 1), 500);
    };
    tryFind(retriesLeft);
  });
}

async function positionDockWindowOnStartup(win, width, height) {
  const prefs = readDockPrefs();
  let display = screen.getPrimaryDisplay();
  if (prefs.displayId) {
    display = (await waitForPreferredDisplay(prefs.displayId)) || screen.getPrimaryDisplay();
  }
  if (win.isDestroyed()) return;
  const { x: areaX, y: areaY, width: areaWidth } = display.workArea;
  const x = Math.round(areaX + (areaWidth - width) / 2);
  win.setBounds({ x, y: areaY, width, height }, true);
}

function createDockWindow() {
  dockWindow = new BrowserWindow({
    width: DOCK_DEFAULT_SIZE.width,
    height: DOCK_DEFAULT_SIZE.height,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    movable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: "#00000000",
    show: true,
    // Se probó backgroundMaterial: "acrylic" + BrowserWindow.setShape() acá (rounds 7 y 9) para
    // un blur real del escritorio detrás del dock — pero setShape solo acepta una LISTA DE
    // RECTÁNGULOS, no una curva de verdad: la esquina redondeada se armaba como una fila de 1px
    // por cada línea del círculo, y esa aproximación en escalones se nota como pequeños triángulos
    // grises en el borde (es un límite de la API, no un bug puntual para ajustar con otra vuelta).
    // Se sacó del todo — queda el tinte translúcido por CSS (ver theme.bg en DockApp.tsx), que al
    // ser dibujado por Chromium adentro de la página sí respeta el border-radius sin escalones.
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  dockWindow.setAlwaysOnTop(true, "screen-saver");
  // Versión con reintento (no la sincrónica de siempre) — ver el comentario en
  // waitForPreferredDisplay sobre por qué hace falta específicamente acá, al arrancar.
  positionDockWindowOnStartup(dockWindow, DOCK_DEFAULT_SIZE.width, DOCK_DEFAULT_SIZE.height);
  dockWindow.loadURL("app://-/?mode=dock");

  dockWindow.on("closed", () => {
    dockWindow = undefined;
  });
}

// Esconde el dock SOLO cuando hay algo en pantalla completa de verdad (punto 1 pedido) — no ya con
// cualquier ventana maximizada tapándolo de refilón, como antes.
//
// Hace falta preguntarle al sistema operativo qué ventana está realmente arriba y si ocupa el
// monitor entero — nada de esto lo sabe Electron solo. Se evaluó usar el paquete "active-win"
// (npm), pero es un complemento nativo (N-API) que: (1) es ESM puro, (2) descarga un binario
// prearmado DISTINTO por plataforma durante el install, así que el que se bajó acá (Linux) no
// sirve para el instalador de Windows, y habría que resolver ese binario de Windows aparte sin
// poder probar que arranca en un Windows real desde este entorno, y (3) trae ~114 paquetes
// transitivos con vulnerabilidades conocidas. Se descartó por ese riesgo de romper el empaquetado
// sin forma de verificarlo acá. En su lugar, esto usa PowerShell (ya viene con Windows, cero
// dependencias nuevas) para llamar a GetForegroundWindow/GetWindowRect de la API de Windows —
// mismo resultado, sin agregar nada al paquete.
// Bloq Mayús/Bloq Num (punto 3 pedido, round 12, bloque 1 de Dynamic Island) se agregan ACÁ, no en
// un sondeo aparte: es el mismo GetKeyState de user32.dll que ya se carga para la ventana en
// primer plano, así que no hace falta spawnear un segundo powershell.exe por esto.
// Punto 3 pedido (round 16): GetForegroundWindow() sola no alcanza en multi-monitor — devuelve la
// ventana con el foco GLOBAL del sistema, que puede estar en OTRO monitor mientras el del dock
// tiene una ventana maximizada tapándolo igual (el usuario la vio quedarse visible encima de todo
// mientras trabajaba en otra pantalla). Hace falta primero determinar qué ventana "real" está más
// arriba EN CADA monitor, no solo cuál tiene el foco — para eso se recorre el z-order completo de
// arriba hacia abajo (GetTopWindow + GetWindow/GW_HWNDNEXT) en vez de preguntar solo por la que
// tiene el foco, juntando el rect de cada ventana visible/no minimizada/con título que se
// encuentra. Node (abajo, en startForegroundWindowWatcher) recién ahí elige, de esa lista en
// orden de z-order, la primera cuyo centro cae dentro del monitor del dock — esa es "la ventana de
// más arriba en ESE monitor en particular", sin importar cuál tenga el foco global — y chequea si
// ESA cubre el monitor entero.
const FOREGROUND_PROBE_SCRIPT = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class FsrForegroundProbe {
  [DllImport("user32.dll")] public static extern IntPtr GetTopWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern int GetWindowTextLength(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern short GetKeyState(int nVirtKey);
  [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr dpiContext);
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
}
"@
# FIX (round 19): "el dock no se oculta en el monitor 1 (vertical), aunque Chrome ocupe toda la
# pantalla" — en un setup de varios monitores con DISTINTA escala de DPI entre ellos (frecuente:
# un monitor vertical suele ser un modelo distinto al resto), GetWindowRect de un proceso que NO es
# "per-monitor DPI aware" devuelve coordenadas viertualizadas según la escala del monitor PRINCIPAL
# del sistema, no la del monitor real de la ventana — así, en cualquier monitor con una escala
# DISTINTA a la principal, el rect que llega acá queda corrido/con un tamaño que no es el real, y
# nunca coincide con el display.bounds que mide Electron (que sí es per-monitor DPI aware) por más
# que la ventana esté perfectammente maximizada. SetThreadDpiAwarenessContext con
# PER_MONITOR_AWARE_V2 (-4) pone a ESTE hilo de PowerShell en el mismo sistema de coordenadas que ya
# usa Electron/Chromium, para que los rects de ventanas coincidan con los monitores reales sea cual
# sea su escala. No se pudo probar contra un setup multi-monitor con DPI mixto de verdad (este
# entorno es Linux) — es la forma estándar y documentada de resolver esta clase de problema, pero si
# sigue sin andar en ese monitor puntual, es el primer lugar para revisar de nuevo.
[FsrForegroundProbe]::SetThreadDpiAwarenessContext([IntPtr](-4)) | Out-Null
$GW_HWNDNEXT = 2
$windows = New-Object System.Collections.ArrayList
$h = [FsrForegroundProbe]::GetTopWindow([IntPtr]::Zero)
$count = 0
while ($h -ne [IntPtr]::Zero -and $count -lt 25) {
  if ([FsrForegroundProbe]::IsWindowVisible($h) -and -not [FsrForegroundProbe]::IsIconic($h) -and [FsrForegroundProbe]::GetWindowTextLength($h) -gt 0) {
    $r = New-Object FsrForegroundProbe+RECT
    [FsrForegroundProbe]::GetWindowRect($h, [ref]$r) | Out-Null
    [void]$windows.Add(@{ left = $r.Left; top = $r.Top; right = $r.Right; bottom = $r.Bottom })
    $count++
  }
  $h = [FsrForegroundProbe]::GetWindow($h, $GW_HWNDNEXT)
}
$caps = (([FsrForegroundProbe]::GetKeyState(0x14)) -band 1) -ne 0
$num = (([FsrForegroundProbe]::GetKeyState(0x90)) -band 1) -ne 0
@{ windows = $windows; caps = $caps; num = $num } | ConvertTo-Json -Compress -Depth 4
`.trim();

// "Now Playing" de todo Windows (punto 2 pedido, round 11: Dynamic Island for Windows) — igual
// que el sondeo de ventana en primer plano de arriba, esto usa PowerShell (ya viene con Windows,
// cero dependencias nuevas) en vez de un módulo nativo compilado, que acá no se podría ni armar ni
// probar sin una PC Windows real. La API de "sesiones de medios" (qué suena, de qué app, play/
// pause/siguiente/anterior) es de WinRT (Windows.Media.Control), no COM clásico — PowerShell
// puede cargar tipos de WinRT directo con la sintaxis de corchetes de abajo, pero sus métodos son
// todos async (devuelven IAsyncOperation/IAsyncAction), y Windows PowerShell no tiene "await" — el
// helper Await/AwaitAction de acá es la forma estándar y documentada de resolver eso desde
// PowerShell (usa reflection para invocar la extensión AsTask() y bloquea con .Wait()).
//
// IMPORTANTE: no se pudo probar contra una sesión de medios real (Spotify/Chrome/VLC) porque este
// entorno es Linux — si en la práctica no detecta nada, el fallo más probable está en esta parte
// (la combinación exacta de PowerShell 5.1 + reflection), no en el resto del mecanismo (que reusa
// el mismo patrón ya probado del sondeo de pantalla completa).
const WINRT_MEDIA_AWAIT_HELPERS = `
# Sin esto, cualquier emoji o caracter fuera de la página de códigos activa del sistema (títulos de
# YouTube/Spotify los usan seguido) se corrompe a "?" ANTES de salir del proceso de PowerShell — es
# la consola/stdout de PowerShell la que los reemplaza al codificar su salida, no algo que Node
# pueda arreglar del otro lado leyendo los bytes (punto 1 pedido, round 16: el reproductor no
# reconoce los emojis).
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
})[0]
$asTaskAction = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction'
})[0]
function Await($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  $netTask.Result
}
function AwaitAction($WinRtAction) {
  $netTask = $asTaskAction.Invoke($null, @($WinRtAction))
  $netTask.Wait(-1) | Out-Null
}
function Get-CurrentMediaSession {
  # Punto 2 pedido (round 17): "que detecte bien las portadas... de los navegadores web".
  # GetCurrentSession() devuelve UNA sola sesión según un criterio interno de Windows (la que tuvo
  # el foco de medios más reciente) — si Spotify quedó en pausa pero "ganó" ese criterio antes de
  # que una pestaña de Chrome/Edge empezara a reproducir un video, GetCurrentSession() puede seguir
  # devolviendo la de Spotify (sin sesión real tocando nada) en vez de la del navegador, que es la
  # que de verdad está sonando — un problema conocido y documentado de esa API, no un bug de este
  # script. Por eso ahora se recorren TODAS las sesiones (GetSessions()) y se elige a mano: primero
  # cualquiera que esté realmente reproduciendo (status 4 = Playing, sea Spotify, VLC o un
  # navegador), y solo si ninguna está reproduciendo se cae a la que haya (pausada) o, en último
  # caso, a GetCurrentSession() como red de seguridad si GetSessions() no devolviera nada.
  [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
  $manager = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
  $sessions = @($manager.GetSessions())
  if ($sessions.Count -eq 0) {
    return $manager.GetCurrentSession()
  }
  $playing = $sessions | Where-Object {
    try { $_.GetPlaybackInfo().PlaybackStatus -eq [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionPlaybackStatus]::Playing } catch { $false }
  } | Select-Object -First 1
  if ($null -ne $playing) { return $playing }
  return $sessions[0]
}
# Portada/carátula (punto 1 pedido, round 12; arreglo round 15 — seguía sin aparecer) — el
# Thumbnail de la sesión es un IRandomAccessStreamReference; hay que abrirlo y leer los bytes a
# mano (WinRT no tiene un "dame la URL" directo). Tope de 2MB para no colgar el sondeo con una
# carátula gigante. hasSource/error quedan en el resultado aunque no se pueda ver desde la UI —
# sirven para diferenciar "esta app no comparte carátula" (hasSource=false, no es un bug acá) de
# "sí la comparte pero algo falló leyéndola" (hasSource=true, sí sería un bug) la próxima vez que
# haga falta diagnosticar esto sin poder probarlo en una PC Windows real.
function Get-MediaThumbnailBase64($mediaProps) {
  # Punto 6 pedido (round 18): "siempre sale el logo de la página [de FSR Workspace, el fallback],
  # nunca la portada real" — en navegadores (Chrome/YouTube) específicamente. Todo el cuerpo ahora
  # va adentro de un solo try/catch (antes el chequeo de $mediaProps.Thumbnail quedaba AFUERA del
  # try — si esa sola lectura de propiedad tirara una excepción COM, como puede pasar con algunas
  # sesiones de navegador que no implementan bien esta parte de la interfaz, la función entera
  # fallaba sin capturarla acá, perdiéndose el motivo real). No se pudo reproducir el error puntual
  # sin una PC Windows real — si sigue sin andar después de esto, lo más probable es que el propio
  # Chrome no esté exponiendo Thumbnail para esa sesión (limitación conocida de su integración con
  # SMTC para pestañas de navegador, no de este script), no algo que un cambio más acá vaya a arreglar.
  try {
    if ($null -eq $mediaProps.Thumbnail) { return @{ hasSource = $false } }
    [Windows.Storage.Streams.DataReader,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null
    $thumbStream = Await ($mediaProps.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
    $size = [uint32]([Math]::Min([uint64]$thumbStream.Size, 2097152))
    if ($size -le 0) { return @{ hasSource = $true; base64 = $null } }
    # GetInputStreamAt(0) en vez de pasar el IRandomAccessStream directo al constructor de
    # DataReader: más explícito sobre qué interfaz usar, menos margen para que el interop elija mal
    # el overload (sospecha principal de por qué no funcionaba antes).
    $inputStream = $thumbStream.GetInputStreamAt(0)
    $reader = New-Object Windows.Storage.Streams.DataReader($inputStream)
    Await ($reader.LoadAsync($size)) ([uint32]) | Out-Null
    $bytes = New-Object byte[] ($size)
    $reader.ReadBytes($bytes)
    $contentType = $thumbStream.ContentType
    if ([string]::IsNullOrEmpty($contentType)) { $contentType = "image/jpeg" }
    @{ hasSource = $true; base64 = [Convert]::ToBase64String($bytes); contentType = $contentType }
  } catch {
    @{ hasSource = $true; base64 = $null; error = "$_" }
  }
}
`;

const MEDIA_PROBE_SCRIPT = (
  WINRT_MEDIA_AWAIT_HELPERS +
  `
try {
  $session = Get-CurrentMediaSession
  if ($null -eq $session) {
    Write-Output (@{ hasSession = $false } | ConvertTo-Json -Compress)
  } else {
    $props = Await ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    $playbackInfo = $session.GetPlaybackInfo()
    $timeline = $session.GetTimelineProperties()
    $thumb = Get-MediaThumbnailBase64 $props
    $result = @{
      hasSession = $true
      title = $props.Title
      artist = $props.Artist
      album = $props.AlbumTitle
      appId = $session.SourceAppUserModelId
      status = [int]$playbackInfo.PlaybackStatus
      positionSeconds = [math]::Round($timeline.Position.TotalSeconds, 2)
      endSeconds = [math]::Round($timeline.EndTime.TotalSeconds, 2)
      thumbnailBase64 = if ($thumb -and $thumb.base64) { $thumb.base64 } else { $null }
      thumbnailContentType = if ($thumb -and $thumb.base64) { $thumb.contentType } else { $null }
    }
    Write-Output ($result | ConvertTo-Json -Compress)
  }
} catch {
  Write-Output (@{ hasSession = $false; error = "$_" } | ConvertTo-Json -Compress)
}
`
).trim();

// $action: "playpause" | "next" | "previous" — un proceso aparte por cada toque de botón (no
// conviene reusar el mismo proceso del sondeo, que ya tiene su propio ciclo encadenado).
function buildMediaControlScript(action) {
  const actionScript =
    action === "next"
      ? `Await ($session.TrySkipNextAsync()) ([bool]) | Out-Null`
      : action === "previous"
      ? `Await ($session.TrySkipPreviousAsync()) ([bool]) | Out-Null`
      : `if ($session.GetPlaybackInfo().PlaybackStatus -eq 4) { Await ($session.TryPauseAsync()) ([bool]) | Out-Null } else { Await ($session.TryPlayAsync()) ([bool]) | Out-Null }`;
  return (
    WINRT_MEDIA_AWAIT_HELPERS +
    `
try {
  $session = Get-CurrentMediaSession
  if ($null -ne $session) {
    ${actionScript}
  }
} catch {}
`
  ).trim();
}

// Si lo último que se sabe es que hay algo en pantalla completa tapando el monitor del dock.
// Arranca en false (nunca se asume tapado hasta que el sondeo diga lo contrario).
let fullscreenCovered = false;
let foregroundProbeTimer = null;
// Dedup de Bloq Mayús/Bloq Num (punto 3 pedido, round 12) — mismo sondeo que el de arriba, pero
// solo se manda un "dock-keylock-update" nuevo si de verdad cambió algo (igual que el resto de los
// sondeos de este archivo).
let lastKeyLockKey = null;
// Escondido A MANO por el usuario con el atajo de teclado (punto 3 pedido, round 12) — distinto de
// "tapado por pantalla completa": esto gana siempre, sin importar dónde esté el mouse ni qué haya
// en pantalla, hasta que se vuelva a tocar el atajo.
let dockManuallyHidden = false;
// Si el dock está revelado "a la fuerza" porque el usuario acercó el mouse al borde mientras algo
// estaba en pantalla completa (punto 1.1 pedido).
let dockRevealedOverFullscreen = false;
// Para no repetir llamadas idénticas a setOpacity/setIgnoreMouseEvents en cada tick.
let dockCurrentlyVisible = true;

// Mientras el dock NO está visible (tapado por algo en pantalla completa, o escondido a mano con
// el atajo de teclado) no hay nada en pantalla que se beneficie de tener medios/batería/portapapeles
// al segundo — se saltea el spawn de powershell.exe entero ese ciclo en vez de solo ignorar el
// resultado al volver, para no gastar CPU en segundo plano en actualizar algo que nadie puede ver
// (punto pedido, round 16: "mejora el rendimiento en segundo plano del dock"). El sondeo de ventana
// en primer plano (el que decide esto mismo) nunca se saltea — sin él nunca se detectaría que hay
// que volver a mostrarse.
function dockIsVisibleForBackgroundProbes() {
  return dockCurrentlyVisible;
}
// Hasta cuándo hay que mostrar el dock a la fuerza por una notificación nueva (punto 2 pedido,
// round 6), sin importar qué haya en pantalla completa tapándolo ni dónde esté el mouse — ver
// dock-notify más abajo. 0 = no hay ninguna notificación forzando nada ahora mismo.
let notifyForceVisibleUntil = 0;

// Generaliza el "mostrar a la fuerza" que antes solo usaba dock-notify (ver más abajo) a
// cualquier aviso que se origine DENTRO del propio dock — Bloq Mayús/Num, cambio de canción,
// batería baja, foco (punto 3 pedido, round 13: "sin importar si hay algo que está maximizado").
function forceDockVisible(ms) {
  notifyForceVisibleUntil = Date.now() + ms;
  dockRevealedOverFullscreen = true;
  applyDockVisibility(true);
}

function rectCoversDisplay(winRect, displayBounds) {
  const TOLERANCE = 2; // algunas apps dejan 1-2px de diferencia por el borde/sombra de la ventana
  return (
    winRect.left <= displayBounds.x + TOLERANCE &&
    winRect.top <= displayBounds.y + TOLERANCE &&
    winRect.right >= displayBounds.x + displayBounds.width - TOLERANCE &&
    winRect.bottom >= displayBounds.y + displayBounds.height - TOLERANCE
  );
}

// Punto 3 pedido (round 16): de la lista de ventanas reales en orden de z-order que manda
// FOREGROUND_PROBE_SCRIPT, cuál es "la de más arriba" DENTRO de un monitor en particular — su
// centro (no una esquina, para no confundirse con una ventana que apenas invade el monitor de al
// lado) cayendo dentro de los bounds de ese monitor.
function windowCenterInDisplay(winRect, displayBounds) {
  const cx = (winRect.left + winRect.right) / 2;
  const cy = (winRect.top + winRect.bottom) / 2;
  return (
    cx >= displayBounds.x &&
    cx < displayBounds.x + displayBounds.width &&
    cy >= displayBounds.y &&
    cy < displayBounds.y + displayBounds.height
  );
}

function pointInRect(x, y, r) {
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

// Punto 1 pedido (round 17): "queda a veces por encima de las apps y es molesto". rectCoversDisplay
// solo tapa el dock ante pantalla completa DE VERDAD (un juego, un reproductor de video) — una
// ventana maximizada normal (navegador, IDE) casi nunca cubre el 100% del display (deja la barra de
// tareas afuera), así que antes NO contaba como "tapado" aunque su título/pestañas/barra de menú
// quedaran igual debajo del dock flotante, siempre encima. Ahora alcanza con que la ventana de más
// arriba se SUPERPONGA con el rectángulo real del dock (sea cual sea su tamaño/posición actual, no
// todo el display) para esconderlo igual — mismo criterio de "revelar acercando el mouse" que ya
// tenía el caso de pantalla completa.
function rectsOverlap(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

// FIX urgente (round 18): el chequeo de arriba (rectsOverlap con el rect del dock) por sí solo
// dejaba el dock "siempre oculto" en la práctica — CUALQUIER ventana real que ande por el monitor
// (el Explorador, un Notepad chiquito) suele tener SU rect tocando la franja de arriba donde vive
// el dock, aunque sea una ventana chica que no "ocupa" nada en el sentido que se pidió ("si tiene o
// no una app ocupando su espacio"). Ahora además hace falta que esa ventana sea GRANDE de verdad
// (>=60% del área útil del monitor, el criterio real de "una app maximizada/ocupando la pantalla"),
// no solo que su rect se cruce con el del dock.
function windowAreaRatio(winRect, workArea) {
  const w = Math.max(0, winRect.right - winRect.left);
  const h = Math.max(0, winRect.bottom - winRect.top);
  const workAreaArea = workArea.width * workArea.height;
  if (workAreaArea <= 0) return 0;
  return (w * h) / workAreaArea;
}
const SUBSTANTIAL_WINDOW_AREA_RATIO = 0.6;

let visibilityFadeTimer = null;
const VISIBILITY_FADE_MS = 220;
const VISIBILITY_FADE_STEPS = 10;

// Punto 3.1 pedido (round 9): que aparecer/desaparecer por el mecanismo de pantalla completa (no
// el abrir/cerrar con el mouse, que ya tiene su propia animación/sonido en DockApp.tsx) también
// tenga animación y sonido. setOpacity() de Electron es instantáneo — se simula el fundido con
// pasos cortos. El sonido lo tiene que poner el renderer (acá no hay audio), así que se le avisa
// por IPC para que use exactamente los mismos uiSounds.expand()/collapse() que ya usa al abrir con
// el mouse.
function applyDockVisibility(visible) {
  if (!dockWindow || dockWindow.isDestroyed() || dockCurrentlyVisible === visible) return;
  dockCurrentlyVisible = visible;
  if (visibilityFadeTimer) {
    clearInterval(visibilityFadeTimer);
    visibilityFadeTimer = null;
  }

  if (visible) {
    dockWindow.setIgnoreMouseEvents(false, { forward: true });
  }

  dockWindow.webContents.send("dock-visibility-changed", { visible });

  let step = 0;
  const from = visible ? 0 : 1;
  const to = visible ? 1 : 0;
  dockWindow.setOpacity(from);
  visibilityFadeTimer = setInterval(() => {
    step += 1;
    if (!dockWindow || dockWindow.isDestroyed()) {
      clearInterval(visibilityFadeTimer);
      visibilityFadeTimer = null;
      return;
    }
    const t = Math.min(1, step / VISIBILITY_FADE_STEPS);
    dockWindow.setOpacity(from + (to - from) * t);
    if (t >= 1) {
      clearInterval(visibilityFadeTimer);
      visibilityFadeTimer = null;
      if (!visible) dockWindow.setIgnoreMouseEvents(true, { forward: true });
    }
  }, VISIBILITY_FADE_MS / VISIBILITY_FADE_STEPS);
}

// Sondeo liviano (sin spawnear nada) de la posición del mouse — decide si hay que revelar el dock
// por encima de una app en pantalla completa (punto 1.1) o volver a esconderlo al alejar el mouse.
// Corre siempre (no solo cuando hay algo en pantalla completa) porque también es lo que restaura
// la visibilidad normal apenas "fullscreenCovered" vuelve a false.
function tickDockVisibility() {
  if (!dockWindow || dockWindow.isDestroyed()) return;

  // Una notificación nueva fuerza el dock visible un rato, pase lo que pase en pantalla y esté
  // donde esté el mouse (punto 2 pedido, round 6) — se evalúa antes que cualquier otra regla.
  if (Date.now() < notifyForceVisibleUntil) {
    dockRevealedOverFullscreen = true;
    applyDockVisibility(true);
    return;
  }

  if (dockManuallyHidden) {
    dockRevealedOverFullscreen = false;
    applyDockVisibility(false);
    return;
  }

  if (!fullscreenCovered) {
    dockRevealedOverFullscreen = false;
    applyDockVisibility(true);
    return;
  }

  const cursor = screen.getCursorScreenPoint();

  if (!dockRevealedOverFullscreen) {
    // Franja sensible pegada al borde superior, del ancho del dock colapsado — alcanza con
    // acercar el mouse ahí (aunque el dock esté invisible) para que vuelva a aparecer.
    const display = getDockDisplay();
    const hotLeft = Math.round(display.workArea.x + (display.workArea.width - DOCK_DEFAULT_SIZE.width) / 2);
    const hotRect = { left: hotLeft, top: display.workArea.y, right: hotLeft + DOCK_DEFAULT_SIZE.width, bottom: display.workArea.y + 4 };
    if (pointInRect(cursor.x, cursor.y, hotRect)) {
      dockRevealedOverFullscreen = true;
      applyDockVisibility(true);
    } else {
      applyDockVisibility(false);
    }
  } else {
    // Ya revelado: se mantiene mientras el mouse siga cerca (con margen, para no parpadear apenas
    // se sale un pixel) — al alejarse de verdad, vuelve a esconderse.
    const b = dockWindow.getBounds();
    const margin = 24;
    const buffered = { left: b.x - margin, top: b.y - margin, right: b.x + b.width + margin, bottom: b.y + b.height + margin };
    if (pointInRect(cursor.x, cursor.y, buffered)) {
      applyDockVisibility(true);
    } else {
      dockRevealedOverFullscreen = false;
      applyDockVisibility(false);
    }
  }
}

// Atajo de teclado global para mostrar/ocultar el dock a mano (punto 3 pedido, round 12, bloque 1
// de Dynamic Island) — 100% Electron (globalShortcut), sin PowerShell: no hace falta leer ni
// escribir nada de Windows para esto.
function toggleDockManualVisibility() {
  dockManuallyHidden = !dockManuallyHidden;
  if (!dockManuallyHidden) {
    // Vuelve a mostrarse YA (no esperar al próximo tick de 150ms) para que el atajo se sienta
    // instantáneo.
    dockRevealedOverFullscreen = false;
    tickDockVisibility();
  } else {
    applyDockVisibility(false);
  }
}

// Punto 8 pedido (round 18): "optimizá el consumo, 4-5% y 500MB es mucho". Este sondeo es el más
// frecuente de todos (nunca se saltea, ni siquiera con el dock escondido — es el que DECIDE eso)
// así que es el que más pesa en el uso sostenido de CPU. No conviene bajarle la cadencia fija: el
// usuario necesita que el dock reaparezca al toque apenas cierra/minimiza lo que lo tapaba. Pero
// SOSTENIDO (ej. una sesión larga de juego/video en pantalla completa, el caso más común de fondo
// prolongado) no hace falta chequear cada 1s si no cambió nada en un rato — con que reaparezca uno
// o dos segundos más tarde alcanza, y de paso evita además el "siempre oculto" del bug de este
// mismo round: si algo sigue tapado SIN CAMBIOS varios ciclos seguidos, se espacía la cadencia;
// apenas cambia algo (se destapa, aparece algo nuevo), vuelve de una a 1s.
const FOREGROUND_POLL_FAST_MS = 1000;
const FOREGROUND_POLL_SLOW_MS = 2500;
const FOREGROUND_STABLE_TICKS_TO_SLOW_DOWN = 6;

// Solo tiene sentido en Windows — en otras plataformas no hay PowerShell, y de todos modos el
// instalador que se distribuye es exclusivamente para Windows.
function startForegroundWindowWatcher() {
  if (process.platform !== "win32") return;
  let stableTicks = 0;
  let lastCoveredState = fullscreenCovered;

  const poll = () => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", FOREGROUND_PROBE_SCRIPT],
      { windowsHide: true, timeout: 1800 },
      (err, stdout) => {
        if (!err && stdout && dockWindow && !dockWindow.isDestroyed()) {
          try {
            const parsed = JSON.parse(stdout.trim());
            const windows = Array.isArray(parsed.windows) ? parsed.windows : parsed.windows ? [parsed.windows] : [];
            const display = getDockDisplay();
            // La primera de la lista (viene en orden de z-order, de arriba hacia abajo) cuyo
            // centro cae en el monitor del dock — "ventana real de más arriba" en ESE monitor en
            // particular, sin importar cuál tenga el foco global del sistema.
            const topWindowOnDockDisplay = windows.find((w) => windowCenterInDisplay(w, display.bounds));
            const dockBounds = dockWindow && !dockWindow.isDestroyed() ? dockWindow.getBounds() : null;
            const dockRect = dockBounds
              ? { left: dockBounds.x, top: dockBounds.y, right: dockBounds.x + dockBounds.width, bottom: dockBounds.y + dockBounds.height }
              : null;
            const isSubstantialWindow =
              !!topWindowOnDockDisplay && windowAreaRatio(topWindowOnDockDisplay, display.workArea) >= SUBSTANTIAL_WINDOW_AREA_RATIO;
            fullscreenCovered =
              !!topWindowOnDockDisplay &&
              (rectCoversDisplay(topWindowOnDockDisplay, display.bounds) ||
                (isSubstantialWindow && !!dockRect && rectsOverlap(topWindowOnDockDisplay, dockRect)));

            if (fullscreenCovered === lastCoveredState) {
              stableTicks += 1;
            } else {
              stableTicks = 0;
              lastCoveredState = fullscreenCovered;
            }

            const capsLockOn = !!parsed.caps;
            const numLockOn = !!parsed.num;
            const keyLockKey = `${capsLockOn}|${numLockOn}`;
            if (keyLockKey !== lastKeyLockKey) {
              lastKeyLockKey = keyLockKey;
              dockWindow.webContents.send("dock-keylock-update", { capsLockOn, numLockOn });
            }
          } catch {
            // Salida inesperada — se ignora este sondeo, se mantiene el último estado conocido.
          }
        }
        // Encadenado (no setInterval a secas): así, si una corrida tarda más de lo normal, no se
        // amontonan procesos de powershell.exe uno atrás del otro. 1s mientras algo pueda estar por
        // cambiar (punto 3 pedido, round 9: "le cuesta detectar" que debe reaparecer); 2.5s una vez
        // estable varios ciclos seguidos (punto 8 pedido, round 18: menos CPU en uso sostenido).
        const nextDelay = stableTicks >= FOREGROUND_STABLE_TICKS_TO_SLOW_DOWN ? FOREGROUND_POLL_SLOW_MS : FOREGROUND_POLL_FAST_MS;
        foregroundProbeTimer = setTimeout(poll, nextDelay);
      }
    );
  };

  poll();
  // Más seguido que el sondeo de PowerShell (que es el que solo importa cada 2.5s) porque el
  // movimiento del mouse para revelar/esconder el dock tiene que sentirse inmediato.
  setInterval(tickDockVisibility, 150);
}

let mediaProbeTimer = null;
// Para no mandarle al dock un snapshot de medios idéntico al anterior en cada sondeo (cada 2s) —
// solo cuando cambia algo de verdad (canción, estado, o deja de haber sesión). null fuerza que la
// próxima corrida mande el estado igual, aunque no haya cambiado (ver dock-media-control).
let lastMediaStateKey = null;

// Una sola corrida del sondeo — la usan tanto el watcher periódico de abajo como el control de
// play/pausa/siguiente/anterior, para que tocar un botón actualice el dock al toque en vez de
// esperar hasta el próximo sondeo programado (hasta 2s de diferencia, se nota).
function probeMediaOnce(cb) {
  execFile(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", MEDIA_PROBE_SCRIPT],
    // maxBuffer explícito (el default de Node es apenas 1MB): una portada de hasta 2MB crudos pasa
    // a pesar ~2.7MB en base64, así que sin esto cualquier sesión con una portada de tamaño normal
    // superaba el límite, el callback recibía un error silencioso ("maxBuffer exceeded") y el dock
    // se quedaba sin actualizar nada — título incluido, no solo la portada (punto 2 pedido, round
    // 16: seguía sin aparecer la portada incluso después de los arreglos de WinRT de rondas
    // anteriores, porque el problema estaba acá, del lado de Node, no en la lectura de WinRT).
    { windowsHide: true, timeout: 3000, maxBuffer: 10 * 1024 * 1024 },
    (err, stdout) => {
      if (!err && stdout && dockWindow && !dockWindow.isDestroyed()) {
        try {
          const parsed = JSON.parse(stdout.trim());
          const key = JSON.stringify(parsed);
          if (key !== lastMediaStateKey) {
            lastMediaStateKey = key;
            dockWindow.webContents.send("dock-media-update", parsed);
          }
        } catch {
          // Salida inesperada (el helper Await/WinRT no se pudo probar contra una sesión real,
          // ver el comentario de MEDIA_PROBE_SCRIPT) — se ignora esta corrida, sin romper nada.
        }
      }
      cb?.();
    }
  );
}

// "Now Playing" de todo Windows (punto 2 pedido, round 11) — mismo patrón que
// startForegroundWindowWatcher: solo tiene sentido en Windows, sondeo encadenado (no
// setInterval a secas) para no amontonar procesos de powershell.exe si una corrida tarda de más.
// 2500ms en vez de 2000 (punto 8 pedido, round 18: bajar consumo) — esta corrida en particular
// carga tipos de WinRT en cada invocación (ver WINRT_MEDIA_AWAIT_HELPERS), más pesada que el
// sondeo de pantalla completa; un cuarto de segundo extra no se nota en la barra de progreso
// (que igual se interpola en el renderer, ver NowPlayingWidget) pero sí ahorra CPU sostenido.
function startMediaWatcher() {
  if (process.platform !== "win32") return;
  const poll = () => {
    if (!dockIsVisibleForBackgroundProbes()) {
      mediaProbeTimer = setTimeout(poll, 2500);
      return;
    }
    probeMediaOnce(() => { mediaProbeTimer = setTimeout(poll, 2500); });
  };
  poll();
}

// Play/pausa/siguiente/anterior desde el dock (punto 2 pedido, round 11) — un proceso de
// PowerShell aparte del sondeo (ver dock-media-control más abajo); al terminar, dispara un sondeo
// extra enseguida (forzado con lastMediaStateKey=null) para que el dock vea el nuevo estado sin
// esperar los 2s normales del watcher periódico.
function runMediaControl(action, onDone) {
  if (process.platform !== "win32") {
    onDone?.();
    return;
  }
  execFile(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", buildMediaControlScript(action)],
    { windowsHide: true, timeout: 3000 },
    () => onDone?.()
  );
}

// Batería (punto 3 pedido, round 12, bloque 1 de Dynamic Island) — Win32_Battery es WMI clásico
// (no WinRT), bastante más simple que el sondeo de medios: una sola consulta, sin helpers de
// reflection. BatteryStatus=1 es "descargándose"; cualquier otro valor documentado (2,3,6,7,8,9)
// implica que hay corriente entrando (cargando, ya cargada al 100%, etc. — ver docs de WMI).
const BATTERY_PROBE_SCRIPT = `
try {
  $b = Get-CimInstance -ClassName Win32_Battery -ErrorAction Stop | Select-Object -First 1
  if ($null -eq $b) {
    Write-Output (@{ hasBattery = $false } | ConvertTo-Json -Compress)
  } else {
    $charging = $b.BatteryStatus -ne 1
    $result = @{ hasBattery = $true; percent = [int]$b.EstimatedChargeRemaining; charging = $charging }
    Write-Output ($result | ConvertTo-Json -Compress)
  }
} catch {
  Write-Output (@{ hasBattery = $false } | ConvertTo-Json -Compress)
}
`.trim();

let batteryProbeTimer = null;
let lastBatteryStateKey = null;

// Igual patrón que el resto de los sondeos de este archivo (encadenado, no setInterval a secas) —
// pero mucho menos seguido: la batería no cambia de un segundo a otro, cada 20s alcanza de sobra y
// evita consultas WMI de más.
function startBatteryWatcher() {
  if (process.platform !== "win32") return;
  const poll = () => {
    if (!dockIsVisibleForBackgroundProbes()) {
      batteryProbeTimer = setTimeout(poll, 20000);
      return;
    }
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", BATTERY_PROBE_SCRIPT],
      { windowsHide: true, timeout: 4000 },
      (err, stdout) => {
        if (!err && stdout && dockWindow && !dockWindow.isDestroyed()) {
          try {
            const parsed = JSON.parse(stdout.trim());
            const key = JSON.stringify(parsed);
            if (key !== lastBatteryStateKey) {
              lastBatteryStateKey = key;
              dockWindow.webContents.send("dock-battery-update", parsed);
            }
          } catch {
            // Salida inesperada — se ignora esta corrida, se mantiene el último estado conocido.
          }
        }
        batteryProbeTimer = setTimeout(poll, 20000);
      }
    );
  };
  poll();
}

// Interop COM para el volumen maestro (punto pedido, round 14: "todas las demás funciones de
// Dynamic Island for Windows") — a diferencia de todo lo anterior (P/Invoke simple o WMI), Windows
// no tiene un cmdlet ni una API de WinRT para leer/cambiar el volumen del sistema: la única forma
// es la API de Core Audio (IAudioEndpointVolume), que es COM clásico. Esto es más intrincado y más
// riesgoso que el resto de este archivo (GUIDs + vtables exactos, nada que se pueda chequear sin
// una PC Windows real) — si no anduviera a la primera, es el candidato más probable.
const WINRT_VOLUME_HELPERS = `
$fsrVolumeSrc = @"
using System;
using System.Runtime.InteropServices;

public enum FsrDataFlow { eRender, eCapture, eAll }
public enum FsrRole { eConsole, eMultimedia, eCommunications }

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
public class FsrMMDeviceEnumeratorComObject { }

[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IFsrMMDeviceEnumerator {
  int NotImpl1();
  int GetDefaultAudioEndpoint(FsrDataFlow dataFlow, FsrRole role, out IFsrMMDevice ppDevice);
}

[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IFsrMMDevice {
  int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
}

[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IFsrAudioEndpointVolume {
  int NotImpl1();
  int NotImpl2();
  int GetChannelCount(out uint channelCount);
  int SetMasterVolumeLevel(float level, Guid eventContext);
  int SetMasterVolumeLevelScalar(float level, Guid eventContext);
  int GetMasterVolumeLevel(out float level);
  int GetMasterVolumeLevelScalar(out float level);
  int SetChannelVolumeLevel(uint channel, float level, Guid eventContext);
  int SetChannelVolumeLevelScalar(uint channel, float level, Guid eventContext);
  int GetChannelVolumeLevel(uint channel, out float level);
  int GetChannelVolumeLevelScalar(uint channel, out float level);
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, Guid eventContext);
  int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
}

public static class FsrVolume {
  public static IFsrAudioEndpointVolume GetMasterVolumeObject() {
    var enumerator = (IFsrMMDeviceEnumerator)(new FsrMMDeviceEnumeratorComObject());
    IFsrMMDevice device;
    enumerator.GetDefaultAudioEndpoint(FsrDataFlow.eRender, FsrRole.eMultimedia, out device);
    object epv;
    Guid iidEpv = typeof(IFsrAudioEndpointVolume).GUID;
    device.Activate(ref iidEpv, 1 /* CLSCTX_INPROC_SERVER */, IntPtr.Zero, out epv);
    return (IFsrAudioEndpointVolume)epv;
  }
}
"@
try {
  Add-Type -TypeDefinition $fsrVolumeSrc -Language CSharp -ErrorAction Stop
} catch {
  # Ya estaba cargado de un sondeo anterior en el mismo proceso de powershell.exe (no debería pasar,
  # ya que cada sondeo es un proceso nuevo, pero por las dudas no tiene que tirar abajo el script).
}
function Get-FsrVolumeState {
  try {
    $vol = [FsrVolume]::GetMasterVolumeObject()
    $level = 0.0
    $vol.GetMasterVolumeLevelScalar([ref]$level)
    $muted = $false
    $vol.GetMute([ref]$muted)
    @{ volumePercent = [int][Math]::Round($level * 100); muted = $muted }
  } catch {
    $null
  }
}
`;

// Captura de pantalla (punto pedido, round 14) — a diferencia de lo que pensé al principio, NO
// hace falta un FileSystemWatcher corriendo todo el tiempo (una técnica nueva, nunca probada acá):
// alcanza con mirar en cada sondeo si el archivo más nuevo de la carpeta de Capturas de a Windows
// cambió desde la última vez, reusando el mismo patrón de sondeo-y-comparar de todo este archivo.
//
// Privacidad (mic/cámara), No molestar, Bluetooth y el monitor de hardware (CPU/RAM/disco/red) se
// sacaron de acá (punto pedido, round 15: "esto eliminalo") — ya no hace sentido seguir
// consultando WMI/registro cada 3s por datos que no se muestran en ningún lado.
const SYSTEM_PROBE_SCRIPT = (
  WINRT_VOLUME_HELPERS +
  `
$result = @{}

try {
  Add-Type @"
using System;
using System.Runtime.InteropServices;
public class FsrClipboardProbe {
  [DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();
}
"@ -ErrorAction SilentlyContinue
  $result.clipboardSeq = [int]([FsrClipboardProbe]::GetClipboardSequenceNumber())
} catch { $result.clipboardSeq = $null }

try {
  $clipText = Get-Clipboard -Raw -ErrorAction SilentlyContinue
  if ($clipText) { $result.clipboardPreview = $clipText.Substring(0, [Math]::Min(100, $clipText.Length)) }
} catch {}

try {
  $shotsDir = Join-Path $env:USERPROFILE "Pictures\\Screenshots"
  if (Test-Path $shotsDir) {
    $latest = Get-ChildItem $shotsDir -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if ($latest) {
      $result.lastScreenshotFile = $latest.Name
      $result.lastScreenshotTicks = [int64]$latest.LastWriteTime.Ticks
    }
  }
} catch {}

try {
  $vol = Get-FsrVolumeState
  if ($vol) {
    $result.volumePercent = $vol.volumePercent
    $result.muted = $vol.muted
  }
} catch {}

Write-Output ($result | ConvertTo-Json -Compress)
`
).trim();

function buildVolumeControlScript(action, level) {
  // Paso del 5% por toque de +/- (igual que las teclas físicas de volumen de muchos teclados).
  // "set" (punto 7 pedido, round 18: slider de volumen de verdad, no solo +/-) manda un nivel
  // absoluto 0-1 ya calculado del lado del renderer (ver DockApp.tsx), arrastrando el slider.
  const setLevel = Math.min(1, Math.max(0, Number(level) || 0));
  return (
    WINRT_VOLUME_HELPERS +
    `
try {
  $vol = [FsrVolume]::GetMasterVolumeObject()
  ${
    action === "mute"
      ? `$muted = $false; $vol.GetMute([ref]$muted); $vol.SetMute((-not $muted), [Guid]::Empty) | Out-Null`
      : action === "set"
      ? `$vol.SetMasterVolumeLevelScalar([float]${setLevel}, [Guid]::Empty) | Out-Null`
      : `$level = 0.0
  $vol.GetMasterVolumeLevelScalar([ref]$level)
  $step = 0.05
  $next = [Math]::Min(1.0, [Math]::Max(0.0, $level ${action === "up" ? "+" : "-"} $step))
  $vol.SetMasterVolumeLevelScalar([float]$next, [Guid]::Empty) | Out-Null`
  }
} catch {}
`
  ).trim();
}

let systemProbeTimer = null;
let lastSystemStateKey = null;

// Punto pedido (round 14): el resto de las funciones de Dynamic Island for Windows, consolidadas
// en UN SOLO sondeo cada 3s (en vez de un powershell.exe aparte por cada una) — ver
// SYSTEM_PROBE_SCRIPT arriba, donde cada función va en su propio try/catch para que un campo que
// falle (ej. el de No molestar, que usa una clave no documentada) no se lleve puesto al resto.
function probeSystemOnce(cb) {
  execFile(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", SYSTEM_PROBE_SCRIPT],
    { windowsHide: true, timeout: 5000 },
    (err, stdout) => {
      if (!err && stdout && dockWindow && !dockWindow.isDestroyed()) {
        try {
          const parsed = JSON.parse(stdout.trim());
          const key = JSON.stringify(parsed);
          if (key !== lastSystemStateKey) {
            lastSystemStateKey = key;
            dockWindow.webContents.send("dock-system-update", parsed);
          }
        } catch {
          // Salida inesperada — se ignora esta corrida, se mantiene el último estado conocido.
        }
      }
      cb?.();
    }
  );
}

// 4000ms en vez de 3000 (punto 8 pedido, round 18: bajar consumo) — volumen/portapapeles/captura
// no necesitan ser instantáneos a ese nivel de detalle.
function startSystemWatcher() {
  if (process.platform !== "win32") return;
  const poll = () => {
    if (!dockIsVisibleForBackgroundProbes()) {
      systemProbeTimer = setTimeout(poll, 4000);
      return;
    }
    probeSystemOnce(() => { systemProbeTimer = setTimeout(poll, 4000); });
  };
  poll();
}

function runVolumeControl(action, level, onDone) {
  if (process.platform !== "win32") {
    onDone?.();
    return;
  }
  execFile(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", buildVolumeControlScript(action, level)],
    { windowsHide: true, timeout: 3000 },
    () => onDone?.()
  );
}

function createTray() {
  // "dist/logo.png" (generado por scripts/generate-icons.js a partir de public/pwa-icon.svg) ya
  // viaja empaquetado dentro de "dist/**/*" (ver package.json#build.files) — no hace falta un
  // ícono aparte solo para la bandeja.
  const icon = nativeImage.createFromPath(path.join(__dirname, "..", "dist", "logo.png")).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip("FSR Workspace");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: "Abrir FSR Workspace",
        click: () => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.show();
            mainWindow.focus();
          }
        },
      },
      {
        // Punto pedido (round 19): "el consumo de RAM y CPU sigue siendo el mismo, no hiciste
        // nada" — la ronda anterior sí bajó la cadencia de algunos sondeos, pero sin saber DÓNDE
        // se va la RAM de verdad (¿la ventana principal escondida? ¿el dock? ¿el proceso
        // principal de Electron?) cualquier otro ajuste es adivinar de nuevo a ciegas. Esto usa
        // app.getAppMetrics() (API nativa de Electron, sin PowerShell de por medio) para mostrar
        // el desglose real por proceso — con ese dato puntual de la PC del usuario, el próximo
        // ajuste apunta al consumidor de verdad en vez de tocar lo mismo de nuevo.
        label: "Diagnóstico de recursos (CPU/RAM)",
        click: () => {
          const metrics = app.getAppMetrics();
          const lines = metrics
            .map((m) => {
              const label = m.type === "Browser" ? "Proceso principal" : m.type === "GPU" ? "GPU" : m.type === "Tab" ? "Ventana/renderer" : m.type;
              const mb = (m.memory.workingSetSize / 1024).toFixed(0);
              const cpuPct = (m.cpu.percentCPUUsage).toFixed(1);
              return `${label} (pid ${m.pid}): ${mb} MB, ${cpuPct}% CPU`;
            })
            .join("\n");
          const totalMb = (metrics.reduce((sum, m) => sum + m.memory.workingSetSize, 0) / 1024).toFixed(0);
          dialog.showMessageBox({
            type: "info",
            title: "Diagnóstico de recursos",
            message: `Total: ${totalMb} MB entre ${metrics.length} procesos`,
            detail: lines,
          });
        },
      },
      { type: "separator" },
      {
        label: "Salir",
        click: () => {
          app.isQuitting = true;
          app.quit();
        },
      },
    ])
  );
  tray.on("click", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

ipcMain.on("dock-snapshot", (_event, snapshot) => {
  if (dockWindow && !dockWindow.isDestroyed()) {
    dockWindow.webContents.send("dock-snapshot", snapshot);
  }
});

ipcMain.on("dock-notify", (_event, payload) => {
  if (dockWindow && !dockWindow.isDestroyed()) {
    dockWindow.webContents.send("dock-notify", payload);
    // Punto 2 pedido (round 6): la notificación tiene que verse aunque el dock esté escondido por
    // algo en pantalla completa en ese momento — se fuerza visible un rato (más que lo que tarda
    // el aviso chico del lado del renderer en cerrarse solo, ver NOTIF_TOAST_MS en DockApp.tsx,
    // para no esconderlo de golpe mientras todavía se está mostrando).
    forceDockVisible(8000);
  }
});

// Mismo mecanismo que dock-notify de arriba, pero para avisos que se originan DENTRO del propio
// dock (Bloq Mayús/Num, cambio de canción, batería baja, foco — punto 3 pedido, round 13), que no
// pasan por la ventana principal y por eso no disparaban dock-notify.
ipcMain.on("dock-force-reveal", (_event, ms) => {
  if (dockWindow && !dockWindow.isDestroyed()) {
    forceDockVisible(typeof ms === "number" && ms > 0 ? ms : 3000);
  }
});

ipcMain.on("dock-resize", (_event, size) => {
  if (dockWindow && !dockWindow.isDestroyed() && size && size.width && size.height) {
    positionDockWindow(dockWindow, size.width, size.height);
  }
});

ipcMain.on("dock-open-main", () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
  }
});

// "Agregar" y "editar" desde el dock (puntos 3 y 5 pedidos): en vez de reconstruir los formularios
// de cada sección adentro del dock (con su propia lógica de guardado/sincronización), esto reusa
// el mecanismo que YA existe en App.tsx para el botón "Agendar"/lápiz de Inicio
// (handleQuickAdd/handleQuickEdit) — el dock solo le pide a la ventana principal que lo dispare.
// Así cualquier alta/edición hecha desde el dock pasa por el mismo guardado/sync de siempre, y se
// ve igual en la app, la web y Android sin duplicar nada.
ipcMain.on("dock-quick-add", (_event, category) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send("dock-quick-add", category);
  }
});

ipcMain.on("dock-quick-edit", (_event, payload) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send("dock-quick-edit", payload);
  }
});

// Tildar (Pagar/Marcar realizado/Marcar hecha) y eliminar desde la tarjeta de detalle del dock:
// a diferencia de "editar", esto NO necesita mostrar la ventana principal — es un cambio simple
// (un booleano, o sacar el registro) que la ventana oculta puede guardar por su cuenta igual que
// si lo hubiera hecho el usuario desde la app (mismo guardado/sync, ver el efecto en App.tsx).
ipcMain.on("dock-quick-toggle", (_event, payload) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("dock-quick-toggle", payload);
  }
});

ipcMain.on("dock-quick-delete", (_event, payload) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("dock-quick-delete", payload);
  }
});

// Play/pausa/siguiente/anterior desde el dock (punto 2 pedido, round 11) — a diferencia de
// quick-toggle/quick-delete, esto no pasa por la ventana principal: PowerShell controla la sesión
// de medios directo desde el proceso principal (ver runMediaControl).
ipcMain.on("dock-media-control", (_event, action) => {
  runMediaControl(action, () => {
    lastMediaStateKey = null; // fuerza que esta corrida mande el estado aunque no haya cambiado
    probeMediaOnce(() => {});
  });
});

// Volumen (punto pedido, round 14) — mismo patrón que dock-media-control: un proceso de
// PowerShell aparte para la acción, y al terminar un sondeo extra inmediato (en vez de esperar los
// 3s normales de startSystemWatcher) para que el dock vea el nuevo nivel al toque.
ipcMain.on("dock-volume-control", (_event, payload) => {
  const action = typeof payload === "string" ? payload : payload?.action;
  const level = typeof payload === "string" ? undefined : payload?.level;
  runVolumeControl(action, level, () => {
    lastSystemStateKey = null;
    probeSystemOnce(() => {});
  });
});

// Selector de monitor (punto 6 pedido por el usuario) — el dock pide la lista y manda el id
// elegido; acá se persiste y se reposiciona ya mismo con el tamaño que la ventana tenga en ese
// momento (si está colapsada o expandida).
ipcMain.handle("dock-get-displays", () => {
  const prefs = readDockPrefs();
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id,
    label: `Monitor ${i + 1}${d.id === screen.getPrimaryDisplay().id ? " (principal)" : ""}`,
    selected: prefs.displayId ? d.id === prefs.displayId : d.id === screen.getPrimaryDisplay().id,
  }));
});

ipcMain.on("dock-set-display", (_event, displayId) => {
  writeDockPrefs({ ...readDockPrefs(), displayId });
  if (dockWindow && !dockWindow.isDestroyed()) {
    const bounds = dockWindow.getBounds();
    positionDockWindow(dockWindow, bounds.width, bounds.height);
  }
});

function createMainWindow(startHidden) {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 360,
    minHeight: 500,
    backgroundColor: "#09090b",
    autoHideMenuBar: true,
    show: !startHidden,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // La ventana principal arranca escondida (bandeja + dock) cuando Windows la abre sola al
      // inicio de sesión — sin esto Chromium le frena los setInterval/timers (como el chequeo de
      // notificaciones de HomeView, cada 60s) por no estar visible, y el dock nunca recibiría nada.
      backgroundThrottling: false,
    },
  });

  // Los links externos (ej. el popup de login de Google, o un enlace a Google Drive) se abren en
  // el navegador del sistema en vez de navegar la ventana de la app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  // Punto 6 pedido (round 17): "que cuando esta minimizado la app, no consuma recursos". La
  // ventana principal necesita backgroundThrottling:false (ver arriba) para que el dock siga
  // recibiendo snapshots mientras está escondida — no se puede simplemente dejar que Chromium la
  // frene. En cambio, se avisa al renderer (eventos nativos "hide"/"show"/"minimize"/"restore" de
  // BrowserWindow, que disparan sin importar QUIÉN la escondió: la bandeja, el botón de minimizar,
  // o el cierre-a-bandeja de abajo) para que éste mismo pause lo que sea puramente visual y no le
  // hace falta a nadie mientras no hay nada en pantalla (animaciones CSS/canvas) — ver
  // src/main.tsx. El cálculo de los datos que el dock necesita sigue corriendo igual.
  const notifyMainVisibility = (visible) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("app-visibility-changed", { visible });
    }
  };
  mainWindow.on("hide", () => notifyMainVisibility(false));
  mainWindow.on("minimize", () => notifyMainVisibility(false));
  mainWindow.on("show", () => notifyMainVisibility(true));
  mainWindow.on("restore", () => notifyMainVisibility(true));

  // Cerrar la ventana (la X) la minimiza a la bandeja en vez de cerrar la app — así el dock
  // flotante sigue recibiendo datos y notificaciones aunque la ventana principal no esté abierta.
  // Solo "Salir" desde la bandeja (o una actualización que se instala sola) cierra todo de verdad.
  mainWindow.on("close", (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  loadURL(mainWindow);
}

app.whenReady().then(() => {
  // El clima de "Inicio" en el dock (ver src/components/DockApp.tsx) pide la ubicación real del
  // dispositivo con navigator.geolocation — sin esto, Electron la rechaza de entrada sin ni
  // siquiera mostrar un prompt, y el clima nunca llegaría a mostrarse.
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === "geolocation");
  });

  // Arranque automático con Windows: la app se relanza sola con "--dock" al iniciar sesión,
  // directo a la bandeja + dock flotante, sin mostrar la ventana principal (ver createMainWindow).
  // Solo tiene sentido en el instalador real (en desarrollo, process.execPath es el propio
  // binario de Electron, no el .exe empaquetado).
  if (app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: true, path: process.execPath, args: ["--dock"] });
  }

  const loginSettings = app.getLoginItemSettings();
  const startHidden = app.isPackaged && (process.argv.includes("--dock") || loginSettings.wasOpenedAtLogin);

  createMainWindow(startHidden);
  createDockWindow();
  createTray();
  startForegroundWindowWatcher();
  startMediaWatcher();
  startBatteryWatcher();
  startSystemWatcher();

  // Atajo de teclado para mostrar/ocultar el dock a mano (punto 3 pedido, round 12) — no se pisa
  // con nada ya usado por Windows ni por esta app. Si otro programa ya lo tiene registrado,
  // register() devuelve false en silencio (no rompe el arranque).
  globalShortcut.register("Alt+Shift+D", toggleDockManualVisibility);
  // Sin chequeo automático al arrancar por ahora: el instalador (~250MB) todavía no tiene un feed
  // real donde publicarse (ver package.json#build.publish y la Card de Configuración), así que
  // intentarlo solo generaría un error de "no encontrado" cada vez que se abre la app. El puente
  // de IPC (app-check-for-updates / app-quit-and-install) queda listo para cuando eso se resuelva.

  app.on("activate", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    } else if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow(false);
    }
  });
});

app.on("before-quit", () => {
  app.isQuitting = true;
  if (foregroundProbeTimer) clearTimeout(foregroundProbeTimer);
  if (mediaProbeTimer) clearTimeout(mediaProbeTimer);
  if (batteryProbeTimer) clearTimeout(batteryProbeTimer);
  if (systemProbeTimer) clearTimeout(systemProbeTimer);
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  // La ventana principal ahora se esconde en vez de destruirse (ver mainWindow.on("close")), así
  // que esto en la práctica solo dispara si el dock y la bandeja no llegaron a crearse. En macOS
  // nunca se cierra sola igual, como ya era antes.
  if (process.platform !== "darwin" && app.isQuitting) app.quit();
});
