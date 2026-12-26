package us.here.widget;

import android.app.Activity;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Outline;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewOutlineProvider;
import android.view.WindowInsets;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.Switch;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

/** The widgets page: sign in, choose whether photos show, add the widget, sign out. */
public final class MainActivity extends Activity {
    private Store store;
    private Painter painter;
    private boolean working;
    // The widget a button in the site asked for. It waits here while someone signs in.
    private String wanted;
    // The widget on the home screen this page was opened for, to pick which look it wears.
    private int chosen = AppWidgetManager.INVALID_APPWIDGET_ID;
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
        choosing(placed);
        // One that was made in the app a moment ago isn't on this phone yet.
        if (state == null && chosen != AppWidgetManager.INVALID_APPWIDGET_ID && store.signedIn()) refresh();

        wanted = state == null ? wantedBy(getIntent()) : state.getString("wanted");

        EditText email = findViewById(R.id.email), password = findViewById(R.id.password);
        Button signIn = findViewById(R.id.sign_in);
        password.setOnEditorActionListener((view, action, event) -> action == EditorInfo.IME_ACTION_DONE && signIn.performClick());
        signIn.setOnClickListener(view -> {
            String who = email.getText().toString().trim(), secret = password.getText().toString();
            if (who.isEmpty() || secret.isEmpty()) { say("Enter your email and password."); return; }
            if (!Backend.configured()) { say("This build has no project address yet. See the README."); return; }
            getSystemService(InputMethodManager.class).hideSoftInputFromWindow(view.getWindowToken(), 0);
            work("Signing in…", () -> { new Backend(this).signIn(who, secret); return ""; }, () -> { password.setText(""); pinWanted(); });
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
        View add = findViewById(R.id.add), buttons = findViewById(R.id.add_buttons);
        add.setVisibility(manager.isRequestPinAppWidgetSupported() ? View.VISIBLE : View.GONE);
        buttons.setVisibility(add.getVisibility());
        add.setOnClickListener(view -> pin("pair"));
        buttons.setOnClickListener(view -> pin("buttons"));
    }
    @Override protected void onNewIntent(Intent intent) { super.onNewIntent(intent); setIntent(intent); wanted = wantedBy(intent); choosing(intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)); }
    /** Only our own widgets that wear a look have something to choose. The others show one thing. */
    private void choosing(int widget) {
        boolean ours = false;
        for (int one : AppWidgetManager.getInstance(this).getAppWidgetIds(new ComponentName(this, PairWidget.class))) ours |= one == widget;
        chosen = ours ? widget : AppWidgetManager.INVALID_APPWIDGET_ID;
    }
    @Override protected void onSaveInstanceState(Bundle state) { super.onSaveInstanceState(state); state.putString("wanted", wanted); }
    @Override protected void onResume() {
        super.onResume();
        update();
        // Android only takes the question from a page that is fully open.
        findViewById(R.id.page).post(this::pinWanted);
    }

    /** Any page can open this address, so only the names of our own widgets count, and Android still asks before it adds one. */
    static Class<?> widgetFor(String name) {
        if (name == null) return null;
        if (slotOf(name) > 1) return PairWidget.class;
        return switch (name) {
            case "pair" -> PairWidget.class;
            case "buttons" -> ButtonWidget.Row.class;
            case "photo" -> ButtonWidget.Photo.class;
            case "note" -> ButtonWidget.Note.class;
            case "song" -> ButtonWidget.Song.class;
            case "date" -> ButtonWidget.Date.class;
            case "ask" -> ButtonWidget.Ask.class;
            case "show-them" -> PairWidget.Them.class;
            case "show-count" -> PairWidget.Count.class;
            case "show-since" -> PairWidget.Since.class;
            case "show-days" -> PairWidget.Month.class;
            case "show-note" -> PairWidget.Note.class;
            case "show-song" -> PairWidget.Song.class;
            case "show-promise" -> PairWidget.Promise.class;
            default -> null;
        };
    }
    /** "look-2" to "look-6" are the other looks made in the app. Everything else is the first one. */
    static int slotOf(String name) { return name != null && name.matches("look-[2-6]") ? name.charAt(5) - '0' : 1; }
    static String wantedBy(Intent intent) {
        Uri link = intent == null ? null : intent.getData();
        String name = link != null && link.isHierarchical() ? link.getQueryParameter("add") : null;
        return widgetFor(name) == null ? null : name;
    }
    private void pinWanted() {
        if (wanted == null || !store.signedIn() || isFinishing() || working) return;
        String name = wanted;
        wanted = null;
        // One that was made in the app a moment ago isn't on this phone yet. Without a connection it is placed all the same and follows later.
        JSONObject held = store.snapshot();
        if (slotOf(name) > 1 && PairWidget.wearing(held, slotOf(name)) == held) work("One moment…", () -> { new Backend(this).refresh(); return ""; }, () -> pin(name));
        else pin(name);
    }
    private void pin(String name) {
        AppWidgetManager manager = AppWidgetManager.getInstance(this);
        ComponentName widget = new ComponentName(this, widgetFor(name));
        PendingIntent done = null;
        if (widgetFor(name) == PairWidget.class) {
            // The home screen fills in which widget it made, so this one can't be sealed. It only ever reaches our own widget.
            int seal = Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
            done = PendingIntent.getBroadcast(this, slotOf(name), new Intent(this, PairWidget.class).setAction(PairWidget.PLACED).putExtra("slot", slotOf(name)), PendingIntent.FLAG_UPDATE_CURRENT | seal);
            store.expect(slotOf(name));
        }
        // Any number of each: a small one on one page and a big one on the next, say. Android asks before it adds one.
        boolean asked = manager.isRequestPinAppWidgetSupported() && manager.requestPinAppWidget(widget, null, done);
        if (!asked) say("Hold your home screen, tap Widgets and find Us, Here.");
    }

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
        JSONObject held = store.snapshot(), seen = chosen == AppWidgetManager.INVALID_APPWIDGET_ID ? held : PairWidget.wearing(held, store.slot(chosen));
        ImageView sample = findViewById(R.id.sample);
        show(sample, seen, 200);
        offer(held, signedIn);
        PairWidget.show(this);
    }
    private void show(ImageView picture, JSONObject snapshot, int height) {
        // A home screen rounds its widgets off, so here they are too.
        float round = 26 * getResources().getDisplayMetrics().density;
        picture.setClipToOutline(true);
        picture.setOutlineProvider(new ViewOutlineProvider() {
            @Override public void getOutline(View view, Outline outline) { outline.setRoundRect(0, 0, view.getWidth(), view.getHeight(), round); }
        });
        picture.setImageBitmap(painter.draw(328, height, snapshot, store.signedIn(), store.photo("mine"), store.photo("theirs")));
        picture.setContentDescription(Painter.todayWords(snapshot, store.signedIn()) + ". " + Painter.aheadWords(snapshot, store.signedIn()));
    }
    /** Opened from a widget on the home screen: every look made in the app, and a tap gives that widget this one. */
    private void offer(JSONObject held, boolean signedIn) {
        LinearLayout list = findViewById(R.id.looks);
        JSONObject looks = held.optJSONObject("looks");
        List<Integer> slots = new ArrayList<>(List.of(1));
        for (int slot = 2; slot <= 6; slot += 1) if (looks != null && looks.has("" + slot)) slots.add(slot);
        boolean open = signedIn && chosen != AppWidgetManager.INVALID_APPWIDGET_ID;
        list.removeAllViews();
        findViewById(R.id.which).setVisibility(open ? View.VISIBLE : View.GONE);
        findViewById(R.id.sample).setVisibility(open && slots.size() > 1 ? View.GONE : View.VISIBLE);
        if (!open) return;
        ((TextView) findViewById(R.id.which)).setText(slots.size() > 1 ? "Which one goes here?" : "Want another one? In the app, open Us, Widgets and tap +. Then hold this widget again.");
        if (slots.size() < 2) return;
        for (int slot : slots) {
            View one = getLayoutInflater().inflate(R.layout.look, list, false);
            ImageView picture = one.findViewById(R.id.picture);
            show(picture, PairWidget.wearing(held, slot), 156);
            one.setContentDescription("Widget " + slot + ". " + picture.getContentDescription());
            one.setSelected(slot == store.slot(chosen));
            one.setOnClickListener(view -> {
                store.wear(chosen, slot);
                PairWidget.show(this);
                finish();
            });
            list.addView(one);
        }
    }
}
