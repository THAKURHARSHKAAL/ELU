package com.elu.app;

import android.annotation.SuppressLint;
import android.app.Dialog;
import android.graphics.Color;
import android.net.Uri;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Opens YouTube inside ELU. When a video is open, a button brings its link to the room. */
@CapacitorPlugin(name = "EluWatch")
public class WatchPlugin extends Plugin {
    private Dialog dialog;

    @PluginMethod
    public void pick(PluginCall call) {
        getActivity().runOnUiThread(() -> open(call));
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void open(PluginCall call) {
        if (dialog != null) { call.resolve(new JSObject()); return; }
        JSObject result = new JSObject();
        dialog = new Dialog(getActivity(), android.R.style.Theme_Black_NoTitleBar);
        LinearLayout box = new LinearLayout(getActivity());
        box.setOrientation(LinearLayout.VERTICAL);
        box.setBackgroundColor(Color.parseColor("#17303F"));

        Button close = new Button(getActivity());
        close.setText("✕");
        close.setTextColor(Color.WHITE);
        close.setBackgroundColor(Color.TRANSPARENT);
        close.setOnClickListener(v -> dialog.dismiss());
        LinearLayout.LayoutParams end = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        end.gravity = Gravity.END;
        box.addView(close, end);

        WebView web = new WebView(getActivity());
        box.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        Button play = new Button(getActivity());
        play.setText(call.getString("button", "Play in the room"));
        play.setTextColor(Color.parseColor("#17303F"));
        play.setBackgroundColor(Color.parseColor("#8EE9D8"));
        play.setVisibility(View.GONE);
        play.setOnClickListener(v -> {
            result.put("url", web.getUrl());
            result.put("title", web.getTitle());
            dialog.dismiss();
        });
        box.addView(play, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return request.isForMainFrame() && !allowed(request.getUrl());
            }

            // YouTube changes its address without loading a new page.
            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                Uri uri = Uri.parse(url);
                String path = uri.getPath() == null ? "" : uri.getPath();
                boolean video = isYouTube(uri) && ((path.equals("/watch") && uri.getQueryParameter("v") != null) || path.startsWith("/shorts/"));
                play.setVisibility(video ? View.VISIBLE : View.GONE);
            }
        });
        dialog.setOnKeyListener((d, code, event) -> {
            if (code != KeyEvent.KEYCODE_BACK || !web.canGoBack()) return false;
            if (event.getAction() == KeyEvent.ACTION_UP) web.goBack();
            return true;
        });
        dialog.setOnDismissListener(d -> {
            box.removeView(web);
            web.destroy();
            dialog = null;
            call.resolve(result);
        });
        ViewCompat.setOnApplyWindowInsetsListener(box, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        dialog.setContentView(box);
        dialog.getWindow().setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        dialog.show();
        web.loadUrl("https://m.youtube.com/");
    }

    private static boolean ends(Uri uri, String site) {
        String host = uri.getHost();
        return host != null && (host.equals(site) || host.endsWith("." + site));
    }

    private static boolean isYouTube(Uri uri) {
        return "https".equals(uri.getScheme()) && ends(uri, "youtube.com");
    }

    /** YouTube and its cookie question on google.com. Nothing else opens here. */
    private static boolean allowed(Uri uri) {
        return isYouTube(uri) || ("https".equals(uri.getScheme()) && ends(uri, "google.com"));
    }

    @Override
    protected void handleOnDestroy() {
        if (dialog != null) dialog.dismiss();
    }
}
