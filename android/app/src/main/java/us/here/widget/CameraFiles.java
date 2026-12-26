package us.here.widget;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/**
 * Lends the camera app one file to write the photo of the day into, and the page the same file to read. It also lends the page
 * the copies of photos picked from the gallery. Nothing else is reachable here: only names like camera/photo-123.jpg and
 * picked/pick-123-0-name.jpg in this app's own cache, and only for whoever the app grants it to.
 */
public final class CameraFiles extends ContentProvider {
    static Uri forFile(android.content.Context context, File file) {
        return new Uri.Builder().scheme("content").authority(context.getPackageName() + ".files").appendPath("camera").appendPath(file.getName()).build();
    }
    static Uri forPicked(android.content.Context context, File file) {
        return new Uri.Builder().scheme("content").authority(context.getPackageName() + ".files").appendPath("picked").appendPath(file.getName()).build();
    }
    private static final String PICKED = "pick-\\d{1,20}-\\d{1,3}-([A-Za-z0-9][A-Za-z0-9._-]{0,99})";
    private File fileOf(Uri uri) throws FileNotFoundException {
        java.util.List<String> parts = uri.getPathSegments();
        boolean camera = parts.size() == 2 && "camera".equals(parts.get(0)) && parts.get(1).matches("photo-\\d{1,20}\\.jpg");
        boolean picked = parts.size() == 2 && "picked".equals(parts.get(0)) && parts.get(1).matches(PICKED);
        if (!camera && !picked) throw new FileNotFoundException("Not one of ours");
        return new File(new File(getContext().getCacheDir(), parts.get(0)), parts.get(1));
    }
    /** A picked copy keeps the name the photo had. */
    private static String shownName(File file) { return file.getName().matches(PICKED) ? file.getName().replaceFirst(PICKED, "$1") : file.getName(); }
    @Override public boolean onCreate() { return true; }
    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        return ParcelFileDescriptor.open(fileOf(uri), ParcelFileDescriptor.parseMode(mode));
    }
    @Override public String getType(Uri uri) {
        String name = uri.getLastPathSegment() == null ? "" : uri.getLastPathSegment().toLowerCase(java.util.Locale.ROOT);
        String ending = name.contains(".") ? name.substring(name.lastIndexOf('.') + 1) : "";
        if ("heic".equals(ending) || "heif".equals(ending)) return "image/" + ending;
        String type = android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(ending);
        return type != null && type.startsWith("image/") ? type : "image/jpeg";
    }
    @Override public Cursor query(Uri uri, String[] projection, String selection, String[] arguments, String order) {
        File file;
        try { file = fileOf(uri); } catch (FileNotFoundException none) { return null; }
        MatrixCursor row = new MatrixCursor(new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE });
        row.addRow(new Object[] { shownName(file), file.length() });
        return row;
    }
    @Override public Uri insert(Uri uri, ContentValues values) { return null; }
    @Override public int delete(Uri uri, String selection, String[] arguments) { return 0; }
    @Override public int update(Uri uri, ContentValues values, String selection, String[] arguments) { return 0; }
}
