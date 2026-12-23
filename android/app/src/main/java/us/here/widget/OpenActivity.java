package us.here.widget;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import java.util.Set;

/** Shows nothing. Opens the app at the right place, then checks a minute later for a photo that was just posted. */
public final class OpenActivity extends Activity {
    static final Set<String> PLACES = Set.of("today", "ahead", "shoot", "note", "song", "plan", "asks");
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        String asked = getIntent().getAction(), place = PLACES.contains(asked) ? asked : "today";
        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.SITE_URL + "#open=" + place), this, AppActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        RefreshJob.soon(this, 60000);
        finish();
    }
}
