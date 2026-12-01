package com.fsrworkspace.app;

import android.graphics.Color;
import android.os.Bundle;
import android.webkit.CookieManager;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PaymentListenerPlugin.class);
        super.onCreate(savedInstanceState);

        // Edge-to-edge: el fondo real de la app se extiende detrás de la barra de estado y la de
        // gestos (en vez del scrim gris que dibuja Android por defecto ahí) en versiones de
        // Android anteriores a la 15, donde esto no viene forzado por el sistema.
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);

        // Cloudflare Turnstile (login) corre dentro de un iframe de challenges.cloudflare.com —
        // un origen de terceros respecto al de la app (https://localhost, el que usa Capacitor).
        // Capacitor deja las cookies de terceros del WebView en su default de Android (bloqueadas
        // desde Lollipop salvo que se habiliten a mano), y sin ellas el widget no tiene dónde
        // guardar su propio estado de verificación: queda mostrando "Verifying..." para siempre
        // sin llamar a ningún callback, en cada intento, en vez de resolver o fallar visiblemente.
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(getBridge().getWebView(), true);
    }
}
