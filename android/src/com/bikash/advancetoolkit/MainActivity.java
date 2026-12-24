package com.bikash.advancetoolkit;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;
import org.json.JSONTokener;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.zip.GZIPInputStream;
import java.util.zip.InflaterInputStream;

/**
 * Advance Toolkit — Android APK Host Activity (v1.3.0)
 * Serves bundled web assets on https://appassets.androidplatform.net, enforces Basic Mode only
 * (AI Mode disabled), and exposes native AndroidNet (HttpURLConnection + hidden Chromium WebView
 * renderer with zero-drop takeResult transfer) plus native Downloads support.
 */
public class MainActivity extends Activity {
    private static final String APP_HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + APP_HOST + "/index.html";
    private static final int FILE_CHOOSER_REQUEST_CODE = 1001;
    private static final int MAX_RESPONSE_BYTES = 3_000_000;
    private static final String DEFAULT_UA =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private ExecutorService netExecutor;
    private final ConcurrentHashMap<String, String> netResults = new ConcurrentHashMap<>();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private FrameLayout hiddenRenderHost;
    private final AtomicBoolean renderBusy = new AtomicBoolean(false);

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        netExecutor = Executors.newFixedThreadPool(8);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            getWindow().setStatusBarColor(Color.parseColor("#0A1026"));
            getWindow().setNavigationBarColor(Color.parseColor("#090D16"));
        }

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#090D16"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#090D16"));
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        hiddenRenderHost = new FrameLayout(this);
        hiddenRenderHost.setAlpha(0f);
        hiddenRenderHost.setVisibility(View.INVISIBLE);
        hiddenRenderHost.setClickable(false);
        hiddenRenderHost.setFocusable(false);
        root.addView(hiddenRenderHost, new FrameLayout.LayoutParams(1, 1));

        setContentView(root);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
        }
        CookieManager.getInstance().setAcceptCookie(true);

        webView.addJavascriptInterface(new AndroidDownloadBridge(), "AndroidDownloader");
        webView.addJavascriptInterface(new AndroidNetBridge(), "AndroidNet");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && APP_HOST.equalsIgnoreCase(uri.getHost())) {
                    return serveLocalAsset(uri);
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.US);
                String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.US);
                if (APP_HOST.equals(host)) {
                    return false;
                }
                if ("http".equals(scheme) || "https".equals(scheme)
                        || "mailto".equals(scheme) || "tel".equals(scheme)
                        || "sms".equals(scheme) || "whatsapp".equals(scheme)
                        || "tg".equals(scheme)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                        return true;
                    } catch (ActivityNotFoundException e) {
                        Toast.makeText(MainActivity.this, "No app found to open link", Toast.LENGTH_SHORT).show();
                        return true;
                    }
                }
                return false;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                injectBlobDownloadHook(view);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("Advance Toolkit")
                        .setMessage(message)
                        .setPositiveButton(android.R.string.ok, (d, w) -> result.confirm())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("Advance Toolkit")
                        .setMessage(message)
                        .setPositiveButton(android.R.string.ok, (d, w) -> result.confirm())
                        .setNegativeButton(android.R.string.cancel, (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), FILE_CHOOSER_REQUEST_CODE);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    Toast.makeText(MainActivity.this, "Could not open file chooser", Toast.LENGTH_SHORT).show();
                    return false;
                }
            }
        });

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {
                if (url == null) return;
                if (url.startsWith("data:")) {
                    String fileName = URLUtil.guessFileName(url, contentDisposition, mimeType);
                    saveDataUrlToDownloads(url, fileName, mimeType);
                    return;
                }
                if (url.startsWith("blob:")) {
                    String safeName = URLUtil.guessFileName("export.txt", contentDisposition, mimeType);
                    String js = "(function(){fetch(" + quoteJs(url) + ").then(function(r){return r.blob();}).then(function(b){"
                            + "var fr=new FileReader();fr.onloadend=function(){"
                            + "AndroidDownloader.saveBase64(fr.result," + quoteJs(safeName) + ",b.type||'application/octet-stream');"
                            + "};fr.readAsDataURL(b);}).catch(function(){});})();";
                    webView.evaluateJavascript(js, null);
                    return;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception ignored) {
                }
            }
        });

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    private void injectBlobDownloadHook(WebView view) {
        String js = "(function(){if(window.__tkBlobHooked)return;window.__tkBlobHooked=true;"
                + "var origClick=HTMLAnchorElement.prototype.click;"
                + "HTMLAnchorElement.prototype.click=function(){"
                + "try{var href=this.getAttribute('href')||'';var dl=this.getAttribute('download');"
                + "if(dl!=null&&window.AndroidDownloader){"
                + "var name=dl||'export.txt';"
                + "if(href.indexOf('data:')===0){window.AndroidDownloader.saveBase64(href,name,'application/octet-stream');return;}"
                + "if(href.indexOf('blob:')===0){fetch(href).then(function(r){return r.blob();}).then(function(b){"
                + "var fr=new FileReader();fr.onloadend=function(){window.AndroidDownloader.saveBase64(fr.result,name,b.type||'application/octet-stream');};"
                + "fr.readAsDataURL(b);}).catch(function(){});return;}"
                + "}}catch(e){}"
                + "return origClick.apply(this,arguments);};})();";
        view.evaluateJavascript(js, null);
    }

    @SuppressWarnings("deprecation")
    private boolean isOnlineNow() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Network nw = cm.getActiveNetwork();
                if (nw == null) return false;
                NetworkCapabilities caps = cm.getNetworkCapabilities(nw);
                return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
            }
            NetworkInfo ni = cm.getActiveNetworkInfo();
            return ni != null && ni.isConnected();
        } catch (Exception e) {
            return true;
        }
    }

    private static String quoteJs(String s) {
        if (s == null) return "\"\"";
        StringBuilder sb = new StringBuilder(s.length() + 4);
        sb.append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '\\': sb.append("\\\\"); break;
                case '"': sb.append("\\\""); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                case '\u2028': sb.append("\\u2028"); break;
                case '\u2029': sb.append("\\u2029"); break;
                default: sb.append(c);
            }
        }
        sb.append('"');
        return sb.toString();
    }

    private class AndroidNetBridge {
        @JavascriptInterface
        public boolean isOnline() {
            return isOnlineNow();
        }

        @JavascriptInterface
        public String takeResult(String reqId) {
            if (reqId == null) return "";
            String val = netResults.remove(reqId);
            return val == null ? "" : val;
        }

        private void publishResult(String reqId, String jsonResult) {
            netResults.put(reqId, jsonResult == null ? "{}" : jsonResult);
            final String cb = "window.__tkAndroidNetReady&&window.__tkAndroidNetReady(" + quoteJs(reqId) + ");";
            mainHandler.post(() -> {
                if (webView != null) {
                    webView.evaluateJavascript(cb, null);
                }
            });
        }

        private HttpURLConnection openConfigured(String urlStr, String method, String headersJson, int timeoutMs) throws Exception {
            URL url = new URL(urlStr);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod(method);
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(timeoutMs);
            conn.setReadTimeout(timeoutMs);
            conn.setRequestProperty("User-Agent", DEFAULT_UA);
            conn.setRequestProperty("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7");
            conn.setRequestProperty("Accept-Language", "en-US,en;q=0.9");
            conn.setRequestProperty("Accept-Encoding", "gzip, deflate");
            conn.setRequestProperty("Cache-Control", "no-cache");
            conn.setRequestProperty("Upgrade-Insecure-Requests", "1");
            conn.setRequestProperty("Sec-Fetch-Dest", "document");
            conn.setRequestProperty("Sec-Fetch-Mode", "navigate");
            conn.setRequestProperty("Sec-Fetch-Site", "none");
            try {
                String ck = CookieManager.getInstance().getCookie(urlStr);
                if (ck != null && !ck.isEmpty()) {
                    conn.setRequestProperty("Cookie", ck);
                }
            } catch (Exception ignored) {
            }
            if (headersJson != null && !headersJson.trim().isEmpty()) {
                try {
                    JSONObject hdrs = new JSONObject(headersJson);
                    Iterator<String> it = hdrs.keys();
                    while (it.hasNext()) {
                        String k = it.next();
                        String v = hdrs.optString(k, "");
                        if (k != null && !k.isEmpty() && v != null && !v.isEmpty()) {
                            String kl = k.toLowerCase(Locale.US);
                            if (!"host".equals(kl) && !"content-length".equals(kl) && !"accept-encoding".equals(kl)) {
                                conn.setRequestProperty(k, v);
                            }
                        }
                    }
                } catch (Exception ignored) {
                }
            }
            return conn;
        }

        private byte[] readAllBytes(InputStream rawIn, String enc) throws IOException {
            byte[] raw;
            try (ByteArrayOutputStream rawBuf = new ByteArrayOutputStream()) {
                byte[] buf = new byte[16384];
                int n;
                int total = 0;
                while ((n = rawIn.read(buf)) != -1 && total < MAX_RESPONSE_BYTES) {
                    int toWrite = Math.min(n, MAX_RESPONSE_BYTES - total);
                    rawBuf.write(buf, 0, toWrite);
                    total += toWrite;
                }
                raw = rawBuf.toByteArray();
            } finally {
                try {
                    rawIn.close();
                } catch (Exception ignored) {
                }
            }
            if (raw.length == 0) return raw;
            boolean looksGzip = raw.length >= 2 && (raw[0] & 0xFF) == 0x1F && (raw[1] & 0xFF) == 0x8B;
            if (enc.contains("gzip") || looksGzip) {
                try (GZIPInputStream gis = new GZIPInputStream(new ByteArrayInputStream(raw));
                     ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                    byte[] buf = new byte[16384];
                    int n;
                    int total = 0;
                    while ((n = gis.read(buf)) != -1 && total < MAX_RESPONSE_BYTES) {
                        int toWrite = Math.min(n, MAX_RESPONSE_BYTES - total);
                        out.write(buf, 0, toWrite);
                        total += toWrite;
                    }
                    return out.toByteArray();
                } catch (Exception ignored) {
                    return raw;
                }
            }
            if (enc.contains("deflate")) {
                try (InflaterInputStream iis = new InflaterInputStream(new ByteArrayInputStream(raw));
                     ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                    byte[] buf = new byte[16384];
                    int n;
                    int total = 0;
                    while ((n = iis.read(buf)) != -1 && total < MAX_RESPONSE_BYTES) {
                        int toWrite = Math.min(n, MAX_RESPONSE_BYTES - total);
                        out.write(buf, 0, toWrite);
                        total += toWrite;
                    }
                    return out.toByteArray();
                } catch (Exception ignored) {
                    return raw;
                }
            }
            return raw;
        }

        @JavascriptInterface
        public void request(String reqId, String urlStr, String method, String headersJson, String body, boolean followRedirects, int timeoutMs) {
            final int safeTimeout = Math.max(3000, Math.min(28000, timeoutMs > 0 ? timeoutMs : 14000));
            final String initMethod = (method == null || method.trim().isEmpty()) ? "GET" : method.trim().toUpperCase(Locale.US);
            if (netExecutor == null || netExecutor.isShutdown()) return;

            netExecutor.execute(() -> {
                long started = System.currentTimeMillis();
                JSONObject out = new JSONObject();
                HttpURLConnection conn = null;
                try {
                    String currentUrl = urlStr;
                    String currentMethod = initMethod;
                    String currentBody = body;
                    int maxHops = followRedirects ? 7 : 0;
                    int status = 0;
                    String statusText = "";
                    JSONObject respHeaders = new JSONObject();
                    String responseBody = "";

                    for (int hop = 0; hop <= maxHops; hop++) {
                        if (currentUrl == null || (!currentUrl.startsWith("http://") && !currentUrl.startsWith("https://"))) {
                            throw new IllegalArgumentException("Only public http:// or https:// URLs are allowed.");
                        }
                        if (conn != null) {
                            try {
                                conn.disconnect();
                            } catch (Exception ignored) {
                            }
                            conn = null;
                        }
                        conn = openConfigured(currentUrl, currentMethod, headersJson, safeTimeout);
                        if (currentBody != null && !currentBody.isEmpty() && !"GET".equals(currentMethod) && !"HEAD".equals(currentMethod)) {
                            conn.setDoOutput(true);
                            byte[] payload = currentBody.getBytes(StandardCharsets.UTF_8);
                            conn.setFixedLengthStreamingMode(payload.length);
                            try (OutputStream os = conn.getOutputStream()) {
                                os.write(payload);
                            }
                        }
                        status = conn.getResponseCode();
                        statusText = conn.getResponseMessage() == null ? "" : conn.getResponseMessage();
                        respHeaders = new JSONObject();
                        Map<String, List<String>> hdrMap = conn.getHeaderFields();
                        if (hdrMap != null) {
                            for (Map.Entry<String, List<String>> e : hdrMap.entrySet()) {
                                if (e.getKey() != null && e.getValue() != null && !e.getValue().isEmpty()) {
                                    respHeaders.put(e.getKey().toLowerCase(Locale.US), e.getValue().get(0));
                                    if ("set-cookie".equalsIgnoreCase(e.getKey())) {
                                        for (String ck : e.getValue()) {
                                            try {
                                                CookieManager.getInstance().setCookie(currentUrl, ck);
                                            } catch (Exception ignored) {
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        if (followRedirects && hop < maxHops && (status == 301 || status == 302 || status == 303 || status == 307 || status == 308)) {
                            String loc = respHeaders.optString("location", "").trim();
                            if (!loc.isEmpty()) {
                                URL nextUrl = new URL(new URL(currentUrl), loc);
                                String nextStr = nextUrl.toString();
                                if (nextStr.startsWith("http://") || nextStr.startsWith("https://")) {
                                    if (status == 303 || ((status == 301 || status == 302) && "POST".equals(currentMethod))) {
                                        currentMethod = "GET";
                                        currentBody = "";
                                    }
                                    currentUrl = nextStr;
                                    continue;
                                }
                            }
                        }
                        if (!"HEAD".equals(currentMethod)) {
                            InputStream rawIn = null;
                            try {
                                rawIn = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
                            } catch (Exception ignored) {
                            }
                            if (rawIn != null) {
                                String enc = respHeaders.optString("content-encoding", "").toLowerCase(Locale.US);
                                responseBody = new String(readAllBytes(rawIn, enc), StandardCharsets.UTF_8);
                            }
                        }
                        break;
                    }
                    out.put("ok", true);
                    out.put("status", status);
                    out.put("statusText", statusText);
                    out.put("finalUrl", currentUrl);
                    out.put("headers", respHeaders);
                    out.put("body", responseBody);
                    out.put("latencyMs", System.currentTimeMillis() - started);
                } catch (Exception e) {
                    try {
                        out.put("ok", false);
                        out.put("status", 0);
                        out.put("statusText", "Network Error");
                        out.put("finalUrl", urlStr == null ? "" : urlStr);
                        out.put("headers", new JSONObject());
                        out.put("body", "");
                        out.put("error", e.getMessage() == null ? "Network request failed" : e.getMessage());
                        out.put("latencyMs", System.currentTimeMillis() - started);
                    } catch (Exception ignored) {
                    }
                } finally {
                    if (conn != null) {
                        try {
                            conn.disconnect();
                        } catch (Exception ignored) {
                        }
                    }
                }
                publishResult(reqId, out.toString());
            });
        }

        @SuppressLint("SetJavaScriptEnabled")
        @JavascriptInterface
        public void renderPage(String reqId, String urlStr, int waitMs, int timeoutMs) {
            final long started = System.currentTimeMillis();
            final int safeWait = Math.max(800, Math.min(7000, waitMs > 0 ? waitMs : 2200));
            final int safeTimeout = Math.max(8000, Math.min(28000, timeoutMs > 0 ? timeoutMs : 18000));
            if (urlStr == null || (!urlStr.startsWith("http://") && !urlStr.startsWith("https://"))) {
                publishResult(reqId, "{\"ok\":false,\"status\":0,\"error\":\"Invalid URL\"}");
                return;
            }
            mainHandler.post(() -> {
                if (hiddenRenderHost == null) {
                    publishResult(reqId, "{\"ok\":false,\"status\":0,\"error\":\"Renderer unavailable\"}");
                    return;
                }
                if (!renderBusy.compareAndSet(false, true)) {
                    mainHandler.postDelayed(() -> renderPage(reqId, urlStr, safeWait, safeTimeout), 450);
                    return;
                }
                final WebView[] holder = new WebView[1];
                final AtomicBoolean done = new AtomicBoolean(false);
                final Runnable[] captureHolder = new Runnable[1];
                final int[] challengeRetries = new int[]{0};

                final Runnable cleanup = () -> {
                    WebView w = holder[0];
                    holder[0] = null;
                    if (w != null) {
                        try {
                            w.stopLoading();
                            w.loadUrl("about:blank");
                            hiddenRenderHost.removeView(w);
                            w.destroy();
                        } catch (Exception ignored) {
                        }
                    }
                    renderBusy.set(false);
                };

                final Runnable timeoutTask = () -> {
                    if (!done.compareAndSet(false, true)) return;
                    try {
                        JSONObject out = new JSONObject();
                        out.put("ok", false);
                        out.put("status", 0);
                        out.put("finalUrl", urlStr);
                        out.put("body", "");
                        out.put("error", "Live page render timed out");
                        out.put("latencyMs", System.currentTimeMillis() - started);
                        publishResult(reqId, out.toString());
                    } catch (Exception ignored) {
                    }
                    cleanup.run();
                };
                mainHandler.postDelayed(timeoutTask, safeTimeout);

                try {
                    WebView rView = new WebView(MainActivity.this);
                    holder[0] = rView;
                    WebSettings ws = rView.getSettings();
                    ws.setJavaScriptEnabled(true);
                    ws.setDomStorageEnabled(true);
                    ws.setDatabaseEnabled(true);
                    ws.setLoadsImagesAutomatically(false);
                    ws.setBlockNetworkImage(true);
                    ws.setUserAgentString(DEFAULT_UA);
                    ws.setCacheMode(WebSettings.LOAD_DEFAULT);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
                        CookieManager.getInstance().setAcceptThirdPartyCookies(rView, true);
                    }
                    CookieManager.getInstance().setAcceptCookie(true);
                    hiddenRenderHost.addView(rView, new FrameLayout.LayoutParams(1024, 768));

                    final String captureJs = "(function(){try{"
                            + "var t=(document.title||'');"
                            + "var h=document.documentElement?document.documentElement.outerHTML:'';"
                            + "if(h.length>2800000)h=h.slice(0,2800000);"
                            + "var isCh=/just a moment|checking your browser|attention required|verify you are human/i.test(t+' '+h.slice(0,3000));"
                            + "return JSON.stringify({finalUrl:location.href,title:t,isChallenge:isCh,html:h});"
                            + "}catch(e){return JSON.stringify({finalUrl:'',title:'',isChallenge:false,html:'',err:String(e)});}})()";

                    captureHolder[0] = () -> {
                        if (done.get() || holder[0] == null) return;
                        holder[0].evaluateJavascript(captureJs, raw -> {
                            if (done.get()) return;
                            try {
                                String decoded = raw;
                                if (decoded != null && decoded.startsWith("\"") && decoded.endsWith("\"")) {
                                    decoded = new JSONTokener(decoded).nextValue().toString();
                                }
                                JSONObject parsed = new JSONObject(decoded == null ? "{}" : decoded);
                                boolean isCh = parsed.optBoolean("isChallenge", false);
                                String html = parsed.optString("html", "");
                                if (isCh && challengeRetries[0] < 3 && (System.currentTimeMillis() - started) < (safeTimeout - 3000)) {
                                    challengeRetries[0]++;
                                    mainHandler.postDelayed(captureHolder[0], 2000);
                                    return;
                                }
                                if (!done.compareAndSet(false, true)) return;
                                mainHandler.removeCallbacks(timeoutTask);
                                JSONObject out = new JSONObject();
                                out.put("ok", html.length() > 0);
                                out.put("status", html.length() > 0 ? 200 : 0);
                                out.put("finalUrl", parsed.optString("finalUrl", urlStr));
                                out.put("headers", new JSONObject().put("content-type", "text/html; charset=utf-8"));
                                out.put("body", html);
                                out.put("rendered", true);
                                out.put("latencyMs", System.currentTimeMillis() - started);
                                publishResult(reqId, out.toString());
                                cleanup.run();
                            } catch (Exception ex) {
                                if (!done.compareAndSet(false, true)) return;
                                mainHandler.removeCallbacks(timeoutTask);
                                publishResult(reqId, "{\"ok\":false,\"status\":0,\"error\":\"Failed to capture rendered DOM\"}");
                                cleanup.run();
                            }
                        });
                    };

                    rView.setWebViewClient(new WebViewClient() {
                        private boolean scheduled = false;

                        @Override
                        public void onPageFinished(WebView view, String url) {
                            if (done.get() || scheduled) return;
                            scheduled = true;
                            view.evaluateJavascript(
                                    "(function(){try{window.scrollTo(0,Math.min(document.body?document.body.scrollHeight:0,4000));setTimeout(function(){window.scrollTo(0,0);},350);}catch(e){}})();",
                                    null
                            );
                            mainHandler.postDelayed(captureHolder[0], safeWait);
                        }

                        @Override
                        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                            String sch = request.getUrl() != null && request.getUrl().getScheme() != null
                                    ? request.getUrl().getScheme().toLowerCase(Locale.US)
                                    : "";
                            return !("http".equals(sch) || "https".equals(sch));
                        }

                        @Override
                        public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                            if (failingUrl != null && failingUrl.equals(urlStr) && !done.get()) {
                                if (!done.compareAndSet(false, true)) return;
                                mainHandler.removeCallbacks(timeoutTask);
                                try {
                                    JSONObject err = new JSONObject();
                                    err.put("ok", false);
                                    err.put("status", 0);
                                    err.put("error", description == null ? "Render error" : description);
                                    publishResult(reqId, err.toString());
                                } catch (Exception ignored) {
                                    publishResult(reqId, "{\"ok\":false,\"status\":0,\"error\":\"Render error\"}");
                                }
                                cleanup.run();
                            }
                        }
                    });
                    rView.loadUrl(urlStr);
                } catch (Exception e) {
                    mainHandler.removeCallbacks(timeoutTask);
                    if (done.compareAndSet(false, true)) {
                        try {
                            JSONObject err = new JSONObject();
                            err.put("ok", false);
                            err.put("status", 0);
                            err.put("error", e.getMessage() == null ? "WebView init failed" : e.getMessage());
                            publishResult(reqId, err.toString());
                        } catch (Exception ignored) {
                            publishResult(reqId, "{\"ok\":false,\"status\":0,\"error\":\"WebView init failed\"}");
                        }
                    }
                    cleanup.run();
                }
            });
        }
    }

    private WebResourceResponse serveLocalAsset(Uri uri) {
        String rawPath = uri.getPath();
        if (rawPath == null || rawPath.isEmpty() || "/".equals(rawPath)) {
            rawPath = "/index.html";
        }
        if ("/sw.js".equals(rawPath)) {
            return createTextResponse(404, "Not Found", "text/plain", "");
        }
        if ("/api/app-version".equals(rawPath)) {
            return createTextResponse(200, "OK", "application/json",
                    "{\"ok\":true,\"buildId\":\"apk-1.3.0\",\"mode\":\"android-apk\"}");
        }
        if ("/api/places/status".equals(rawPath)) {
            return createTextResponse(200, "OK", "application/json",
                    "{\"ok\":true,\"configured\":false,\"mode\":\"basic-only\"}");
        }
        if ("/api/ai-mode/execute".equals(rawPath)) {
            return createTextResponse(403, "Forbidden", "application/json",
                    "{\"ok\":false,\"disabledInApk\":true,\"error\":\"AI Mode is turned OFF in this APK. Use Basic Mode.\"}");
        }
        if ("/api/extension-files".equals(rawPath)) {
            return createTextResponse(200, "OK", "application/json",
                    "{\"ok\":true,\"files\":[]}");
        }
        String relPath = rawPath.startsWith("/") ? rawPath.substring(1) : rawPath;
        AssetManager am = getAssets();
        InputStream stream = openAssetQuiet(am, "www/" + relPath);
        if (stream == null && !hasExtension(relPath)) {
            relPath = "index.html";
            stream = openAssetQuiet(am, "www/index.html");
        }
        if (stream == null) {
            return createTextResponse(404, "Not Found", "text/plain", "Asset not found: " + relPath);
        }
        String mime = guessMimeType(relPath);
        Map<String, String> headers = new HashMap<>();
        headers.put("Access-Control-Allow-Origin", "*");
        if (relPath.startsWith("assets/")) {
            headers.put("Cache-Control", "public, max-age=31536000, immutable");
        } else {
            headers.put("Cache-Control", "no-cache");
        }
        return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, stream);
    }

    private InputStream openAssetQuiet(AssetManager am, String path) {
        try {
            return am.open(path);
        } catch (IOException e) {
            return null;
        }
    }

    private WebResourceResponse createTextResponse(int code, String reason, String mime, String body) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Access-Control-Allow-Origin", "*");
        headers.put("Cache-Control", "no-store");
        InputStream in = new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8));
        return new WebResourceResponse(mime, "UTF-8", code, reason, headers, in);
    }

    private boolean hasExtension(String path) {
        int slash = path.lastIndexOf('/');
        int dot = path.lastIndexOf('.');
        return dot > slash;
    }

    private String guessMimeType(String path) {
        String p = path.toLowerCase(Locale.US);
        if (p.endsWith(".html") || p.endsWith(".htm")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".webmanifest")) return "application/manifest+json";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".gif")) return "image/gif";
        if (p.endsWith(".ico")) return "image/x-icon";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".woff")) return "font/woff";
        if (p.endsWith(".ttf")) return "font/ttf";
        if (p.endsWith(".txt") || p.endsWith(".csv")) return "text/plain";
        if (p.endsWith(".xml")) return "application/xml";
        return "application/octet-stream";
    }

    private class AndroidDownloadBridge {
        @JavascriptInterface
        public void saveBase64(String dataUrl, String fileName, String mimeType) {
            runOnUiThread(() -> saveDataUrlToDownloads(dataUrl, fileName, mimeType));
        }
    }

    private void saveDataUrlToDownloads(String dataUrl, String fileName, String mimeType) {
        try {
            if (dataUrl == null || !dataUrl.contains(",")) return;
            String safeName = (fileName == null || fileName.trim().isEmpty())
                    ? "export.txt"
                    : fileName.replaceAll("[^a-zA-Z0-9._-]", "_");
            String meta = dataUrl.substring(0, dataUrl.indexOf(','));
            String payload = dataUrl.substring(dataUrl.indexOf(',') + 1);
            byte[] bytes = meta.contains(";base64")
                    ? Base64.decode(payload, Base64.DEFAULT)
                    : Uri.decode(payload).getBytes(StandardCharsets.UTF_8);
            String finalMime = (mimeType == null || mimeType.trim().isEmpty()) ? "application/octet-stream" : mimeType;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                values.put(MediaStore.Downloads.MIME_TYPE, finalMime);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                ContentResolver resolver = getContentResolver();
                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri != null) {
                    try (OutputStream out = resolver.openOutputStream(uri)) {
                        if (out != null) out.write(bytes);
                    }
                    Toast.makeText(this, "Saved to Downloads: " + safeName, Toast.LENGTH_SHORT).show();
                }
            } else {
                File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                if (!dir.exists()) dir.mkdirs();
                File outFile = new File(dir, safeName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                }
                Toast.makeText(this, "Saved to Downloads: " + safeName, Toast.LENGTH_SHORT).show();
            }
        } catch (Exception e) {
            Toast.makeText(this, "Could not save file: " + e.getMessage(), Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQUEST_CODE && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    ClipData clip = data.getClipData();
                    results = new Uri[clip.getItemCount()];
                    for (int i = 0; i < clip.getItemCount(); i++) {
                        results[i] = clip.getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView != null && webView.canGoBack()) {
            webView.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        if (netExecutor != null) {
            netExecutor.shutdownNow();
            netExecutor = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
