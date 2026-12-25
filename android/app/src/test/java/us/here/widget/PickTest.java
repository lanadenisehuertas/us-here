package us.here.widget;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.FrameLayout;
import java.io.File;
import java.io.InputStream;
import java.nio.file.Files;
import java.util.concurrent.TimeUnit;
import org.junit.After;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.Shadows;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowLooper;

/** A photo picked from the gallery reaches the page whole, with its own name, so its day and place come along. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = { 26, 29, 36 })
public class PickTest {
    private ActivityController<AppActivity> app;
    @After public void close() { if (app != null) app.pause().stop().destroy(); }

    private static final class Asked extends WebChromeClient.FileChooserParams {
        final String[] types; final int mode;
        Asked(int mode, String... types) { this.types = types; this.mode = mode; }
        @Override public int getMode() { return mode; }
        @Override public String[] getAcceptTypes() { return types; }
        @Override public boolean isCaptureEnabled() { return false; }
        @Override public CharSequence getTitle() { return null; }
        @Override public String getFilenameHint() { return null; }
        @Override public Intent createIntent() { return new Intent(Intent.ACTION_GET_CONTENT).setType(types.length > 0 ? types[0] : "*/*"); }
    }

    @Test public void galleryPhotosArriveAsWholeCopiesWithTheirNames() throws Exception {
        Robolectric.setupContentProvider(CameraFiles.class, BuildConfig.APPLICATION_ID + ".files");
        app = Robolectric.buildActivity(AppActivity.class, new Intent(Intent.ACTION_MAIN));
        AppActivity activity = app.create().start().resume().visible().get();
        FrameLayout content = activity.findViewById(android.R.id.content);
        WebView web = (WebView) ((FrameLayout) content.getChildAt(0)).getChildAt(0);
        WebChromeClient chrome = Shadows.shadowOf(web).getWebChromeClient();
        Uri[][] got = new Uri[1][];
        ValueCallback<Uri[]> page = (value) -> got[0] = value;
        WebChromeClient.FileChooserParams photos = new Asked(WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE, "image/*", ".heic", ".heif");

        assertTrue(chrome.onShowFileChooser(web, page, photos));
        if (android.os.Build.VERSION.SDK_INT >= 29) {
            // First the phone asks whether this app may read where photos were taken. A no still picks the photos.
            assertArrayEquals(new String[] { Manifest.permission.ACCESS_MEDIA_LOCATION }, Shadows.shadowOf(activity).getLastRequestedPermission().requestedPermissions);
            activity.onRequestPermissionsResult(AppActivity.MEDIA, new String[] { Manifest.permission.ACCESS_MEDIA_LOCATION }, new int[] { PackageManager.PERMISSION_DENIED });
        }
        Intent pick = Shadows.shadowOf(activity).getNextStartedActivityForResult().intent;
        assertEquals(Intent.ACTION_OPEN_DOCUMENT, pick.getAction());
        assertEquals("image/*", pick.getType());
        assertTrue(pick.getBooleanExtra(Intent.EXTRA_ALLOW_MULTIPLE, false));

        File picked = new File(activity.getCacheDir(), "Beach day (2).jpg");
        byte[] photo = { (byte) 0xFF, (byte) 0xD8, 'E', 'x', 'i', 'f', 0, 0, 7, 7 };
        Files.write(picked.toPath(), photo);
        Shadows.shadowOf(activity).receiveResult(pick, android.app.Activity.RESULT_OK, new Intent().setData(Uri.fromFile(picked)));
        Backend.LINE.submit(() -> {}).get(10, TimeUnit.SECONDS);
        ShadowLooper.idleMainLooper();
        assertNotNull(got[0]);
        Uri copy = got[0][0];
        assertEquals("picked", copy.getPathSegments().get(0));
        try (InputStream in = activity.getContentResolver().openInputStream(copy)) { assertArrayEquals(photo, in.readAllBytes()); }
        try (Cursor row = activity.getContentResolver().query(copy, null, null, null, null)) {
            assertTrue(row.moveToFirst());
            assertEquals("Beach_day__2_.jpg", row.getString(row.getColumnIndexOrThrow(OpenableColumns.DISPLAY_NAME)));
        }
        assertEquals("image/jpeg", activity.getContentResolver().getType(copy));

        // The question comes once. Other files, and cancelling, go as before.
        got[0] = null;
        assertTrue(chrome.onShowFileChooser(web, page, photos));
        Intent again = Shadows.shadowOf(activity).getNextStartedActivityForResult().intent;
        assertEquals(Intent.ACTION_OPEN_DOCUMENT, again.getAction());
        Shadows.shadowOf(activity).receiveResult(again, android.app.Activity.RESULT_CANCELED, null);
        assertNull(got[0]);
        assertTrue(chrome.onShowFileChooser(web, page, new Asked(WebChromeClient.FileChooserParams.MODE_OPEN, "application/zip")));
        assertEquals(Intent.ACTION_GET_CONTENT, Shadows.shadowOf(activity).getNextStartedActivityForResult().intent.getAction());
    }

    @Test public void onlyItsOwnCopiesAreLent() throws Exception {
        CameraFiles files = Robolectric.setupContentProvider(CameraFiles.class, BuildConfig.APPLICATION_ID + ".files");
        for (String path : new String[] { "picked/../camera/photo-1.jpg", "picked/pick-1-0-", "picked/pick-1-0-.hidden", "picked/other.jpg", "secret/pick-1-0-a.jpg" }) {
            try { files.openFile(Uri.parse("content://" + BuildConfig.APPLICATION_ID + ".files/" + path), "r"); throw new AssertionError(path + " opened"); }
            catch (java.io.FileNotFoundException expected) { }
        }
    }
}
