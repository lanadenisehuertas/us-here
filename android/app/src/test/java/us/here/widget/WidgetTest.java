package us.here.widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.graphics.Bitmap;
import android.content.Intent;
import android.net.Uri;
import android.graphics.Canvas;
import android.graphics.Color;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.TextView;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.Shadows;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;
import org.robolectric.shadows.ShadowLooper;

/** Runs against a stand-in server on this computer. Nothing here reaches a real project. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class WidgetTest {
    private static final String ME = "11111111-1111-1111-1111-111111111111";
    private Context context;
    private Store store;
    private Backend backend;
    private ServerSocket server;
    private final Map<String, Object[]> replies = Collections.synchronizedMap(new HashMap<>());
    private final List<String> asked = Collections.synchronizedList(new ArrayList<>());
    private volatile Runnable during = () -> {};

    @Before public void start() throws Exception {
        SecretKey key = new SecretKeySpec(new byte[32], "AES");
        Store.keys = () -> key;
        context = RuntimeEnvironment.getApplication();
        store = new Store(context);
        backend = new Backend(context);
        server = new ServerSocket(0, 20, InetAddress.getLoopbackAddress());
        Backend.base = "http://127.0.0.1:" + server.getLocalPort();
        Thread thread = new Thread(this::serve);
        thread.setDaemon(true);
        thread.start();
        replies.put("/auth/v1/token", new Object[] {200, session("first", 3600)});
        replies.put("/auth/v1/logout", new Object[] {204, ""});
        replies.put("/rest/v1/rpc/widget_snapshot", new Object[] {200, snapshot(Store.today().toString(), true).toString()});
        replies.put("/storage", new Object[] {200, jpeg()});
    }
    @After public void stop() throws Exception { server.close(); }

    private void serve() {
        while (!server.isClosed()) try (Socket socket = server.accept()) {
            InputStream in = socket.getInputStream();
            StringBuilder head = new StringBuilder();
            while (head.indexOf("\r\n\r\n") < 0) head.append((char) in.read());
            int length = 0;
            for (String line : head.toString().split("\r\n")) if (line.toLowerCase().startsWith("content-length:")) length = Integer.parseInt(line.substring(15).trim());
            byte[] body = new byte[length];
            for (int at = 0; at < length; ) at += in.read(body, at, length - at);
            String path = head.toString().split(" ")[1];
            asked.add(path + " " + new String(body, StandardCharsets.UTF_8));
            during.run();
            Object[] reply = {404, "{}"};
            // The longest address that fits answers, so one ending in _with can answer apart from the one without.
            String best = "";
            synchronized (replies) { for (var each : replies.entrySet()) if (path.startsWith(each.getKey()) && each.getKey().length() > best.length()) { best = each.getKey(); reply = each.getValue(); } }
            byte[] out = reply[1] instanceof byte[] bytes ? bytes : reply[1].toString().getBytes(StandardCharsets.UTF_8);
            OutputStream to = socket.getOutputStream();
            to.write(("HTTP/1.1 " + reply[0] + " x\r\nContent-Length: " + out.length + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.UTF_8));
            to.write(out);
            to.flush();
        } catch (Exception closed) { /* The next request, or the end of the test. */ }
    }
    private static String session(String name, int seconds) { return "{\"access_token\":\"access-" + name + "\",\"refresh_token\":\"refresh-" + name + "\",\"expires_in\":" + seconds + "}"; }
    private static JSONObject snapshot(String day, boolean plan) throws Exception {
        JSONObject made = new JSONObject().put("day", day).put("mine", ME + "/daily/" + day + "/" + ME + ".jpg").put("theirs", JSONObject.NULL)
            .put("my_color", "#f78b64").put("their_color", "#8636ce").put("their_name", "Sam");
        return plan ? made.put("next", new JSONObject().put("title", "Night market, then the pier").put("day", Store.today().plusDays(4).toString())) : made;
    }
    private static Bitmap photo(int from, int to) {
        Bitmap made = Bitmap.createBitmap(900, 1200, Bitmap.Config.ARGB_8888);
        android.graphics.Paint paint = new android.graphics.Paint();
        paint.setShader(new android.graphics.LinearGradient(0, 0, 900, 1200, from, to, android.graphics.Shader.TileMode.CLAMP));
        new Canvas(made).drawPaint(paint);
        return made;
    }
    private static byte[] jpeg() {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        photo(0xFFE8A070, 0xFF503070).compress(Bitmap.CompressFormat.JPEG, 80, out);
        return out.toByteArray();
    }
    private long photosAsked() { return asked.stream().filter(path -> path.startsWith("/storage")).count(); }
    private File thumbnail() { return new File(context.getNoBackupFilesDir(), "mine.jpg"); }

    @Test public void photosStayHiddenUntilAllowedAndSignOutLeavesNothing() throws Exception {
        backend.signIn("a@example.com", "secret-word");
        assertTrue(store.signedIn());
        assertEquals("Not even downloaded", 0, photosAsked());
        store.showPhotos(true);
        assertEquals(Backend.Result.FRESH, backend.refresh());
        assertTrue(store.photo("mine").getWidth() < 900);
        assertNull(store.photo("theirs"));
        backend.refresh();
        assertEquals("The same photo is not loaded twice", 1, photosAsked());
        String saved = context.getSharedPreferences("widget", 0).getAll().toString();
        assertFalse(saved.contains("access-first") || saved.contains("refresh-first") || saved.contains("secret-word"));
        store.showPhotos(false);
        assertFalse(thumbnail().exists());
        store.showPhotos(true);
        backend.refresh();
        assertTrue(thumbnail().exists());
        backend.signOut();
        assertTrue(context.getSharedPreferences("widget", 0).getAll().isEmpty());
        assertFalse(thumbnail().exists());
        assertTrue(asked.get(asked.size() - 1).startsWith("/auth/v1/logout"));
    }

    @Test public void signingOutDuringARefreshWritesNothingBack() throws Exception {
        backend.signIn("a@example.com", "x");
        store.showPhotos(true);
        during = store::clear;
        assertEquals(Backend.Result.SIGNED_OUT, backend.refresh());
        assertTrue(context.getSharedPreferences("widget", 0).getAll().isEmpty());
        assertFalse(thumbnail().exists());
    }

    @Test public void sessionsRenewAndEndButSurviveABadConnection() throws Exception {
        replies.put("/auth/v1/token", new Object[] {200, session("old", 1)});
        backend.signIn("a@example.com", "x");
        replies.put("/auth/v1/token", new Object[] {200, session("new", 3600)});
        assertEquals(Backend.Result.FRESH, backend.refresh());
        assertTrue(asked.stream().anyMatch(line -> line.contains("refresh-old")));
        assertEquals("access-new", store.session().getString("access"));
        store.signIn(new JSONObject().put("access", "a").put("refresh", "b").put("until", 0));
        replies.put("/auth/v1/token", new Object[] {503, "<html>busy</html>"});
        assertEquals(Backend.Result.OFFLINE, backend.refresh());
        assertTrue(store.signedIn());
        replies.put("/auth/v1/token", new Object[] {400, "{\"error_code\":\"refresh_token_not_found\"}"});
        assertEquals(Backend.Result.SIGNED_OUT, backend.refresh());
        assertFalse(store.signedIn());
    }

    @Test public void anUninvitedAccountIsTurnedAway() {
        replies.put("/rest/v1/rpc/widget_snapshot", new Object[] {400, "{\"message\":\"Invite required\"}"});
        String said = "";
        try { backend.signIn("c@example.com", "x"); } catch (Exception refused) { said = refused.getMessage(); }
        assertEquals("This account hasn’t been invited.", said);
        assertFalse(store.signedIn());
    }

    @Test public void anOlderDayLosesItsPhotosButKeepsTheNextDate() throws Exception {
        backend.signIn("a@example.com", "x");
        store.showPhotos(true);
        backend.refresh();
        context.getSharedPreferences("widget", 0).edit().putString("snapshot", snapshot(Store.today().minusDays(1).toString(), true).toString()).commit();
        assertNull(store.photo("mine"));
        assertFalse(thumbnail().exists());
        assertEquals("You: no photo yet. Sam: no photo yet", Painter.todayWords(store.snapshot(), true));
        assertEquals("In 4 days: Night market, then the pier", Painter.aheadWords(store.snapshot(), true));
    }

    @Test public void everyColorCanBeReadOnEveryGround() throws Exception {
        for (String ground : new String[] {"dark", "paper", "theirs", "mine", "nonsense"})
            for (String color : new String[] {"#8636ce", "#000000", "#0000ff", "#f78b64", "#ffffff", "nonsense"}) {
                Painter.Tones tone = new Painter.Tones(new JSONObject().put("my_color", color).put("their_color", color).put("look", new JSONObject().put("ground", ground)));
                assertTrue(ground + color, Painter.contrast(tone.mine, tone.slot) >= 3 && Painter.contrast(tone.theirs, tone.slot) >= 3 && Painter.contrast(tone.ink, tone.ground) >= 4.5);
            }
    }

    /** The same looks as in widget-paint.js: what the web app shows is what the phone draws. */
    @Test public void aSeeThroughWidgetLetsTheWallpaperThrough() throws Exception {
        String[][] web = {
            {"dark-glass", "990C0B0D", "00000000", "750C0B0D", "FF404041", "FFF8F4F6", "FFF89774", "CCF78B64", "CC6B2BA4"},
            {"dark-clear", "000C0B0D", "990C0B0D", "C70C0B0D", "FF414142", "FFF8F4F6", "FFF89774", "9EF78B64", "B3562385"},
            {"paper-glass", "94F1E6FA", "00000000", "9EFFFFFF", "FFD3D1D5", "FF2A1140", "FFA25C42", "CCF78B64", "CC6B2BA4"},
            {"paper-clear", "00F1E6FA", "94F1E6FA", "C7FFFFFF", "FFC7C7C7", "FF2A1140", "FF92533B", "9EF78B64", "B3562385"},
            {"theirs-glass", "B3562385", "00000000", "9E250F3A", "FF4B3065", "FFFFFFFF", "FFF78B64", "CCF78B64", "CC6B2BA4"},
            {"theirs-clear", "00562385", "B3562385", "C7250F3A", "FF554465", "FFFFFFFF", "FFFAAA8F", "9EF78B64", "B3562385"},
            {"mine-glass", "ADFABCA5", "00000000", "9EFFFFFF", "FFDFCFC9", "FF2A1140", "FFA25C42", "CCF78B64", "CC6B2BA4"},
            {"mine-clear", "00FABCA5", "ADFABCA5", "C7FFFFFF", "FFC7C7C7", "FF2A1140", "FF92533B", "9EF78B64", "B3562385"}
        };
        Painter painter = new Painter(context);
        JSONObject given = snapshot(Store.today().toString(), true).put("my_color", "#f78b64").put("their_color", "#8636ce");
        for (String[] row : web) {
            given.put("look", new JSONObject().put("ground", row[0]).put("style", "soft"));
            Painter.Tones tone = new Painter.Tones(given);
            int[] ours = {tone.sheet, tone.pill, tone.tile, tone.slot, tone.ink, tone.mine, tone.thin(tone.mineAwake), tone.under(tone.theirsAwake)};
            for (int at = 0; at < ours.length; at += 1) for (int shift = 0; shift < 32; shift += 8)
                assertTrue(row[0] + " " + at + " " + Integer.toHexString(ours[at]) + " " + row[at + 1], Math.abs((ours[at] >>> shift & 255) - (Integer.parseUnsignedInt(row[at + 1], 16) >>> shift & 255)) <= 1);
            Bitmap picture = painter.draw(328, 160, given, true, null, null);
            assertEquals(Color.alpha(tone.sheet), Color.alpha(picture.getPixel(picture.getWidth() / 2, 4)));
            // A little keeps a thin ground. A lot has none, only the words do.
            assertTrue(row[0], row[0].endsWith("clear") ? Color.alpha(tone.sheet) == 0 && Color.alpha(tone.pill) > 120 : Color.alpha(tone.sheet) < 200);
            save("glass-" + row[0], wall(picture));
            save("glass-" + row[0] + "-button", wall(painter.button(150, 150, given, 0, false)));
        }
        assertTrue(Painter.seeThrough(given));
        assertFalse(Painter.seeThrough(given.put("look", new JSONObject().put("ground", "dark"))));
    }
    private static Bitmap wall(Bitmap picture) {
        Bitmap made = Bitmap.createBitmap(picture.getWidth(), picture.getHeight(), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(made);
        canvas.drawColor(0xFF6FA8F5);
        android.graphics.Paint paint = new android.graphics.Paint();
        paint.setColor(0xFFFFE08A);
        canvas.drawCircle(made.getWidth() * .8f, made.getHeight() * .3f, made.getHeight() * .5f, paint);
        canvas.drawBitmap(picture, 0, 0, null);
        return made;
    }

    @Test public void theWidgetFollowsWhatWasPickedInTheApp() throws Exception {
        Painter painter = new Painter(context);
        ByteArrayOutputStream png = new ByteArrayOutputStream();
        photo(0xFFF78B64, 0xFF8636CE).compress(Bitmap.CompressFormat.PNG, 100, png);
        JSONObject given = snapshot(Store.today().toString(), true).put("kept", 13).put("promise", "The last dumpling is yours.").put("drawn", java.util.Base64.getEncoder().encodeToString(png.toByteArray()));
        String[][] looks = {{"them", "theirs", "promise", "sam"}, {"drawn", "mine", "kept", "us, here"}, {"count", "dark", "date", ""}, {"pair", "paper", "none", "Señor Ñ & me"}, {"note", "paper", "kept", "us, here"}, {"days", "dark", "promise", "us, here"}, {"song", "mine", "date", "us, here"}, {"promise", "theirs", "kept", "us, here"}, {"since", "mine", "date", "us, here"},
            {"them-note", "paper", "none", "us, here"}, {"count-pair", "dark", "date", "us, here"}, {"since-song", "theirs-clear", "none", "us, here"}, {"days-drawn", "mine", "none", ""}, {"promise-count", "dark-glass", "none", "us, here"}};
        StringBuilder month = new StringBuilder();
        for (int day = 0; day < Store.today().getDayOfMonth(); day += 1) month.append("nmtbk".charAt(day % 5));
        given.put("note", "Your jacket’s still at my place. I’m keeping it.").put("month", month).put("song", new JSONObject().put("title", "Gymnopédie No. 1 by Erik Satie").put("mine", false));
        for (String style : new String[] {"soft", "dots"})
            for (String[] look : looks) {
                given.put("look", new JSONObject().put("layout", look[0]).put("ground", look[1]).put("foot", look[2]).put("title", look[3]).put("style", style));
                save(style + "-" + look[0], painter.draw(328, 160, given, true, null, null));
                save(style + "-" + look[0] + "-small", painter.draw(160, 180, given, true, null, null));
            }
        given.put("look", new JSONObject().put("layout", "promise"));
        assertEquals("You: photo is in. Sam: no photo yet. The last dumpling is yours.", Painter.todayWords(given, true));
        // Nothing to show yet is still a finished widget.
        JSONObject empty = snapshot(Store.today().toString(), false);
        for (String[] look : looks) painter.draw(150, 100, empty.put("look", new JSONObject().put("layout", look[0]).put("title", "")), true, null, null);
        // Two things: each half says what it shows and opens its own place.
        given.put("since", Store.today().minusDays(412).toString());
        for (String one : new String[] {"pair", "them", "drawn", "count", "since", "days", "note", "song", "promise"})
            for (String other : new String[] {"pair", "them", "drawn", "count", "since", "days", "note", "song", "promise"}) {
                given.put("look", new JSONObject().put("layout", one + "-" + other));
                for (int[] size : new int[][] {{328, 160}, {150, 100}, {328, 360}}) assertNotNull(painter.draw(size[0], size[1], given, true, null, null));
            }
        given.put("look", new JSONObject().put("layout", "them-note"));
        assertEquals("Sam: no photo yet", Painter.todayWords(given, true));
        assertEquals("Your jacket’s still at my place. I’m keeping it.", Painter.aheadWords(given, true));
        assertTrue(Painter.beside(328, 160, given));
        assertFalse(Painter.beside(160, 180, given));
        assertEquals(List.of("pair"), Painter.shows(given.put("look", new JSONObject().put("layout", "them-hologram"))));
        given.put("look", new JSONObject().put("layout", "since"));
        assertEquals("412 days together", Painter.aheadWords(given, true));
        given.remove("since");
        given.put("look", new JSONObject().put("foot", "kept"));
        assertEquals("13 days kept", Painter.aheadWords(given, true));
        given.put("look", new JSONObject().put("layout", "count"));
        assertEquals("4 days to Night market, then the pier", Painter.aheadWords(given, true));
        given.put("look", new JSONObject().put("layout", "count").put("foot", "since"));
        assertEquals("4 days to Night market, then the pier", Painter.aheadWords(given, true));
        assertEquals("412 days together", Painter.aheadWords(given.put("since", Store.today().minusDays(412).toString()), true));
        painter.draw(328, 160, given.put("drawn", "not a picture"), true, null, null);
    }

    @Test public void everyButtonOpensItsOwnPlace() throws Exception {
        Painter painter = new Painter(context);
        for (String style : new String[] {"soft", "dots"}) {
            JSONObject given = new JSONObject().put("look", new JSONObject().put("style", style));
            for (int kind = 0; kind < Painter.KINDS.length; kind += 1) {
                assertTrue(OpenActivity.PLACES.contains(Painter.PLACES[kind]));
                save("button-" + style + "-" + Painter.KINDS[kind], painter.button(72, 72, given, kind, false));
                save("button-" + style + "-" + Painter.KINDS[kind] + "-named", painter.button(150, 150, given, kind, false));
                View one = ButtonWidget.one(context, painter, given, kind, 72, 90).apply(context, null);
                assertTrue(one.findViewById(R.id.picture).getContentDescription().length() > 5);
                one.findViewById(R.id.picture).performClick();
                assertEquals(Painter.PLACES[kind], Shadows.shadowOf(RuntimeEnvironment.getApplication()).getNextStartedActivity().getAction());
            }
            View row = ButtonWidget.row(context, painter, given).apply(context, null);
            float unit = context.getResources().getDisplayMetrics().density;
            row.measure(View.MeasureSpec.makeMeasureSpec(Math.round(328 * unit), View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(Math.round(80 * unit), View.MeasureSpec.EXACTLY));
            row.layout(0, 0, row.getMeasuredWidth(), row.getMeasuredHeight());
            Bitmap picture = Bitmap.createBitmap(row.getWidth(), row.getHeight(), Bitmap.Config.ARGB_8888);
            row.draw(new Canvas(picture));
            save("buttons-" + style, picture);
        }
        assertNotNull(android.view.LayoutInflater.from(context).inflate(R.layout.buttons_preview, null));
        for (int picture : new int[] {R.drawable.do_photo, R.drawable.do_note, R.drawable.do_song, R.drawable.do_date, R.drawable.do_ask}) assertNotNull(context.getDrawable(picture));
        ButtonWidget.show(context);
    }

    @Test public void theAppOpensOnlyItsOwnSite() throws Exception {
        Uri site = Uri.parse(BuildConfig.SITE_URL);
        assertTrue(BuildConfig.SITE_URL.matches("https://[^/]+/"));
        assertTrue(AppActivity.ours(Uri.parse(site + "#open=note")));
        assertTrue(AppActivity.ours(Uri.parse(site + "?a=1")));
        for (String other : new String[] {"https://elsewhere.example/", "http://" + site.getAuthority() + "/", "https://" + site.getAuthority() + ".elsewhere.example/", "https://" + site.getAuthority() + "@elsewhere.example/", "javascript:alert(1)", "us-here://widgets"})
            assertFalse(other, AppActivity.ours(Uri.parse(other)));
        assertFalse(AppActivity.ours(null));
        // A widget button starts the app itself, not whatever browser the phone prefers.
        Robolectric.buildActivity(OpenActivity.class, new Intent("note")).create();
        Intent opened = Shadows.shadowOf(RuntimeEnvironment.getApplication()).getNextStartedActivity();
        assertEquals(AppActivity.class.getName(), opened.getComponent().getClassName());
        assertEquals(site + "#open=note", opened.getDataString());
        for (int[] art : new int[][] {{R.drawable.app, 108}, {R.drawable.splash, 288}, {R.drawable.pair_one, 108}, {R.drawable.pair_small, 72}}) {
            Bitmap picture = Bitmap.createBitmap(288, 288, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(picture);
            canvas.drawColor(0xff8636ce);
            var drawable = context.getDrawable(art[0]);
            drawable.setBounds(0, 0, 288, 288);
            drawable.draw(canvas);
            save("art-" + context.getResources().getResourceEntryName(art[0]), picture);
        }
    }
    @Test public void thePageSignsInAndOut() throws Exception {
        MainActivity page = Robolectric.buildActivity(MainActivity.class).setup().get();
        save("page-out", page);
        page.findViewById(R.id.sign_in).performClick();
        assertEquals("Enter your email and password.", ((TextView) page.findViewById(R.id.message)).getText().toString());
        backend.signIn("a@example.com", "x");
        ((EditText) page.findViewById(R.id.password)).setText("typed");
        page.findViewById(R.id.refresh).performClick();
        Backend.LINE.submit(() -> {}).get(10, TimeUnit.SECONDS);
        ShadowLooper.idleMainLooper();
        assertEquals(View.VISIBLE, page.findViewById(R.id.signed_in).getVisibility());
        save("page-in", page);
        page.findViewById(R.id.sign_out).performClick();
        Backend.LINE.submit(() -> {}).get(10, TimeUnit.SECONDS);
        ShadowLooper.idleMainLooper();
        assertEquals(View.VISIBLE, page.findViewById(R.id.signed_out).getVisibility());
        assertFalse(store.signedIn());
    }

    /** A button in the site opens us-here://widgets?add=photo. Signed out, the widget waits until someone has signed in. */
    @Test public void theSiteAddsAWidget() throws Exception {
        AppWidgetManager home = AppWidgetManager.getInstance(context);
        Shadows.shadowOf(home).setRequestPinAppWidgetSupported(true);
        MainActivity early = Robolectric.buildActivity(MainActivity.class, asking("us-here://widgets?add=photo")).setup().get();
        ShadowLooper.idleMainLooper();
        assertEquals(0, placed(home, ButtonWidget.Photo.class));
        ((EditText) early.findViewById(R.id.email)).setText("a@example.com");
        ((EditText) early.findViewById(R.id.password)).setText("x");
        early.findViewById(R.id.sign_in).performClick();
        Backend.LINE.submit(() -> {}).get(10, TimeUnit.SECONDS);
        ShadowLooper.idleMainLooper();
        assertEquals(1, placed(home, ButtonWidget.Photo.class));
        Robolectric.buildActivity(MainActivity.class, asking("us-here://widgets?add=pair")).setup();
        ShadowLooper.idleMainLooper();
        assertEquals(1, placed(home, PairWidget.class));
        // Anything else only opens the page.
        for (String link : new String[] {"us-here://widgets", "us-here://widgets?add=", "us-here://widgets?add=java.lang.String", "us-here:widgets?add=pair"}) assertNull(link, MainActivity.wantedBy(asking(link)));
        // A home screen that takes no requests says how to do it by hand.
        Shadows.shadowOf(home).setRequestPinAppWidgetSupported(false);
        MainActivity plain = Robolectric.buildActivity(MainActivity.class, asking("us-here://widgets?add=ask")).setup().get();
        ShadowLooper.idleMainLooper();
        assertEquals("Hold your home screen, tap Widgets and find Us, Here.", ((TextView) plain.findViewById(R.id.message)).getText().toString());
        assertEquals(0, placed(home, ButtonWidget.Ask.class));
    }
    @Test public void aPhoneHoldsSeveralWidgetsEachShowingItsOwnThing() throws Exception {
        AppWidgetManager home = AppWidgetManager.getInstance(context);
        Shadows.shadowOf(home).setRequestPinAppWidgetSupported(true);
        backend.signIn("a@example.com", "secret-word");
        // Two of the same, and more than one of a kind that shows one thing.
        for (String name : new String[] {"pair", "pair", "show-note", "show-note", "show-days"}) {
            Robolectric.buildActivity(MainActivity.class, asking("us-here://widgets?add=" + name)).setup();
            ShadowLooper.idleMainLooper();
        }
        assertEquals(2, placed(home, PairWidget.class));
        assertEquals(2, placed(home, PairWidget.Note.class));
        assertEquals(1, placed(home, PairWidget.Month.class));
        assertEquals("days-note", PairWidget.alsoShown(context));
        asked.clear();
        assertEquals(Backend.Result.FRESH, backend.refresh());
        assertTrue(asked.toString(), asked.contains("/rest/v1/rpc/widget_snapshot_all {\"p_also\":\"days-note\"}"));
        assertFalse(asked.toString(), asked.stream().anyMatch(line -> line.startsWith("/rest/v1/rpc/widget_snapshot ")));
        JSONObject held = store.snapshot();
        assertEquals("note", Painter.shows(PairWidget.showing(held, "note")).get(0));
        assertEquals("days", Painter.shows(PairWidget.showing(held, "days")).get(0));
        assertEquals("pair", Painter.shows(PairWidget.showing(held, null)).get(0));
        // Them and the count need nothing more, so they show at once.
        assertEquals("them", Painter.shows(PairWidget.showing(held, "them")).get(0));
        // Every one of them draws, at every size.
        PairWidget.show(context);
        for (Class<? extends PairWidget> kind : PairWidget.ALL)
            for (int[] size : new int[][] {{110, 110}, {328, 160}, {328, 360}})
                assertNotNull(PairWidget.build(context, store, new Painter(context), size[0], size[1], PairWidget.showing(held, PairWidget.OWN.get(kind))).apply(context, null));
        // A project without widget-5.sql: the plain snapshot, and those widgets show what the app picked instead of an empty note.
        for (String newer : new String[] {"_with", "_all"}) replies.put("/rest/v1/rpc/widget_snapshot" + newer, new Object[] {404, "{\"code\":\"PGRST202\"}"});
        asked.clear();
        assertEquals(Backend.Result.FRESH, backend.refresh());
        assertTrue(asked.toString(), asked.stream().anyMatch(line -> line.startsWith("/rest/v1/rpc/widget_snapshot ")));
        assertEquals("pair", Painter.shows(PairWidget.showing(store.snapshot(), "note")).get(0));
        // The site's other names still only open the page.
        for (String name : new String[] {"show-", "show-pair", "show-drawn", "shows-note"}) assertNull(name, MainActivity.wantedBy(asking("us-here://widgets?add=" + name)));
    }
    /** Several widgets made in the app, each with a look of its own, and each one on the home screen wears one of them. */
    @Test public void everyWidgetWearsTheLookItWasPlacedWith() throws Exception {
        AppWidgetManager home = AppWidgetManager.getInstance(context);
        Shadows.shadowOf(home).setRequestPinAppWidgetSupported(true);
        backend.signIn("a@example.com", "secret-word");
        assertEquals("pair", worn(store.snapshot(), 2));
        // Two more were made in the app since this phone last asked. Adding one fetches them first.
        JSONObject looks = new JSONObject().put("2", new JSONObject("{\"layout\":\"them-count\",\"ground\":\"paper\",\"foot\":\"none\",\"title\":\"two\",\"style\":\"soft\"}"))
            .put("4", new JSONObject("{\"layout\":\"note\",\"ground\":\"mine-clear\",\"foot\":\"since\",\"title\":\"\",\"style\":\"dots\"}"));
        replies.put("/rest/v1/rpc/widget_snapshot_all", new Object[] {200, snapshot(Store.today().toString(), true).put("looks", looks).put("note", "Your jacket is here").put("since", "2025-08-06").toString()});
        add("look-2");
        int second = home.getAppWidgetIds(new ComponentName(context, PairWidget.class))[0];
        assertEquals("them-count", worn(store.snapshot(), 2));
        // The home screen says which widget it made. One that says nothing is recognized because it comes right after.
        new PairWidget().onUpdate(context, home, new int[] {second});
        assertEquals(2, store.slot(second));
        new PairWidget().onReceive(context, new Intent(context, PairWidget.class).setAction(PairWidget.PLACED).putExtra("slot", 4).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, second));
        assertEquals(4, store.slot(second));
        new PairWidget().onUpdate(context, home, new int[] {second});
        assertEquals("An update changes nothing", 4, store.slot(second));
        // One added from the home screen's own list is the first look.
        new PairWidget().onUpdate(context, home, new int[] {900});
        assertEquals(1, store.slot(900));
        // Removed in the app, or a number nobody knows: the first look, never an empty widget.
        assertEquals("pair", worn(store.snapshot(), 3));
        for (int slot : new int[] {1, 2, 3, 4}) for (int[] size : new int[][] {{110, 110}, {328, 160}, {328, 360}})
            assertNotNull(PairWidget.build(context, store, new Painter(context), size[0], size[1], PairWidget.wearing(store.snapshot(), slot)).apply(context, null));
        // Held on the home screen: the page shows all three, marks the one it wears, and a tap swaps it.
        MainActivity page = Robolectric.buildActivity(MainActivity.class, new Intent(context, MainActivity.class).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, second)).setup().get();
        Backend.LINE.submit(() -> {}).get(10, TimeUnit.SECONDS);
        ShadowLooper.idleMainLooper();
        ViewGroup list = page.findViewById(R.id.looks);
        assertEquals(3, list.getChildCount());
        assertEquals("Which one goes here?", ((TextView) page.findViewById(R.id.which)).getText().toString());
        assertTrue(list.getChildAt(2).isSelected());
        assertFalse(list.getChildAt(0).isSelected());
        save("page-which", page);
        list.getChildAt(1).performClick();
        assertEquals(2, store.slot(second));
        assertTrue(page.isFinishing());
        // Signing out forgets every look, but not which widget is which.
        store.clear();
        assertEquals("pair", worn(store.snapshot(), 2));
        assertEquals(2, store.slot(second));
        new PairWidget().onDeleted(context, new int[] {second});
        assertEquals(1, store.slot(second));
        for (String name : new String[] {"look-1", "look-7", "look-", "look-22"}) assertNull(name, MainActivity.wantedBy(asking("us-here://widgets?add=" + name)));
    }
    private void add(String name) throws Exception {
        Robolectric.buildActivity(MainActivity.class, asking("us-here://widgets?add=" + name)).setup();
        ShadowLooper.idleMainLooper();
        Backend.LINE.submit(() -> {}).get(10, TimeUnit.SECONDS);
        ShadowLooper.idleMainLooper();
    }
    private static String worn(JSONObject snapshot, int slot) { return String.join("-", Painter.shows(PairWidget.wearing(snapshot, slot))); }
    private Intent asking(String link) { return new Intent(Intent.ACTION_VIEW, Uri.parse(link)); }
    private int placed(AppWidgetManager home, Class<?> widget) { return home.getAppWidgetIds(new ComponentName(context, widget)).length; }

    @Test public void theWidgetDrawsAtEverySize() throws Exception {
        Painter painter = new Painter(context);
        JSONObject one = snapshot(Store.today().toString(), true), both = snapshot(Store.today().toString(), false).put("theirs", "x");
        for (int[] size : new int[][] {{328, 220}, {328, 110}, {160, 180}, {150, 100}, {380, 400}}) {
            save("widget-" + size[0] + "x" + size[1], painter.draw(size[0], size[1], one, true, null, null));
            assertNotNull(PairWidget.build(context, store, painter, size[0], size[1]).apply(context, null).findViewById(R.id.today).getContentDescription());
        }
        save("widget-photos", painter.draw(328, 220, both, true, photo(0xFFE8A070, 0xFF503070), photo(0xFF80B0C0, 0xFF204050)));
        save("widget-hidden", painter.draw(328, 220, both, true, null, null));
        save("widget-signed-out", painter.draw(328, 220, new JSONObject(), false, null, null));
    }

    /** Set -Dpictures=folder to look at them. */
    private static void save(String name, Bitmap picture) throws Exception {
        String folder = System.getProperty("pictures");
        if (folder == null) return;
        try (FileOutputStream out = new FileOutputStream(new File(folder, name + ".png"))) { picture.compress(Bitmap.CompressFormat.PNG, 100, out); }
    }
    private static void save(String name, Activity page) throws Exception {
        View view = ((ViewGroup) page.findViewById(android.R.id.content)).getChildAt(0);
        Bitmap picture = Bitmap.createBitmap(view.getWidth(), view.getHeight(), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(picture);
        canvas.drawColor(Painter.GROUND);
        view.draw(canvas);
        save(name, picture);
    }
}
