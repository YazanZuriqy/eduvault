package io.github.yazanzuriqy.eduvault;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.assist.AssistContent;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

/**
 * تطبيق EduVault الآمن لنظام أندرويد:
 * - يفرض FLAG_SECURE على مستوى نظام التشغيل (شاشة سوداء فورية ضد تسجيل الشاشة ولقطات الشاشة ومشاركة الشاشة مع تطبيقات الذكاء الاصطناعي)
 * - يرصد محاولات التسجيل والتصوير على أندرويد 14 و 15 ويعتم العرض فوراً ويُبلغ المنصة
 * - يمنع تقسيم الشاشة والنافذة العائمة وصورة داخل صورة وقراءة المحتوى من Google Assistant / Gemini
 */
public class MainActivity extends Activity {

    private static final String START_URL = "https://yazanzuriqy.github.io/eduvault/";
    private static final String SECURE_UA_TAG = " EduVaultSecureApp/1.0 (Android; FLAG_SECURE)";

    private FrameLayout rootLayout;
    private WebView webView;
    private ProgressBar loadingBar;
    private LinearLayout privacyOverlay;
    private TextView privacyTitleView;
    private TextView privacyMessageView;
    private LinearLayout offlineOverlay;

    private View customFullscreenView;
    private WebChromeClient.CustomViewCallback customViewCallback;
    private boolean isWebVideoFullscreen = false;

    private Object screenCaptureCallback;
    private Object screenRecordingCallback;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 1) تفعيل الحماية العتادية على مستوى نظام أندرويد قبل إنشاء أي عنصر واجهة
        enforceHardwareScreenSecurity();
        super.onCreate(savedInstanceState);

        rootLayout = new FrameLayout(this);
        rootLayout.setBackgroundColor(Color.parseColor("#0F231F"));

        // 2) إنشاء وتهيئة WebView الآمن
        webView = new WebView(this);
        webView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        webView.setBackgroundColor(Color.parseColor("#F4F7F5"));
        webView.setLongClickable(false);
        webView.setHapticFeedbackEnabled(false);
        webView.setOnLongClickListener(v -> true);

        configureWebViewSettings(webView);
        configureCookies(webView);
        webView.addJavascriptInterface(new EduVaultJsBridge(), "EduVaultAndroid");

        webView.setWebViewClient(new SecureWebViewClient());
        webView.setWebChromeClient(new SecureWebChromeClient());

        // 3) شريط التحميل العلوي
        loadingBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        FrameLayout.LayoutParams barParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                10
        );
        barParams.gravity = Gravity.TOP;
        loadingBar.setLayoutParams(barParams);
        loadingBar.setMax(100);
        loadingBar.setVisibility(View.GONE);

        // 4) ستار الحماية الفوري (يظهر عند رصد تسجيل شاشة أو تقسيم شاشة قسري)
        privacyOverlay = buildPrivacyOverlay();
        offlineOverlay = buildOfflineOverlay();

        rootLayout.addView(webView);
        rootLayout.addView(loadingBar);
        rootLayout.addView(offlineOverlay);
        rootLayout.addView(privacyOverlay);

        setContentView(rootLayout);

        // 5) ربط مستمعات نظام أندرويد 14/15 لرصد التسجيل والتقاط الشاشة
        registerOsCaptureDetectors();

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    private void enforceHardwareScreenSecurity() {
        getWindow().setFlags(
                WindowManager.LayoutParams.FLAG_SECURE,
                WindowManager.LayoutParams.FLAG_SECURE
        );
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebViewSettings(WebView view) {
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(false);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportMultipleWindows(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setTextZoom(100);
        view.setInitialScale(0);

        // الإبقاء على بصمة متصفح حديث لضمان عمل Google Drive و Firebase Auth + وسم التطبيق الآمن
        String defaultUa = settings.getUserAgentString();
        String cleanUa = defaultUa != null ? defaultUa.replace("; wv", "") : "Mozilla/5.0";
        settings.setUserAgentString(cleanUa + SECURE_UA_TAG);
    }

    private void configureCookies(WebView view) {
        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(view, true);
    }

    private LinearLayout buildPrivacyOverlay() {
        LinearLayout overlay = new LinearLayout(this);
        overlay.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        overlay.setOrientation(LinearLayout.VERTICAL);
        overlay.setGravity(Gravity.CENTER);
        overlay.setBackgroundColor(Color.parseColor("#FA0A1613"));
        overlay.setPadding(64, 64, 64, 64);
        overlay.setVisibility(View.GONE);
        overlay.setClickable(true);

        privacyTitleView = new TextView(this);
        privacyTitleView.setText("تم إيقاف العرض لحماية المحتوى التعليمي");
        privacyTitleView.setTextColor(Color.parseColor("#D4EF58"));
        privacyTitleView.setTextSize(20f);
        privacyTitleView.setTypeface(Typeface.DEFAULT_BOLD);
        privacyTitleView.setGravity(Gravity.CENTER);

        privacyMessageView = new TextView(this);
        privacyMessageView.setText("يُمنع تسجيل الشاشة أو التقاط الصور أو تقسيم الشاشة أو مشاركتها مع أي تطبيق خارجي.");
        privacyMessageView.setTextColor(Color.parseColor("#F4F7F5"));
        privacyMessageView.setTextSize(15f);
        privacyMessageView.setGravity(Gravity.CENTER);
        privacyMessageView.setPadding(0, 28, 0, 36);

        Button dismissBtn = new Button(this);
        dismissBtn.setText("التحقق والعودة للمنصة");
        dismissBtn.setBackgroundColor(Color.parseColor("#D4EF58"));
        dismissBtn.setTextColor(Color.parseColor("#0F231F"));
        dismissBtn.setOnClickListener(v -> {
            if (!isInMultiWindowModeSafe()) {
                privacyOverlay.setVisibility(View.GONE);
            }
        });

        overlay.addView(privacyTitleView);
        overlay.addView(privacyMessageView);
        overlay.addView(dismissBtn);
        return overlay;
    }

    private LinearLayout buildOfflineOverlay() {
        LinearLayout overlay = new LinearLayout(this);
        overlay.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        overlay.setOrientation(LinearLayout.VERTICAL);
        overlay.setGravity(Gravity.CENTER);
        overlay.setBackgroundColor(Color.parseColor("#0F231F"));
        overlay.setPadding(64, 64, 64, 64);
        overlay.setVisibility(View.GONE);

        TextView title = new TextView(this);
        title.setText("تعذر الاتصال بمنصة EduVault");
        title.setTextColor(Color.parseColor("#D4EF58"));
        title.setTextSize(19f);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);

        TextView sub = new TextView(this);
        sub.setText("تحقّق من اتصالك بالإنترنت ثم اضغط إعادة المحاولة.");
        sub.setTextColor(Color.parseColor("#E2E8F0"));
        sub.setTextSize(14f);
        sub.setGravity(Gravity.CENTER);
        sub.setPadding(0, 20, 0, 32);

        Button retryBtn = new Button(this);
        retryBtn.setText("إعادة المحاولة");
        retryBtn.setBackgroundColor(Color.parseColor("#D4EF58"));
        retryBtn.setTextColor(Color.parseColor("#0F231F"));
        retryBtn.setOnClickListener(v -> {
            offlineOverlay.setVisibility(View.GONE);
            webView.loadUrl(START_URL);
        });

        overlay.addView(title);
        overlay.addView(sub);
        overlay.addView(retryBtn);
        return overlay;
    }

    private void registerOsCaptureDetectors() {
        // Android 14 (API 34+): كشف محاولة التقاط الشاشة عبر صنف معزول متوافق مع الإصدارات الأقدم
        if (Build.VERSION.SDK_INT >= 34) {
            screenCaptureCallback = Api34CaptureHelper.register(this, () -> {
                showPrivacyCurtain(
                        "تم حظر محاولة التقاط الشاشة",
                        "نظام الحماية منع التقاط الشاشة وتم إبلاغ المنصة بذلك."
                );
                notifyWebSecurity("رصد محاولة التقاط شاشة على جهاز الأندرويد");
            });
        }

        // Android 15 (API 35+): كشف تسجيل الشاشة المباشر عبر صنف معزول متوافق مع الإصدارات الأقدم
        if (Build.VERSION.SDK_INT >= 35) {
            screenRecordingCallback = Api35RecordingHelper.register(this, isRecording -> {
                if (isRecording) {
                    showPrivacyCurtain(
                            "تم رصد تسجيل أو مشاركة شاشة نشطة!",
                            "أوقف برنامج تسجيل/مشاركة الشاشة فوراً لاستكمال المشاهدة أو الاختبار."
                    );
                    notifyWebSecurity("رصد تسجيل أو مشاركة شاشة نشطة على الأندرويد");
                } else if (!isInMultiWindowModeSafe()) {
                    privacyOverlay.setVisibility(View.GONE);
                }
            });
        }
    }

    private void showPrivacyCurtain(String title, String message) {
        privacyTitleView.setText(title);
        privacyMessageView.setText(message);
        privacyOverlay.setVisibility(View.VISIBLE);
    }

    private void notifyWebSecurity(String reason) {
        if (webView == null) return;
        String safe = reason.replace("'", "\\'");
        webView.evaluateJavascript(
                "if (window.__eduvaultNativeCaptureDetected) { window.__eduvaultNativeCaptureDetected('" + safe + "'); }",
                null
        );
    }

    private boolean isInMultiWindowModeSafe() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && isInMultiWindowMode();
    }

    // منع Google Assistant / Gemini / Circle to Search من قراءة محتوى الشاشة
    @Override
    public void onProvideAssistData(Bundle data) {
        if (data != null) {
            data.clear();
        }
    }

    @Override
    public void onProvideAssistContent(AssistContent outContent) {
        if (outContent != null) {
            outContent.setWebUri(null);
            outContent.setStructuredData(null);
        }
    }

    @Override
    public void onMultiWindowModeChanged(boolean isInMultiWindowMode) {
        super.onMultiWindowModeChanged(isInMultiWindowMode);
        if (isInMultiWindowMode) {
            showPrivacyCurtain(
                    "يُمنع تقسيم الشاشة أو النافذة العائمة",
                    "أعد تطبيق EduVault لوضع الشاشة الكاملة للمتابعة."
            );
            notifyWebSecurity("محاولة تشغيل التطبيق في وضع تقسيم الشاشة");
        } else {
            privacyOverlay.setVisibility(View.GONE);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        enforceHardwareScreenSecurity();
        if (webView != null) webView.onResume();
        if (isInMultiWindowModeSafe()) {
            showPrivacyCurtain(
                    "يُمنع تقسيم الشاشة أو النافذة العائمة",
                    "أعد تطبيق EduVault لوضع الشاشة الكاملة للمتابعة."
            );
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) webView.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            enforceHardwareScreenSecurity();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 34 && screenCaptureCallback != null) {
            Api34CaptureHelper.unregister(this, screenCaptureCallback);
            screenCaptureCallback = null;
        }
        if (Build.VERSION.SDK_INT >= 35 && screenRecordingCallback != null) {
            Api35RecordingHelper.unregister(this, screenRecordingCallback);
            screenRecordingCallback = null;
        }
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        enforceHardwareScreenSecurity();
        if (rootLayout != null) {
            rootLayout.requestLayout();
        }
        if (webView != null) {
            webView.requestLayout();
        }
    }

    @Override
    public void onBackPressed() {
        if (customFullscreenView != null) {
            hideCustomFullscreenView();
            return;
        }
        if (isWebVideoFullscreen && webView != null) {
            webView.evaluateJavascript(
                    "if (window.__eduvaultExitVideoFullscreen) { window.__eduvaultExitVideoFullscreen(); }",
                    null
            );
            exitImmersiveVideo();
            return;
        }
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        super.onBackPressed();
    }

    private void applyOrientationMode(String mode) {
        if ("landscape".equalsIgnoreCase(mode)) {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
        } else if ("auto".equalsIgnoreCase(mode)) {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR);
        } else {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        }
    }

    private void enterImmersiveVideo(String mode) {
        isWebVideoFullscreen = true;
        applyOrientationMode(mode);
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
        );
        enforceHardwareScreenSecurity();
    }

    private void exitImmersiveVideo() {
        isWebVideoFullscreen = false;
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
        enforceHardwareScreenSecurity();
        if (rootLayout != null) {
            rootLayout.post(() -> {
                rootLayout.requestLayout();
                if (webView != null) webView.requestLayout();
            });
        }
    }

    private final class EduVaultJsBridge {
        @JavascriptInterface
        public void enterVideoFullscreen() {
            runOnUiThread(() -> enterImmersiveVideo("portrait"));
        }

        @JavascriptInterface
        public void enterVideoFullscreen(String orientationMode) {
            runOnUiThread(() -> enterImmersiveVideo(orientationMode));
        }

        @JavascriptInterface
        public void setVideoOrientation(String orientationMode) {
            runOnUiThread(() -> {
                applyOrientationMode(orientationMode);
                enforceHardwareScreenSecurity();
            });
        }

        @JavascriptInterface
        public void exitVideoFullscreen() {
            runOnUiThread(() -> exitImmersiveVideo());
        }

        @JavascriptInterface
        public void openNativeVideoPlayer(
                String fileId,
                String title,
                String studentEmail,
                String studentPhone,
                String orientationMode
        ) {
            runOnUiThread(() -> {
                if (fileId == null || fileId.trim().isEmpty()) return;
                Intent intent = new Intent(MainActivity.this, SecureVideoActivity.class);
                intent.putExtra(SecureVideoActivity.EXTRA_FILE_ID, fileId.trim());
                intent.putExtra(SecureVideoActivity.EXTRA_TITLE, title != null ? title : "");
                intent.putExtra(SecureVideoActivity.EXTRA_EMAIL, studentEmail != null ? studentEmail : "");
                intent.putExtra(SecureVideoActivity.EXTRA_PHONE, studentPhone != null ? studentPhone : "");
                intent.putExtra(SecureVideoActivity.EXTRA_ORIENTATION, orientationMode != null ? orientationMode : "landscape");
                startActivity(intent);
            });
        }
    }

    private void hideCustomFullscreenView() {
        if (customFullscreenView == null) return;
        rootLayout.removeView(customFullscreenView);
        customFullscreenView = null;
        if (customViewCallback != null) {
            customViewCallback.onCustomViewHidden();
            customViewCallback = null;
        }
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
        enforceHardwareScreenSecurity();
    }

    private boolean isAllowedHost(String host) {
        if (host == null) return false;
        String h = host.toLowerCase();
        return h.equals("yazanzuriqy.github.io")
                || h.endsWith(".google.com")
                || h.equals("google.com")
                || h.endsWith(".googleapis.com")
                || h.endsWith(".gstatic.com")
                || h.endsWith(".googleusercontent.com")
                || h.endsWith(".firebaseapp.com")
                || h.endsWith(".firebaseio.com")
                || h.endsWith(".jsdelivr.net");
    }

    private class SecureWebViewClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri == null) return true;
            String scheme = uri.getScheme();
            if (!"https".equalsIgnoreCase(scheme)) return true;
            if (isAllowedHost(uri.getHost())) {
                return false; // فتح داخل WebView المحمي نفسه
            }
            // حظر فتح روابط خارجية غير مصرح بها داخل التطبيق الآمن
            return true;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            offlineOverlay.setVisibility(View.GONE);
            loadingBar.setVisibility(View.GONE);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            super.onReceivedError(view, request, error);
            if (request != null && request.isForMainFrame()) {
                offlineOverlay.setVisibility(View.VISIBLE);
            }
        }
    }

    private class SecureWebChromeClient extends WebChromeClient {
        @Override
        public void onProgressChanged(WebView view, int newProgress) {
            if (newProgress >= 100) {
                loadingBar.setVisibility(View.GONE);
            } else {
                loadingBar.setVisibility(View.VISIBLE);
                loadingBar.setProgress(newProgress);
            }
        }

        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            if (customFullscreenView != null) {
                callback.onCustomViewHidden();
                return;
            }
            customFullscreenView = view;
            customViewCallback = callback;
            customFullscreenView.setBackgroundColor(Color.BLACK);
            rootLayout.addView(
                    customFullscreenView,
                    new FrameLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.MATCH_PARENT
                    )
            );
            // إبقاء ستار الحماية فوق الفيديو واحترام دوران الهاتف بحرية في وضع ملء الشاشة الأصلي
            privacyOverlay.bringToFront();
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR);
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            );
            enforceHardwareScreenSecurity();
        }

        @Override
        public void onHideCustomView() {
            hideCustomFullscreenView();
        }
    }
}
