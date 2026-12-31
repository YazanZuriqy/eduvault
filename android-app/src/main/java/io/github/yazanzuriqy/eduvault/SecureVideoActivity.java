package io.github.yazanzuriqy.eduvault;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.assist.AssistContent;
import android.content.Context;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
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
 * مشغّل الفيديو الأصلي المعزول والمحمي لتطبيق EduVault (متوافق مع معايير cross-platform-video-player + videojs-ui):
 * - Activity مستقلة تماماً فوق التطبيق فلا يتغير تخطيط صفحات المنصة أبداً عند التدوير أو الإغلاق.
 * - بصمة Desktop Chrome + ضبط عرض افتراضي (640px عمودياً و device-width أفقياً) لمنع اقتصاص أزرار
 *   السرعة والجودة ومنع بقاء أزرار الموبايل عالقة في منتصف الفيديو.
 * - إيماءات لمس ذكية غير متعارضة مع شريط التحكم:
 *     * سحب عمودي على الجانب الأيسر للتحكم بالسطوع (Brightness) مع مؤشر HUD حي.
 *     * سحب عمودي على الجانب الأيمن للتحكم بمستوى الصوت (Volume) مع مؤشر HUD حي.
 * - زر قفل الشاشة (Screen Touch Lock) لمنع اللمس غير المقصود أثناء متابعة الشرح.
 * - شريط علوي بتدرّج Scrim سينمائي يختفي تلقائياً بعد 4.5 ثوانٍ مع اختيار (عمودي / أفقي / تلقائي / قفل / إغلاق).
 * - حماية عتادية كاملة: FLAG_SECURE + رصد Android 14/15 + علامة مائية أصلية متحركة + حجب Pop-out.
 */
public class SecureVideoActivity extends Activity {

    public static final String EXTRA_FILE_ID = "fileId";
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_EMAIL = "email";
    public static final String EXTRA_PHONE = "phone";
    public static final String EXTRA_ORIENTATION = "orientation";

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
    private TextView gestureHudBadge;
    private View touchLockOverlay;
    private Button unlockScreenBtn;
    private LinearLayout privacyOverlay;
    private TextView privacyTitleView;
    private TextView privacyMessageView;

    private AudioManager audioManager;
    private String currentOrientationMode = "landscape";
    private String identityStamp = "";
    private boolean isTouchLocked = false;

    // حالة إيماءات السحب العمودي (سطوع / صوت)
    private float downX = 0f;
    private float downY = 0f;
    private int gestureMode = 0; // 0 = none, 1 = brightness (left), 2 = volume (right)
    private float startBrightness = 0.6f;
    private int startVolume = 5;
    private int maxVolume = 15;
    private boolean gestureEligible = false;

    private Object screenCaptureCallback;
    private Object screenRecordingCallback;

    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private final Random random = new Random();

    private final Runnable autoHideToolbarTask = () -> {
        if (isTouchLocked) return;
        if (topControlBar != null && showBarPill != null) {
            topControlBar.animate().alpha(0f).setDuration(180).withEndAction(() -> {
                topControlBar.setVisibility(View.GONE);
                topControlBar.setAlpha(1f);
                if (!isTouchLocked) {
                    showBarPill.setVisibility(View.VISIBLE);
                }
            }).start();
        }
    };

    private final Runnable hideGestureHudTask = () -> {
        if (gestureHudBadge != null) {
            gestureHudBadge.animate().alpha(0f).setDuration(180).withEndAction(() -> {
                gestureHudBadge.setVisibility(View.GONE);
                gestureHudBadge.setAlpha(1f);
            }).start();
        }
    };

    private final Runnable dimUnlockBtnTask = () -> {
        if (unlockScreenBtn != null && isTouchLocked) {
            unlockScreenBtn.animate().alpha(0.28f).setDuration(240).start();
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

        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (audioManager != null) {
            maxVolume = Math.max(1, audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        }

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
        loadingSpinner.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
        ));

        // 3) حاجز علوي يمنع النقر على زر Pop-out في الزاوية العليا اليمنى من Google Drive
        View popoutBlocker = new View(this);
        FrameLayout.LayoutParams blockerParams = new FrameLayout.LayoutParams(dp(72), dp(64), Gravity.TOP | Gravity.RIGHT);
        popoutBlocker.setLayoutParams(blockerParams);
        popoutBlocker.setBackgroundColor(Color.TRANSPARENT);
        popoutBlocker.setClickable(true);
        popoutBlocker.setOnClickListener(v -> { /* محجوب لحماية الحصة */ });

        // 4) العلامة المائية المتحركة الأصلية
        watermarkText = new TextView(this);
        watermarkText.setTextColor(Color.argb(145, 255, 255, 255));
        watermarkText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        watermarkText.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        watermarkText.setShadowLayer(3f, 1f, 1f, Color.argb(200, 0, 0, 0));
        watermarkText.setClickable(false);
        watermarkText.setFocusable(false);
        watermarkText.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        watermarkText.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        ));

        // 5) مؤشر HUD اللحظي للسطوع والصوت (Video.js UI: تباين عالٍ على خلفية داكنة شبه شفافة)
        gestureHudBadge = buildGestureHudBadge();

        // 6) طبقة قفل اللمس لمنع اللمس غير المقصود
        touchLockOverlay = new View(this);
        touchLockOverlay.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        touchLockOverlay.setBackgroundColor(Color.TRANSPARENT);
        touchLockOverlay.setClickable(true);
        touchLockOverlay.setVisibility(View.GONE);
        touchLockOverlay.setOnClickListener(v -> revealUnlockButtonTemporarily());

        unlockScreenBtn = buildUnlockButton();

        // 7) شريط التحكم العلوي بتدرّج Scrim يختفي تلقائياً
        topControlBar = buildTopControlBar(title);
        showBarPill = buildShowBarPill();

        // 8) ستار التعتيم الفوري عند رصد محاولة تصوير أو تسجيل
        privacyOverlay = buildPrivacyOverlay();

        rootLayout.addView(playerWebView);
        rootLayout.addView(loadingSpinner);
        rootLayout.addView(popoutBlocker);
        rootLayout.addView(watermarkText);
        rootLayout.addView(gestureHudBadge);
        rootLayout.addView(touchLockOverlay);
        rootLayout.addView(unlockScreenBtn);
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

    /**
     * معالجة إيماءات السحب العمودي الذكية للسطوع (يسار الشاشة) والصوت (يمين الشاشة)
     * دون التداخل مع النقر العادي أو شريط التحكم العلوي أو شريط التقديم السفلي.
     */
    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        if (isTouchLocked || (privacyOverlay != null && privacyOverlay.getVisibility() == View.VISIBLE)) {
            return super.dispatchTouchEvent(ev);
        }

        int width = rootLayout != null ? rootLayout.getWidth() : 0;
        int height = rootLayout != null ? rootLayout.getHeight() : 0;
        if (width <= 0 || height <= 0) {
            return super.dispatchTouchEvent(ev);
        }

        int action = ev.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) {
            downX = ev.getX();
            downY = ev.getY();
            gestureMode = 0;

            // استثناء منطقة الشريط العلوي (56dp) ومنطقة شريط المشغّل السفلي (76dp)
            boolean inVerticalSafeZone = downY > dp(56) && downY < (height - dp(76));
            boolean inEdgeZone = downX < (width * 0.36f) || downX > (width * 0.64f);
            gestureEligible = inVerticalSafeZone && inEdgeZone;

            if (gestureEligible) {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                startBrightness = lp.screenBrightness >= 0f ? lp.screenBrightness : 0.6f;
                if (audioManager != null) {
                    startVolume = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC);
                }
            }
            return super.dispatchTouchEvent(ev);
        }

        if (action == MotionEvent.ACTION_MOVE && gestureEligible) {
            float dx = ev.getX() - downX;
            float dy = downY - ev.getY(); // للأعلى = موجب

            if (gestureMode == 0) {
                if (Math.abs(dy) > dp(24) && Math.abs(dy) > Math.abs(dx) * 1.8f) {
                    gestureMode = downX < (width * 0.5f) ? 1 : 2;
                    // إلغاء لمسة WebView حتى لا يفتح قائمة أو يغيّر وقت الفيديو أثناء السحب
                    MotionEvent cancel = MotionEvent.obtain(ev);
                    cancel.setAction(MotionEvent.ACTION_CANCEL);
                    super.dispatchTouchEvent(cancel);
                    cancel.recycle();
                } else {
                    return super.dispatchTouchEvent(ev);
                }
            }

            float usableSpan = Math.max(dp(140), height * 0.55f);
            float deltaRatio = dy / usableSpan;

            if (gestureMode == 1) {
                // التحكم بالسطوع (الجانب الأيسر)
                float nextBrightness = Math.max(0.05f, Math.min(1.0f, startBrightness + deltaRatio));
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                lp.screenBrightness = nextBrightness;
                getWindow().setAttributes(lp);
                showGestureHud("☀  السطوع  " + Math.round(nextBrightness * 100) + "%");
                return true;
            } else if (gestureMode == 2 && audioManager != null) {
                // التحكم بمستوى الصوت (الجانب الأيمن)
                int deltaVol = Math.round(deltaRatio * maxVolume);
                int nextVol = Math.max(0, Math.min(maxVolume, startVolume + deltaVol));
                audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, nextVol, 0);
                int pct = Math.round((nextVol * 100f) / maxVolume);
                showGestureHud((nextVol == 0 ? "🔇  صامت  0%" : "🔊  الصوت  " + pct + "%"));
                return true;
            }
        }

        if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
            boolean consumed = gestureMode != 0;
            gestureMode = 0;
            gestureEligible = false;
            if (consumed) return true;
        }

        return super.dispatchTouchEvent(ev);
    }

    private void showGestureHud(String text) {
        if (gestureHudBadge == null) return;
        uiHandler.removeCallbacks(hideGestureHudTask);
        gestureHudBadge.animate().cancel();
        gestureHudBadge.setAlpha(1f);
        gestureHudBadge.setText(text);
        gestureHudBadge.setVisibility(View.VISIBLE);
        uiHandler.postDelayed(hideGestureHudTask, 950);
    }

    private TextView buildGestureHudBadge() {
        TextView tv = new TextView(this);
        tv.setTextColor(Color.WHITE);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f);
        tv.setTypeface(Typeface.DEFAULT_BOLD);
        tv.setGravity(Gravity.CENTER);
        tv.setBackground(makeRoundedBg(Color.argb(215, 10, 24, 21), Color.argb(140, 212, 239, 88), dp(14)));
        tv.setPadding(dp(20), dp(11), dp(20), dp(11));
        tv.setVisibility(View.GONE);
        tv.setClickable(false);
        tv.setFocusable(false);
        tv.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
        ));
        return tv;
    }

    private Button buildUnlockButton() {
        Button btn = new Button(this);
        btn.setText("🔓 فتح قفل الشاشة");
        btn.setAllCaps(false);
        btn.setTextColor(Color.parseColor("#0F231F"));
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        btn.setTypeface(Typeface.DEFAULT_BOLD);
        btn.setBackground(makeRoundedBg(Color.parseColor("#D4EF58"), Color.parseColor("#0F231F"), dp(20)));
        btn.setPadding(dp(14), dp(6), dp(14), dp(6));
        btn.setMinHeight(dp(40));
        btn.setMinimumHeight(dp(40));
        btn.setVisibility(View.GONE);

        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.TOP | Gravity.LEFT
        );
        lp.setMargins(dp(12), dp(12), dp(12), dp(12));
        btn.setLayoutParams(lp);
        btn.setOnClickListener(v -> setTouchLocked(false));
        return btn;
    }

    private void setTouchLocked(boolean locked) {
        isTouchLocked = locked;
        uiHandler.removeCallbacks(autoHideToolbarTask);
        uiHandler.removeCallbacks(dimUnlockBtnTask);

        if (locked) {
            topControlBar.setVisibility(View.GONE);
            showBarPill.setVisibility(View.GONE);
            touchLockOverlay.setVisibility(View.VISIBLE);
            unlockScreenBtn.setAlpha(1f);
            unlockScreenBtn.setVisibility(View.VISIBLE);
            showGestureHud("🔒  تم قفل الشاشة لمنع اللمس غير المقصود");
            uiHandler.postDelayed(dimUnlockBtnTask, 2800);
        } else {
            touchLockOverlay.setVisibility(View.GONE);
            unlockScreenBtn.setVisibility(View.GONE);
            topControlBar.setAlpha(1f);
            topControlBar.setVisibility(View.VISIBLE);
            showGestureHud("🔓  تم فتح القفل");
            scheduleAutoHideToolbar();
        }
    }

    private void revealUnlockButtonTemporarily() {
        if (!isTouchLocked || unlockScreenBtn == null) return;
        uiHandler.removeCallbacks(dimUnlockBtnTask);
        unlockScreenBtn.animate().alpha(1f).setDuration(140).start();
        uiHandler.postDelayed(dimUnlockBtnTask, 2800);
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

        // تدرّج Scrim سينمائي (حسب معايير videojs-ui) يضمن وضوح الأزرار فوق الخلفيات الفاتحة والداكنة
        GradientDrawable scrim = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{Color.argb(230, 8, 20, 17), Color.argb(135, 8, 20, 17), Color.TRANSPARENT}
        );
        bar.setBackground(scrim);
        bar.setPadding(dp(10), dp(8), dp(10), dp(14));

        bar.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.TOP
        ));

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

        Button btnLock = createBarChip("🔒 قفل", () -> setTouchLocked(true));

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
        btnClose.setPadding(dp(11), dp(4), dp(11), dp(4));
        btnClose.setMinHeight(dp(36));
        btnClose.setMinimumHeight(dp(36));
        btnClose.setMinWidth(0);
        btnClose.setMinimumWidth(0);
        btnClose.setOnClickListener(v -> finish());

        View spacer = new View(this);
        spacer.setLayoutParams(new LinearLayout.LayoutParams(0, 1, 1f));

        bar.addView(btnPortrait);
        bar.addView(btnLandscape);
        bar.addView(btnAuto);
        bar.addView(btnLock);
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
        pill.setBackground(makeRoundedBg(Color.argb(170, 10, 24, 21), Color.argb(140, 212, 239, 88), dp(18)));
        pill.setPadding(dp(12), dp(4), dp(12), dp(4));
        pill.setMinHeight(dp(34));
        pill.setMinimumHeight(dp(34));
        pill.setMinWidth(0);
        pill.setMinimumWidth(0);
        pill.setVisibility(View.GONE);

        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.TOP | Gravity.LEFT
        );
        params.setMargins(dp(10), dp(10), dp(10), dp(10));
        pill.setLayoutParams(params);

        pill.setOnClickListener(v -> {
            pill.setVisibility(View.GONE);
            topControlBar.setAlpha(1f);
            topControlBar.setVisibility(View.VISIBLE);
            scheduleAutoHideToolbar();
        });
        return pill;
    }

    private Button createBarChip(String label, Runnable onClick) {
        Button btn = new Button(this);
        btn.setText(label);
        btn.setAllCaps(false);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        btn.setTypeface(Typeface.DEFAULT_BOLD);
        btn.setPadding(dp(9), dp(4), dp(9), dp(4));
        btn.setMinHeight(dp(36));
        btn.setMinimumHeight(dp(36));
        btn.setMinWidth(0);
        btn.setMinimumWidth(0);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        lp.setMarginEnd(dp(5));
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
            btn.setBackground(makeRoundedBg(Color.argb(65, 10, 24, 21), Color.argb(110, 255, 255, 255), dp(8)));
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
    public void onBackPressed() {
        if (isTouchLocked) {
            revealUnlockButtonTemporarily();
            showGestureHud("🔒  افتح قفل الشاشة أولاً للخروج");
            return;
        }
        super.onBackPressed();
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
