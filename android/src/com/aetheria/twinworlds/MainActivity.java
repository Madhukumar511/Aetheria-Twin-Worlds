package com.aetheria.twinworlds;

import android.app.Activity;
import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Fullscreen sensorLandscape WebView host for AETHERIA — Twin Worlds.
 * Serves bundled game files from AssetManager over a synthetic HTTPS origin
 * (https://appassets.androidplatform.net/) so fetch(), GLTFLoader, Web Workers,
 * and IndexedDB run 100% offline with zero CORS issues.
 */
public class MainActivity extends Activity {
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + ASSET_HOST + "/index.html";

    private WebView webView;
    private long lastBackMs = 0L;

    private static final class AndroidBridge {
        @JavascriptInterface
        public boolean isAndroidApp() {
            return true;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window win = getWindow();
        win.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        win.getDecorView().setBackgroundColor(Color.BLACK);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = win.getAttributes();
            lp.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            win.setAttributes(lp);
        }
        /* Unlock 90/120Hz high-refresh display mode when supported by the device */
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            android.view.Display disp = win.getWindowManager().getDefaultDisplay();
            if (disp != null) {
                android.view.Display.Mode cur = disp.getMode();
                android.view.Display.Mode best = cur;
                for (android.view.Display.Mode m : disp.getSupportedModes()) {
                    if (m.getPhysicalWidth() == cur.getPhysicalWidth()
                        && m.getPhysicalHeight() == cur.getPhysicalHeight()
                        && m.getRefreshRate() > best.getRefreshRate()) {
                        best = m;
                    }
                }
                if (best.getModeId() != cur.getModeId()) {
                    WindowManager.LayoutParams lp = win.getAttributes();
                    lp.preferredDisplayModeId = best.getModeId();
                    win.setAttributes(lp);
                }
            }
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(16, 12, 8));
        /* LAYER_TYPE_NONE avoids allocating a redundant full-screen GPU FBO copy
           every frame while the Activity remains hardware-accelerated. */
        webView.setLayerType(View.LAYER_TYPE_NONE, null);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setTextZoom(100);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        setHighRenderPriority(s);
        s.setUserAgentString(s.getUserAgentString() + " AetheriaAPK/1.0");

        webView.addJavascriptInterface(new AndroidBridge(), "AetheriaAndroid");

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage cm) {
                return true;
            }
        });

        final AssetManager am = getAssets();
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if (uri == null || !ASSET_HOST.equalsIgnoreCase(uri.getHost())) {
                    return null;
                }
                String path = uri.getPath();
                if (path == null || path.isEmpty() || "/".equals(path)) {
                    path = "/index.html";
                }
                if (path.startsWith("/")) {
                    path = path.substring(1);
                }
                // Prevent path traversal outside APK assets
                if (path.contains("..")) {
                    return notFound();
                }
                try {
                    InputStream is = am.open(path);
                    String mime = mimeFor(path);
                    Map<String, String> headers = new HashMap<>();
                    headers.put("Access-Control-Allow-Origin", "*");
                    boolean isStatic = path.endsWith(".glb") || path.endsWith(".jpg")
                        || path.endsWith(".png") || path.endsWith(".webp");
                    headers.put("Cache-Control", isStatic
                        ? "public, max-age=31536000, immutable" : "no-cache");
                    try {
                        AssetFileDescriptor afd = am.openFd(path);
                        long len = afd.getLength();
                        afd.close();
                        if (len >= 0) {
                            headers.put("Content-Length", String.valueOf(len));
                        }
                    } catch (IOException ignored) {
                        // Compressed asset inside APK — stream length omitted
                    }
                    String enc = (mime.startsWith("text/") ||
                                  mime.equals("application/javascript") ||
                                  mime.equals("application/json")) ? "UTF-8" : null;
                    return new WebResourceResponse(mime, enc, 200, "OK", headers, is);
                } catch (IOException e) {
                    return notFound();
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (u == null) return true;
                String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
                if ("https".equals(scheme) && ASSET_HOST.equalsIgnoreCase(u.getHost())) {
                    return false;
                }
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                view.evaluateJavascript("window.__AETHERIA_ANDROID = true;", null);
            }
        });

        setContentView(webView);
        applyImmersive();
        webView.loadUrl(START_URL);
    }

    @SuppressWarnings("deprecation")
    private static void setHighRenderPriority(WebSettings s) {
        try {
            s.setRenderPriority(WebSettings.RenderPriority.HIGH);
        } catch (Throwable ignored) {}
    }

    private static WebResourceResponse notFound() {
        return new WebResourceResponse(
            "text/plain",
            "UTF-8",
            404,
            "Not Found",
            new HashMap<String, String>(),
            new ByteArrayInputStream(new byte[0])
        );
    }

    private static String mimeFor(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".html") || p.endsWith(".htm")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".glb")) return "model/gltf-binary";
        if (p.endsWith(".gltf")) return "model/gltf+json";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".wasm")) return "application/wasm";
        if (p.endsWith(".mp3")) return "audio/mpeg";
        if (p.endsWith(".ogg")) return "audio/ogg";
        if (p.endsWith(".wav")) return "audio/wav";
        return "application/octet-stream";
    }

    private void applyImmersive() {
        View decor = getWindow().getDecorView();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_FULLSCREEN);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyImmersive();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.resumeTimers();
        }
        applyImmersive();
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
            webView.pauseTimers();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.loadUrl("about:blank");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript(
            "(function(){"
            + "var cp=document.getElementById('cityPhoneModal');"
            + "if(cp&&cp.style.display!=='none'&&cp.style.display!==''){cp.style.display='none';return 'closed';}"
            + "var wb=document.getElementById('wardrobeModal');"
            + "if(wb&&wb.style.display!=='none'&&wb.style.display!==''){wb.style.display='none';return 'closed';}"
            + "var ww=document.getElementById('weaponWheel');"
            + "if(ww&&ww.classList.contains('open')){ww.classList.remove('open');return 'closed';}"
            + "var wm=document.getElementById('worldMapOverlay');"
            + "if(wm&&wm.classList.contains('open')){wm.classList.remove('open');return 'closed';}"
            + "var tb=document.getElementById('toolbar');"
            + "if(tb&&tb.classList.contains('open')){tb.classList.remove('open');var mb=document.getElementById('menuBtn');if(mb)mb.setAttribute('aria-expanded','false');return 'closed';}"
            + "var sw=document.getElementById('switchWheel');"
            + "if(sw&&sw.style.display==='flex'){sw.style.display='none';return 'closed';}"
            + "if(window.__anim&&window.__anim.state&&window.__anim.state.debugOn){window.__anim.toggleDebug();return 'closed';}"
            + "return 'exit';"
            + "})()",
            value -> {
                if ("\"closed\"".equals(value)) {
                    return;
                }
                long now = System.currentTimeMillis();
                if (now - lastBackMs < 2200L) {
                    finish();
                } else {
                    lastBackMs = now;
                    Toast.makeText(MainActivity.this,
                        "Press back again to exit Aetheria",
                        Toast.LENGTH_SHORT).show();
                }
            }
        );
    }
}
