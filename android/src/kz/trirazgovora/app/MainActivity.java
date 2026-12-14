package kz.trirazgovora.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;

/**
 * Окно, которое показывает те же файлы, что и сайт, но из самого APK.
 * Вся логика продукта остаётся в js/logic.js.
 */
public class MainActivity extends Activity {
    // Адрес сайта. Файлы по нему берём из APK, а не из интернета.
    // Поэтому ссылка «Поделиться путём» открывается и у тех, кто не ставил приложение.
    private static final String SITE = "https://kerejbajzakov-hue.github.io/tri-razgovora/";

    private WebView web;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        setContentView(web);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true); // память для записей школьника
        web.getSettings().setAllowFileAccess(false);
        web.addJavascriptInterface(new Share(), "AndroidShare");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Questions());
        if (saved == null || web.restoreState(saved) == null) web.loadUrl(SITE);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    // Кнопка «Назад» ведёт на прошлый экран продукта.
    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    /** Отдаёт странице файлы из APK и не пускает её на другие адреса. */
    private class Pages extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String address = url.buildUpon().clearQuery().fragment(null).build().toString();
            if (address.startsWith(SITE)) {
                String path = address.substring(SITE.length());
                if (path.isEmpty()) path = "index.html";
                try {
                    return new WebResourceResponse(type(path), "utf-8", getAssets().open("www/" + path));
                } catch (IOException missing) {
                    // такого файла в APK нет, ниже вернём «не найдено»
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null,
                    new ByteArrayInputStream(new byte[0]));
        }

        private String type(String path) {
            if (path.endsWith(".html")) return "text/html";
            if (path.endsWith(".js")) return "text/javascript";
            if (path.endsWith(".css")) return "text/css";
            if (path.endsWith(".svg")) return "image/svg+xml";
            return "application/octet-stream";
        }

        // Чужие ссылки открывает браузер, а не наше окно.
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (request.getUrl().toString().startsWith(SITE)) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()));
            } catch (ActivityNotFoundException noBrowser) {
                // открыть нечем, остаёмся на месте
            }
            return true;
        }

        // Кнопка «Отправить» в странице вызывает navigator.share. В приложении его нет, подставляем свой.
        @Override
        public void onPageFinished(WebView view, String url) {
            view.evaluateJavascript(
                    "navigator.share = function (data) { AndroidShare.send(data.text); return Promise.resolve(); };", null);
        }
    }

    /** Показывает обычное меню Android «Поделиться». Кому отправить, выбирает человек. */
    private class Share {
        @JavascriptInterface
        public void send(String text) {
            Intent intent = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
            startActivity(Intent.createChooser(intent, null));
        }
    }

    /** Вопросы «Удалить?» и «Поделиться?» обычным окном Android. */
    private class Questions extends WebChromeClient {
        @Override
        public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
            new AlertDialog.Builder(MainActivity.this)
                    .setMessage(message)
                    .setPositiveButton(R.string.yes, (dialog, button) -> result.confirm())
                    .setNegativeButton(R.string.no, (dialog, button) -> result.cancel())
                    .setOnCancelListener(dialog -> result.cancel())
                    .show();
            return true;
        }
    }
}
