package io.github.yazanzuriqy.eduvault;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.assist.AssistContent;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.Random;

/**
 * مشغّل الفيديو الأصلي المعزول والمحمي لتطبيق EduVault:
 * - يعمل كـ Activity مستقلة تماماً فوق التطبيق حتى لا يتأثر ترتيب أو مقياس صفحات المنصة عند التدوير أو التكبير.
 * - يستخدم بصمة متصفح سطح مكتب (Desktop Chrome UA) ليعرض Google Drive مشغّل HTML5 النظيف:
 *   تختفي الأزرار تلقائياً أثناء الشرح (لا تبقى عالقة في منتصف الفيديو)، وتظهر كافة أدوات التحكم
 *   (الجودة، سرعة التشغيل 0.5x–2x، الصوت، شريط التقديم الدقيق) كاملةً دون اقتصاص.
 * - شريط أدوات علوي ذكي يختفي تلقائياً بعد 4 ثوانٍ مع حرية اختيار (عمودي / أفقي / تلقائي / إغلاق).
 * - حماية عتادية كاملة: FLAG_SECURE + رصد Android 14/15 + علامة مائية أصلية متحركة + حجب Pop-out.
 */
public class SecureVideoActivity extends Activity {

    public static final String EXTRA_FILE_ID = "fileId";
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_EMAIL = "email";
    public static final String EXTRA_PHONE = "phone";
    public static final String EXTRA_ORIENTATION = "orientation";

    // بصمة Desktop Chrome حديثة تمنع Google Drive من عرض طبقة الموبايل المعيبة التي تحجب وسط الفيديو وتقص أزرار الإعدادات
    private static final String DESKTOP_PLAYER_UA =
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

    private FrameLayout rootLayout;
    private WebView playerWebView;
    private ProgressBar loadingSpinner;
    private LinearLayout topControlBar;
    private Button showBarPill;
    private Button btnPortrait;
    private Button btnLandscape;
    private Button btnAuto;
    private TextView watermarkText;
    private LinearLayout privacyOverlay;
    private TextView privacyTitleView;
    private TextView privacyMessageView;

    private String currentOrientationMode = "landscape";
    private String identityStamp = "";

    private Object screenCaptureCallback;
    private Object screenRecordingCallback;

    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private final Random random = new Random();

    private final Runnable autoHideToolbarTask = () -> {
        if (topControlBar != null && showBarPill != null) {
            topControlBar.setVisibility(View.GONE);
            showBarPill.setVisibility(View.VISIBLE);
        }
    };

    private final Runnable moveWatermarkTask = new Runnable() {
        @Override
        public void run() {
            repositionWatermark();
            uiHandler.postDelayed(this, 24000 + random.nextInt(12000));
        }
    };

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        enforceHardwareScreenSecurity();
        super.onCreate(savedInstanceState);

        String fileId = getIntent().getStringExtra(EXTRA_FILE_ID);
        String title = getIntent().getStringExtra(EXTRA_TITLE);
        String email = getIntent().getStringExtra(EXTRA_EMAIL);
        String phone = getIntent().getStringExtra(EXTRA_PHONE);
        String orientation = getIntent().getStringExtra(EXTRA_ORIENTATION);

        if (fileId == null || fileId.trim().isEmpty()) {
            finish();
            return;
        }

        if (orientation != null && !orientation.trim().isEmpty()) {
            currentOrientationMode = orientation.trim().toLowerCase(Locale.US);
        }
        applyOrientation(currentOrientationMode);
        enterImmersiveBars();

        String safeEmail = email != null ? email.trim() : "";
        String safePhone = phone != null ? phone.trim() : "";
        identityStamp = safePhone.isEmpty() ? safeEmail : (safeEmail + " · " + safePhone);

        rootLayout = new FrameLayout(this);
        rootLayout.setBackgroundColor(Color.BLACK);

        // 1) WebView المشغّل الصافي بكامل الشاشة
        playerWebView = new WebView(this);
        playerWebView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        playerWebView.setBackgroundColor(Color.BLACK);
        playerWebView.setLongClickable(false);
        playerWebView.setOnLongClickListener(v -> true);
        configurePlayerWebView(playerWebView);

        // 2) مؤشر التحميل الوسطي
        loadingSpinner = new ProgressBar(this);
        FrameLayout.LayoutParams spinParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
        );
        loadingSpinner.setLayoutParams(spinParams);

        // 3) حاجز علوي يمنع النقر على زر Pop-out في الزاوية العليا اليمنى من Google Drive
        View popoutBlocker = new View(this);
        FrameLayout.LayoutParams blockerParams = new FrameLayout.LayoutParams(dp(72), dp(64), Gravity.TOP | Gravity.RIGHT);
        popoutBlocker.setLayoutParams(blockerParams);
        popoutBlocker.setBackgroundColor(Color.TRANSPARENT);
        popoutBlocker.setClickable(true);
        popoutBlocker.setOnClickListener(v -> { /* محجوب لحماية الحصة */ });

        // 4) العلامة المائية المتحركة الأصلية (غير قابلة للتعطيل ولا تعيق اللمس)
        watermarkText = new TextView(this);
        watermarkText.setTextColor(Color.argb(145, 255, 255, 255));
        watermarkText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        watermarkText.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        watermarkText.setShadowLayer(3f, 1f, 1f, Color.argb(200, 0, 0, 0));
        watermarkText.setClickable(false);
        watermarkText.setFocusable(false);
        watermarkText.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        FrameLayout.LayoutParams wmParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        watermarkText.setLayoutParams(wmParams);

        // 5) شريط التحكم العلوي الذكي (يختفي تلقائياً بعد 4 ثوانٍ كي لا يحجب الشرح)
        topControlBar = buildTopControlBar(title);
        showBarPill = buildShowBarPill();

        // 6) ستار التعتيم الفوري عند رصد محاولة تصوير أو تسجيل
        privacyOverlay = buildPrivacyOverlay();

        rootLayout.addView(playerWebView);
        rootLayout.addView(loadingSpinner);
        rootLayout.addView(popoutBlocker);
        rootLayout.addView(watermarkText);
        rootLayout.addView(topControlBar);
        rootLayout.addView(showBarPill);
        rootLayout.addView(privacyOverlay);

        setContentView(rootLayout);
        registerOsCaptureDetectors();

        String previewUrl = "https://drive.google.com/file/d/" + Uri.encode(fileId.trim()) + "/preview";
        playerWebView.loadUrl(previewUrl);

        scheduleAutoHideToolbar();
        rootLayout.post(moveWatermarkTask);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configurePlayerWebView(WebView view) {
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportMultipleWindows(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setTextZoom(100);
        settings.setUserAgentString(DESKTOP_PLAYER_UA);

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(view, true);

        view.setWebChromeClient(new WebChromeClient());
        view.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return true;
                String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.US) : "";
                boolean allowed = host.endsWith(".google.com")
                        || host.equals("google.com")
                        || host.endsWith(".googleapis.com")
                        || host.endsWith(".gstatic.com")
                        || host.endsWith(".googleusercontent.com");
                return !allowed;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                super.onPageFinished(v, url);
                loadingSpinner.setVisibility(View.GONE);
                injectCleanPlayerTweaks(v);
            }
        });
    }

    /**
     * يحقن تحسينات خفيفة وآمنة في صفحة مشغّل Google Drive لإخفاء زر الفتح الخارجي (Pop-out)،
     * وضبط عرض المشغّل الافتراضي (640px في الوضع العمودي و device-width في الوضع الأفقي)
     * كي تظهر كافة أزرار المشغّل (السرعة، الجودة، الصوت، شريط التقديم) دون أي اقتصاص.
     */
    private void injectCleanPlayerTweaks(WebView view) {
        boolean isPortrait = getResources().getConfiguration().orientation == Configuration.ORIENTATION_PORTRAIT;
        String vpContent = isPortrait
                ? "width=640, user-scalable=no"
                : "width=device-width, initial-scale=1.0, user-scalable=no";
        String js = "(function(){"
                + "try{"
                + "  var vp = document.querySelector('meta[name=\"viewport\"]');"
                + "  if(!vp){ vp = document.createElement('meta'); vp.name = 'viewport'; document.head.appendChild(vp); }"
                + "  vp.setAttribute('content', '" + vpContent + "');"
                + "  var st = document.getElementById('eduvault-drive-clean');"
                + "  if(!st){"
                + "    st = document.createElement('style');"
                + "    st.id = 'eduvault-drive-clean';"
                + "    st.textContent = '"
                + "      html, body { background:#000 !important; margin:0 !important; padding:0 !important; overflow:hidden !important; width:100% !important; height:100% !important; }"
                + "      .ndfHFb-c4YZDc-Wrql6b, [data-tooltip*=\"Pop-out\"], [aria-label*=\"Pop-out\"], [aria-label*=\"نافذة جديدة\"] { display:none !important; visibility:hidden !important; pointer-events:none !important; }"
                + "    ';"
                + "    (document.head || document.documentElement).appendChild(st);"
                + "  }"
                + "}catch(e){}"
                + "})();";
        view.evaluateJavascript(js, null);
    }

    private LinearLayout buildTopControlBar(String title) {
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        bar.setBackgroundColor(Color.argb(215, 10, 24, 21));
        bar.setPadding(dp(10), dp(8), dp(10), dp(8));

        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.TOP
        );
        bar.setLayoutParams(params);

        btnPortrait = createBarChip("عمودي", () -> {
            applyOrientation("portrait");
            scheduleAutoHideToolbar();
        });
        btnLandscape = createBarChip("أفقي", () -> {
            applyOrientation("landscape");
            scheduleAutoHideToolbar();
        });
        btnAuto = createBarChip("تلقائي", () -> {
            applyOrientation("auto");
            scheduleAutoHideToolbar();
        });

        Button btnHide = createBarChip("إخفاء", () -> {
            uiHandler.removeCallbacks(autoHideToolbarTask);
            autoHideToolbarTask.run();
        });

        Button btnClose = new Button(this);
        btnClose.setText("✕ إغلاق");
        btnClose.setAllCaps(false);
        btnClose.setTextColor(Color.WHITE);
        btnClose.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        btnClose.setTypeface(Typeface.DEFAULT_BOLD);
        btnClose.setBackground(makeRoundedBg(Color.parseColor("#DC2626"), Color.TRANSPARENT, dp(8)));
        btnClose.setPadding(dp(12), dp(4), dp(12), dp(4));
        btnClose.setMinHeight(dp(34));
        btnClose.setMinimumHeight(dp(34));
        btnClose.setMinWidth(0);
        btnClose.setMinimumWidth(0);
        btnClose.setOnClickListener(v -> finish());

        LinearLayout.LayoutParams spacerParams = new LinearLayout.LayoutParams(0, 1, 1f);
        View spacer = new View(this);
        spacer.setLayoutParams(spacerParams);

        bar.addView(btnPortrait);
        bar.addView(btnLandscape);
        bar.addView(btnAuto);
        bar.addView(spacer);
        bar.addView(btnHide);
        bar.addView(btnClose);

        updateOrientationButtonsUi();
        return bar;
    }

    private Button buildShowBarPill() {
        Button pill = new Button(this);
        pill.setText("⚙ أدوات الشاشة");
        pill.setAllCaps(false);
        pill.setTextColor(Color.parseColor("#D4EF58"));
        pill.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        pill.setTypeface(Typeface.DEFAULT_BOLD);
        pill.setBackground(makeRoundedBg(Color.argb(175, 10, 24, 21), Color.argb(140, 212, 239, 88), dp(18)));
        pill.setPadding(dp(12), dp(4), dp(12), dp(4));
        pill.setMinHeight(dp(32));
        pill.setMinimumHeight(dp(32));
        pill.setMinWidth(0);
        pill.setMinimumWidth(0);
        pill.setVisibility(View.GONE);

        // يوضع في الزاوية العليا اليسرى بعيداً تماماً عن وسط الفيديو وعن شريط أزرار المشغّل السفلي
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.TOP | Gravity.LEFT
        );
        params.setMargins(dp(10), dp(10), dp(10), dp(10));
        pill.setLayoutParams(params);

        pill.setOnClickListener(v -> {
            pill.setVisibility(View.GONE);
            topControlBar.setVisibility(View.VISIBLE);
            scheduleAutoHideToolbar();
        });
        return pill;
    }

    private Button createBarChip(String label, Runnable onClick) {
        Button btn = new Button(this);
        btn.setText(label);
        btn.setAllCaps(false);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        btn.setTypeface(Typeface.DEFAULT_BOLD);
        btn.setPadding(dp(10), dp(4), dp(10), dp(4));
        btn.setMinHeight(dp(34));
        btn.setMinimumHeight(dp(34));
        btn.setMinWidth(0);
        btn.setMinimumWidth(0);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        lp.setMarginEnd(dp(6));
        btn.setLayoutParams(lp);
        btn.setOnClickListener(v -> onClick.run());
        return btn;
    }

    private void updateOrientationButtonsUi() {
        if (btnPortrait == null || btnLandscape == null || btnAuto == null) return;
        styleChip(btnPortrait, "portrait".equals(currentOrientationMode));
        styleChip(btnLandscape, "landscape".equals(currentOrientationMode));
        styleChip(btnAuto, "auto".equals(currentOrientationMode));
    }

    private void styleChip(Button btn, boolean active) {
        if (active) {
            btn.setBackground(makeRoundedBg(Color.parseColor("#D4EF58"), Color.parseColor("#D4EF58"), dp(8)));
            btn.setTextColor(Color.parseColor("#0F231F"));
        } else {
            btn.setBackground(makeRoundedBg(Color.argb(45, 255, 255, 255), Color.argb(90, 255, 255, 255), dp(8)));
            btn.setTextColor(Color.parseColor("#F4F7F5"));
        }
    }

    private GradientDrawable makeRoundedBg(int fillColor, int strokeColor, int radiusPx) {
        GradientDrawable gd = new GradientDrawable();
        gd.setColor(fillColor);
        gd.setCornerRadius(radiusPx);
        if (strokeColor != Color.TRANSPARENT) {
            gd.setStroke(dp(1), strokeColor);
        }
        return gd;
    }

    private void applyOrientation(String mode) {
        currentOrientationMode = mode != null ? mode.toLowerCase(Locale.US) : "landscape";
        if ("portrait".equals(currentOrientationMode)) {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        } else if ("auto".equals(currentOrientationMode)) {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR);
        } else {
            currentOrientationMode = "landscape";
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
        }
        updateOrientationButtonsUi();
        enterImmersiveBars();
        enforceHardwareScreenSecurity();
    }

    private void scheduleAutoHideToolbar() {
        uiHandler.removeCallbacks(autoHideToolbarTask);
        uiHandler.postDelayed(autoHideToolbarTask, 4500);
    }

    private void repositionWatermark() {
        if (rootLayout == null || watermarkText == null || identityStamp.isEmpty()) return;
        int w = rootLayout.getWidth();
        int h = rootLayout.getHeight();
        if (w <= 0 || h <= 0) return;

        String clock = new SimpleDateFormat("HH:mm:ss", Locale.US).format(new Date());
        watermarkText.setText(identityStamp + " · " + clock);

        int marginX = Math.max(dp(16), w / 10);
        int maxX = Math.max(marginX + 1, w - dp(210));
        int minY = dp(52);
        int maxY = Math.max(minY + 1, h - dp(86));

        int left = marginX + random.nextInt(Math.max(1, maxX - marginX));
        int top = minY + random.nextInt(Math.max(1, maxY - minY));

        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) watermarkText.getLayoutParams();
        lp.leftMargin = left;
        lp.topMargin = top;
        watermarkText.setLayoutParams(lp);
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
        overlay.setPadding(dp(28), dp(28), dp(28), dp(28));
        overlay.setVisibility(View.GONE);
        overlay.setClickable(true);

        privacyTitleView = new TextView(this);
        privacyTitleView.setText("تم إيقاف عرض الحصة لحماية المحتوى");
        privacyTitleView.setTextColor(Color.parseColor("#D4EF58"));
        privacyTitleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 19f);
        privacyTitleView.setTypeface(Typeface.DEFAULT_BOLD);
        privacyTitleView.setGravity(Gravity.CENTER);

        privacyMessageView = new TextView(this);
        privacyMessageView.setText("يُمنع تسجيل الشاشة أو التقاط الصور أو مشاركة العرض.");
        privacyMessageView.setTextColor(Color.parseColor("#F4F7F5"));
        privacyMessageView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
        privacyMessageView.setGravity(Gravity.CENTER);
        privacyMessageView.setPadding(0, dp(12), 0, dp(20));

        Button closeBtn = new Button(this);
        closeBtn.setText("العودة للحصة");
        closeBtn.setBackgroundColor(Color.parseColor("#D4EF58"));
        closeBtn.setTextColor(Color.parseColor("#0F231F"));
        closeBtn.setOnClickListener(v -> privacyOverlay.setVisibility(View.GONE));

        overlay.addView(privacyTitleView);
        overlay.addView(privacyMessageView);
        overlay.addView(closeBtn);
        return overlay;
    }

    private void registerOsCaptureDetectors() {
        if (Build.VERSION.SDK_INT >= 34) {
            screenCaptureCallback = Api34CaptureHelper.register(this, () -> {
                privacyTitleView.setText("تم حظر محاولة التقاط الشاشة");
                privacyMessageView.setText("نظام الحماية منع تصوير الشاشة أثناء عرض الحصة.");
                privacyOverlay.setVisibility(View.VISIBLE);
            });
        }
        if (Build.VERSION.SDK_INT >= 35) {
            screenRecordingCallback = Api35RecordingHelper.register(this, isRecording -> {
                if (isRecording) {
                    privacyTitleView.setText("تم رصد تسجيل أو مشاركة شاشة نشطة!");
                    privacyMessageView.setText("أوقف برنامج تسجيل/مشاركة الشاشة فوراً لاستكمال المشاهدة.");
                    privacyOverlay.setVisibility(View.VISIBLE);
                } else {
                    privacyOverlay.setVisibility(View.GONE);
                }
            });
        }
    }

    private void enforceHardwareScreenSecurity() {
        getWindow().setFlags(
                WindowManager.LayoutParams.FLAG_SECURE,
                WindowManager.LayoutParams.FLAG_SECURE
        );
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    private void enterImmersiveBars() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
        );
    }

    @Override
    public void onProvideAssistData(Bundle data) {
        if (data != null) data.clear();
    }

    @Override
    public void onProvideAssistContent(AssistContent outContent) {
        if (outContent != null) {
            outContent.setWebUri(null);
            outContent.setStructuredData(null);
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        enforceHardwareScreenSecurity();
        enterImmersiveBars();
        if (playerWebView != null) {
            playerWebView.post(() -> injectCleanPlayerTweaks(playerWebView));
        }
        rootLayout.post(this::repositionWatermark);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            enforceHardwareScreenSecurity();
            enterImmersiveBars();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        enforceHardwareScreenSecurity();
        enterImmersiveBars();
        if (playerWebView != null) playerWebView.onResume();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (playerWebView != null) playerWebView.onPause();
    }

    @Override
    protected void onDestroy() {
        uiHandler.removeCallbacksAndMessages(null);
        if (Build.VERSION.SDK_INT >= 34 && screenCaptureCallback != null) {
            Api34CaptureHelper.unregister(this, screenCaptureCallback);
        }
        if (Build.VERSION.SDK_INT >= 35 && screenRecordingCallback != null) {
            Api35RecordingHelper.unregister(this, screenRecordingCallback);
        }
        if (playerWebView != null) {
            playerWebView.destroy();
        }
        super.onDestroy();
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                getResources().getDisplayMetrics()
        ));
    }
}
