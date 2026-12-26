package us.here.widget;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.KeyStore;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONException;
import org.json.JSONObject;

/** Everything kept on the phone: an encrypted session, one small snapshot and at most two thumbnails. */
final class Store {
    static final ZoneId ZONE = ZoneId.of("Asia/Manila");
    static final String[] PAIR = {"mine", "theirs"};
    interface Keys { SecretKey get() throws Exception; }
    /** The key is made by the phone's own key store and never leaves it. */
    static Keys keys = () -> {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.getKey("session", null) instanceof SecretKey key) return key;
        KeyGenerator maker = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        maker.init(new KeyGenParameterSpec.Builder("session", KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return maker.generateKey();
    };
    /** Grows at every sign-in and sign-out, so work that started earlier can't write anything back. */
    private static int turn;

    private final Context context;
    private final SharedPreferences saved;
    Store(Context context) {
        this.context = context.getApplicationContext();
        saved = this.context.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    static LocalDate today() { return LocalDate.now(ZONE); }
    static int turn() { synchronized (Store.class) { return turn; } }

    boolean signedIn() { return saved.contains("session"); }
    JSONObject session() {
        try {
            byte[] sealed = Base64.decode(saved.getString("session", ""), Base64.NO_WRAP);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, keys.get(), new GCMParameterSpec(128, sealed, 0, 12));
            return new JSONObject(new String(cipher.doFinal(sealed, 12, sealed.length - 12), StandardCharsets.UTF_8));
        } catch (Exception unreadable) {
            return null;
        }
    }
    private void seal(JSONObject session) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, keys.get());
        byte[] text = cipher.doFinal(session.toString().getBytes(StandardCharsets.UTF_8)), start = cipher.getIV();
        byte[] sealed = Arrays.copyOf(start, start.length + text.length);
        System.arraycopy(text, 0, sealed, start.length, text.length);
        if (!saved.edit().putString("session", Base64.encodeToString(sealed, Base64.NO_WRAP)).commit()) throw new IOException("Couldn't save the session");
    }
    void signIn(JSONObject session) throws Exception {
        synchronized (Store.class) { clear(); seal(session); }
    }
    boolean renew(JSONObject session, int started) throws Exception {
        synchronized (Store.class) {
            if (started != turn) return false;
            seal(session);
            return true;
        }
    }
    void clear() {
        synchronized (Store.class) {
            turn += 1;
            saved.edit().clear().commit();
            forgetPhotos();
        }
    }

    /**
     * Which of the looks made in the app each widget on the home screen wears. Only numbers, no word of what they show, so they stay
     * when someone signs out: after signing in again every widget is what it was.
     */
    private SharedPreferences worn() { return context.getSharedPreferences("worn", Context.MODE_PRIVATE); }
    int slot(int widget) { return worn().getInt("" + widget, 1); }
    void wear(int widget, int slot) { worn().edit().putInt("" + widget, slot).apply(); }
    void forget(int[] widgets) {
        SharedPreferences.Editor edit = worn().edit();
        for (int widget : widgets) edit.remove("" + widget);
        edit.apply();
    }
    /** The look the next new widget is for. A home screen that doesn't say which widget it just placed is helped by this, for five minutes. */
    void expect(int slot) { worn().edit().putInt("next", slot).putLong("since", System.currentTimeMillis()).apply(); }
    void arrived(int widget) {
        SharedPreferences worn = worn();
        if (worn.contains("" + widget)) return;
        long age = System.currentTimeMillis() - worn.getLong("since", 0);
        worn.edit().putInt("" + widget, age >= 0 && age < 300000 ? worn.getInt("next", 1) : 1).remove("next").remove("since").apply();
    }

    boolean showPhotos() { return saved.getBoolean("photos", false); }
    void showPhotos(boolean show) {
        synchronized (Store.class) {
            saved.edit().putBoolean("photos", show).commit();
            if (!show) forgetPhotos();
        }
    }
    private void forgetPhotos() { for (String who : PAIR) file(who).delete(); }
    private File file(String who) { return new File(context.getNoBackupFilesDir(), who + ".jpg"); }

    /** Photos belong to one day. After midnight only the next date is still true. */
    JSONObject snapshot() {
        synchronized (Store.class) {
            JSONObject found;
            try { found = new JSONObject(saved.getString("snapshot", "{}")); } catch (JSONException broken) { found = new JSONObject(); }
            if (today().toString().equals(found.optString("day"))) return found;
            forgetPhotos();
            for (String who : PAIR) found.remove(who);
            return found;
        }
    }
    /** False when someone signed out while this was loading. Photos hidden meanwhile are not saved. */
    boolean keep(JSONObject snapshot, Bitmap[] photos, int started) throws IOException {
        synchronized (Store.class) {
            if (started != turn) return false;
            for (int index = 0; index < PAIR.length; index += 1) {
                File file = file(PAIR[index]);
                // Anything but this exact photo has to go, or yesterday's picture could stand in for today's.
                if (!showPhotos() || !has(snapshot, PAIR[index])) file.delete();
                if (showPhotos() && photos[index] != null) try (FileOutputStream out = new FileOutputStream(file)) { photos[index].compress(Bitmap.CompressFormat.JPEG, 85, out); }
            }
            saved.edit().putString("snapshot", snapshot.toString()).commit();
            return true;
        }
    }
    /** True when the thumbnail on the phone is already of this photo. */
    boolean has(JSONObject next, String who) {
        String path = path(next, who);
        return path != null && path.equals(path(snapshot(), who)) && file(who).exists();
    }
    Bitmap photo(String who) {
        synchronized (Store.class) {
            if (!showPhotos() || path(snapshot(), who) == null) return null;
            try {
                byte[] held = Files.readAllBytes(file(who).toPath());
                return BitmapFactory.decodeByteArray(held, 0, held.length);
            } catch (IOException notHere) {
                return null;
            }
        }
    }
    static String path(JSONObject snapshot, String who) { return snapshot.isNull(who) ? null : snapshot.optString(who); }
}
