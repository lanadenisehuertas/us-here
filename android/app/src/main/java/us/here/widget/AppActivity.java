package us.here.widget;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.util.Base64;
import android.util.Log;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;
import org.json.JSONObject;

/**
 * The app itself: the website, drawn by this app's own web view, full screen. No browser is involved, so nothing says
 * "Running in Chrome", and the page can put photos and videos straight into the gallery. Only the site's own addresses
 * open here: every other link goes to the phone's browser or the app it belongs to, and us-here:// goes to the widgets page.
 */
public final class AppActivity extends Activity {
    static final int PICK = 1, PLACE = 2, WRITE = 3, PUSH = 4, SHOOT = 5, MEDIA = 6;
    /** A shared photo larger than this is left out: it would not fit through the page's bridge in one piece. */
    static final int MOST_SHARED = 25 * 1024 * 1024;

    private WebView web;
    private ValueCallback<Uri[]> picking;
    private WebChromeClient.FileChooserParams waiting;
    private Uri shot;
    private GeolocationPermissions.Callback placing;
    private String placingOrigin;
    /** What another app shared, waiting for the page to ask once. Never written anywhere. */
    private volatile String shared;
    /** The bridge only answers while the page shown is the site's own. */
    private volatile boolean trusted;
    private final Map<String, Saving> savings = new ConcurrentHashMap<>();

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        // Only a build made on a computer for testing can be looked into. The one people install cannot.
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true);
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(Color.BLACK);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        frame.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(frame);
        fitBars(frame);
        prepare(web);
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        Uri asked = getIntent().getData();
        // Android may have closed the app while the camera was open. The photo still comes back to this new one.
        if (state != null) shot = state.getParcelable("shot");
        boolean camera = ours(asked) && "open=shoot".equals(asked.getFragment());
        if (!take(getIntent()) && (state != null || !shoot(asked))) web.loadUrl(ours(asked) && !(camera && state != null) ? asked.toString() : BuildConfig.SITE_URL);
        // A new look or a new photo should be on the home screen by the time someone gets back there.
        PairWidget.freshen(this, 90_000);
    }

    /** The page keeps its own black strip at the top, like the iPhone's. The bars stay black and the page sits between them. */
    @SuppressWarnings("deprecation")
    private void fitBars(FrameLayout frame) {
        getWindow().setStatusBarColor(Color.BLACK);
        getWindow().setNavigationBarColor(Color.BLACK);
        if (Build.VERSION.SDK_INT < 30) return;
        getWindow().setDecorFitsSystemWindows(false);
        frame.setOnApplyWindowInsetsListener((view, insets) -> {
            android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsets.CONSUMED;
        });
        if (getWindow().getInsetsController() != null) getWindow().getInsetsController().setSystemBarsAppearance(0,
            android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
    }

    private void prepare(WebView view) {
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString() + " UsHereApp/" + BuildConfig.VERSION_NAME);
        CookieManager.getInstance().setAcceptThirdPartyCookies(view, false);
        view.addJavascriptInterface(new Bridge(), "UsHereApp");
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return route(request.getUrl(), request.isForMainFrame());
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                trusted = ours(Uri.parse(url));
            }
            // The very first start with no connection has nothing saved yet. Later starts open from what the site keeps on the phone.
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame() && ours(request.getUrl())) offline(view);
            }
            // A phone short on memory can stop the page's own process. Without this the whole app would close; now it opens the page again.
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (view != web) return true;
                ((android.view.ViewGroup) view.getParent()).removeView(view);
                view.destroy();
                web = null;
                if (!isFinishing()) recreate();
                return true;
            }
        });
        view.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (picking != null) picking.onReceiveValue(null);
                picking = callback;
                // A photo keeps where it was taken only for an app that may read that. The phone asks once, before the first photo is picked.
                if (!params.isCaptureEnabled() && photos(params) && Build.VERSION.SDK_INT >= 29 && !allowed(Manifest.permission.ACCESS_MEDIA_LOCATION)
                    && !getPreferences(MODE_PRIVATE).getBoolean("media-asked", false)) {
                    getPreferences(MODE_PRIVATE).edit().putBoolean("media-asked", true).apply();
                    waiting = params;
                    requestPermissions(new String[] { Manifest.permission.ACCESS_MEDIA_LOCATION }, MEDIA);
                    return true;
                }
                return pick(params);
            }
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (!ours(Uri.parse(origin + "/"))) { callback.invoke(origin, false, false); return; }
                if (allowed(Manifest.permission.ACCESS_FINE_LOCATION) || allowed(Manifest.permission.ACCESS_COARSE_LOCATION)) { callback.invoke(origin, true, false); return; }
                placing = callback;
                placingOrigin = origin;
                requestPermissions(new String[] { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }, PLACE);
            }
            // The page never asks for the camera or the microphone live. Anything that does is refused.
            @Override public void onPermissionRequest(PermissionRequest request) { request.deny(); }
        });
        view.setDownloadListener((url, agent, disposition, type, length) ->
            Toast.makeText(this, "Use Save inside the app to keep this.", Toast.LENGTH_SHORT).show());
    }

    /** A plain page of the app's own, in the site's colors, with one way out: trying again. The bridge stays shut here. */
    private void offline(WebView view) {
        String page = "<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'><body style='margin:0;min-height:100vh;display:grid;place-content:center;gap:20px;"
            + "padding:32px;background:#8636CE;color:#fff;font:600 20px/1.35 sans-serif;text-align:center'><p style='margin:0'>No connection yet.<br>Us, Here opens once you're online.</p>"
            + "<a href='us-here://again' style='justify-self:center;padding:14px 26px;border-radius:999px;background:#fff;color:#2b1240;text-decoration:none'>Try again</a></body>";
        view.loadDataWithBaseURL(null, page, "text/html", "utf-8", null);
    }

    /** What happens to an address the page wants to open. True means this app handled it and the web view stays put. */
    boolean route(Uri link, boolean main) {
        if (link == null) return true;
        String scheme = link.getScheme() == null ? "" : link.getScheme().toLowerCase(Locale.ROOT);
        if (ours(link)) return false;
        if ("blob".equals(scheme) || "data".equals(scheme) || "about".equals(scheme)) return main;
        if (!main) return true;
        if ("us-here".equals(scheme) && "again".equals(link.getHost())) {
            web.loadUrl(BuildConfig.SITE_URL);
            return true;
        }
        if ("us-here".equals(scheme)) {
            try { startActivity(new Intent(Intent.ACTION_VIEW, link, this, MainActivity.class)); } catch (ActivityNotFoundException none) { Log.w("UsHere", "No widgets page"); }
            return true;
        }
        // Links to the rest of the web open in the phone's browser, or in the app the link belongs to (TikTok, Maps, Apple Music).
        if ("https".equals(scheme) || "http".equals(scheme) || "mailto".equals(scheme) || "tel".equals(scheme) || "geo".equals(scheme)) {
            Intent out = new Intent(Intent.ACTION_VIEW, link).addCategory(Intent.CATEGORY_BROWSABLE);
            try { startActivity(out); } catch (ActivityNotFoundException none) { Toast.makeText(this, "No app on this phone opens that link.", Toast.LENGTH_SHORT).show(); }
        }
        return true;
    }

    private boolean pick(WebChromeClient.FileChooserParams params) {
        try {
            startActivityForResult(params.isCaptureEnabled() ? camera() : chooser(params), PICK);
            return true;
        } catch (ActivityNotFoundException | IllegalArgumentException none) {
            picking = null;
            shot = null;
            return false;
        }
    }
    /** Only images, as the page's photo fields ask for them: image/* and the iPhone's .heic and .heif. */
    static boolean photos(WebChromeClient.FileChooserParams params) {
        String[] types = params.getAcceptTypes();
        if (types == null || types.length == 0) return false;
        for (String type : types) {
            String one = type.trim().toLowerCase(Locale.ROOT);
            if (!one.startsWith("image/") && !".heic".equals(one) && !".heif".equals(one)) return false;
        }
        return true;
    }
    private Intent chooser(WebChromeClient.FileChooserParams params) {
        // Photos come through the phone's own files, which hand over the original with its place. The photo picker always leaves the place out.
        if (photos(params)) {
            Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
            if (params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            return pick;
        }
        Intent pick = params.createIntent();
        pick.addCategory(Intent.CATEGORY_OPENABLE);
        if (params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        return pick;
    }
    /** The photo of the day: the camera writes into this app's own cache, and the page reads it from there. */
    private Intent camera() {
        File folder = new File(getCacheDir(), "camera");
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IllegalArgumentException("No room for the photo");
        File[] old = folder.listFiles();
        if (old != null) for (File file : old) if (file.lastModified() < System.currentTimeMillis() - 86_400_000L && !file.delete()) Log.w("UsHere", "An old photo stayed");
        shot = CameraFiles.forFile(this, new File(folder, "photo-" + System.currentTimeMillis() + ".jpg"));
        Intent take = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, shot);
        // The page asks for the front camera for the photo of the day. Camera apps read one of these names, if any.
        take.putExtra("android.intent.extras.CAMERA_FACING", 1).putExtra("android.intent.extras.LENS_FACING_FRONT", 1).putExtra("android.intent.extra.USE_FRONT_CAMERA", true);
        take.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        take.setClipData(ClipData.newRawUri("photo", shot));
        return take;
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        if (shot != null) state.putParcelable("shot", shot);
    }

    /** The photo button on a widget opens the camera straight away. A page can't do that without a tap of its own. */
    boolean shoot(Uri asked) {
        if (!ours(asked) || !"open=shoot".equals(asked.getFragment()) || picking != null) return false;
        try {
            startActivityForResult(camera(), SHOOT);
            return true;
        } catch (ActivityNotFoundException | IllegalArgumentException none) {
            // No camera app: the page offers its own camera button instead.
            shot = null;
            return false;
        }
    }
    /** The photo just taken waits like a shared one, and the page asks to send it as today's. */
    private void shot(int result) {
        Uri taken = shot;
        shot = null;
        boolean blank = web.getUrl() == null;
        if (result != RESULT_OK || taken == null || new File(new File(getCacheDir(), "camera"), taken.getLastPathSegment()).length() == 0) {
            if (blank) web.loadUrl(BuildConfig.SITE_URL);
            return;
        }
        Backend.LINE.execute(() -> {
            String held = readShared(taken, "image/jpeg");
            runOnUiThread(() -> {
                if (isDestroyed() || web == null) return;
                shared = held;
                web.loadUrl(BuildConfig.SITE_URL + "?shared=" + System.currentTimeMillis() + "#share=" + (held == null ? "unsupported" : "photo"));
            });
        });
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == SHOOT) { shot(result); return; }
        if (request != PICK || picking == null) return;
        ValueCallback<Uri[]> callback = picking;
        picking = null;
        Uri taken = shot;
        shot = null;
        if (result != RESULT_OK) { callback.onReceiveValue(null); return; }
        // Some camera apps answer yes and write nothing. Then there is no photo, not an empty one.
        if (taken != null) { callback.onReceiveValue(new File(new File(getCacheDir(), "camera"), taken.getLastPathSegment()).length() > 0 ? new Uri[] { taken } : null); return; }
        List<Uri> chosen = new ArrayList<>();
        if (data != null && data.getClipData() != null) for (int i = 0; i < data.getClipData().getItemCount(); i++) chosen.add(data.getClipData().getItemAt(i).getUri());
        else if (data != null && data.getData() != null) chosen.add(data.getData());
        if (chosen.isEmpty()) { callback.onReceiveValue(null); return; }
        // The page gets copies read as originals, so their day and place come along. Copying takes a moment, away from the screen.
        Context context = getApplicationContext();
        Backend.LINE.execute(() -> {
            Uri[] given = copied(context, chosen);
            runOnUiThread(() -> callback.onReceiveValue(given));
        });
    }

    /** Copies of picked photos in this app's cache. Any one that can't be copied is handed over as it was picked. */
    static Uri[] copied(Context context, List<Uri> picked) {
        File folder = new File(context.getCacheDir(), "picked");
        File[] old = folder.listFiles();
        if (old != null) for (File file : old) if (file.lastModified() < System.currentTimeMillis() - 86_400_000L && !file.delete()) Log.w("UsHere", "An old copy stayed");
        Uri[] given = new Uri[picked.size()];
        long now = System.currentTimeMillis();
        for (int i = 0; i < given.length; i++) {
            Uri one = picked.get(i);
            given[i] = one;
            if (i > 999 || !folder.isDirectory() && !folder.mkdirs()) continue;
            File copy = new File(folder, "pick-" + now + "-" + i + "-" + nameOf(context, one));
            try (InputStream in = original(context, one); OutputStream out = new FileOutputStream(copy)) {
                if (in == null) throw new java.io.IOException("Nothing to read");
                byte[] buffer = new byte[64 * 1024];
                long total = 0;
                for (int read; (read = in.read(buffer)) > 0; ) {
                    total += read;
                    if (total > 60_000_000L) throw new java.io.IOException("Too big");
                    out.write(buffer, 0, read);
                }
                given[i] = CameraFiles.forPicked(context, copy);
            } catch (Exception | OutOfMemoryError failed) {
                Log.w("UsHere", "A photo went as it was picked: " + failed.getClass().getSimpleName());
                if (copy.exists() && !copy.delete()) Log.w("UsHere", "A half copy stayed");
            }
        }
        return given;
    }
    /** The photo as it was taken, place included, when this app may read where photos were taken. Otherwise the phone's own copy. */
    static InputStream original(Context context, Uri picked) throws java.io.IOException {
        ContentResolver resolver = context.getContentResolver();
        if (Build.VERSION.SDK_INT >= 29 && context.checkSelfPermission(Manifest.permission.ACCESS_MEDIA_LOCATION) == PackageManager.PERMISSION_GRANTED) {
            try {
                Uri media = MediaStore.AUTHORITY.equals(picked.getAuthority()) ? picked : DocumentsContract.isDocumentUri(context, picked) ? MediaStore.getMediaUri(context, picked) : null;
                InputStream whole = media == null ? null : resolver.openInputStream(MediaStore.setRequireOriginal(media));
                if (whole != null) return whole;
            } catch (Exception refused) { Log.i("UsHere", "The original stayed closed: " + refused.getClass().getSimpleName()); }
        }
        return resolver.openInputStream(picked);
    }
    /** The picked file's own name, in letters that are safe in a file name, so the page and the gallery keep it. */
    static String nameOf(Context context, Uri picked) {
        String name = null;
        try (Cursor row = context.getContentResolver().query(picked, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (row != null && row.moveToFirst() && !row.isNull(0)) name = row.getString(0);
        } catch (Exception unknown) { Log.i("UsHere", "No name for a picked photo"); }
        if (name == null) name = picked.getLastPathSegment();
        if (name != null) name = name.substring(Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1);
        String safe = name == null ? "" : name.replaceAll("[^A-Za-z0-9._-]", "_").replaceAll("^[._-]+", "");
        if (safe.length() > 100) safe = safe.substring(safe.length() - 100).replaceAll("^[._-]+", "");
        return safe.isEmpty() ? "photo.jpg" : safe;
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == PUSH) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) pushToken(true);
            // Asked twice and refused, the phone stops showing the question. Then only its settings can allow them.
            else pushReply("blocked", shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS) ? "" : "settings", null);
            return;
        }
        if (request == MEDIA) {
            WebChromeClient.FileChooserParams params = waiting;
            ValueCallback<Uri[]> back = picking;
            waiting = null;
            // Yes or no, the photos are picked next. Without the yes they come without their place.
            if (params != null && back != null && !pick(params)) back.onReceiveValue(null);
            return;
        }
        if (request != PLACE || placing == null) return;
        boolean yes = false;
        for (int result : results) yes |= result == PackageManager.PERMISSION_GRANTED;
        placing.invoke(placingOrigin, yes, false);
        placing = null;
    }
    private boolean allowed(String permission) { return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED; }

    /**
     * Notifications. "quiet" only reports how things are, "ask" asks the phone for permission first. The answer goes to
     * window.usHerePush: ready with a token, off, blocked, or none with a reason (setup: this copy has no Firebase settings, token: no answer from Google).
     */
    private void pushStart(boolean ask) {
        if (FirebaseApp.getApps(this).isEmpty()) { pushReply("none", "setup", null); return; }
        if (!ask && !FirebaseMessaging.getInstance().isAutoInitEnabled()) { pushReply("off", "", null); return; }
        PushService.channel(this);
        if (Build.VERSION.SDK_INT >= 33 && !allowed(Manifest.permission.POST_NOTIFICATIONS)) {
            if (ask) requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, PUSH);
            else pushReply("blocked", "", null);
            return;
        }
        pushToken(ask);
    }
    private void pushToken(boolean ask) {
        if (!PushService.shown(this)) { pushReply("blocked", "settings", null); return; }
        FirebaseMessaging messaging = FirebaseMessaging.getInstance();
        if (ask) messaging.setAutoInitEnabled(true);
        messaging.getToken().addOnCompleteListener(done -> {
            String token = done.isSuccessful() ? done.getResult() : null;
            if (token == null || token.isEmpty()) Log.w("UsHere", "No notification token", done.getException());
            pushReply(token == null || token.isEmpty() ? "none" : "ready", token == null || token.isEmpty() ? "token" : "", token);
        });
    }
    private void pushReply(String state, String reason, String token) {
        // Only the site's own page hears the token.
        if (web == null || !trusted) return;
        try {
            JSONObject said = new JSONObject().put("state", state).put("reason", reason);
            if (token != null) said.put("token", token);
            web.evaluateJavascript("window.usHerePush&&window.usHerePush(" + JSONObject.quote(said.toString()) + ")", null);
        } catch (Exception failed) { Log.w("UsHere", "Couldn't answer the page"); }
    }
    private void noticeSettings() {
        try {
            startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
        } catch (ActivityNotFoundException none) {
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
        }
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (web == null) return;
        if (take(intent)) return;
        Uri asked = intent.getData();
        if (shoot(asked)) return;
        if (Intent.ACTION_VIEW.equals(intent.getAction()) && ours(asked)) web.loadUrl(asked.toString());
    }

    /** Holds what another app shared, then opens the site afresh, which asks for it once. */
    boolean take(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return false;
        String type = intent.getType() == null ? "" : intent.getType();
        Uri stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if (type.startsWith("image/") && stream != null) {
            Backend.LINE.execute(() -> {
                String held = readShared(stream, type);
                runOnUiThread(() -> {
                    if (isDestroyed() || web == null) return;
                    shared = held;
                    web.loadUrl(BuildConfig.SITE_URL + "?shared=" + System.currentTimeMillis() + "#share=" + (held == null ? "unsupported" : "photo"));
                });
            });
            return true;
        }
        String text = intent.getStringExtra(Intent.EXTRA_TEXT), subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        String words = ((subject == null ? "" : subject + " ") + (text == null ? "" : text)).trim();
        try { shared = words.isEmpty() ? null : new JSONObject().put("text", words.length() > 4000 ? words.substring(0, 4000) : words).toString(); } catch (Exception none) { shared = null; }
        web.loadUrl(BuildConfig.SITE_URL + "?shared=" + System.currentTimeMillis() + "#share=" + (shared == null ? "unsupported" : "text"));
        return true;
    }
    private String readShared(Uri stream, String type) {
        try (InputStream in = getContentResolver().openInputStream(stream)) {
            if (in == null) return null;
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] buffer = new byte[65536];
            for (int read; (read = in.read(buffer)) > 0; ) {
                bytes.write(buffer, 0, read);
                if (bytes.size() > MOST_SHARED) return null;
            }
            String name = stream.getLastPathSegment() == null ? "shared.jpg" : stream.getLastPathSegment();
            return new JSONObject().put("name", name).put("type", type).put("data", Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)).toString();
        } catch (Exception failed) {
            Log.w("UsHere", "Couldn't read the shared photo");
            return null;
        }
    }

    private void back() {
        if (web != null && web.canGoBack()) web.goBack();
        else moveTaskToBack(true);
    }
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { back(); }

    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onPause() { if (web != null) web.onPause(); super.onPause(); }
    @Override protected void onStop() { super.onStop(); PairWidget.freshen(getApplicationContext(), 2000); }
    @Override protected void onDestroy() {
        for (Saving saving : savings.values()) saving.drop();
        savings.clear();
        if (web != null) web.destroy();
        super.onDestroy();
    }

    static boolean ours(Uri asked) {
        Uri site = Uri.parse(BuildConfig.SITE_URL);
        return asked != null && "https".equals(asked.getScheme()) && site.getAuthority().equals(asked.getAuthority())
            && asked.getPath() != null && asked.getPath().startsWith(site.getPath());
    }

    /** One photo, video or file on its way into the gallery, in pieces. */
    private final class Saving {
        final Uri uri;
        final File file;
        final OutputStream out;
        final long size;
        long written;
        Saving(Uri uri, File file, OutputStream out, long size) { this.uri = uri; this.file = file; this.out = out; this.size = size; }
        void drop() {
            try { out.close(); } catch (Exception ignored) { /* Already closed. */ }
            if (uri != null) getContentResolver().delete(uri, null, null);
            if (file != null && !file.delete()) Log.w("UsHere", "A half-saved file stayed");
        }
    }

    /** What the page may ask of the app. Everything here answers only while the site's own page is showing. */
    final class Bridge {
        @JavascriptInterface public String begin(String name, String type, double size) {
            if (!trusted || size <= 0 || size > 4e9) return "";
            String clean = name.replaceAll("[^\\p{L}\\p{N} ._()-]", "_").replaceAll("^\\.+", "");
            if (clean.isEmpty()) clean = "us-here";
            String folder = type.startsWith("image/") ? Environment.DIRECTORY_PICTURES : type.startsWith("video/") ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_DOWNLOADS;
            try {
                Saving saving;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, clean);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, type);
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, folder + "/Us, Here");
                    values.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    Uri where = type.startsWith("image/") ? MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                        : type.startsWith("video/") ? MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                        : MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                    Uri item = resolver.insert(where, values);
                    if (item == null) return "";
                    OutputStream out = resolver.openOutputStream(item);
                    if (out == null) { resolver.delete(item, null, null); return ""; }
                    saving = new Saving(item, null, out, (long) size);
                } else {
                    // Before Android 10 the gallery's folders need a yes first. The page then says to tap again.
                    if (!allowed(Manifest.permission.WRITE_EXTERNAL_STORAGE)) {
                        runOnUiThread(() -> requestPermissions(new String[] { Manifest.permission.WRITE_EXTERNAL_STORAGE }, WRITE));
                        return "";
                    }
                    @SuppressWarnings("deprecation") File place = new File(Environment.getExternalStoragePublicDirectory(folder), "Us, Here");
                    if (!place.isDirectory() && !place.mkdirs()) return "";
                    File file = new File(place, clean);
                    for (int n = 2; file.exists(); n++) file = new File(place, n + "-" + clean);
                    saving = new Saving(null, file, new FileOutputStream(file), (long) size);
                }
                String token = UUID.randomUUID().toString();
                savings.put(token, saving);
                return token;
            } catch (Exception failed) {
                Log.w("UsHere", "Couldn't start saving", failed);
                return "";
            }
        }
        @JavascriptInterface public boolean part(String token, String piece) {
            Saving saving = savings.get(token);
            if (!trusted || saving == null) return false;
            try {
                byte[] bytes = Base64.decode(piece, Base64.DEFAULT);
                if (saving.written + bytes.length > saving.size) { savings.remove(token); saving.drop(); return false; }
                saving.out.write(bytes);
                saving.written += bytes.length;
                return true;
            } catch (Exception failed) {
                savings.remove(token);
                saving.drop();
                return false;
            }
        }
        @JavascriptInterface public String end(String token) {
            Saving saving = savings.remove(token);
            if (saving == null) return "";
            try {
                saving.out.close();
                if (saving.written != saving.size) { saving.drop(); return ""; }
                if (saving.uri != null) {
                    ContentValues done = new ContentValues();
                    done.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    getContentResolver().update(saving.uri, done, null, null);
                } else {
                    MediaScannerConnection.scanFile(AppActivity.this, new String[] { saving.file.getAbsolutePath() }, null, null);
                }
                return "saved";
            } catch (Exception failed) {
                saving.drop();
                return "";
            }
        }
        @JavascriptInterface public void drop(String token) {
            Saving saving = savings.remove(token);
            if (saving != null) saving.drop();
        }
        @JavascriptInterface public void pushOn(String mode) {
            if (trusted) runOnUiThread(() -> pushStart("ask".equals(mode)));
        }
        @JavascriptInterface public void pushOff() {
            if (!trusted || FirebaseApp.getApps(AppActivity.this).isEmpty()) return;
            FirebaseMessaging.getInstance().setAutoInitEnabled(false);
            FirebaseMessaging.getInstance().deleteToken();
        }
        @JavascriptInterface public void pushSettings() {
            if (trusted) runOnUiThread(AppActivity.this::noticeSettings);
        }
        @JavascriptInterface public String takeShare() {
            if (!trusted) return "";
            String held = shared;
            shared = null;
            return held == null ? "" : held;
        }
        /** Which app this is, so the site offers only what it can do. */
        @JavascriptInterface public String version() { return trusted ? BuildConfig.VERSION_NAME : ""; }
        @JavascriptInterface public void share(String text) {
            if (!trusted) return;
            Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
            runOnUiThread(() -> {
                try { startActivity(Intent.createChooser(send, null)); } catch (ActivityNotFoundException none) { Log.w("UsHere", "Nothing to share with"); }
            });
        }
    }
}
