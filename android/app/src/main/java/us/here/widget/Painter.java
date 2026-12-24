package us.here.widget;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.text.TextPaint;
import android.text.TextUtils;
import android.util.Base64;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONObject;

/** Draws the widget the way its owner set it up in the app. site/widget-paint.js holds the same rules line by line, so change both together. */
final class Painter {
    static final int GROUND = 0xFF0C0B0D, SLOT = 0xFF2F2A33, INK = 0xFFF8F4F6;
    // Five columns for each letter, two hex digits a column, lowest bit on top.
    private static final String LETTERS = " 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ,.-'\u2019!&?+:";
    private static final String DOTS = "00000000003E5149453E00427F400042615149462141454B311814127F1027454545393C4A494930" + "01710905033649494936064949291E7E1111117E7F494949363E414141227F4141221C7F49494941"
        + "7F090909013E4149497A7F0808087F00417F41002040413F017F081422417F404040407F020C027F" + "7F0408107F3E4141413E7F090909063E4151215E7F09192946464949493101017F01013F4040403F"
        + "1F2040201F3F4038403F631408146307087008076151494543005030000000606000000808080808" + "0005030000000503000000005F00003649552250020151090608083E08080036360000";
    private static final String[] FACE = {"..#...#..", "...#.#...", ".#######.", "#########", "##..#..##", "##.##.###", "##..#..##", "#########", "#.......#", ".#######."};
    // Eyes shut until the photo is in, so it doesn't take a color to see who is missing.
    private static final String[] NAP = {"..#...#..", "...#.#...", ".#######.", "#########", "#########", "##..#..##", "#########", "#########", "#.......#", ".#######."};

    /** The one-tap widgets: which picture, what it says, and the place in the app it opens. */
    static final String[] KINDS = {"photo", "note", "song", "date", "ask"}, NAMES = {"Photo", "Note", "Song", "Date", "Ask"}, PLACES = {"shoot", "note", "song", "plan", "asks"};
    private static final String[][] ICONS = {
        {"...###...", "#########", "#########", "###...###", "##..#..##", "##.###.##", "##..#..##", "###...###", "#########"},
        {"#########", "#########", "##.....##", "#########", "##.....##", "#########", "##...####", "#########", "#########"},
        {"...######", "...######", "...#....#", "...#....#", "...#....#", ".###..###", "####.####", "####.####", ".##...##."},
        {".##...##.", "#########", "#########", "#.......#", "#..#.#..#", "#.#####.#", "#..###..#", "#...#...#", "#########"},
        {".##...##.", "####.####", "#########", "#########", "#########", ".#######.", "..#####..", "...###...", "....#...."}
    };

    private final Context context;
    private final float unit, big;
    private final Typeface words;
    Painter(Context context) {
        this.context = context;
        unit = context.getResources().getDisplayMetrics().density;
        // Follows the phone's text size, as far as the widget has room.
        big = Math.min(1.3f, Math.max(.9f, context.getResources().getConfiguration().fontScale));
        words = context.getResources().getFont(R.font.gabarito);
    }

    /** The colors of one widget: its ground, the tiles on it, the words, and each person's own. */
    static final class Tones {
        final int ground, slot, sheet, pill, tile, ink, on, soft, mine, theirs, mineAwake, theirsAwake, mineAsleep, theirsAsleep;
        final boolean glass, free;
        final double film;
        Tones(JSONObject snapshot) {
            // "dark-glass" is the dark ground, as see-through as the words on it allow. "dark-clear" has no ground at all, and each word brings its own.
            String[] parts = look(snapshot, "ground", "dark").split("-");
            String chosen = parts[0], how = parts.length > 1 ? parts[1] : "";
            glass = !how.isEmpty();
            free = how.equals("clear");
            film = free ? .62 : .8;
            int me = color(snapshot.optString("my_color"), 0xFFF78B64), them = color(snapshot.optString("their_color"), 0xFF8636CE);
            int full = chosen.equals("paper") ? 0xFFF1E6FA : chosen.equals("theirs") ? them : chosen.equals("mine") ? me : GROUND;
            boolean dark = !chosen.equals("paper") && !chosen.equals("theirs") && !chosen.equals("mine");
            ink = dark ? INK : inkOn(full);
            // A color in the middle would have to stay almost solid to be read on. Moved a step toward its own light or dark end, it can let more through.
            ground = !glass || dark || chosen.equals("paper") ? full : toward(full, ink == Color.WHITE ? 0xFF14081F : Color.WHITE, .42f);
            double veil = veil(ground, ink);
            int solid = dark ? glass ? GROUND : SLOT : chosen.equals("paper") || glass && ink != Color.WHITE ? Color.WHITE : toward(ground, 0xFF14081F, .74f);
            float thick = free ? .78f : dark ? .46f : .62f;
            int hardest = Color.luminance(solid) > .5 ? Color.BLACK : Color.WHITE;
            // Behind glass a tile is never one color, so everything on it is matched to the hardest wallpaper there could be.
            slot = glass ? toward(free ? hardest : toward(hardest, ground, (float) veil), solid, thick) : solid;
            sheet = glass ? glass(ground, free ? 0 : veil) : ground;
            pill = free ? glass(ground, veil) : 0;
            tile = glass ? glass(solid, thick) : slot;
            on = inkOn(slot);
            soft = glass ? ink : toward(ink, ground, .18f);
            mine = clear(me, slot);
            theirs = clear(them, slot);
            // In the soft style a tile is the person: their full color once the photo is in, a sleepy shade of it before.
            mineAwake = awake(me, ground);
            theirsAwake = awake(them, ground);
            mineAsleep = toward(me, slot, .62f);
            theirsAsleep = toward(them, slot, .62f);
        }
        /** A face can be read through more than words can. */
        int thin(int color) { return glass ? glass(color, film) : color; }
        /** Under words a color moves toward its own light or dark end instead of turning solid. */
        int under(int color) {
            int words = inkOn(color), moved = toward(color, words == Color.WHITE ? 0xFF14081F : Color.WHITE, free ? .42f : .24f);
            return glass ? glass(moved, Math.max(film, veil(moved, words))) : color;
        }
        int dim(int color) { return toward(color, slot, .42f); }
        int own(String who) { return who.equals("mine") ? mine : theirs; }
        int awake(String who) { return who.equals("mine") ? mineAwake : theirsAwake; }
        int asleep(String who) { return who.equals("mine") ? mineAsleep : theirsAsleep; }
        private static int awake(int color, int ground) { return contrast(color, ground) >= 1.3 ? color : Color.luminance(ground) > .5 ? toward(color, 0xff2a1140, .2f) : toward(color, Color.WHITE, .32f); }
        // Moved until its dots can be read on the tile.
        private static int clear(int color, int slot) {
            boolean light = Color.luminance(slot) > .5;
            for (int step = 0; step < 24 && contrast(color, slot) < (light ? 3 : 4.5); step += 1) color = toward(color, light ? Color.BLACK : Color.WHITE, .1f);
            return color;
        }
    }
    private static int glass(int color, double amount) { return (int) Math.round(amount * 255) << 24 | color & 0xFFFFFF; }
    /** How solid a ground has to stay so the words on it are easy to read, on the whitest wallpaper and on the blackest one. */
    private static double veil(int ground, int ink) {
        double amount = .5;
        while (amount < .94 && Math.min(contrast(ink, toward(Color.WHITE, ground, (float) amount)), contrast(ink, toward(Color.BLACK, ground, (float) amount))) < 4.6) amount += .02;
        return amount;
    }
    static boolean seeThrough(JSONObject snapshot) { return look(snapshot, "ground", "dark").contains("-"); }
    private static int inkOn(int ground) { return contrast(ground, 0xFF2A1140) >= contrast(ground, Color.WHITE) ? 0xFF2A1140 : Color.WHITE; }
    private static int color(String value, int fallback) { return value != null && value.matches("#[0-9a-f]{6}") ? Color.parseColor(value) : fallback; }
    private static int toward(int from, int to, float by) {
        return Color.rgb(Math.round(Color.red(from) + (Color.red(to) - Color.red(from)) * by), Math.round(Color.green(from) + (Color.green(to) - Color.green(from)) * by), Math.round(Color.blue(from) + (Color.blue(to) - Color.blue(from)) * by));
    }
    static double contrast(int first, int second) {
        double a = Color.luminance(first) + .05, b = Color.luminance(second) + .05;
        return Math.max(a, b) / Math.min(a, b);
    }
    static String look(JSONObject snapshot, String key, String fallback) {
        JSONObject look = snapshot.optJSONObject("look");
        return look == null || look.isNull(key) ? fallback : look.optString(key, fallback);
    }
    static boolean dots(JSONObject snapshot) { return look(snapshot, "style", "soft").equals("dots"); }

    private static String when(JSONObject plan) {
        long away = ChronoUnit.DAYS.between(Store.today(), LocalDate.parse(plan.optString("day")));
        return away == 0 ? "Today" : away == 1 ? "Tomorrow" : "In " + away + " days";
    }
    private static JSONObject next(JSONObject snapshot) {
        JSONObject plan = snapshot.optJSONObject("next");
        try {
            return plan != null && !LocalDate.parse(plan.optString("day")).isBefore(Store.today()) ? plan : null;
        } catch (RuntimeException odd) {
            return null;
        }
    }
    /** What a widget shows: one thing, or two of them like "them-note". A word this version doesn't know turns into the two photos. */
    static List<String> shows(JSONObject snapshot) {
        List<String> asked = List.of(look(snapshot, "layout", "pair").split("-"));
        return asked.size() < 3 && THINGS.containsAll(asked) ? asked : List.of("pair");
    }
    private static final List<String> THINGS = List.of("pair", "them", "drawn", "count", "since", "days", "note", "song", "promise");
    private static String text(JSONObject from, String key, String fallback) { return from == null || from.isNull(key) || from.optString(key).isEmpty() ? fallback : from.optString(key); }
    private static String them(JSONObject snapshot) { return text(snapshot, "their_name", "them"); }
    private static String note(JSONObject snapshot) { return text(snapshot, "note", "No note from " + them(snapshot) + " yet."); }
    private static String promise(JSONObject snapshot) { return text(snapshot, "promise", "No promises open"); }
    private static String song(JSONObject snapshot) { return text(snapshot.optJSONObject("song"), "title", "No songs yet"); }
    private static String from(JSONObject snapshot) {
        JSONObject song = snapshot.optJSONObject("song");
        return song == null ? "" : "From " + (song.optBoolean("mine") ? "you" : them(snapshot));
    }
    /** The bottom line: something short in dots, then words. */
    static String[] foot(JSONObject snapshot, boolean signedIn) {
        if (!signedIn) return new String[] {"", "Sign in to start"};
        int kept = snapshot.optInt("kept");
        JSONObject plan = next(snapshot);
        String line = look(snapshot, "foot", "date");
        // A promise is never said twice on one widget.
        if (line.equals("promise") && shows(snapshot).contains("promise")) line = "date";
        switch (line) {
            case "since": return together(snapshot);
            case "none": return new String[] {"", ""};
            case "promise": return new String[] {"", promise(snapshot)};
            case "kept": return new String[] {String.valueOf(kept), kept == 1 ? "day kept" : "days kept"};
            default: return plan == null ? new String[] {"", "No date planned yet"} : new String[] {when(plan), plan.optString("title")};
        }
    }
    private static String[] together(JSONObject snapshot) {
        try {
            long days = Math.max(0, ChronoUnit.DAYS.between(LocalDate.parse(text(snapshot, "since", "")), Store.today()));
            return new String[] {String.valueOf(days), days == 1 ? "day together" : "days together"};
        } catch (RuntimeException unset) {
            return new String[] {"", "Add your start date in Us"};
        }
    }
    /** The days together as a big number. */
    private static String[] since(JSONObject snapshot) {
        String[] said = together(snapshot);
        return said[0].isEmpty() ? new String[] {"?", "Set it in Us"} : said;
    }
    /** The big number counts the days together if that is the bottom line. Otherwise it counts down to the next date, and with none planned what's already kept. */
    static String[] count(JSONObject snapshot) {
        if (look(snapshot, "foot", "date").equals("since") && !together(snapshot)[0].isEmpty()) return together(snapshot);
        JSONObject plan = next(snapshot);
        int kept = snapshot.optInt("kept");
        if (plan == null) return new String[] {String.valueOf(kept), kept == 1 ? "day kept" : "days kept"};
        long away = ChronoUnit.DAYS.between(Store.today(), LocalDate.parse(plan.optString("day")));
        return away == 0 ? new String[] {"Today", plan.optString("title")} : new String[] {String.valueOf(away), (away == 1 ? "day to " : "days to ") + plan.optString("title")};
    }
    static String aheadWords(JSONObject snapshot, boolean signedIn) {
        if (signedIn && shows(snapshot).size() > 1) return words(snapshot, shows(snapshot).get(1));
        String kind = shows(snapshot).get(0);
        String[] said = signedIn && kind.equals("count") ? count(snapshot) : signedIn && kind.equals("since") ? since(snapshot) : foot(snapshot, signedIn);
        if (said[1].isEmpty()) return "Open your dates";
        return said[0].isEmpty() ? said[1] : said[0] + (Character.isDigit(said[0].charAt(0)) ? " " : ": ") + said[1];
    }
    static String todayWords(JSONObject snapshot, boolean signedIn) {
        if (!signedIn) return "Us, Here. Not signed in";
        List<String> kinds = shows(snapshot);
        if (kinds.size() > 1) return words(snapshot, kinds.get(0));
        String layout = kinds.get(0), main = List.of("note", "promise", "song").contains(layout) ? words(snapshot, layout) : "";
        return words(snapshot, "pair") + (main.isEmpty() ? "" : ". " + main);
    }
    /** One thing in words, for screen readers. */
    private static String words(JSONObject snapshot, String kind) {
        String name = snapshot.optString("their_name"), theirs = (name.isEmpty() ? "Them" : name) + ": " + state(snapshot, "theirs");
        return switch (kind) {
            case "them" -> theirs;
            case "drawn" -> "The two of you";
            case "count" -> String.join(" ", count(snapshot));
            case "since" -> String.join(" ", since(snapshot));
            case "days" -> "This month";
            case "note" -> note(snapshot);
            case "song" -> song(snapshot);
            case "promise" -> promise(snapshot);
            default -> "You: " + state(snapshot, "mine") + ". " + theirs;
        };
    }
    private static boolean named(float width, float height, JSONObject snapshot) {
        return height >= 140 && !(shows(snapshot).size() > 1 && width < 220) && !look(snapshot, "title", "us, here").isEmpty();
    }
    /** Two things stand side by side where it is wide enough, and otherwise one above the other. */
    static boolean beside(float width, float height, JSONObject snapshot) {
        boolean close = height < 190;
        float edge = close ? 14 : 16;
        return width - edge * 2 > (height - edge * 2 - (named(width, height, snapshot) ? close ? 27 : 34 : 0)) * 1.3f;
    }
    private static String state(JSONObject snapshot, String who) { return in(snapshot, who) ? "photo is in" : "no photo yet"; }
    private static boolean in(JSONObject snapshot, String who) { return Store.path(snapshot, who) != null; }

    /** The same few strokes as the pens in the web app and on iPhone. Everything is in dp. */
    private final class Pen {
        final Canvas canvas;
        final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        Pen(Canvas canvas) { this.canvas = canvas; }
        TextPaint ink(float size, int color, boolean bold) {
            TextPaint ink = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
            ink.setTypeface(words);
            ink.setFontVariationSettings("'wght' " + (bold ? 850 : 650));
            ink.setTextSize(size * big);
            ink.setColor(color);
            return ink;
        }
        float width(String text, float size, boolean bold) { return ink(size, 0, bold).measureText(text); }
        void words(String text, float x, float middle, float size, int color, boolean bold) {
            TextPaint ink = ink(size, color, bold);
            canvas.drawText(text, x, middle - (ink.ascent() + ink.descent()) / 2, ink);
        }
        String fit(String text, float size, float room, boolean bold) { return TextUtils.ellipsize(text, ink(size, 0, bold), Math.max(0, room), TextUtils.TruncateAt.END).toString(); }
        void dot(float x, float y, float r, int color) { paint.setColor(color); canvas.drawCircle(x, y, r, paint); }
        void box(float x, float y, float w, float h, float round, int color) { paint.setColor(color); canvas.drawRoundRect(new RectF(x, y, x + w, y + h), round, round, paint); }
        void picture(Bitmap image, float x, float y, float w, float h, float round, boolean whole) {
            float scale = whole ? Math.min(w / image.getWidth(), h / image.getHeight()) : Math.max(w / image.getWidth(), h / image.getHeight());
            float wide = image.getWidth() * scale, high = image.getHeight() * scale, left = x + (w - wide) / 2, up = whole ? y + h - high : y + (h - high) / 2;
            Path frame = new Path();
            frame.addRoundRect(new RectF(x, y, x + w, y + h), round, round, Path.Direction.CW);
            paint.setColor(Color.BLACK);
            canvas.save();
            canvas.clipPath(frame);
            canvas.drawBitmap(image, null, new RectF(left, up, left + wide, up + high), paint);
            canvas.restore();
        }
        void matrix(String text, float x, float middle, float step, int color) {
            String high = text.toUpperCase(Locale.ROOT);
            for (int at = 0; at < high.length(); at += 1) {
                int from = LETTERS.indexOf(high.charAt(at)) * 10;
                if (from < 0) continue;
                for (int column = 0; column < 5; column += 1) {
                    int bits = Integer.parseInt(DOTS.substring(from + column * 2, from + column * 2 + 2), 16);
                    for (int row = 0; row < 7; row += 1) if ((bits >> row & 1) == 1) dot(x + (at * 6 + column + .5f) * step, middle + (row - 3) * step, step * .5f, color);
                }
            }
        }
        List<String> lines(String text, float size, float room) {
            List<String> made = new ArrayList<>();
            made.add("");
            for (String word : text.trim().split("\\s+")) {
                int last = made.size() - 1;
                String longer = made.get(last).isEmpty() ? word : made.get(last) + " " + word;
                if (width(longer, size, true) <= room || made.get(last).isEmpty()) made.set(last, longer); else made.add(word);
            }
            return made;
        }
        private boolean over(List<String> made, float size, float w, float h) { return made.size() * size * big * 1.16f > h || made.stream().anyMatch(line -> width(line, size, true) > w); }
        /** Words as large as they can be in their box. */
        void passage(String text, float x, float y, float w, float h, int color, float largest) {
            float size = Math.max(14, Math.min(largest, h / 1.25f));
            List<String> made = lines(text, size, w);
            while (size > 14 && over(made, size, w, h)) { size -= 1; made = lines(text, size, w); }
            float line = size * big * 1.16f;
            int most = Math.min(made.size(), Math.max(1, (int) (h / line)));
            float from = y + h / 2 - (most - 1) * line / 2;
            for (int at = 0; at < most; at += 1) {
                boolean cut = at == most - 1 && made.size() > most;
                String said = cut ? made.get(at) + " " + made.get(most) : made.get(at), fitted = fit(said, size, w, true);
                if (cut && !fitted.endsWith("…")) fitted = fit(fitted + "…", size, w, true);
                words(fitted, x, from + at * line, size, color, true);
            }
        }
    }
    private static boolean dotted(String text) { return text.toUpperCase(Locale.ROOT).chars().allMatch(letter -> LETTERS.indexOf(letter) >= 0); }
    private static float matrixWidth(String text, float step) { return text.length() * step * 6 - step; }

    Bitmap draw(int width, int height, Store store) {
        return draw(width, height, store.snapshot(), store.signedIn(), store.photo("mine"), store.photo("theirs"));
    }
    private Pen start(int width, int height, Bitmap[] made) {
        // Home screens refuse pictures much larger than the screen.
        float scale = Math.min(unit, 1200f / Math.max(width, height));
        made[0] = Bitmap.createBitmap(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(made[0]);
        canvas.scale(scale, scale);
        return new Pen(canvas);
    }
    Bitmap draw(int width, int height, JSONObject snapshot, boolean signedIn, Bitmap mine, Bitmap theirs) {
        Bitmap[] made = new Bitmap[1];
        new Sheet(start(width, height, made), width, height, snapshot, signedIn, mine, theirs).draw();
        return made[0];
    }

    private final class Sheet {
        final Pen pen;
        final int width, height;
        final JSONObject snapshot;
        final boolean signedIn, dots;
        final Bitmap mine, theirs;
        final Tones tone;
        Sheet(Pen pen, int width, int height, JSONObject snapshot, boolean signedIn, Bitmap mine, Bitmap theirs) {
            this.pen = pen; this.width = width; this.height = height; this.snapshot = snapshot; this.signedIn = signedIn; this.mine = mine; this.theirs = theirs;
            dots = dots(snapshot);
            tone = new Tones(snapshot);
        }
        float corner(float w, float h) { return dots ? Math.min(20, h / 3) : Math.min(30, Math.min(h / 3, w / 3)); }
        /** Awake once that person has posted. */
        void face(float x, float y, float w, float h, String who) { face(x, y, w, h, who, tone.asleep(who)); }
        /** "on" is what the closed eyes are drawn on, if that is not their own tile. */
        void face(float x, float y, float w, float h, String who, int on) {
            boolean lit = in(snapshot, who);
            if (!dots) {
                float r = Math.min(w * .17f, h * .2f), cx = x + w / 2, cy = y + h * .46f;
                for (int side = -1; side <= 1; side += 2) {
                    if (lit) {
                        pen.dot(cx + side * r * .98f, cy, r, 0xFFFFFAF4);
                        pen.dot(cx + side * r * .98f + r * (who.equals("mine") ? -.24f : .24f), cy + r * .2f, r * .46f, 0xFF2A1140);
                    } else pen.box(cx + side * r * 1.05f - r * .78f, cy, r * 1.56f, r * .34f, r * .17f, inkOn(on));
                }
                return;
            }
            float step = Math.min(h * .68f / 10, w * .62f / 9), left = x + w / 2 - step * 4.5f, up = y + h / 2 - step * 5;
            stamp(pen, lit ? FACE : NAP, left, up, step, lit ? tone.own(who) : tone.dim(tone.own(who)));
        }
        void slot(float x, float y, float w, float h, String who) {
            float round = corner(w, h);
            Bitmap photo = who.equals("mine") ? mine : theirs;
            pen.box(x, y, w, h, round, dots ? tone.tile : tone.thin(in(snapshot, who) ? tone.awake(who) : tone.asleep(who)));
            if (photo != null) pen.picture(photo, x, y, w, h, round, false);
            else face(x, y, w, h, who);
        }
        void record(float x, float y, float r) {
            if (dots) {
                pen.dot(x, y, r, tone.tile);
                float[] parts = {.88f, .69f, .5f, .31f, .1f};
                int[] colors = {tone.dim(tone.on), tone.dim(tone.on), tone.theirs, tone.mine, tone.on};
                for (int ring = 0; ring < parts.length; ring += 1) {
                    int many = Math.max(3, Math.round(parts[ring] * 27));
                    for (int at = 0; at < many; at += 1) pen.dot(x + (float) Math.cos(at * Math.PI * 2 / many) * r * parts[ring], y + (float) Math.sin(at * Math.PI * 2 / many) * r * parts[ring], r * .066f, colors[ring]);
                }
                return;
            }
            float[] parts = {1, .975f, .84f, .82f, .68f, .66f, .44f, .24f, .06f};
            int[] colors = {0xFF4A3D59, 0xFF17101F, 0xFF3A2F47, 0xFF17101F, 0xFF3A2F47, 0xFF17101F, tone.theirsAwake, tone.mineAwake, 0xFFFFFAF4};
            for (int ring = 0; ring < parts.length; ring += 1) pen.dot(x, y, r * parts[ring], colors[ring]);
        }
        /** Two small lights say who has sent today's photo when the big picture doesn't. */
        void lights(float x, float middle) {
            String[] who = {"theirs", "mine"};
            for (int at = 0; at < 2; at += 1) {
                pen.dot(x + at * 15, middle, 6, tone.tile);
                pen.dot(x + at * 15, middle, in(snapshot, who[at]) ? 4.2f : 2.2f, tone.own(who[at]));
            }
        }
        /** Without a ground, a line of words sits on a small one of its own. */
        void back(float x, float middle, float w, float size) { if (tone.free) pen.box(x, middle - size * big * .82f, w + inset() * 2, size * big * 1.64f, size * big * .82f, tone.pill); }
        float inset() { return tone.free ? 10 : 0; }
        void draw() {
            float inset = inset();
            List<String> kinds = signedIn ? shows(snapshot) : List.of("pair");
            // Two things need the room, so they leave out the bottom line, and a small widget its name as well.
            boolean two = kinds.size() > 1, pair = kinds.contains("pair"), close = height < 190, named = named(width, height, snapshot);
            String layout = two ? "" : kinds.get(0), title = look(snapshot, "title", "us, here");
            boolean number = layout.equals("count") || layout.equals("since");
            boolean narrowSong = layout.equals("song") && width < 220;
            // Small widgets give a note or a promise the whole tile.
            boolean bare = two || signedIn && (look(snapshot, "foot", "date").equals("none") || width < 220 && (layout.equals("note") || layout.equals("promise"))) && !number && !narrowSong;
            float edge = close ? 14 : 16, right = width - edge, top = edge, foot = close ? 38 : 48, floor = height - foot / 2, bottom = height - (bare ? edge : foot);
            pen.box(0, 0, width, height, 0, tone.sheet);
            if (named) {
                float line = top + (close ? 8 : 11), step = width < 220 ? 1.9f : 2.4f, room = right - edge - (pair ? 0 : 34) - inset * 2, used;
                if (dots && dotted(title) && matrixWidth(title, step) <= room) {
                    used = matrixWidth(title, step);
                    back(edge, line, used, 19);
                    pen.matrix(title, edge + inset, line, step, tone.ink);
                } else {
                    String text = pen.fit(title, 19, room, true);
                    used = pen.width(text, 19, true);
                    back(edge, line, used, 19);
                    pen.words(text, edge + inset, line, 19, tone.ink, true);
                }
                String day = DateTimeFormatter.ofPattern("EEE, MMM d", Locale.US).format(Store.today());
                float wide = pen.width(day, 14, false), from = right - inset - wide;
                if (!pair) lights(right - 21, line);
                else if (from - inset > edge + used + inset * 2 + 10) { back(from - inset, line, wide, 14); pen.words(day, from, line, 14, tone.ink, false); }
                top += close ? 27 : 34;
            }
            // Without a name on top, the lights sit at the end of the bottom line.
            boolean low = !pair && !named && !bare;
            float end = low ? right - 38 : right, room = bottom - top, across = right - edge;
            if (low) lights(right - 21, floor);

            if (two) {
                boolean beside = beside(width, height, snapshot);
                float w = beside ? (across - 8) / 2 : across, h = beside ? room : (room - 8) / 2;
                panel(kinds.get(0), edge, top, w, h);
                panel(kinds.get(1), right - w, bottom - h, w, h);
            } else if (!number && !layout.equals("song")) panel(layout, edge, top, across, room);
            else if (layout.equals("song")) {
                float r = room / 2;
                if (narrowSong) record(edge + across / 2, top + r, Math.min(r, across / 2));
                else {
                    float disc = Math.min(r, across * .24f), from = edge + disc * 2 + 16, pad = inset * .6f;
                    String said = from(snapshot);
                    record(edge + disc, top + r, disc);
                    if (tone.free) pen.box(from - inset, top, right - from + inset, room, corner(right - from, room), tone.pill);
                    pen.passage(song(snapshot), from, top + pad, right - from - inset, room - pad * 2 - (said.isEmpty() ? 0 : 24), tone.ink, 26);
                    pen.words(pen.fit(said, 15, right - from - inset, false), from, bottom - pad - 12, 15, tone.soft, false);
                }
            } else {
                String[] said = layout.equals("since") ? since(snapshot) : count(snapshot);
                float free = across - inset * 2, size = Math.min(room / .84f, free / (pen.width(said[0], 100, true) / big / 100)) / big, step = Math.min(room / 8, free / (said[0].length() * 6 - 1)), used = (dots ? matrixWidth(said[0], step) : pen.width(said[0], size, true)) + inset * 2;
                if (tone.free) pen.box(edge, top, used, room, corner(used, room), tone.pill);
                if (dots) pen.matrix(said[0], edge + inset, top + room / 2, step, tone.ink); else pen.words(said[0], edge + inset, top + room / 2, size, tone.ink, true);
                // With room beside the number, the two of you wait there together.
                float from = edge + used + 18 - inset, each = Math.min(room, (right - from - 8) / 2);
                if (each >= 44) {
                    slot(right - each * 2 - 8, top + (room - each) / 2, each, each, "mine");
                    slot(right - each, top + (room - each) / 2, each, each, "theirs");
                }
                String line = pen.fit(said[1], 17, end - edge - inset * 2, true);
                back(edge, floor, pen.width(line, 17, true), 17);
                pen.words(line, edge + inset, floor, 17, tone.ink, true);
                return;
            }
            if (bare) return;
            String[] said = narrowSong ? new String[] {"", song(snapshot)} : foot(snapshot, signedIn);
            boolean lead = !said[0].isEmpty();
            float ahead = !lead ? 0 : dots ? matrixWidth(said[0], 1.9f) : pen.width(said[0], 15, true), after = edge + inset + (lead ? ahead + (dots ? 10 : 7) : 0);
            // On a narrow widget the countdown stands alone rather than beside two letters of the title.
            String line = end - inset - after >= 60 ? pen.fit(said[1], 15, end - inset - after, false) : "";
            if (lead && !line.isEmpty() && !line.equals(said[1]) && said[1].endsWith(" together")) line = said[1].split(" ")[0];
            float all = line.isEmpty() ? ahead : after - edge - inset + pen.width(line, 15, false);
            if (all > 0) back(edge, floor, all, 15);
            if (lead && dots) pen.matrix(said[0], edge + inset, floor, 1.9f, tone.ink); else if (lead) pen.words(said[0], edge + inset, floor, 15, tone.ink, true);
            if (!line.isEmpty()) pen.words(line, after, floor, 15, lead || look(snapshot, "foot", "date").equals("promise") ? tone.ink : tone.soft, false);
        }
        /** One thing in one box. Two of these make a widget of two things. */
        void panel(String kind, float x, float y, float w, float h) {
            switch (kind) {
                case "them": slot(x, y, w, h, "theirs"); return;
                case "days": month(x, y, w, h); return;
                case "pair": {
                    boolean beside = w >= h * .9f;
                    float pw = beside ? (w - 8) / 2 : w, ph = beside ? h : (h - 8) / 2;
                    slot(x, y, pw, ph, "mine");
                    slot(x + w - pw, y + h - ph, pw, ph, "theirs");
                    return;
                }
                case "drawn": {
                    int card = toward(tone.theirsAwake, Color.WHITE, .62f);
                    pen.box(x, y, w, h, corner(w, h), dots ? tone.tile : tone.thin(card));
                    Bitmap drawing = drawing(snapshot);
                    if (drawing != null) { pen.picture(drawing, x, y + 6, w, h - 6, 0, true); return; }
                    face(x, y, w / 2, h, "theirs", card);
                    face(x + w / 2, y, w / 2, h, "mine", card);
                    return;
                }
                case "note": case "promise": {
                    // Words stand on a sheet in someone's color: a note on theirs, because it is from them, and a promise on yours.
                    boolean note = kind.equals("note");
                    float pad = Math.min(16, h / 6);
                    int own = note ? tone.theirsAwake : tone.mineAwake;
                    pen.box(x, y, w, h, corner(w, h), dots ? tone.tile : tone.under(own));
                    pen.passage(note ? note(snapshot) : promise(snapshot), x + pad, y + pad * .7f, w - pad * 2, h - pad * 1.4f, dots ? tone.on : inkOn(own), 32);
                    return;
                }
                default: break;
            }
            // A number or a song is about both of you, so it stands on a plain tile.
            float pad = Math.min(12, h / 7);
            pen.box(x, y, w, h, corner(w, h), tone.tile);
            if (kind.equals("song")) {
                boolean low = w > h * 1.7f;
                float r = low ? h / 2 - pad * .8f : Math.min(w / 2 - pad, (h - pad * 1.7f - 20 * big) / 2), from = x + pad + r * 2 + 8;
                record(low ? x + pad * .8f + r : x + w / 2, low ? y + h / 2 : y + pad * .8f + r, r);
                if (low) { pen.passage(song(snapshot), from, y + pad * .6f, x + w - pad - from, h - pad * 1.2f, tone.on, 22); return; }
                String line = pen.fit(song(snapshot), 14, w - pad * 2, true);
                pen.words(line, x + (w - pen.width(line, 14, true)) / 2, y + h - pad * .7f - 10 * big, 14, tone.on, true);
                return;
            }
            String[] said = kind.equals("since") ? since(snapshot) : count(snapshot);
            float free = w - pad * 2, high = h - pad * 1.6f - 18 * big, size = Math.min(high / .8f, free / (pen.width(said[0], 100, true) / big / 100)) / big, step = Math.min(high / 8, free / (said[0].length() * 6 - 1));
            if (dots) pen.matrix(said[0], x + pad, y + pad * .8f + high / 2, step, tone.on); else pen.words(said[0], x + pad, y + pad * .8f + high / 2, size, tone.on, true);
            pen.words(pen.fit(said[1], 14, free, true), x + pad, y + h - pad * .8f - 8 * big, 14, tone.on, true);
        }
        /** The month so far. Theirs sits high on the left, yours low on the right, and a ring means the day was kept. */
        void month(float edge, float top, float across, float room) {
            // A phone that hasn't refreshed since last month must not show that month's days under this one.
            String month = snapshot.optString("day").startsWith(Store.today().toString().substring(0, 7)) ? text(snapshot, "month", "") : "";
            int all = Store.today().lengthOfMonth(), columns = 7;
            float pad = 10;
            pen.box(edge, top, across, room, corner(across, room), tone.tile);
            for (int many : new int[] {8, 11, 16}) if (cell(many, all, across - pad * 2, room - pad * 2) > cell(columns, all, across - pad * 2, room - pad * 2)) columns = many;
            float w = (across - pad * 2) / columns, h = (room - pad * 2) / rows(all, columns), r = Math.min(w, h) * .4f;
            for (int at = 0; at < all; at += 1) {
                float x = edge + pad + (at % columns + .5f) * w, y = top + pad + (at / columns + .5f) * h;
                char had = at < month.length() ? month.charAt(at) : ' ';
                if (had == ' ' || had == 'n') { pen.dot(x, y, r * (had == 'n' ? .34f : .2f), toward(tone.on, tone.slot, had == 'n' ? .45f : .68f)); continue; }
                if (had == 'k') { pen.dot(x, y, r * 1.18f, tone.on); pen.dot(x, y, r * .98f, tone.slot); }
                if (had != 'm') pen.dot(x - r * .27f, y - r * .27f, r * .6f, tone.theirs);
                if (had != 't') pen.dot(x + r * .27f, y + r * .27f, r * .6f, tone.mine);
            }
        }
    }
    private static int rows(int all, int columns) { return (all + columns - 1) / columns; }
    private static float cell(int columns, int all, float w, float h) { return Math.min(w / columns, h / rows(all, columns)); }
    private static void stamp(Pen pen, String[] picture, float left, float up, float step, int color) {
        for (int y = 0; y < picture.length; y += 1)
            for (int x = 0; x < 9; x += 1)
                if (picture[y].charAt(x) == '#') pen.dot(left + (x + .5f) * step, up + (y + .5f) * step, step * .43f, color);
    }
    private static Bitmap drawing(JSONObject snapshot) {
        if (snapshot.isNull("drawn")) return null;
        try {
            byte[] held = Base64.decode(snapshot.optString("drawn"), Base64.DEFAULT);
            return BitmapFactory.decodeByteArray(held, 0, held.length);
        } catch (IllegalArgumentException odd) {
            return null;
        }
    }

    /** One button, one job. With room it says its name, otherwise the picture is enough. */
    Bitmap button(int width, int height, JSONObject snapshot, int kind, boolean rounded) {
        Bitmap[] made = new Bitmap[1];
        Pen pen = start(width, height, made);
        boolean dots = dots(snapshot);
        int my = color(snapshot.optString("my_color"), 0xFFF78B64), their = color(snapshot.optString("their_color"), 0xFF8636CE);
        // On glass the button borrows the widget's own ground, and its color moves into the picture. In the row the glass is the row itself.
        Tones glass = seeThrough(snapshot) && !rounded ? new Tones(snapshot) : null;
        int own = my, ink = glass != null ? glass.ink : dots ? INK : inkOn(own);
        int ground = glass != null ? toward(own, Color.luminance(ink) > .5 ? 0xFF14081F : Color.WHITE, .5f) : dots ? GROUND : own;
        float least = Math.min(width, height), s = least * (least >= 110 ? .44f : .54f);
        boolean named = least >= 110;
        float x = named ? least * .12f + s / 2 : width / 2f, y = named ? least * .13f + s / 2 : height / 2f;
        pen.box(0, 0, width, height, rounded ? least * .34f : 0, glass != null ? glass.free ? glass.pill : glass.sheet : rounded && dots ? SLOT : ground);
        if (named) pen.words(NAMES[kind], least * .12f, height - least * .17f, least * .15f / big, ink, true);
        if (dots) { stamp(pen, ICONS[kind], x - s / 2, y - s / 2, s / 9, ink); return made[0]; }
        switch (KINDS[kind]) {
            case "photo":
                pen.box(x - .5f * s, y - .3f * s, s, .72f * s, .2f * s, ink);
                pen.box(x - .19f * s, y - .42f * s, .38f * s, .24f * s, .1f * s, ink);
                pen.dot(x, y + .06f * s, .22f * s, ground);
                pen.dot(x, y + .06f * s, .12f * s, ink);
                break;
            case "note":
                pen.box(x - .43f * s, y - .43f * s, .86f * s, .86f * s, .22f * s, ink);
                for (int line = 0; line < 3; line += 1) pen.box(x - .25f * s, y + (-.21f + line * .18f) * s, (line == 2 ? .28f : .5f) * s, .08f * s, .04f * s, ground);
                break;
            case "date":
                pen.box(x - .43f * s, y - .38f * s, .86f * s, .84f * s, .22f * s, ink);
                for (int side = -1; side <= 1; side += 2) pen.box(x + (side * .2f - .06f) * s, y - .5f * s, .12f * s, .2f * s, .06f * s, ink);
                pen.box(x - .43f * s, y - .17f * s, .86f * s, .06f * s, 0, ground);
                heart(pen, x, y + .15f * s, .36f * s, ground);
                break;
            case "ask": heart(pen, x, y, 1.05f * s, ink); break;
            default:
                float[] parts = {.5f, .42f, .405f, .33f, .315f, .2f, .11f, .03f};
                int[] colors = {0xFF17101F, 0xFF3A2F47, 0xFF17101F, 0xFF3A2F47, 0xFF17101F, their, my, 0xFFFFFAF4};
                for (int ring = 0; ring < parts.length; ring += 1) pen.dot(x, y, parts[ring] * s, colors[ring]);
        }
        return made[0];
    }
    private static void heart(Pen pen, float x, float y, float by, int color) {
        for (int side = -1; side <= 1; side += 2)
            for (int at = 0; at <= 24; at += 1) pen.dot(x + side * .22f * (1 - at / 24f) * by, y + (-.14f + at / 24f * .5f) * by, (.26f - at / 24f * .21f) * by, color);
    }
}
