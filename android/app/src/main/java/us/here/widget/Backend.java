package us.here.widget;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/** The few requests this app makes. All of them run on one thread, because a session can only be renewed once. */
final class Backend {
    static final ExecutorService LINE = Executors.newSingleThreadExecutor();
    static String base = BuildConfig.SUPABASE_URL;
    enum Result { FRESH, OFFLINE, SIGNED_OUT }
    static final class Refused extends Exception { Refused(String message) { super(message); } }
    private record Reply(int status, byte[] body) {
        JSONObject json() {
            try { return new JSONObject(new String(body, StandardCharsets.UTF_8)); } catch (JSONException other) { return new JSONObject(); }
        }
        boolean ok() { return status >= 200 && status < 300; }
    }
    private static final Set<String> ENDED = Set.of("refresh_token_not_found", "refresh_token_already_used", "session_not_found", "session_expired", "user_not_found", "user_banned", "invalid_grant");
    private static final String PHOTO = "[0-9a-f-]{36}/daily/\\d{4}-\\d\\d-\\d\\d/[0-9a-f-]{36}\\.jpg";

    private final Store store;
    private final Context context;
    Backend(Context context) { store = new Store(context); this.context = context.getApplicationContext(); }

    static boolean configured() { return !base.contains("YOUR-PROJECT") && !BuildConfig.SUPABASE_KEY.contains("REPLACE_ME"); }

    private static Reply send(String path, String token, JSONObject body, int limit) throws IOException {
        HttpURLConnection line = (HttpURLConnection) new URL(base + path).openConnection();
        try {
            line.setConnectTimeout(15000);
            line.setReadTimeout(20000);
            line.setInstanceFollowRedirects(false);
            line.setUseCaches(false);
            line.setRequestProperty("apikey", BuildConfig.SUPABASE_KEY);
            if (token != null) line.setRequestProperty("Authorization", "Bearer " + token);
            if (body != null) {
                line.setDoOutput(true);
                line.setRequestProperty("Content-Type", "application/json");
                try (var out = line.getOutputStream()) { out.write(body.toString().getBytes(StandardCharsets.UTF_8)); }
            }
            int status = line.getResponseCode();
            ByteArrayOutputStream held = new ByteArrayOutputStream();
            try (InputStream in = status < 400 ? line.getInputStream() : line.getErrorStream()) {
                byte[] piece = new byte[16384];
                for (int count; in != null && (count = in.read(piece)) > 0; ) {
                    held.write(piece, 0, count);
                    if (held.size() > limit) throw new IOException("Too large");
                }
            }
            return new Reply(status, held.toByteArray());
        } finally {
            line.disconnect();
        }
    }
    private static JSONObject kept(JSONObject reply) throws JSONException {
        return new JSONObject().put("access", reply.getString("access_token")).put("refresh", reply.getString("refresh_token"))
            .put("until", System.currentTimeMillis() + reply.optLong("expires_in", 3600) * 1000);
    }

    void signIn(String email, String password) throws Exception {
        Reply reply = send("/auth/v1/token?grant_type=password", null, new JSONObject().put("email", email).put("password", password), 65536);
        if (reply.status == 400) throw new Refused("That email or password didn’t match.");
        if (reply.status == 429) throw new Refused("Too many tries. Wait a minute.");
        if (!reply.ok()) throw new IOException("Sign-in " + reply.status);
        store.signIn(kept(reply.json()));
        if (refresh() == Result.SIGNED_OUT) throw new Refused("This account hasn’t been invited.");
    }

    void signOut() {
        JSONObject session = store.session();
        // The phone is cleared first, so it is empty even without a connection.
        store.clear();
        if (session == null) return;
        try {
            send("/auth/v1/logout?scope=local", session.optString("access"), new JSONObject(), 65536);
        } catch (IOException offline) {
            // The keys to this session are gone from the phone either way.
        }
    }

    Result refresh() {
        int started = Store.turn();
        if (!store.signedIn()) return Result.SIGNED_OUT;
        try {
            JSONObject session = store.session();
            // The phone can no longer open it, for example after its key was reset.
            if (session == null) return end(started);
            if (session.optLong("until") < System.currentTimeMillis() + 60000) {
                Reply reply = send("/auth/v1/token?grant_type=refresh_token", null, new JSONObject().put("refresh_token", session.getString("refresh")), 65536);
                if (!reply.ok()) {
                    JSONObject why = reply.json();
                    boolean ended = reply.status < 500 && (ENDED.contains(why.optString("error_code")) || ENDED.contains(why.optString("error")));
                    return ended ? end(started) : Result.OFFLINE;
                }
                session = kept(reply.json());
                if (!store.renew(session, started)) return Result.SIGNED_OUT;
            }
            String token = session.getString("access");
            // Every look made in the app and what it shows, and what the widgets with one thing of their own need.
            String also = PairWidget.alsoShown(context);
            Reply reply = send("/rest/v1/rpc/widget_snapshot_all", token, new JSONObject().put("p_also", also), 262144);
            // A project without widget-6.sql has only the first look, and one without widget-5.sql only sends what that one shows.
            if (reply.status == 404 && !also.isEmpty()) reply = send("/rest/v1/rpc/widget_snapshot_with", token, new JSONObject().put("p_also", also), 262144);
            boolean asked = reply.status != 404;
            if (!asked) reply = send("/rest/v1/rpc/widget_snapshot", token, new JSONObject(), 262144);
            if (!reply.ok()) return reply.json().optString("message").equals("Invite required") ? end(started) : Result.OFFLINE;
            JSONObject snapshot = reply.json();
            if (asked) snapshot.put("asked", also);
            if (snapshot.optString("day").isEmpty()) return Result.OFFLINE;
            Bitmap[] photos = new Bitmap[2];
            for (int index = 0; index < 2 && store.showPhotos(); index += 1) {
                String path = Store.path(snapshot, Store.PAIR[index]);
                if (path == null || store.has(snapshot, Store.PAIR[index]) || !path.matches(PHOTO)) continue;
                photos[index] = thumbnail(send("/storage/v1/object/authenticated/date-photos/" + path, token, null, 12_000_000));
            }
            return store.keep(snapshot, photos, started) ? Result.FRESH : Result.SIGNED_OUT;
        } catch (Exception failed) {
            return Result.OFFLINE;
        }
    }
    private Result end(int started) {
        if (started == Store.turn()) store.clear();
        return Result.SIGNED_OUT;
    }
    private static Bitmap thumbnail(Reply reply) {
        if (!reply.ok()) return null;
        BitmapFactory.Options size = new BitmapFactory.Options();
        size.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(reply.body, 0, reply.body.length, size);
        size.inJustDecodeBounds = false;
        size.inSampleSize = 1;
        while (Math.min(size.outWidth, size.outHeight) / (size.inSampleSize * 2) >= 400) size.inSampleSize *= 2;
        return BitmapFactory.decodeByteArray(reply.body, 0, reply.body.length, size);
    }
}
