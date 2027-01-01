package local.vitra.player;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Color;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.ProgressBar;
import java.io.*;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

public final class PlayerActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private final ExecutorService media = Executors.newSingleThreadExecutor();
    private final ExecutorService catalog = Executors.newSingleThreadExecutor();
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private FrameLayout loading;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(16,17,15));
        FrameLayout root = new FrameLayout(this);
        root.addView(web);
        // Keep a native launch indicator while a cold WebView prepares its first frame.
        loading = new FrameLayout(this);
        loading.setBackgroundColor(Color.rgb(16,17,15));
        float dp = getResources().getDisplayMetrics().density;
        int side = Math.round(72*dp);
        ImageView mark = new ImageView(this);
        mark.setImageResource(R.drawable.vitra);
        loading.addView(mark,new FrameLayout.LayoutParams(side,side,Gravity.CENTER));
        ProgressBar spinner = new ProgressBar(this);
        spinner.setContentDescription("Загрузка плеера");
        spinner.setTranslationY(72*dp);
        loading.addView(spinner,new FrameLayout.LayoutParams(side/3,side/3,Gravity.CENTER));
        root.addView(loading);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view,insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left,bars.top,bars.right,bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptCookie(false);
        web.setWebViewClient(new LocalOnly());
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> result,
                                                       FileChooserParams params) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = result;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                boolean image = false;
                for (String type : params.getAcceptTypes()) if (type.startsWith("image/")) image = true;
                intent.setType(image ? "image/*" : "*/*");
                try { startActivityForResult(intent, 11); }
                catch (RuntimeException e) { chooser = null; result.onReceiveValue(null); }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(),"VitraAndroid");
        web.loadUrl(HOME);
    }

    @Override protected void onActivityResult(int request, int code, Intent data) {
        super.onActivityResult(request,code,data);
        if (request != 11 || chooser == null) return;
        Uri uri = code == RESULT_OK && data != null ? data.getData() : null;
        chooser.onReceiveValue(uri != null && "content".equals(uri.getScheme()) ? new Uri[]{uri} : null);
        chooser = null;
    }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
        web.evaluateJavascript("window.dispatchEvent(new Event('focus'))", null);
    }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override public void onBackPressed() {
        web.evaluateJavascript("typeof window.vitraReply==='function' && window.dispatchEvent(new Event('vitra-back'))",
                handled -> { if (!"true".equals(handled)) finish(); });
    }
    @Override protected void onDestroy() {
        if (chooser != null) chooser.onReceiveValue(null);
        media.shutdownNow();
        catalog.shutdownNow();
        web.removeJavascriptInterface("VitraAndroid");
        ((FrameLayout)web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }

    // The bridge is only reachable by the packaged document. No frames, arbitrary
    // URLs, file paths or external navigation are accepted from JavaScript.
    private final class LocalOnly extends WebViewClient {
        @Override public void onPageFinished(WebView view, String url) {
            if (loading == null || !HOME.equals(url)) return;
            view.postVisualStateCallback(0,new WebView.VisualStateCallback() {
                @Override public void onComplete(long id) {
                    if (loading == null || isDestroyed()) return;
                    ((FrameLayout)loading.getParent()).removeView(loading);
                    loading = null;
                }
            });
        }
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !HOME.equals(request.getUrl().toString());
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!HOST.equals(uri.getHost())) return null; // Network fetches are restricted by the document CSP.
            String path = uri.getPath();
            if (path != null && path.matches("/[a-zA-Z0-9_./-]+") && !path.contains("..")) {
                String ext = MimeTypeMap.getFileExtensionFromUrl(path);
                String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                if ("js".equals(ext)) type = "application/javascript";
                if ("css".equals(ext)) type = "text/css";
                if ("svg".equals(ext)) type = "image/svg+xml";
                if ("woff2".equals(ext)) type = "font/woff2";
                try {
                    return new WebResourceResponse(type, "utf-8", getAssets().open(path.substring(1)));
                } catch (IOException ignored) { }
            }
            return new WebResourceResponse("text/plain","utf-8",404,"Not Found",null,null);
        }
    }

    public final class Bridge {
        @JavascriptInterface public void post(int id, String command, String payload) {
            if (payload == null || payload.length() > 131072 || command == null) return;
            Runnable work = () -> {
                try {
                    Object value = execute(command,new JSONObject(payload));
                    reply(id,true,value);
                } catch (Exception e) {
                    reply(id,false,e instanceof IllegalArgumentException ? e.getMessage() : "Команда Android недоступна");
                }
            };
            switch (command) {
                case "open_streaming_service": case "notification_settings": case "pin_widget": case "close": case "full_lyrics": case "morph_tick":
                    runOnUiThread(work); break;
                case "deezer_covers": catalog.execute(work); break;
                default: media.execute(work);
            }
        }
    }

    private void reply(int id, boolean ok, Object value) {
        String args = new JSONArray().put(id).put(ok).put(value).toString();
        runOnUiThread(() -> {
            if (!isDestroyed() && !isFinishing() && HOME.equals(web.getUrl())) {
                web.evaluateJavascript("window.vitraReply?.(...JSON.parse(" + JSONObject.quote(args) + "))",null);
            }
        });
    }

    private Object execute(String command, JSONObject args) throws Exception {
        switch (command) {
            case "full_lyrics": fullLyrics(args.getBoolean("enabled")); break;
            case "morph_tick": web.performHapticFeedback(android.view.HapticFeedbackConstants.CLOCK_TICK); break;
            case "media_state": return Sessions.state(this,args.optBoolean("queue"));
            case "media_art": return Sessions.art(this,args);
            case "queue_art": return Sessions.queueArt(this,args);
            case "media_action": Sessions.action(this,args); break;
            case "media_volume": return Sessions.volume(this,args);
            case "deezer_covers": return deezer(args.getString("term"));
            case "open_streaming_service": launch(args.getString("service")); break;
            case "notification_settings":
                try {
                    if (Build.VERSION.SDK_INT < 30) throw new android.content.ActivityNotFoundException();
                    startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                            .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                                    new ComponentName(this,PlayerListener.class).flattenToString()));
                } catch (android.content.ActivityNotFoundException e) {
                    startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
                }
                break;
            case "widget_style": MiniPlayer.style(this,args); break;
            case "widget_cover": MiniPlayer.cover(this,args); break;
            case "pin_widget":
                AppWidgetManager manager = AppWidgetManager.getInstance(this);
                if (!manager.isRequestPinAppWidgetSupported() ||
                    !manager.requestPinAppWidget(new ComponentName(this,MiniPlayer.class),null,null))
                    throw new IllegalArgumentException("Откройте список виджетов на главном экране и выберите VITRA Плеер.");
                break;
            case "close": finish(); break;
            default: throw new IllegalArgumentException("Неизвестная команда");
        }
        return JSONObject.NULL;
    }

    private void fullLyrics(boolean enabled) {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller == null) return;
            if (enabled) {
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            } else {
                controller.show(WindowInsets.Type.systemBars());
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_DEFAULT);
            }
        } else {
            web.setSystemUiVisibility(enabled ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
                    View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION : View.SYSTEM_UI_FLAG_VISIBLE);
        }
    }

    private void launch(String service) {
        String[] packages;
        String url;
        switch (service) {
            case "spotify": packages = new String[]{"com.spotify.music"}; url = "https://open.spotify.com/"; break;
            case "yandex": packages = new String[]{"ru.yandex.music"}; url = "https://music.yandex.ru/"; break;
            case "vk": packages = new String[]{"com.vk.music","com.bsbportal.music","com.vkontakte.android"}; url = "https://music.vk.com/"; break;
            case "youtube": packages = new String[]{"com.google.android.apps.youtube.music"}; url = "https://music.youtube.com/"; break;
            case "apple": packages = new String[]{"com.apple.android.music"}; url = "https://music.apple.com/"; break;
            default: throw new IllegalArgumentException("Неизвестный сервис");
        }
        for (String name : packages) {
            Intent app = getPackageManager().getLaunchIntentForPackage(name);
            if (app != null) { startActivity(app); return; }
        }
        startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));
    }

    private static JSONArray deezer(String term) throws Exception {
        if (term.trim().isEmpty() || term.length() > 240) throw new IllegalArgumentException();
        URL url = new URL("https://api.deezer.com/search?limit=12&q=" + Uri.encode(term));
        HttpsURLConnection http = (HttpsURLConnection) url.openConnection();
        http.setInstanceFollowRedirects(false);
        http.setConnectTimeout(5000);
        http.setReadTimeout(5000);
        try {
            if (http.getResponseCode() != 200) throw new IOException();
            ByteArrayOutputStream body = new ByteArrayOutputStream();
            try (InputStream stream = http.getInputStream()) {
                byte[] buffer = new byte[8192];
                int n;
                while ((n = stream.read(buffer)) != -1) {
                    if (body.size() + n > 524288) throw new IOException();
                    body.write(buffer,0,n);
                }
            }
            JSONArray rows = new JSONObject(body.toString("UTF-8")).getJSONArray("data");
            JSONArray result = new JSONArray();
            for (int i=0; i<Math.min(rows.length(),12); i++) {
                JSONObject entry = rows.getJSONObject(i);
                result.put(new JSONObject().put("title",entry.optString("title"))
                        .put("artist",entry.getJSONObject("artist").optString("name"))
                        .put("album",entry.getJSONObject("album").optString("title"))
                        .put("duration",entry.optInt("duration")).put("hash",entry.optString("md5_image")));
            }
            return result;
        } finally { http.disconnect(); }
    }
}
