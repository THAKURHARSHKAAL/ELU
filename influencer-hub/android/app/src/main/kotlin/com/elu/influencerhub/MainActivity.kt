package com.elu.influencerhub

import android.Manifest
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.WindowInsets
import android.webkit.GeolocationPermissions
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import java.io.IOException

/** Shows Influencer Hub: the live site, or the demo packed inside the app when no address was set. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private var locationReply: ((Boolean) -> Unit)? = null

    private val demo = BuildConfig.HUB_URL.isEmpty()
    private val base = if (demo) "https://appassets.androidplatform.net" else BuildConfig.HUB_URL
    private val host = Uri.parse(base).host

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        val frame = FrameLayout(this).apply { addView(web) }
        setContentView(frame)
        if (Build.VERSION.SDK_INT >= 30) {
            // Newer Android draws apps under the system bars; keep the page clear of them and the keyboard.
            window.setDecorFitsSystemWindows(false)
            frame.setOnApplyWindowInsetsListener { v, insets ->
                val i = insets.getInsets(
                    WindowInsets.Type.systemBars() or WindowInsets.Type.ime() or WindowInsets.Type.displayCutout()
                )
                v.setPadding(i.left, i.top, i.right, i.bottom)
                WindowInsets.CONSUMED
            }
        }
        web.setBackgroundColor(getColor(R.color.page))
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            // Tells the page it is inside the app, so social logins go through the browser.
            userAgentString = "$userAgentString InfluencerHubApp"
        }
        web.webViewClient = Pages()
        web.webChromeClient = Prompts()
        if (savedInstanceState == null || web.restoreState(savedInstanceState) == null) {
            web.loadUrl(linkedPage(intent) ?: "$base/")
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        linkedPage(intent)?.let(web::loadUrl)
    }

    /** Turns influencerhub://linked?code=... into the settings page that finishes the connection. */
    private fun linkedPage(intent: Intent): String? {
        val data = intent.data?.takeIf { it.scheme == "influencerhub" && it.host == "linked" } ?: return null
        val page = Uri.parse("$base/settings").buildUpon()
        val code = data.getQueryParameter("code")
        if (code != null) page.appendQueryParameter("linkCode", code)
        else page.appendQueryParameter("notice", data.getQueryParameter("notice") ?: "Nothing was linked.")
        return page.build().toString()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    @Deprecated("Simple back handling for a single web page")
    override fun onBackPressed() {
        @Suppress("DEPRECATION")
        if (web.canGoBack()) web.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        locationReply?.invoke(grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED)
        locationReply = null
    }

    private inner class Pages : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val url = request.url
            if (url.scheme == "https" && url.host == host) return false
            if (url.scheme == "https" || url.scheme == "http") {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE))
                } catch (e: ActivityNotFoundException) {
                    Toast.makeText(this@MainActivity, "No browser found on this phone.", Toast.LENGTH_LONG).show()
                }
            }
            return true
        }

        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
            if (!demo || request.url.host != host) return null
            val path = request.url.path.orEmpty().trimStart('/')
            val file = if (path.substringAfterLast('/').contains('.')) path else "index.html"
            return try {
                WebResourceResponse(mime(file), "utf-8", assets.open("www/$file"))
            } catch (e: IOException) {
                WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), "".byteInputStream())
            }
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (!request.isForMainFrame) return
            view.loadDataWithBaseURL(
                base,
                """<meta name="viewport" content="width=device-width"><style>:root{color-scheme:light dark}body{font:1.1rem/1.5 sans-serif;padding:2rem 1.5rem}</style>
                <h1>No connection</h1><p>Check your internet, then <a href="$base/">try again</a>.</p>""",
                "text/html", "utf-8", "$base/"
            )
        }
    }

    private fun mime(file: String) = when (file.substringAfterLast('.')) {
        "html" -> "text/html"
        "js" -> "text/javascript"
        "css" -> "text/css"
        "svg" -> "image/svg+xml"
        "woff2" -> "font/woff2"
        "webmanifest" -> "application/manifest+json"
        else -> "application/octet-stream"
    }

    private inner class Prompts : WebChromeClient() {
        override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
            val permission = Manifest.permission.ACCESS_COARSE_LOCATION
            if (Uri.parse(origin).host != host) return callback.invoke(origin, false, false)
            if (checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED) return callback.invoke(origin, true, false)
            locationReply = { granted -> callback.invoke(origin, granted, false) }
            requestPermissions(arrayOf(permission), 1)
        }
    }
}
