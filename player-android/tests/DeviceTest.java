package local.vitra.player;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.media.MediaDescription;
import android.media.MediaMetadata;
import android.media.session.*;
import android.os.*;
import android.view.*;
import android.webkit.WebView;
import android.widget.*;
import java.io.FileOutputStream;
import java.util.Arrays;
import java.util.concurrent.*;
import org.json.JSONObject;

/** Emulator test only. Uses a silent local MediaSession and the real launcher RemoteViews. */
public final class DeviceTest extends Instrumentation {
    private final Bundle report = new Bundle();
    private WebView web;
    private MediaSession session;
    private final BlockingQueue<String> commands = new LinkedBlockingQueue<>();

    @Override public void onCreate(Bundle args) { start(); }

    private void check(boolean ok,String name) {
        if (!ok) throw new AssertionError(name);
        report.putString(name,"OK");
    }

    private String evaluate(String code) throws Exception {
        CompletableFuture<String> result = new CompletableFuture<>();
        runOnMainSync(() -> web.evaluateJavascript(code,result::complete));
        return result.get(22,TimeUnit.SECONDS);
    }

    private void waitFor(String js) throws Exception {
        for (int i=0;i<80;i++) {
            if ("true".equals(evaluate("Boolean("+js+")"))) return;
            Thread.sleep(150);
        }
        throw new AssertionError(js + " " + evaluate("document.body.innerText.slice(0,320)"));
    }

    private void fixture(Context c) {
        session = new MediaSession(c,"VITRA test");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPause() { commands.add("pause"); }
            @Override public void onSkipToNext() { commands.add("next"); }
            @Override public void onSkipToQueueItem(long id) { commands.add("queue:"+id); }
            @Override public void onSeekTo(long at) { commands.add("seek:"+at); }
            @Override public void onCustomAction(String action,Bundle args) { commands.add(action); }
        },new Handler(Looper.getMainLooper()));
        Bitmap art = Bitmap.createBitmap(240,240,Bitmap.Config.ARGB_8888);
        art.eraseColor(0xff565992);
        session.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE,"Синий свет")
                .putString(MediaMetadata.METADATA_KEY_ARTIST,"VITRA")
                .putLong(MediaMetadata.METADATA_KEY_DURATION,120000)
                .putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART,art).build());
        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_SEEK_TO | PlaybackState.ACTION_SKIP_TO_NEXT
                        | PlaybackState.ACTION_SKIP_TO_QUEUE_ITEM)
                .addCustomAction("shuffle","Перемешать",R.drawable.play)
                .setState(PlaybackState.STATE_PLAYING,24000,1f).build());
        session.setActive(true);
    }

    private void playlist(Context c) throws Exception {
        MediaDescription song = new MediaDescription.Builder().setTitle("Синий свет").setSubtitle("VITRA").build();
        MediaDescription next = new MediaDescription.Builder().setTitle("Вечер")
                .setIconBitmap(Bitmap.createBitmap(96,96,Bitmap.Config.ARGB_8888)).build();
        session.setQueue(Arrays.asList(new MediaSession.QueueItem(song,10),new MediaSession.QueueItem(next,11)));
        JSONObject queue = (JSONObject)new Sessions.Track(c,session.getController()).queue();
        check(queue.getJSONArray("previous").length()==0 &&
                queue.getJSONArray("next").getJSONObject(0).getString("title").equals("Вечер"),"queue by title");
        JSONObject entry = queue.getJSONArray("next").getJSONObject(0);
        check(entry.getBoolean("selectable") && entry.getBoolean("hasIcon"),"queue controls and icon");
        Sessions.Track track = new Sessions.Track(c,session.getController());
        track.select(entry);
        check("queue:11".equals(commands.poll(3,TimeUnit.SECONDS)),"direct queue selection");
        try {
            track.select(entry.put("title","Changed"));
            throw new AssertionError("accepted stale item");
        } catch (IllegalStateException expected) { check(true,"stale queue rejected"); }
        session.setQueue(Arrays.asList(new MediaSession.QueueItem(song,10),new MediaSession.QueueItem(next,11),
                new MediaSession.QueueItem(song,12)));
        check(new Sessions.Track(c,session.getController()).queue()==JSONObject.NULL,"ambiguous queue");
        PlaybackState state = session.getController().getPlaybackState();
        session.setPlaybackState(new PlaybackState.Builder(state).setActiveQueueItemId(12).build());
        queue = (JSONObject)new Sessions.Track(c,session.getController()).queue();
        check(queue.getJSONArray("previous").length()==2 && queue.getJSONArray("next").length()==0,"queue by active ID");
        java.util.List<MediaSession.QueueItem> many = new java.util.ArrayList<>();
        for (int i=0; i<24; i++) many.add(new MediaSession.QueueItem(i==12 ? song : next,i));
        session.setQueue(many);
        queue = (JSONObject)new Sessions.Track(c,session.getController()).queue();
        check(queue.getJSONArray("previous").length()==8 && queue.getJSONArray("next").length()==8 &&
                queue.getJSONArray("previous").getJSONObject(0).getString("queueId").equals("4") &&
                queue.getJSONArray("next").getJSONObject(7).getString("queueId").equals("20"),"eight per side");
    }

    private void widget(Context c, Sessions.Track t) throws Exception {
        RemoteViews views = MiniPlayer.render(c,t);
        Parcel parcel = Parcel.obtain();
        views.writeToParcel(parcel,0);
        parcel.setDataPosition(0);
        View root = RemoteViews.CREATOR.createFromParcel(parcel).apply(c,new FrameLayout(c));
        parcel.recycle();
        int w = Math.round(350*c.getResources().getDisplayMetrics().density);
        int h = Math.round(132*c.getResources().getDisplayMetrics().density);
        root.measure(View.MeasureSpec.makeMeasureSpec(w,View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(h,View.MeasureSpec.EXACTLY));
        root.layout(0,0,w,h);
        if (t == null) {
            check(root.findViewById(R.id.keys).getVisibility()==View.GONE,"idle widget");
            return;
        }
        check(((TextView)root.findViewById(R.id.title)).getText().toString().equals(t.title),"title");
        check(((LinearLayout)root.findViewById(R.id.seek)).getChildCount()==11,"timeline");
        check(root.findViewById(R.id.next).isEnabled() && !root.findViewById(R.id.previous).isEnabled(),"buttons");
        Bitmap bitmap = Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
        root.draw(new Canvas(bitmap));
        try (FileOutputStream stream=c.openFileOutput("widget.png",Context.MODE_PRIVATE)) {
            bitmap.compress(Bitmap.CompressFormat.PNG,100,stream);
        }
        if (Sessions.granted(c)) {
            root.findViewById(R.id.next).performClick();
            ((LinearLayout)root.findViewById(R.id.seek)).getChildAt(5).performClick();
        }
    }

    @Override public void onStart() {
        Context c = getTargetContext();
        try {
            fixture(c);
            Sessions.Track track = new Sessions.Track(c,session.getController());
            check(track.position()>=24000 && track.position()<34000 && track.duration==120000,"timing");
            check(track.cover()!=null && track.can("shuffle") && !track.can("repeat"),"session");
            playlist(c);
            track.run("toggle",0);
            track.run("seek",85000);
            track.run("next",0);
            track.run("shuffle",0);
            for (String expected : new String[]{"pause","seek:85000","next","shuffle"})
                check(expected.equals(commands.poll(3,TimeUnit.SECONDS)),expected);
            CompletableFuture<Boolean> drawn = new CompletableFuture<>();
            runOnMainSync(() -> {
                try { widget(c,null); widget(c,track); drawn.complete(true); }
                catch (Throwable t) { drawn.completeExceptionally(t); }
            });
            drawn.get(5,TimeUnit.SECONDS);
            if (Sessions.granted(c)) {
                check("next".equals(commands.poll(4,TimeUnit.SECONDS)),"widget next");
                check("seek:60000".equals(commands.poll(4,TimeUnit.SECONDS)),"widget seek");
            }
            long start = SystemClock.elapsedRealtime();
            Activity activity = startActivitySync(new Intent(c,PlayerActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            runOnMainSync(() -> web = (WebView)((ViewGroup)((ViewGroup)activity.findViewById(android.R.id.content))
                    .getChildAt(0)).getChildAt(0));
            waitFor("window.vitraReply && document.querySelector('.music-stage')");
            report.putString("WebView startup ms",evaluate("JSON.stringify([performance.getEntriesByType('navigation')[0].responseEnd,"+
                    "performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd,performance.now()].map(Math.round))"));
            evaluate("document.querySelector('.intro-actions button:last-child')?.click()");
            waitFor("document.querySelector('.player-tools')");
            if (Sessions.granted(c)) {
                check(Sessions.current(c)!=null,"active session");
                waitFor("document.querySelector('.record-label strong')?.textContent==='Синий свет'");
                waitFor("document.querySelector('.sleeve img')?.src.startsWith('blob:')");
                report.putLong("player ready ms",SystemClock.elapsedRealtime()-start);
                report.putString("first paint",evaluate("JSON.stringify(performance.getEntriesByType('paint').map(e=>[e.name,Math.round(e.startTime)]))"));
                evaluate("document.querySelector('.key-toggle').click()");
                check("pause".equals(commands.poll(3,TimeUnit.SECONDS)),"WebView to session");
                waitFor("document.querySelector('.volume-slider input:enabled')");
                check(true,"media volume read");
                evaluate("localStorage.setItem('song:'+JSON.stringify(['VITRA','Синий свет','']),"+
                        "'[00:00]Вода\\n[00:20]<00:20>Blue <00:30>umbrella\\n[01:10]Свет');location.reload()");
                waitFor("document.querySelector('.song-line.current .singing')");
                evaluate("document.querySelector('.song-line:last-child').click()");
                check("seek:70000".equals(commands.poll(4,TimeUnit.SECONDS)),"WebView lyric seek");
            } else {
                waitFor("document.querySelector('.music-access')");
                check(true,"permission prompt");
            }
            evaluate("document.querySelector('[aria-label=\"Настройки плеера\"]').click()");
            waitFor("document.querySelector('.translation-options')");
            check(true,"WebView settings");
            finish(Activity.RESULT_OK,report);
        } catch (Throwable t) {
            report.putString("failure",android.util.Log.getStackTraceString(t));
            finish(Activity.RESULT_CANCELED,report);
        } finally { if (session != null) session.release(); }
    }
}
