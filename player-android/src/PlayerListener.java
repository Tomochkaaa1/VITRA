package local.vitra.player;

import android.content.*;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.*;
import android.service.notification.NotificationListenerService;

// Only MediaSession callbacks are used. No notification text is read or forwarded.
public final class PlayerListener extends NotificationListenerService {
    private static volatile PlayerListener active;
    private final Handler main = new Handler(Looper.getMainLooper());
    private MediaController controller;
    private boolean listening;
    private final MediaSessionManager.OnActiveSessionsChangedListener changed = ignored -> connect();
    private final MediaController.Callback updates = new MediaController.Callback() {
        @Override public void onMetadataChanged(MediaMetadata ignored) { connect(); }
        @Override public void onPlaybackStateChanged(PlaybackState ignored) { connect(); }
        @Override public void onSessionDestroyed() { connect(); }
    };
    private final BroadcastReceiver screen = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent intent) {
            if (Intent.ACTION_SCREEN_ON.equals(intent.getAction())) connect();
            else main.removeCallbacks(tick);
        }
    };
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (!listening || controller == null || !getSystemService(PowerManager.class).isInteractive()) return;
            try {
                Sessions.Track track = new Sessions.Track(PlayerListener.this,controller);
                if (!track.playing || track.duration <= 0) return;
                MiniPlayer.progress(PlayerListener.this,track);
                main.postDelayed(this,5000);
            } catch (RuntimeException ignored) { disconnect(); }
        }
    };

    static void widgetChanged() {
        PlayerListener service = active;
        if (service != null) service.main.post(service::connect);
    }

    @Override public void onListenerConnected() {
        active = this;
        connect();
    }

    private void connect() {
        if (active != this || MiniPlayer.ids(this).length == 0) { disconnect(); return; }
        try {
            if (!listening) {
                getSystemService(MediaSessionManager.class).addOnActiveSessionsChangedListener(
                        changed,Sessions.listener(this),main);
                IntentFilter filter = new IntentFilter(Intent.ACTION_SCREEN_ON);
                filter.addAction(Intent.ACTION_SCREEN_OFF);
                if (Build.VERSION.SDK_INT >= 33) registerReceiver(screen,filter,Context.RECEIVER_NOT_EXPORTED);
                else registerReceiver(screen,filter);
                listening = true;
            }
            MediaController next = Sessions.current(this);
            if (next == null || controller == null || !controller.getSessionToken().equals(next.getSessionToken())) {
                if (controller != null) controller.unregisterCallback(updates);
                controller = next;
                if (controller != null) controller.registerCallback(updates,main);
            }
            main.removeCallbacks(tick);
            if (controller != null) main.postDelayed(tick,5000);
        } catch (SecurityException ignored) { disconnect(); }
        MiniPlayer.refresh(this);
    }

    private void disconnect() {
        main.removeCallbacks(tick);
        if (controller != null) controller.unregisterCallback(updates);
        controller = null;
        if (listening) {
            getSystemService(MediaSessionManager.class).removeOnActiveSessionsChangedListener(changed);
            unregisterReceiver(screen);
            listening = false;
        }
    }

    @Override public void onListenerDisconnected() {
        active = null;
        disconnect();
        MiniPlayer.refresh(this);
    }

    @Override public void onDestroy() {
        if (active == this) active = null;
        disconnect();
        super.onDestroy();
    }
}
