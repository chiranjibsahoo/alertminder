package com.ecreation.alertminder;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentValues;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import java.util.HashMap;
import java.util.Map;

public class MainActivity extends Activity implements View.OnClickListener, DialogInterface.OnClickListener, DownloadListener {
    private static final String PREFS_NAME = "AlertMinderPrefs";
    private static final String KEY_SERVER_URL = "server_url";
    private static final int FILE_CHOOSER_REQ = 1001;
    private static final int ID_BTN_CONFIG = 2001;
    private static final int ID_BTN_RETRY = 2002;

    private WebView webView;
    private ProgressBar progressBar;
    private LinearLayout errorOverlay;
    private EditText activeDialogInput;
    private ValueCallback<Uri[]> filePathCallback;
    private Uri pendingCameraUri;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.setStatusBarColor(Color.parseColor("#2563EB"));

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#F3F6FF"));

        webView = new WebView(this);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        FrameLayout.LayoutParams pbParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 8
        );
        pbParams.gravity = Gravity.TOP;
        root.addView(progressBar, pbParams);

        errorOverlay = buildOfflineConfigView();
        errorOverlay.setVisibility(View.GONE);
        root.addView(errorOverlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        setContentView(root);
        configureWebView();
        loadConfiguredServer();
    }

    private String getSavedServerUrl() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        return prefs.getString(KEY_SERVER_URL, getString(R.string.default_server_url));
    }

    private void saveServerUrl(String url) {
        String clean = url.trim();
        if (clean.endsWith("/")) {
            clean = clean.substring(0, clean.length() - 1);
        }
        getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                .edit()
                .putString(KEY_SERVER_URL, clean)
                .apply();
    }

    public void loadConfiguredServer() {
        errorOverlay.setVisibility(View.GONE);
        Map<String, String> headers = new HashMap<String, String>();
        headers.put("X-Client-Platform", "apk");
        webView.loadUrl(getSavedServerUrl() + "/", headers);
    }

    WebView getWebView() { return webView; }
    ProgressBar getProgressBar() { return progressBar; }
    LinearLayout getErrorOverlay() { return errorOverlay; }
    void setFilePathCallback(ValueCallback<Uri[]> cb) { this.filePathCallback = cb; }
    void setPendingCameraUri(Uri uri) { this.pendingCameraUri = uri; }
    int getFileChooserReqCode() { return FILE_CHOOSER_REQ; }

    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setAllowFileAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setUserAgentString(settings.getUserAgentString() + " AlertMinderAPK/2.1");
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new AppWebViewClient(this));
        webView.setWebChromeClient(new AppWebChromeClient(this));
        webView.setDownloadListener(this);
    }

    private LinearLayout buildOfflineConfigView() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(Color.parseColor("#F8FAFC"));
        box.setPadding(64, 64, 64, 64);

        TextView title = new TextView(this);
        title.setText("AlertMinder Mobile Sync");
        title.setTextSize(22);
        title.setTextColor(Color.parseColor("#0F172A"));
        box.addView(title);

        TextView sub = new TextView(this);
        sub.setText("\nConnect to your AlertMinder Cloud / Server URL to sync your User ID, Password, Bills & Quick Alerts:\n");
        sub.setTextSize(14);
        sub.setTextColor(Color.parseColor("#475569"));
        box.addView(sub);

        Button configBtn = new Button(this);
        configBtn.setId(ID_BTN_CONFIG);
        configBtn.setText("Set Cloud / Server URL");
        configBtn.setBackgroundColor(Color.parseColor("#2563EB"));
        configBtn.setTextColor(Color.WHITE);
        configBtn.setOnClickListener(this);
        box.addView(configBtn);

        Button retryBtn = new Button(this);
        retryBtn.setId(ID_BTN_RETRY);
        retryBtn.setText("Retry Connection");
        retryBtn.setOnClickListener(this);
        box.addView(retryBtn);

        TextView credit = new TextView(this);
        credit.setText("\nDeveloped by E-Creation IT Solution");
        credit.setTextSize(12);
        credit.setGravity(Gravity.CENTER);
        credit.setTextColor(Color.parseColor("#64748B"));
        box.addView(credit);

        return box;
    }

    @Override
    public void onClick(View v) {
        if (v.getId() == ID_BTN_CONFIG) {
            showServerDialog();
        } else if (v.getId() == ID_BTN_RETRY) {
            loadConfiguredServer();
        }
    }

    private void showServerDialog() {
        activeDialogInput = new EditText(this);
        activeDialogInput.setText(getSavedServerUrl());
        new AlertDialog.Builder(this)
                .setTitle("AlertMinder Cloud URL")
                .setMessage("Enter your deployed Vercel URL (https://...) or local Wi-Fi IP:")
                .setView(activeDialogInput)
                .setPositiveButton("Save & Connect", this)
                .setNegativeButton("Cancel", null)
                .show();
    }

    @Override
    public void onClick(DialogInterface dialog, int which) {
        if (activeDialogInput != null) {
            saveServerUrl(activeDialogInput.getText().toString());
            loadConfiguredServer();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQ && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK) {
                if (data != null && (data.getData() != null || data.getClipData() != null)) {
                    results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
                } else if (pendingCameraUri != null) {
                    results = new Uri[] { pendingCameraUri };
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
            pendingCameraUri = null;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}

class AppWebViewClient extends WebViewClient {
    private final MainActivity hostActivity;

    AppWebViewClient(MainActivity activity) {
        this.hostActivity = activity;
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        Uri uri = request.getUrl();
        String scheme = uri.getScheme() != null ? uri.getScheme() : "";
        String host = uri.getHost() != null ? uri.getHost() : "";

        if (!scheme.equals("http") && !scheme.equals("https")) {
            try {
                hostActivity.startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (Exception ignored) {
            }
            return true;
        }

        if (host.contains("wa.me") || host.contains("whatsapp.com") || host.contains("ecreationitsolution.com")) {
            try {
                hostActivity.startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (Exception ignored) {
            }
            return true;
        }
        return false;
    }

    @Override
    public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        if (request.isForMainFrame()) {
            hostActivity.getErrorOverlay().setVisibility(View.VISIBLE);
        }
    }
}

class AppWebChromeClient extends WebChromeClient {
    private final MainActivity hostActivity;

    AppWebChromeClient(MainActivity activity) {
        this.hostActivity = activity;
    }

    @Override
    public void onProgressChanged(WebView view, int newProgress) {
        if (newProgress >= 100) {
            hostActivity.getProgressBar().setVisibility(View.GONE);
        } else {
            hostActivity.getProgressBar().setVisibility(View.VISIBLE);
            hostActivity.getProgressBar().setProgress(newProgress);
        }
    }

    @Override
    public boolean onShowFileChooser(
            WebView webView,
            ValueCallback<Uri[]> callback,
            FileChooserParams fileChooserParams
    ) {
        hostActivity.setFilePathCallback(callback);
        hostActivity.setPendingCameraUri(null);

        Intent fileIntent = fileChooserParams.createIntent();
        Intent cameraIntent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
        Uri photoUri = null;
        try {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Images.Media.DISPLAY_NAME, "AlertMinder_Scan_" + System.currentTimeMillis() + ".jpg");
            values.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            photoUri = hostActivity.getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
            if (photoUri != null) {
                hostActivity.setPendingCameraUri(photoUri);
                cameraIntent.putExtra(MediaStore.EXTRA_OUTPUT, photoUri);
            }
        } catch (Exception ignored) {
            photoUri = null;
        }

        try {
            if (fileChooserParams.isCaptureEnabled() && photoUri != null) {
                hostActivity.startActivityForResult(cameraIntent, hostActivity.getFileChooserReqCode());
            } else if (photoUri != null) {
                Intent chooser = Intent.createChooser(fileIntent, "Scan with Camera or Choose File");
                chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] { cameraIntent });
                hostActivity.startActivityForResult(chooser, hostActivity.getFileChooserReqCode());
            } else {
                hostActivity.startActivityForResult(fileIntent, hostActivity.getFileChooserReqCode());
            }
        } catch (Exception e) {
            hostActivity.setFilePathCallback(null);
            hostActivity.setPendingCameraUri(null);
            return false;
        }
        return true;
    }
}
