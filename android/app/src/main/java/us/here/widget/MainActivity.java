package us.here.widget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.Switch;
import android.widget.TextView;

/** The widgets page: sign in, choose whether photos show, add the widget, sign out. */
public final class MainActivity extends Activity {
    private Store store;
    private Painter painter;
    private boolean working;
    private interface Task { String run() throws Exception; }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        store = new Store(this);
        painter = new Painter(this);
        setContentView(R.layout.main);
        findViewById(R.id.page).setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                var bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            }
            return insets;
        });
        // Placed from the home screen's own list: keep the widget even if this page is closed straight away.
        int placed = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        if (placed != AppWidgetManager.INVALID_APPWIDGET_ID) setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, placed));

        EditText email = findViewById(R.id.email), password = findViewById(R.id.password);
        Button signIn = findViewById(R.id.sign_in);
        password.setOnEditorActionListener((view, action, event) -> action == EditorInfo.IME_ACTION_DONE && signIn.performClick());
        signIn.setOnClickListener(view -> {
            String who = email.getText().toString().trim(), secret = password.getText().toString();
            if (who.isEmpty() || secret.isEmpty()) { say("Enter your email and password."); return; }
            if (!Backend.configured()) { say("This build has no project address yet. See the README."); return; }
            getSystemService(InputMethodManager.class).hideSoftInputFromWindow(view.getWindowToken(), 0);
            work("Signing in…", () -> { new Backend(this).signIn(who, secret); return ""; }, () -> password.setText(""));
        });
        Switch photos = findViewById(R.id.show_photos);
        photos.setOnClickListener(view -> {
            store.showPhotos(photos.isChecked());
            update();
            if (photos.isChecked()) refresh();
        });
        findViewById(R.id.refresh).setOnClickListener(view -> refresh());
        findViewById(R.id.sign_out).setOnClickListener(view -> work("Signing out…", () -> { new Backend(this).signOut(); return "Signed out. Nothing is left on this phone."; }, () -> {}));
        AppWidgetManager manager = AppWidgetManager.getInstance(this);
        View add = findViewById(R.id.add);
        add.setVisibility(manager.isRequestPinAppWidgetSupported() ? View.VISIBLE : View.GONE);
        add.setOnClickListener(view -> manager.requestPinAppWidget(new ComponentName(this, PairWidget.class), null, null));
        View buttons = findViewById(R.id.add_buttons);
        buttons.setVisibility(add.getVisibility());
        buttons.setOnClickListener(view -> manager.requestPinAppWidget(new ComponentName(this, ButtonWidget.Row.class), null, null));
    }
    @Override protected void onResume() { super.onResume(); update(); }

    private void refresh() {
        work("Refreshing…", () -> switch (new Backend(this).refresh()) {
            case FRESH -> "Up to date.";
            case OFFLINE -> "Couldn’t reach it. Try again when you’re online.";
            case SIGNED_OUT -> "You’ve been signed out. Sign in again.";
        }, () -> {});
    }
    private void work(String now, Task task, Runnable after) {
        if (working) return;
        working = true;
        say(now);
        Backend.LINE.execute(() -> {
            String said;
            try {
                said = task.run();
            } catch (Backend.Refused refused) {
                said = refused.getMessage();
            } catch (Exception failed) {
                said = "Couldn’t reach it. Check your connection and try again.";
            }
            String last = said;
            runOnUiThread(() -> {
                working = false;
                if (isDestroyed()) { PairWidget.show(getApplicationContext()); return; }
                after.run();
                update();
                say(last);
            });
        });
    }
    private void say(String words) { ((TextView) findViewById(R.id.message)).setText(words); }
    private void update() {
        boolean signedIn = store.signedIn();
        findViewById(R.id.signed_out).setVisibility(signedIn ? View.GONE : View.VISIBLE);
        findViewById(R.id.signed_in).setVisibility(signedIn ? View.VISIBLE : View.GONE);
        ((Switch) findViewById(R.id.show_photos)).setChecked(store.showPhotos());
        ImageView sample = findViewById(R.id.sample);
        sample.setImageBitmap(painter.draw(328, 200, store));
        sample.setContentDescription(Painter.todayWords(store.snapshot(), signedIn) + ". " + Painter.aheadWords(store.snapshot(), signedIn));
        PairWidget.show(this);
    }
}
