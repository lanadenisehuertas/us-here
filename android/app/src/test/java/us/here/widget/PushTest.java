package us.here.widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.Shadows;
import org.robolectric.annotation.Config;

/** A notice from the server becomes one notification without a photo, and a tap opens the place it is about. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = { 26, 36 })
public class PushTest {
    private final Context context = RuntimeEnvironment.getApplication();
    private final NotificationManager manager = context.getSystemService(NotificationManager.class);

    private Notification shown(String tag) { return Shadows.shadowOf(manager).getNotification(tag, 1); }
    private Intent tap(Notification notice) { return Shadows.shadowOf(notice.contentIntent).getSavedIntent(); }
    private String words(Notification notice, String part) { return String.valueOf(notice.extras.getCharSequence(part)); }

    @Test public void aNoticeSaysWhatTheServerSentAndOpensItsPlace() {
        PushService.show(context, "A new photo", "Add yours to see it.", "photo", "shoot");
        Notification notice = shown("photo");
        assertNotNull(notice);
        assertEquals("A new photo", words(notice, Notification.EXTRA_TITLE));
        assertEquals("Add yours to see it.", words(notice, Notification.EXTRA_TEXT));
        assertEquals(PushService.CHANNEL, notice.getChannelId());
        assertTrue((notice.flags & Notification.FLAG_AUTO_CANCEL) != 0);
        assertNull(notice.getLargeIcon());
        assertEquals(BuildConfig.SITE_URL + "#open=shoot", tap(notice).getDataString());
        assertEquals(AppActivity.class.getName(), tap(notice).getComponent().getClassName());
    }
    @Test public void anEmptyOrStrangeMessageStillOpensToday() {
        PushService.show(context, null, " ", null, null);
        assertEquals("Us, Here", words(shown("us-here"), Notification.EXTRA_TITLE));
        assertEquals("Open the app to see.", words(shown("us-here"), Notification.EXTRA_TEXT));
        assertEquals(BuildConfig.SITE_URL + "#open=today", tap(shown("us-here")).getDataString());
        PushService.show(context, "A".repeat(500), "x", "odd", "https://example.com/");
        assertEquals(200, words(shown("odd"), Notification.EXTRA_TITLE).length());
        assertEquals(BuildConfig.SITE_URL + "#open=today", tap(shown("odd")).getDataString());
    }
    @Test public void theSameTagReplacesAndAnotherStaysBesideIt() {
        PushService.show(context, "One", "x", "ask", "ask");
        PushService.show(context, "Two", "x", "ask", "ask");
        PushService.show(context, "Song", "x", "song", "today");
        assertEquals(2, Shadows.shadowOf(manager).size());
        assertEquals("Two", words(shown("ask"), Notification.EXTRA_TITLE));
        assertEquals(BuildConfig.SITE_URL + "#open=ask", tap(shown("ask")).getDataString());
    }
    @Test public void aPhoneThatTurnedThemOffCountsAsOff() {
        assertTrue(PushService.shown(context));
        PushService.channel(context);
        assertTrue(PushService.shown(context));
        Shadows.shadowOf(manager).setNotificationsEnabled(false);
        assertFalse(PushService.shown(context));
        Shadows.shadowOf(manager).setNotificationsEnabled(true);
        manager.deleteNotificationChannel(PushService.CHANNEL);
        manager.createNotificationChannel(new NotificationChannel(PushService.CHANNEL, "x", NotificationManager.IMPORTANCE_NONE));
        assertFalse(PushService.shown(context));
    }
}
