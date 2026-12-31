package io.github.yazanzuriqy.eduvault;

import android.app.Activity;
import android.os.Build;
import android.view.WindowManager;

import java.util.function.Consumer;

/**
 * عزل واجهة Android 15 (API 35+) لرصد تسجيل الشاشة المباشر في صنف مستقل
 * لضمان التوافق التام وعدم حدوث VerifyError على أجهزة أندرويد الأقدم.
 */
final class Api35RecordingHelper {
    private Api35RecordingHelper() {}

    interface StateListener {
        void onRecordingChanged(boolean isRecording);
    }

    static Object register(Activity activity, StateListener listener) {
        if (Build.VERSION.SDK_INT < 35) return null;
        try {
            Consumer<Integer> callback = new Consumer<Integer>() {
                @Override
                public void accept(Integer state) {
                    boolean active = state != null && state == WindowManager.SCREEN_RECORDING_STATE_VISIBLE;
                    activity.runOnUiThread(() -> listener.onRecordingChanged(active));
                }
            };
            int initialState = activity.getWindowManager().addScreenRecordingCallback(
                    activity.getMainExecutor(),
                    callback
            );
            if (initialState == WindowManager.SCREEN_RECORDING_STATE_VISIBLE) {
                activity.runOnUiThread(() -> listener.onRecordingChanged(true));
            }
            return callback;
        } catch (Throwable ignored) {
            return null;
        }
    }

    @SuppressWarnings("unchecked")
    static void unregister(Activity activity, Object callback) {
        if (Build.VERSION.SDK_INT < 35 || callback == null) return;
        try {
            activity.getWindowManager().removeScreenRecordingCallback((Consumer<Integer>) callback);
        } catch (Throwable ignored) {
        }
    }
}
