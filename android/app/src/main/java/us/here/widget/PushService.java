package us.here.widget;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.util.Log;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;
import java.util.Set;

/**
 * Notifications in the Android app. A web view can't take the site's web pushes, so the server sends the same notice through
 * Firebase, and this draws it: the title and a line, never a photo, and a tap opens the place it is about.
 */
public final class PushService extends FirebaseMessagingService {
    static final String CHANNEL = "news";
    private static final Set<String> PLACES = Set.of("today", "ahead", "shoot", "ask", "note", "promises", "question", "us", "days");

    @Override public void onMessageReceived(RemoteMessage message) {
        Map<String, String> data = message.getData();
        show(this, data.get("title"), data.get("body"), data.get("tag"), data.get("open"));
        // Whatever it was about, the widgets on the home screen catch up now instead of in half an hour.
        PairWidget.freshen(getApplicationContext(), 1000);
    }

    // The page sends the new token the next time the app opens. This side has no session of its own to send it with.
    @Override public void onNewToken(String token) { Log.i("UsHere", "New notification token"); }

    /** The one channel. Made before the first notification, and before the phone asks whether to allow them. */
    static void channel(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null || manager.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL, context.getString(R.string.notices), NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription(context.getString(R.string.notices_about));
        manager.createNotificationChannel(channel);
    }
    /** True when this phone shows what the app sends: allowed for the app and for its channel. */
    static boolean shown(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null || !manager.areNotificationsEnabled()) return false;
        NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
        return channel == null || channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }
    private static String clip(String text, String otherwise) {
        if (text == null || text.trim().isEmpty()) return otherwise;
        String clean = text.trim();
        return clean.length() > 200 ? clean.substring(0, 199) + "…" : clean;
    }
    static void show(Context context, String title, String body, String tag, String open) {
        String place = open != null && PLACES.contains(open) ? open : "today", said = clip(title, "Us, Here"), more = clip(body, "Open the app to see.");
        String key = tag == null || tag.isEmpty() ? "us-here" : tag.length() > 60 ? tag.substring(0, 60) : tag;
        channel(context);
        Intent go = new Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.SITE_URL + "#open=" + place), context, AppActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent tap = PendingIntent.getActivity(context, key.hashCode(), go, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification notice = new Notification.Builder(context, CHANNEL).setSmallIcon(R.drawable.notice).setColor(0xFF8636CE)
            .setContentTitle(said).setContentText(more).setStyle(new Notification.BigTextStyle().bigText(more))
            .setContentIntent(tap).setAutoCancel(true).setCategory(Notification.CATEGORY_SOCIAL).setShowWhen(true).build();
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        // A later notice with the same tag takes the earlier one's place, as on the iPhone.
        try { if (manager != null) manager.notify(key, 1, notice); } catch (SecurityException blocked) { Log.w("UsHere", "Notifications aren't allowed"); }
    }
}
