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
 * Lends the camera app one file to write the photo of the day into, and the page the same file to read. Nothing else is
 * reachable here: only names like photo-123.jpg in this app's own cache, and only for whoever the app grants it to.
 */
public final class CameraFiles extends ContentProvider {
    static Uri forFile(android.content.Context context, File file) {
        return new Uri.Builder().scheme("content").authority(context.getPackageName() + ".files").appendPath("camera").appendPath(file.getName()).build();
    }
    private File fileOf(Uri uri) throws FileNotFoundException {
        java.util.List<String> parts = uri.getPathSegments();
        if (parts.size() != 2 || !"camera".equals(parts.get(0)) || !parts.get(1).matches("photo-\\d{1,20}\\.jpg")) throw new FileNotFoundException("Not one of ours");
        return new File(new File(getContext().getCacheDir(), "camera"), parts.get(1));
    }
    @Override public boolean onCreate() { return true; }
    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        return ParcelFileDescriptor.open(fileOf(uri), ParcelFileDescriptor.parseMode(mode));
    }
    @Override public String getType(Uri uri) { return "image/jpeg"; }
    @Override public Cursor query(Uri uri, String[] projection, String selection, String[] arguments, String order) {
        File file;
        try { file = fileOf(uri); } catch (FileNotFoundException none) { return null; }
        MatrixCursor row = new MatrixCursor(new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE });
        row.addRow(new Object[] { file.getName(), file.length() });
        return row;
    }
    @Override public Uri insert(Uri uri, ContentValues values) { return null; }
    @Override public int delete(Uri uri, String selection, String[] arguments) { return 0; }
    @Override public int update(Uri uri, ContentValues values, String selection, String[] arguments) { return 0; }
}
