package us.here.widget;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import androidx.browser.customtabs.CustomTabsCallback;
import com.google.androidbrowserhelper.trusted.LauncherActivity;
import com.google.androidbrowserhelper.trusted.QualityEnforcer;

/**
 * The app itself: the website, full screen, inside the phone's own browser. The site's assetlinks.json has to name this app,
 * or the browser keeps its address bar. Only the site's own addresses open here, whoever asks.
 */
public final class AppActivity extends LauncherActivity {
    // Phones differ, and the library asks a lot of them. If anything in it fails, the site still opens, in the browser.
    @Override protected void onCreate(Bundle state) {
        try { super.onCreate(state); } catch (RuntimeException problem) {
            Log.e("UsHere", "Opening in the browser instead", problem);
            openPlain();
        }
        // A new look or a new photo should be on the home screen by the time someone gets back there.
        PairWidget.freshen(this, 90_000);
    }
    /** The browser says when the page is left. Not every one does, so a refresh is on its way anyway. */
    @Override protected CustomTabsCallback getCustomTabsCallback() {
        Context app = getApplicationContext();
        return new QualityEnforcer() {
            @Override public void onNavigationEvent(int event, Bundle more) {
                super.onNavigationEvent(event, more);
                if (event == TAB_HIDDEN) PairWidget.freshen(app, 2000);
            }
        };
    }
    void openPlain() {
        // The selector keeps this app itself, which also answers to the site's address, from being picked again.
        Intent browser = new Intent(Intent.ACTION_VIEW, getLaunchingUrl());
        browser.setSelector(new Intent(Intent.ACTION_VIEW, Uri.parse("https://")).addCategory(Intent.CATEGORY_BROWSABLE));
        try { startActivity(browser); } catch (ActivityNotFoundException none) { Log.w("UsHere", "No browser on this phone"); }
        finish();
    }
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
