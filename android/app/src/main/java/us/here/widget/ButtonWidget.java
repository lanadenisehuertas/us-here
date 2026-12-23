package us.here.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.os.Bundle;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** One-tap widgets. Each opens one place in the app and needs no connection or sign-in here; only their colors come from the last snapshot. */
public abstract class ButtonWidget extends AppWidgetProvider {
    public static final class Photo extends ButtonWidget {}
    public static final class Note extends ButtonWidget {}
    public static final class Song extends ButtonWidget {}
    public static final class Date extends ButtonWidget {}
    public static final class Ask extends ButtonWidget {}
    /** All five in a row. */
    public static final class Row extends ButtonWidget {}
    private static final Class<?>[] ONES = {Photo.class, Note.class, Song.class, Date.class, Ask.class};
    private static final int[] CELLS = {R.id.photo, R.id.note, R.id.song, R.id.date, R.id.ask};

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) { show(context); }
    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) { show(context); }

    static void show(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        JSONObject snapshot = new Store(context).snapshot();
        Painter painter = new Painter(context);
        for (int kind = 0; kind < ONES.length; kind += 1)
            for (int id : manager.getAppWidgetIds(new ComponentName(context, ONES[kind]))) {
                int[] size = size(context, manager.getAppWidgetOptions(id), 72, 72);
                manager.updateAppWidget(id, one(context, painter, snapshot, kind, size[0], size[1]));
            }
        for (int id : manager.getAppWidgetIds(new ComponentName(context, Row.class))) manager.updateAppWidget(id, row(context, painter, snapshot));
    }
    static int[] size(Context context, Bundle size, int width, int height) {
        boolean upright = context.getResources().getConfiguration().orientation != Configuration.ORIENTATION_LANDSCAPE;
        int wide = size.getInt(upright ? AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH);
        int high = size.getInt(upright ? AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
        return new int[] {wide > 0 ? wide : width, high > 0 ? high : height};
    }
    static RemoteViews one(Context context, Painter painter, JSONObject snapshot, int kind, int width, int height) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.button);
        views.setInt(android.R.id.background, "setBackgroundResource", Painter.seeThrough(snapshot) ? R.drawable.clear : R.drawable.ground);
        views.setImageViewBitmap(R.id.picture, painter.button(width, height, snapshot, kind, false));
        views.setContentDescription(R.id.picture, context.getString(LABELS[kind]));
        views.setOnClickPendingIntent(R.id.picture, open(context, Painter.PLACES[kind]));
        return views;
    }
    static RemoteViews row(Context context, Painter painter, JSONObject snapshot) {
        boolean dots = Painter.dots(snapshot);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.buttons);
        views.setInt(android.R.id.background, "setBackgroundResource", Painter.seeThrough(snapshot) ? dots ? R.drawable.glass : R.drawable.glass_soft : dots ? R.drawable.ground : R.drawable.ground_soft);
        for (int kind = 0; kind < CELLS.length; kind += 1) {
            views.setImageViewBitmap(CELLS[kind], painter.button(56, 56, snapshot, kind, true));
            views.setContentDescription(CELLS[kind], context.getString(LABELS[kind]));
            views.setOnClickPendingIntent(CELLS[kind], open(context, Painter.PLACES[kind]));
        }
        return views;
    }
    private static final int[] LABELS = {R.string.do_photo, R.string.do_note, R.string.do_song, R.string.do_date, R.string.do_ask};
    static PendingIntent open(Context context, String place) {
        return PendingIntent.getActivity(context, 0, new Intent(context, OpenActivity.class).setAction(place).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
