package us.here.widget;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.widget.RemoteViews;
import java.util.List;
import org.json.JSONObject;

/** The widget itself. It only ever shows what Store holds, and asks RefreshJob for anything newer. */
public final class PairWidget extends AppWidgetProvider {
    static final String NEW_DAY = "us.here.widget.NEW_DAY";

    @Override public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (!NEW_DAY.equals(intent.getAction())) return;
        show(context);
        RefreshJob.soon(context, 0);
    }
    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        show(context);
        RefreshJob.regularly(context);
        RefreshJob.soon(context, 0);
    }
    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) { show(context); }
    @Override public void onDisabled(Context context) {
        RefreshJob.stop(context);
        context.getSystemService(AlarmManager.class).cancel(midnight(context));
    }

    private static PendingIntent midnight(Context context) {
        return PendingIntent.getBroadcast(context, 0, new Intent(context, PairWidget.class).setAction(NEW_DAY), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Fetches again soon, if there is a widget to show it on. */
    static void freshen(Context context, long wait) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager != null && new Store(context).signedIn() && manager.getInstalledProvidersForPackage(context.getPackageName(), null).stream().anyMatch(kind -> manager.getAppWidgetIds(kind.provider).length > 0)) RefreshJob.soon(context, wait);
    }
    static void show(Context context) {
        ButtonWidget.show(context);
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, PairWidget.class));
        if (ids.length == 0) return;
        Store store = new Store(context);
        Painter painter = new Painter(context);
        for (int id : ids) {
            int[] size = ButtonWidget.size(context, manager.getAppWidgetOptions(id), 320, 220);
            manager.updateAppWidget(id, build(context, store, painter, size[0], size[1]));
        }
        // Midnight in Manila ends the day. A few minutes late is fine, so this needs no special permission.
        long nextDay = Store.today().plusDays(1).atStartOfDay(Store.ZONE).toInstant().toEpochMilli() + 5000;
        context.getSystemService(AlarmManager.class).set(AlarmManager.RTC, nextDay, midnight(context));
    }
    static RemoteViews build(Context context, Store store, Painter painter, int width, int height) {
        JSONObject snapshot = store.snapshot();
        boolean signedIn = store.signedIn();
        List<String> kinds = Painter.shows(snapshot);
        boolean two = signedIn && kinds.size() > 1;
        RemoteViews views = new RemoteViews(context.getPackageName(), !two ? R.layout.widget : Painter.beside(width, height, snapshot) ? R.layout.widget_beside : R.layout.widget_over);
        views.setInt(android.R.id.background, "setBackgroundResource", Painter.seeThrough(snapshot) ? R.drawable.clear : R.drawable.ground);
        views.setImageViewBitmap(R.id.picture, painter.draw(width, height, store));
        views.setContentDescription(R.id.today, Painter.todayWords(snapshot, signedIn));
        views.setContentDescription(R.id.ahead, Painter.aheadWords(snapshot, signedIn));
        // A tap opens what the widget shows.
        views.setOnClickPendingIntent(R.id.today, open(context, signedIn, place(kinds.get(0))));
        views.setOnClickPendingIntent(R.id.ahead, open(context, signedIn, two ? place(kinds.get(1)) : "ahead"));
        return views;
    }
    private static String place(String kind) { return kind.equals("note") || kind.equals("song") ? kind : kind.equals("count") ? "ahead" : "today"; }
    private static PendingIntent open(Context context, boolean signedIn, String place) {
        Intent intent = signedIn ? new Intent(context, OpenActivity.class).setAction(place) : new Intent(context, MainActivity.class);
        return PendingIntent.getActivity(context, 0, intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
