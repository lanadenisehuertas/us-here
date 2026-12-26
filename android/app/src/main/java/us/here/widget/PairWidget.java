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
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/** The widget itself. It only ever shows what Store holds, and asks RefreshJob for anything newer. */
public class PairWidget extends AppWidgetProvider {
    static final String NEW_DAY = "us.here.widget.NEW_DAY", PLACED = "us.here.widget.PLACED";

    /** Widgets that show one thing of their own, whatever the app picked. A phone can hold any number of each. */
    public static final class Them extends PairWidget {}
    public static final class Count extends PairWidget {}
    public static final class Since extends PairWidget {}
    public static final class Month extends PairWidget {}
    public static final class Note extends PairWidget {}
    public static final class Song extends PairWidget {}
    public static final class Promise extends PairWidget {}
    static final List<Class<? extends PairWidget>> ALL = List.of(PairWidget.class, Them.class, Count.class, Since.class, Month.class, Note.class, Song.class, Promise.class);
    static final Map<Class<? extends PairWidget>, String> OWN = Map.of(Them.class, "them", Count.class, "count", Since.class, "since", Month.class, "days", Note.class, "note", Song.class, "song", Promise.class, "promise");
    /** These need something the snapshot only holds when it was asked for. Without it they show what the app picked. */
    private static final List<String> ASKED = List.of("since", "days", "note", "song", "promise");

    @Override public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        // The home screen says which widget it just made, and the look it is for came along.
        int made = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        if (PLACED.equals(intent.getAction()) && made != AppWidgetManager.INVALID_APPWIDGET_ID) {
            new Store(context).wear(made, intent.getIntExtra("slot", 1));
            show(context);
        }
        if (!NEW_DAY.equals(intent.getAction())) return;
        show(context);
        RefreshJob.soon(context, 0);
    }
    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        Store store = new Store(context);
        if (getClass() == PairWidget.class) for (int id : ids) store.arrived(id);
        show(context);
        RefreshJob.regularly(context);
        RefreshJob.soon(context, 0);
    }
    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) { show(context); }
    @Override public void onDeleted(Context context, int[] ids) { new Store(context).forget(ids); }
    @Override public void onDisabled(Context context) {
        // The last one of this kind went. Another kind may still need the refreshes.
        if (placed(context)) return;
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
    static boolean placed(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        return ALL.stream().anyMatch(kind -> manager.getAppWidgetIds(new ComponentName(context, kind)).length > 0);
    }
    /** What the phone's own widgets show beyond what the app picked, like "note-song", for the snapshot to bring along. */
    static String alsoShown(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        return String.join("-", OWN.entrySet().stream().filter(kind -> manager.getAppWidgetIds(new ComponentName(context, kind.getKey())).length > 0).map(Map.Entry::getValue).sorted().toList());
    }
    static void show(Context context) {
        ButtonWidget.show(context);
        if (!placed(context)) return;
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        Store store = new Store(context);
        Painter painter = new Painter(context);
        for (Class<? extends PairWidget> kind : ALL) for (int id : manager.getAppWidgetIds(new ComponentName(context, kind))) {
            int[] size = ButtonWidget.size(context, manager.getAppWidgetOptions(id), 320, 220);
            manager.updateAppWidget(id, build(context, store, painter, size[0], size[1], kind == PairWidget.class ? wearing(store.snapshot(), store.slot(id)) : showing(store.snapshot(), OWN.get(kind))));
        }
        // Midnight in Manila ends the day. A few minutes late is fine, so this needs no special permission.
        long nextDay = Store.today().plusDays(1).atStartOfDay(Store.ZONE).toInstant().toEpochMilli() + 5000;
        context.getSystemService(AlarmManager.class).set(AlarmManager.RTC, nextDay, midnight(context));
    }
    static RemoteViews build(Context context, Store store, Painter painter, int width, int height) { return build(context, store, painter, width, height, store.snapshot()); }
    static RemoteViews build(Context context, Store store, Painter painter, int width, int height, JSONObject snapshot) {
        boolean signedIn = store.signedIn();
        List<String> kinds = Painter.shows(snapshot);
        boolean two = signedIn && kinds.size() > 1;
        RemoteViews views = new RemoteViews(context.getPackageName(), !two ? R.layout.widget : Painter.beside(width, height, snapshot) ? R.layout.widget_beside : R.layout.widget_over);
        views.setInt(android.R.id.background, "setBackgroundResource", Painter.seeThrough(snapshot) ? R.drawable.clear : R.drawable.ground);
        views.setImageViewBitmap(R.id.picture, painter.draw(width, height, snapshot, signedIn, store.photo("mine"), store.photo("theirs")));
        views.setContentDescription(R.id.today, Painter.todayWords(snapshot, signedIn));
        views.setContentDescription(R.id.ahead, Painter.aheadWords(snapshot, signedIn));
        // A tap opens what the widget shows.
        views.setOnClickPendingIntent(R.id.today, open(context, signedIn, place(kinds.get(0))));
        views.setOnClickPendingIntent(R.id.ahead, open(context, signedIn, two ? place(kinds.get(1)) : "ahead"));
        return views;
    }
    /** The snapshot as one widget sees it: its own thing in place of the app's pick, once the snapshot holds what that needs. */
    static JSONObject showing(JSONObject snapshot, String own) {
        if (own == null || (ASKED.contains(own) && !List.of(snapshot.optString("asked").split("-")).contains(own))) return snapshot;
        try {
            JSONObject copy = new JSONObject(snapshot.toString());
            JSONObject look = copy.optJSONObject("look");
            copy.put("look", (look == null ? new JSONObject() : look).put("layout", own));
            return copy;
        } catch (JSONException odd) {
            return snapshot;
        }
    }
    /** The snapshot in one of the looks made in the app. One that was removed there, or that isn't here yet, is the first one. */
    static JSONObject wearing(JSONObject snapshot, int slot) {
        JSONObject looks = snapshot.optJSONObject("looks"), look = looks == null ? null : looks.optJSONObject("" + slot);
        if (look == null) return snapshot;
        try {
            return new JSONObject(snapshot.toString()).put("look", look);
        } catch (JSONException odd) {
            return snapshot;
        }
    }
    private static String place(String kind) { return kind.equals("note") || kind.equals("song") ? kind : kind.equals("count") ? "ahead" : "today"; }
    private static PendingIntent open(Context context, boolean signedIn, String place) {
        Intent intent = signedIn ? new Intent(context, OpenActivity.class).setAction(place) : new Intent(context, MainActivity.class);
        return PendingIntent.getActivity(context, 0, intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
