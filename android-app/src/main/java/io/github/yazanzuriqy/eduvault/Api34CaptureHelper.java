package io.github.yazanzuriqy.eduvault;

import android.app.Activity;
import android.os.Build;

/**
 * عزل واجهة Android 14 (API 34+) في صنف مستقل حتى لا يتعطل التحقق من البايت كود
 * على أجهزة أندرويد 6 إلى 13 عند تحميل MainActivity.
 */
final class Api34CaptureHelper {
    private Api34CaptureHelper() {}

    static Object register(Activity activity, Runnable onCaptured) {
        if (Build.VERSION.SDK_INT < 34) return null;
        try {
            Activity.ScreenCaptureCallback callback = new Activity.ScreenCaptureCallback() {
                @Override
                public void onScreenCaptured() {
                    activity.runOnUiThread(onCaptured);
                }
            };
            activity.registerScreenCaptureCallback(activity.getMainExecutor(), callback);
            return callback;
        } catch (Throwable ignored) {
            return null;
        }
    }

    static void unregister(Activity activity, Object callback) {
        if (Build.VERSION.SDK_INT < 34 || callback == null) return;
        try {
            activity.unregisterScreenCaptureCallback((Activity.ScreenCaptureCallback) callback);
        } catch (Throwable ignored) {
        }
    }
}
