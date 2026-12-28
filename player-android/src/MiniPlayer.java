package local.vitra.player;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.*;
import android.graphics.*;
import android.media.session.MediaController;
import android.os.Bundle;
import android.text.SpannableString;
import android.text.style.TypefaceSpan;
import android.util.Base64;
import android.view.View;
import android.widget.RemoteViews;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;
import org.json.JSONArray;

public final class MiniPlayer extends AppWidgetProvider {
    private static final String COMMAND = "local.vitra.player.CONTROL";
    private static final ExecutorService queue = Executors.newSingleThreadExecutor();

    static int[] ids(Context c) {
        return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c,MiniPlayer.class));
    }

    static void style(Context c, JSONObject changes) {
        c.getSharedPreferences("widget",0).edit().putBoolean("panel",changes.optBoolean("panel",true))
                .putInt("transparency",changes.optInt("transparency",40))
                .putInt("blur",changes.optInt("blur",22)).putInt("glass",changes.optInt("glass",78))
                .putString("font",changes.optString("font","Rubik")).apply();
        refresh(c);
    }

    private static File thumbnail(Context c, JSONArray track) {
        UUID name = UUID.nameUUIDFromBytes(track.toString().getBytes(StandardCharsets.UTF_8));
        return new File(c.getFilesDir(),name+".jpg");
    }

    static void cover(Context c, JSONObject args) throws Exception {
        File path = thumbnail(c,args.getJSONArray("track"));
        String encoded = args.getString("thumbnail");
        if (encoded.isEmpty()) path.delete();
        else {
            byte[] data = Base64.decode(encoded,Base64.DEFAULT);
            BitmapFactory.Options size = new BitmapFactory.Options();
            size.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(data,0,data.length,size);
            if (size.outHeight != 192 || size.outWidth != 192) throw new IllegalArgumentException();
            try (FileOutputStream stream = new FileOutputStream(path)) { stream.write(data); }
        }
        refresh(c);
    }

    @Override public void onReceive(Context c, Intent intent) {
        if (!COMMAND.equals(intent.getAction())) { super.onReceive(c,intent); return; }
        PendingResult result = goAsync();
        queue.execute(() -> {
            try {
                MediaController controller = Sessions.current(c);
                if (controller == null) return;
                Sessions.Track track = new Sessions.Track(c,controller);
                if (!track.source.equals(intent.getStringExtra("source"))) return;
                String key = intent.getStringExtra("key");
                if ("seek".equals(key) && !track.title.equals(intent.getStringExtra("title"))) return;
                track.run(key,Math.round(track.duration * intent.getDoubleExtra("fraction",0)));
            } catch (RuntimeException ignored) {
                // The session or its permissions can disappear between a tap and delivery.
            } finally { result.finish(); refresh(c); }
        });
    }

    @Override public void onUpdate(Context c, AppWidgetManager manager, int[] ids) {
        refresh(c);
        PlayerListener.widgetChanged();
    }
    @Override public void onDisabled(Context c) { PlayerListener.widgetChanged(); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager manager, int id, Bundle options) {
        refresh(c);
    }

    private static PendingIntent command(Context c, Sessions.Track t, String key, int index) {
        Intent intent = new Intent(c,MiniPlayer.class).setAction(COMMAND).putExtra("source",t.source)
                .putExtra("title",t.title).putExtra("key",key).putExtra("fraction",index/10d);
        return PendingIntent.getBroadcast(c,index,intent,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void refresh(Context context) {
        Context c = context.getApplicationContext();
        queue.execute(() -> {
            int[] targets = ids(c);
            if (targets.length == 0) return;
            Sessions.Track track = null;
            try {
                MediaController controller = Sessions.current(c);
                if (controller != null) track = new Sessions.Track(c,controller);
            } catch (RuntimeException ignored) { }
            RemoteViews view = render(c,track);
            AppWidgetManager.getInstance(c).updateAppWidget(targets,view);
        });
    }

    static void progress(Context c, Sessions.Track track) {
        RemoteViews view = new RemoteViews(c.getPackageName(),R.layout.mini);
        view.setProgressBar(R.id.progress,1000,progress(track),false);
        AppWidgetManager.getInstance(c).partiallyUpdateAppWidget(ids(c),view);
    }

    private static int progress(Sessions.Track track) {
        return track.duration > 0 ? (int)Math.round(track.position()*1000d/track.duration) : 0;
    }

    static RemoteViews render(Context c, Sessions.Track t) {
        SharedPreferences prefs = c.getSharedPreferences("widget",0);
        RemoteViews view = new RemoteViews(c.getPackageName(),R.layout.mini);
        PendingIntent open = PendingIntent.getActivity(c,0,new Intent(c,PlayerActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_IMMUTABLE);
        view.setOnClickPendingIntent(R.id.open,open);
        view.setOnClickPendingIntent(R.id.cover,open);
        String title = t == null ? (Sessions.granted(c) ? "Включите музыку" : "Подключите музыку") : t.title;
        String artist = t == null ? "Открыть плеер  ↗" : t.artist.isEmpty() ? t.source.substring(t.source.indexOf('|')+1) : t.artist;
        String font = prefs.getString("font","Rubik");
        String family = font.equals("Georgia") ? "serif" : font.equals("Consolas") ? "monospace" :
                font.startsWith("Manrope") ? "sans-serif" : "sans-serif-medium";
        view.setTextViewText(R.id.title,styled(title,family));
        view.setTextViewText(R.id.artist,styled(artist,family));
        Bitmap art = null;
        if (t != null) {
            File custom = thumbnail(c,new JSONArray().put(t.artist).put(t.title).put(t.album));
            if (custom.exists()) art = BitmapFactory.decodeFile(custom.getPath());
            if (art == null) art = t.cover();
            if (art != null && art.getConfig() == Bitmap.Config.HARDWARE)
                art = art.copy(Bitmap.Config.ARGB_8888,false);
        }
        if (art != null) view.setImageViewBitmap(R.id.cover,rounded(art));
        else view.setImageViewResource(R.id.cover,R.drawable.vitra);
        boolean panel = prefs.getBoolean("panel",true);
        view.setViewVisibility(R.id.panel,panel ? View.VISIBLE : View.GONE);
        if (panel) view.setImageViewBitmap(R.id.panel,panel(art,prefs));
        view.setViewVisibility(R.id.keys,t != null ? View.VISIBLE : View.GONE);
        view.setViewVisibility(R.id.timeline,t != null && t.duration > 0 ? View.VISIBLE : View.GONE);
        view.removeAllViews(R.id.seek);
        if (t == null) return view;
        view.setImageViewResource(R.id.toggle,t.playing ? R.drawable.pause : R.drawable.play);
        view.setContentDescription(R.id.toggle,t.playing ? "Пауза" : "Воспроизвести");
        int[] keys = {R.id.previous,R.id.toggle,R.id.next};
        String[] actions = {"previous","toggle","next"};
        for (int i=0; i<keys.length; i++) {
            boolean available = t.can(actions[i]);
            view.setBoolean(keys[i],"setEnabled",available);
            view.setInt(keys[i],"setImageAlpha",available ? 255 : 96);
            view.setOnClickPendingIntent(keys[i],available ? command(c,t,actions[i],20+i) : null);
        }
        view.setProgressBar(R.id.progress,1000,progress(t),false);
        // RemoteViews has no draggable SeekBar. Eleven tap zones include both ends.
        if (t.can("seek")) for (int i=0; i<=10; i++) {
            RemoteViews segment = new RemoteViews(c.getPackageName(),R.layout.segment);
            segment.setContentDescription(R.id.segment,"Перейти на " + i*10 + "%");
            segment.setOnClickPendingIntent(R.id.segment,command(c,t,"seek",i));
            view.addView(R.id.seek,segment);
        }
        return view;
    }

    private static CharSequence styled(String text, String family) {
        SpannableString value = new SpannableString(text);
        value.setSpan(new TypefaceSpan(family),0,text.length(),0);
        return value;
    }

    private static Bitmap rounded(Bitmap art) {
        Bitmap thumbnail = Bitmap.createBitmap(180,180,Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(thumbnail);
        Paint brush = new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
        canvas.drawRoundRect(0,0,180,180,27,27,brush);
        brush.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_IN));
        int side = Math.min(art.getWidth(),art.getHeight());
        int x = (art.getWidth()-side)/2, y = (art.getHeight()-side)/2;
        canvas.drawBitmap(art,new Rect(x,y,x+side,y+side),new Rect(0,0,180,180),brush);
        return thumbnail;
    }

    // Sample the cover instead of reading the user's private system wallpaper.
    private static Bitmap panel(Bitmap art, SharedPreferences prefs) {
        Bitmap result = Bitmap.createBitmap(500,200,Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(result);
        Paint brush = new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
        int alpha = Math.round(2.55f * (100-Math.max(0,Math.min(100,prefs.getInt("transparency",40)))));
        int shine = Math.max(0,Math.min(100,prefs.getInt("glass",78)));
        brush.setColor(Color.argb(alpha,23,19,33));
        canvas.drawRoundRect(1,1,499,199,40,40,brush);
        if (art != null) {
            int n = 2+240/(1+Math.max(0,prefs.getInt("blur",22)));
            Bitmap tiny = Bitmap.createScaledBitmap(art,n,n,true);
            brush.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_ATOP));
            brush.setAlpha(96);
            canvas.drawBitmap(tiny,null,new Rect(0,-150,500,350),brush);
            brush.setXfermode(null);
        }
        brush.setColor(Color.WHITE);
        brush.setShader(new LinearGradient(0,0,450,200,Color.argb(shine/2,255,255,255),
                Color.argb(shine/3,0,0,0),Shader.TileMode.CLAMP));
        canvas.drawRoundRect(1,1,499,199,40,40,brush);
        brush.setShader(null);
        brush.setStyle(Paint.Style.STROKE);
        brush.setStrokeWidth(2);
        brush.setAlpha(shine);
        canvas.drawRoundRect(1,1,499,199,40,40,brush);
        return result;
    }
}
