package com.amandi.android

import android.app.Activity
import android.content.pm.ActivityInfo
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.webkit.WebViewAssetLoader

class MainActivity : Activity() {
    private data class Game(val title: String, val subtitle: String, val asset: String)
    private val games = listOf(
        Game("FITA 1", "DEMO • VERSÃO 1.7", "tape1.html"),
        Game("FITA 2", "SEGUNDA AVENTURA", "tape2.html"),
        Game("FITA 3", "TERCEIRA AVENTURA", "tape3.html")
    )
    private var gameWebView: WebView? = null
    private var gameLaunchPending = false
    private var activeGameIndex = -1
    private var autoAdvanceHandled = false
    private var loadingOverlay: VhsStaticOverlay? = null
    private var closeButton: TextView? = null
    private var subtitleContainer: LinearLayout? = null
    private var subtitleSpeakerView: TextView? = null
    private var subtitleTextView: TextView? = null
    private var activeSubtitleToken: Long? = null
    private lateinit var assetLoader: WebViewAssetLoader

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        configureEdgeToEdgeCutout()
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        showMenu()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    private fun configureEdgeToEdgeCutout() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
            val params = window.attributes
            params.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
            window.attributes = params
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val params = window.attributes
            params.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            window.attributes = params
        }
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT
        window.decorView.setPadding(0, 0, 0, 0)
    }

    @Suppress("DEPRECATION")
    private fun hideSystemBars() {
        window.decorView.systemUiVisibility = (
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
            View.SYSTEM_UI_FLAG_FULLSCREEN or
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE
        )
    }

    private inner class AmandiJavascriptBridge {
        @JavascriptInterface
        fun onPlayerReady() {
            runOnUiThread {
                val finishLoadingCover = {
                    // Reveal only the native close control. All in-game
                    // interactions remain the original Scratch sprites.
                    closeButton?.visibility = View.VISIBLE
                }

                val overlay = loadingOverlay
                if (overlay == null) {
                    finishLoadingCover()
                    return@runOnUiThread
                }

                overlay.animate()
                    .alpha(0f)
                    .setDuration(240L)
                    .withEndAction {
                        overlay.onPause()
                        (overlay.parent as? ViewGroup)?.removeView(overlay)
                        if (loadingOverlay === overlay) loadingOverlay = null
                        finishLoadingCover()
                    }
                    .start()
            }
        }

        @JavascriptInterface
        fun showSubtitle(speaker: String, text: String, token: Long) {
            runOnUiThread {
                val nameView = subtitleSpeakerView ?: return@runOnUiThread
                val textView = subtitleTextView ?: return@runOnUiThread
                val container = subtitleContainer ?: return@runOnUiThread
                activeSubtitleToken = token
                nameView.text = speaker.trim().ifEmpty { "PERSONAGEM" }
                textView.text = text.trim()
                container.alpha = 1f
                container.visibility = if (text.isBlank()) View.GONE else View.VISIBLE
                container.bringToFront()
                closeButton?.bringToFront()
            }
        }

        @JavascriptInterface
        fun hideSubtitle(token: Long) {
            runOnUiThread {
                if (activeSubtitleToken != token) return@runOnUiThread
                activeSubtitleToken = null
                subtitleContainer?.visibility = View.GONE
            }
        }

        @JavascriptInterface
        fun onTapeFinished() {
            runOnUiThread {
                if (autoAdvanceHandled || gameWebView == null ||
                    activeGameIndex !in games.indices) {
                    return@runOnUiThread
                }

                autoAdvanceHandled = true
                gameLaunchPending = false
                val nextIndex = activeGameIndex + 1
                if (nextIndex < games.size) {
                    Toast.makeText(
                        this@MainActivity,
                        "Fita concluída. Iniciando a próxima fita...",
                        Toast.LENGTH_SHORT
                    ).show()
                    openGame(games[nextIndex])
                } else {
                    Toast.makeText(
                        this@MainActivity,
                        "Coleção concluída. Voltando ao menu inicial.",
                        Toast.LENGTH_SHORT
                    ).show()
                    showMenu()
                }
            }
        }

        @JavascriptInterface
        fun onPlayerError(message: String) {
            runOnUiThread {
                closeButton?.visibility = View.VISIBLE
                Toast.makeText(this@MainActivity, message, Toast.LENGTH_LONG).show()
            }
        }
    }

    private fun showMenu() {
        gameLaunchPending = false
        releaseGame()
        closeButton = null
        val root = FrameLayout(this).apply { setBackgroundColor(Color.rgb(8, 11, 18)) }
        val body = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(28), dp(18), dp(28), dp(18))
        }
        root.addView(body, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ))
        val title = TextView(this).apply {
            text = "AMANDI"
            textSize = 34f
            setTextColor(Color.WHITE)
            typeface = Typeface.create("sans-serif-condensed", Typeface.BOLD)
            gravity = Gravity.CENTER
            letterSpacing = 0.16f
        }
        body.addView(title, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        ))
        val subtitle = TextView(this).apply {
            text = "THE ADVENTURE COLLECTION  •  ANDROID"
            textSize = 12f
            setTextColor(Color.rgb(177, 185, 199))
            gravity = Gravity.CENTER
            letterSpacing = 0.12f
        }
        val subtitleParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        subtitleParams.bottomMargin = dp(24)
        body.addView(subtitle, subtitleParams)
        val cards = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
        }
        games.forEachIndexed { index, game ->
            val params = LinearLayout.LayoutParams(0, dp(156), 1f)
            params.setMargins(dp(7), 0, dp(7), 0)
            cards.addView(makeGameCard(game, index), params)
        }
        body.addView(cards, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        ))
        val hint = TextView(this).apply {
            text = "Toque nos objetos para interagir. Quando o jogo fizer uma pergunta, digite a resposta."
            textSize = 12f
            setTextColor(Color.rgb(155, 164, 180))
            gravity = Gravity.CENTER
        }
        val hintParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        hintParams.topMargin = dp(20)
        body.addView(hint, hintParams)
        setContentView(root)
        hideSystemBars()
    }

    private fun makeGameCard(game: Game, index: Int): View {
        val accents = intArrayOf(
            Color.rgb(116, 69, 63), Color.rgb(80, 73, 108), Color.rgb(57, 89, 103)
        )
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(14), dp(12), dp(14), dp(12))
            background = GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                intArrayOf(Color.rgb(28, 33, 45), Color.rgb(15, 19, 29))
            ).apply {
                cornerRadius = dp(18).toFloat()
                setStroke(dp(1), accents[index])
            }
            isClickable = true
            isFocusable = true
            setOnClickListener { openGame(game) }
        }
        val label = TextView(this).apply {
            text = game.title
            textSize = 24f
            typeface = Typeface.create("sans-serif-condensed", Typeface.BOLD)
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
        }
        card.addView(label, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        ))
        val sub = TextView(this).apply {
            text = game.subtitle
            textSize = 10f
            setTextColor(Color.rgb(190, 197, 210))
            gravity = Gravity.CENTER
            letterSpacing = 0.08f
        }
        val subParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        )
        subParams.topMargin = dp(7)
        card.addView(sub, subParams)
        val play = TextView(this).apply {
            text = "JOGAR  ▶"
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            minHeight = dp(48)
            setPadding(dp(18), dp(8), dp(18), dp(8))
            contentDescription = "Jogar ${game.title}"
            background = RippleDrawable(
                ColorStateList.valueOf(Color.argb(75, 255, 255, 255)),
                GradientDrawable().apply {
                    cornerRadius = dp(12).toFloat()
                    setColor(Color.rgb(116, 48, 39))
                    setStroke(dp(1), accents[index])
                },
                null
            )
            isClickable = true
            isFocusable = true
            setOnClickListener { openGame(game) }
        }
        val playParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(48)
        )
        playParams.topMargin = dp(12)
        card.addView(play, playParams)
        return card
    }

    private fun openGame(game: Game) {
        if (gameLaunchPending) return
        gameLaunchPending = true
        releaseGame()
        activeGameIndex = games.indexOf(game)
        autoAdvanceHandled = false
        if (activeGameIndex < 0) {
            gameLaunchPending = false
            showMenu()
            return
        }
        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.rgb(40, 1, 133))
            fitsSystemWindows = false
            clipToPadding = false
        }
        val web = WebView(this).apply {
            setBackgroundColor(Color.rgb(40, 1, 133))
            overScrollMode = View.OVER_SCROLL_NEVER
            isFocusable = true
            isFocusableInTouchMode = true
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.setSupportZoom(false)
            settings.builtInZoomControls = false
            settings.displayZoomControls = false
            settings.javaScriptCanOpenWindowsAutomatically = false
            settings.setSupportMultipleWindows(false)
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            if (android.os.Build.VERSION.SDK_INT >= 26) settings.safeBrowsingEnabled = true
            addJavascriptInterface(AmandiJavascriptBridge(), "AmandiAndroid")
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?, request: WebResourceRequest?
                ): WebResourceResponse? {
                    val uri = request?.url ?: return null
                    return assetLoader.shouldInterceptRequest(uri)
                }
                override fun shouldOverrideUrlLoading(
                    view: WebView?, request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return true
                    return !(uri.scheme == "https" && uri.host == "appassets.androidplatform.net")
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    if (view === gameWebView) gameLaunchPending = false
                }

                override fun onReceivedError(
                    view: WebView?, request: WebResourceRequest?, error: android.webkit.WebResourceError?
                ) {
                    if (request?.isForMainFrame == true && view === gameWebView) {
                        gameLaunchPending = false
                    }
                }
            }
        }
        gameWebView = web
        root.addView(web, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ))

        // Keep this native VHS layer above WebView's initial white frame.
        val staticOverlay = VhsStaticOverlay(this)
        loadingOverlay = staticOverlay
        root.addView(staticOverlay, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ))

        // Native, always-on Portuguese subtitle panel. The Scratch TTS
        // hook supplies the translated line exactly while its voice is playing.
        val subtitleName = TextView(this).apply {
            text = "AMANDI"
            textSize = 10f
            setTextColor(Color.rgb(205, 192, 255))
            typeface = Typeface.create("sans-serif", Typeface.BOLD)
            letterSpacing = 0.12f
            gravity = Gravity.CENTER
            includeFontPadding = false
        }
        val subtitleText = TextView(this).apply {
            textSize = 18f
            setTextColor(Color.WHITE)
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            gravity = Gravity.CENTER
            includeFontPadding = false
            maxLines = 3
        }
        val subtitle = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(18), dp(10), dp(18), dp(11))
            background = GradientDrawable().apply {
                setColor(0xE91A1725.toInt())
                cornerRadius = dp(13).toFloat()
                setStroke(dp(1), 0x887F6CCB.toInt())
            }
            elevation = dp(8).toFloat()
            visibility = View.GONE
            addView(subtitleName, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            ))
            val subtitleTextParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            )
            subtitleTextParams.topMargin = dp(4)
            addView(subtitleText, subtitleTextParams)
        }
        val subtitleWidth = (resources.displayMetrics.widthPixels * 0.78f).toInt()
        val subtitleParams = FrameLayout.LayoutParams(
            subtitleWidth, ViewGroup.LayoutParams.WRAP_CONTENT,
            Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
        )
        subtitleParams.bottomMargin = dp(18)
        root.addView(subtitle, subtitleParams)
        subtitleContainer = subtitle
        subtitleSpeakerView = subtitleName
        subtitleTextView = subtitleText
        activeSubtitleToken = null

        val close = TextView(this).apply {
            text = "×"
            textSize = 27f
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(0x99090D16.toInt())
                setStroke(dp(1), 0x887F899A.toInt())
            }
            contentDescription = "Voltar ao menu"
            isClickable = true
            isFocusable = true
            setOnClickListener { showMenu() }
        }
        close.visibility = View.INVISIBLE
        closeButton = close
        val closeParams = FrameLayout.LayoutParams(dp(42), dp(42), Gravity.TOP or Gravity.END)
        closeParams.topMargin = dp(10)
        closeParams.marginEnd = dp(12)
        root.addView(close, closeParams)
        setContentView(root)
        hideSystemBars()
        web.loadUrl("https://appassets.androidplatform.net/assets/games/" + game.asset)
    }

    private fun releaseGame() {
        loadingOverlay?.let { overlay ->
            overlay.onPause()
            (overlay.parent as? ViewGroup)?.removeView(overlay)
            loadingOverlay = null
        }
        closeButton = null
        subtitleContainer = null
        subtitleSpeakerView = null
        subtitleTextView = null
        activeSubtitleToken = null
        activeGameIndex = -1
        autoAdvanceHandled = true
        val old = gameWebView ?: return
        (old.parent as? ViewGroup)?.removeView(old)
        old.stopLoading()
        old.loadUrl("about:blank")
        old.removeAllViews()
        old.destroy()
        gameWebView = null
    }

    override fun onPause() {
        // Suspend Scratch's shared Web Audio context before the WebView pauses.
        gameWebView?.evaluateJavascript(
            "window.amandiPauseGameAudio && window.amandiPauseGameAudio();",
            null
        )
        loadingOverlay?.onPause()
        gameWebView?.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        loadingOverlay?.onResume()
        gameWebView?.onResume()
        gameWebView?.post {
            gameWebView?.evaluateJavascript(
                "window.amandiResumeGameAudio && window.amandiResumeGameAudio();",
                null
            )
        }
        hideSystemBars()
    }

    @Deprecated("Deprecated in Android 13, retained for earlier Android versions")
    override fun onBackPressed() {
        if (gameWebView != null) showMenu() else super.onBackPressed()
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
}
