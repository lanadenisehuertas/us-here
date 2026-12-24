package us.here.widget;

import android.net.Uri;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * The app itself: the website, full screen, inside the phone's own browser. The site's assetlinks.json has to name this app,
 * or the browser keeps its address bar. Only the site's own addresses open here, whoever asks.
 */
public final class AppActivity extends LauncherActivity {
    @Override protected Uri getLaunchingUrl() {
        Uri asked = getIntent().getData();
        return ours(asked) ? asked : Uri.parse(BuildConfig.SITE_URL);
    }
    static boolean ours(Uri asked) {
        Uri site = Uri.parse(BuildConfig.SITE_URL);
        return asked != null && "https".equals(asked.getScheme()) && site.getAuthority().equals(asked.getAuthority())
            && asked.getPath() != null && asked.getPath().startsWith(site.getPath());
    }
}
