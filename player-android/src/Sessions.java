package local.vitra.player;

import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.media.AudioManager;
import android.media.MediaDescription;
import android.media.MediaMetadata;
import android.media.VolumeProvider;
import android.media.session.MediaController;
import android.media.session.MediaSession.QueueItem;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.SystemClock;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import static android.media.session.PlaybackState.*;

final class Sessions {
    static ComponentName listener(Context context) {
        return new ComponentName(context,PlayerListener.class);
    }

    static boolean granted(Context context) {
        return context.getSystemService(NotificationManager.class).isNotificationListenerAccessGranted(listener(context));
    }

    static MediaController current(Context context) {
        if (!granted(context)) throw new SecurityException();
        List<MediaController> all = context.getSystemService(MediaSessionManager.class)
                .getActiveSessions(listener(context));
        MediaController paused = null;
        for (MediaController controller : all) {
            PlaybackState state = controller.getPlaybackState();
            if (state == null || state.getState() == STATE_ERROR || state.getState() == STATE_NONE
                    || state.getState() == STATE_STOPPED) continue;
            if (state.getState() == STATE_PLAYING) return controller;
            if (paused == null) paused = controller;
        }
        return paused;
    }

    private static String label(Context context, String app) {
        switch (app) {
            case "com.spotify.music": return "Spotify";
            case "ru.yandex.music": return "Яндекс Музыка";
            case "com.google.android.apps.youtube.music": return "YouTube Music";
            case "com.vk.music": case "com.bsbportal.music": return "VK Музыка";
            case "com.apple.android.music": return "Apple Music";
            default:
                try {
                    PackageManager pm = context.getPackageManager();
                    return pm.getApplicationLabel(pm.getApplicationInfo(app,0)).toString();
                } catch (PackageManager.NameNotFoundException e) { return app.substring(app.lastIndexOf('.')+1); }
        }
    }

    static String source(Context context, MediaController controller) {
        String app = controller.getPackageName();
        return app + ":" + controller.getSessionToken().hashCode() + "|" + label(context,app);
    }

    private static MediaController checked(Context context, JSONObject args) {
        MediaController controller = current(context);
        if (controller == null || !source(context,controller).equals(args.optString("source")))
            throw new IllegalStateException("Media session changed");
        return controller;
    }

    static final class Track {
        final MediaController controller;
        final MediaMetadata metadata;
        final PlaybackState state;
        final String source, title, artist, album;
        final boolean playing;
        final long duration, actions;
        final float speed;
        final CustomAction shuffle, repeat;

        Track(Context context, MediaController selected) {
            controller = selected;
            metadata = controller.getMetadata();
            state = controller.getPlaybackState();
            if (state == null) throw new IllegalStateException();
            source = source(context,selected);
            String name = text(MediaMetadata.METADATA_KEY_TITLE, MediaMetadata.METADATA_KEY_DISPLAY_TITLE);
            title = name.isEmpty() ? source.substring(source.indexOf('|')+1) : name;
            artist = text(MediaMetadata.METADATA_KEY_ARTIST, MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE,
                    MediaMetadata.METADATA_KEY_ALBUM_ARTIST);
            album = text(MediaMetadata.METADATA_KEY_ALBUM);
            duration = metadata == null ? 0 : Math.max(0,metadata.getLong(MediaMetadata.METADATA_KEY_DURATION));
            playing = state.getState() == STATE_PLAYING;
            speed = state.getPlaybackSpeed();
            actions = state.getActions();
            shuffle = custom("shuffle","перемеш","случайн");
            repeat = custom("repeat","повтор");
        }

        private String text(String... keys) {
            if (metadata != null) for (String key : keys) {
                String value = metadata.getString(key);
                if (value != null && !value.trim().isEmpty()) return value.trim();
            }
            return "";
        }

        // A queue can contain several recordings with the same title, or the same song twice.
        // Without an active queue ID, only split at an unambiguous metadata match.
        private int currentIndex(List<QueueItem> items) {
            long active = state.getActiveQueueItemId();
            String id = text(MediaMetadata.METADATA_KEY_MEDIA_ID);
            int match = -1;
            for (int i=0; i<items.size(); i++) {
                QueueItem item = items.get(i);
                if (active != QueueItem.UNKNOWN_ID) {
                    if (item.getQueueId() == active) return i;
                    continue;
                }
                MediaDescription d = item.getDescription();
                if (!id.isEmpty() && d.getMediaId() != null && !d.getMediaId().isEmpty()) {
                    if (!id.equals(d.getMediaId())) continue;
                } else {
                    if (d.getTitle() == null || !title.equalsIgnoreCase(d.getTitle().toString().trim())) continue;
                    if (!artist.isEmpty() && d.getSubtitle() != null && d.getSubtitle().length() > 0
                            && !artist.equalsIgnoreCase(d.getSubtitle().toString().trim())) continue;
                }
                if (match >= 0) return -1;
                match = i;
            }
            return match;
        }

        Object queue() throws JSONException {
            try {
                List<QueueItem> items = controller.getQueue();
                if (items == null) return JSONObject.NULL;
                int current = currentIndex(items);
                if (current < 0) return JSONObject.NULL;
                JSONArray previous = new JSONArray(), next = new JSONArray();
                // Queue IDs may exceed JavaScript's safe integer range. Fetch icons on demand.
                for (int i=Math.max(0,current-50); i<=Math.min(items.size()-1,current+50); i++) {
                    if (i == current) continue;
                    QueueItem item = items.get(i);
                    MediaDescription d = item.getDescription();
                    (i < current ? previous : next).put(new JSONObject()
                            .put("queueId",Long.toString(item.getQueueId()))
                            .put("selectable",(actions & ACTION_SKIP_TO_QUEUE_ITEM) != 0)
                            .put("hasIcon",d.getIconBitmap() != null)
                            .put("title",d.getTitle() == null ? "" : d.getTitle().toString())
                            .put("artist",d.getSubtitle() == null ? "" : d.getSubtitle().toString()));
                }
                return new JSONObject().put("previous",previous).put("next",next);
            } catch (RuntimeException unavailable) {
                // A failed optional queue read must not interrupt playback controls.
                return JSONObject.NULL;
            }
        }

        MediaDescription queueItem(JSONObject args) throws JSONException {
            long id = Long.parseLong(args.getString("queueId"));
            List<QueueItem> items = controller.getQueue();
            if (items != null) for (QueueItem item : items) {
                if (item.getQueueId() != id) continue;
                MediaDescription d = item.getDescription();
                if (args.getString("title").equals(d.getTitle() == null ? "" : d.getTitle().toString())
                        && args.getString("artist").equals(d.getSubtitle() == null ? "" : d.getSubtitle().toString()))
                    return d;
            }
            throw new IllegalStateException("Queue changed");
        }

        void select(JSONObject args) throws JSONException {
            if ((actions & ACTION_SKIP_TO_QUEUE_ITEM) == 0) throw new IllegalStateException();
            queueItem(args);
            controller.getTransportControls().skipToQueueItem(Long.parseLong(args.getString("queueId")));
        }

        long position() {
            long at = state.getPosition(), stamp = state.getLastPositionUpdateTime();
            if (at < 0) return 0;
            if (playing && stamp > 0) at += Math.round(Math.max(0,SystemClock.elapsedRealtime()-stamp) * (double)speed);
            return Math.max(0, duration > 0 ? Math.min(at,duration) : at);
        }

        Bitmap cover() {
            if (metadata == null) return null;
            for (String key : new String[]{MediaMetadata.METADATA_KEY_ART,MediaMetadata.METADATA_KEY_ALBUM_ART,
                                           MediaMetadata.METADATA_KEY_DISPLAY_ICON}) {
                Bitmap image = metadata.getBitmap(key);
                if (image != null && !image.isRecycled()) return image;
            }
            return null;
        }

        private CustomAction custom(String... hints) {
            for (CustomAction item : state.getCustomActions()) {
                String name = (item.getAction() + " " + item.getName()).toLowerCase(Locale.ROOT);
                for (String hint : hints) if (name.contains(hint)) return item;
            }
            return null;
        }

        boolean can(String action) {
            switch (action) {
                case "toggle": return (actions & (ACTION_PLAY_PAUSE | (playing ? ACTION_PAUSE : ACTION_PLAY))) != 0;
                case "seek": return duration > 0 && (actions & ACTION_SEEK_TO) != 0;
                case "next": return (actions & ACTION_SKIP_TO_NEXT) != 0;
                case "previous": return (actions & ACTION_SKIP_TO_PREVIOUS) != 0;
                case "shuffle": return shuffle != null;
                case "repeat": return repeat != null;
                default: return false;
            }
        }

        void run(String action, long at) {
            if (!can(action)) throw new IllegalArgumentException("Команда недоступна");
            MediaController.TransportControls controls = controller.getTransportControls();
            switch (action) {
                case "toggle": if (playing) controls.pause(); else controls.play(); break;
                case "seek": controls.seekTo(Math.min(duration,Math.max(0,at))); break;
                case "next": controls.skipToNext(); break;
                case "previous": controls.skipToPrevious(); break;
                case "shuffle": controls.sendCustomAction(shuffle,shuffle.getExtras()); break;
                case "repeat": controls.sendCustomAction(repeat,repeat.getExtras()); break;
            }
        }
    }

    static Object state(Context context, boolean includeQueue) throws Exception {
        MediaController controller = current(context);
        if (controller == null) return JSONObject.NULL;
        Track t = new Track(context,controller);
        JSONObject can = new JSONObject();
        for (String action : new String[]{"toggle","previous","next","seek","shuffle","repeat"})
            can.put(action,t.can(action));
        // Android exposes optional custom actions but no universal repeat/shuffle state.
        String shuffle = t.shuffle == null ? "" : t.shuffle.getName().toString().toLowerCase(Locale.ROOT);
        String repeat = t.repeat == null ? "" : t.repeat.getName().toString().toLowerCase(Locale.ROOT);
        return new JSONObject().put("source",t.source).put("title",t.title).put("artist",t.artist).put("album",t.album)
                .put("activeQueueId",t.state.getActiveQueueItemId() == QueueItem.UNKNOWN_ID
                        ? null : Long.toString(t.state.getActiveQueueItemId()))
                .put("queue",includeQueue ? t.queue() : null)
                .put("albumArtist",t.text(MediaMetadata.METADATA_KEY_ALBUM_ARTIST))
                .put("trackId",t.text(MediaMetadata.METADATA_KEY_MEDIA_ID))
                .put("duration",t.duration/1000d).put("position",t.position()/1000d)
                .put("playing",t.playing).put("rate",t.speed).put("can",can)
                .put("shuffle",shuffle.contains("disable") || shuffle.contains("turn off") || shuffle.contains("выключить"))
                .put("repeat",repeat.contains("disable") || repeat.contains("turn off") || repeat.contains("выключить") ? 2 : 0);
    }

    static String art(Context context, JSONObject args) {
        Track t = new Track(context,checked(context,args));
        if (!t.title.equals(args.optString("title")) || !t.artist.equals(args.optString("artist"))
                || !t.album.equals(args.optString("album"))) return "";
        return encode(t.cover(),1600);
    }

    static String queueArt(Context context, JSONObject args) throws JSONException {
        Track t = new Track(context,checked(context,args));
        return encode(t.queueItem(args).getIconBitmap(),80);
    }

    private static String encode(Bitmap source, int size) {
        if (source == null || source.isRecycled()) return "";
        double scale = Math.min(1,(double)size/Math.max(source.getWidth(),source.getHeight()));
        Bitmap image = scale == 1 ? source : Bitmap.createScaledBitmap(source,
                Math.max(1,(int)(source.getWidth()*scale)),Math.max(1,(int)(source.getHeight()*scale)),true);
        ByteArrayOutputStream jpg = new ByteArrayOutputStream();
        image.compress(Bitmap.CompressFormat.JPEG,93,jpg);
        return Base64.encodeToString(jpg.toByteArray(),Base64.NO_WRAP);
    }

    static void action(Context context, JSONObject args) throws Exception {
        Track track = new Track(context,checked(context,args));
        JSONObject expected = args.optJSONObject("expected");
        if (expected != null && (!track.title.equals(expected.getString("title"))
                || !track.artist.equals(expected.getString("artist")))) throw new IllegalStateException("Track changed");
        if (args.getString("action").equals("queue")) track.select(args);
        else track.run(args.getString("action"),Math.round(args.optDouble("at",0)*1000));
    }

    static Object volume(Context context, JSONObject args) throws Exception {
        MediaController controller = checked(context,args);
        MediaController.PlaybackInfo info = controller.getPlaybackInfo();
        AudioManager audio = context.getSystemService(AudioManager.class);
        boolean remote = info != null && info.getPlaybackType() == MediaController.PlaybackInfo.PLAYBACK_TYPE_REMOTE;
        if (remote ? info.getVolumeControl() != VolumeProvider.VOLUME_CONTROL_ABSOLUTE : audio.isVolumeFixed())
            return JSONObject.NULL;
        int stream = AudioManager.STREAM_MUSIC;
        int max = remote ? info.getMaxVolume() : audio.getStreamMaxVolume(stream);
        if (max <= 0) return JSONObject.NULL;
        int current = remote ? info.getCurrentVolume() : audio.getStreamVolume(stream);
        String key = remote ? "remote:" + controller.getPackageName() : "local";
        android.content.SharedPreferences saved = context.getSharedPreferences("volume",0);
        JSONObject target = args.optJSONObject("target");
        if (target != null) {
            int next = Math.round(Math.max(0,Math.min(100,target.getInt("level"))) * max / 100f);
            if (target.getBoolean("muted")) {
                if (current > 0) saved.edit().putInt(key,current).apply();
                next = 0;
            }
            if (remote) controller.setVolumeTo(next,0);
            else audio.setStreamVolume(stream,next,0);
            current = remote ? next : audio.getStreamVolume(stream);
        }
        boolean muted = current == 0;
        int value = muted ? Math.min(max,saved.getInt(key,1)) : current;
        return new JSONObject().put("level",Math.round(value * 100f/max)).put("muted",muted);
    }
}
