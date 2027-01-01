package app.agente;

import android.Manifest;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.text.InputType;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.inputmethod.EditorInfo;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.URLUtil;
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
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** La app web a pantalla completa. La primera vez pregunta en qué dirección vive tu agente. */
public class Main extends Activity {
  private static final int ELEGIR = 7;
  static boolean visible;

  private FrameLayout raiz;
  private WebView web;
  private View completa;
  private WebChromeClient.CustomViewCallback alSalir;
  private ValueCallback<Uri[]> eleccion;
  private SharedPreferences datos;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    datos = getSharedPreferences("agente", MODE_PRIVATE);
    raiz = new FrameLayout(this);
    raiz.setBackgroundColor(Color.BLACK);
    setContentView(raiz);
    String casa = datos.getString("casa", "");
    if (casa.isEmpty()) preguntar(""); else abrir(casa);
  }

  /** Deja la dirección en https://servidor. Devuelve null si no sirve. */
  static String limpiar(String s) {
    s = s.trim();
    if (s.isEmpty()) return null;
    if (!s.contains("://")) s = "https://" + s;
    Uri u = Uri.parse(s);
    String h = u.getHost();
    if (!"https".equalsIgnoreCase(u.getScheme()) || h == null || !h.contains(".") || h.contains(" ")) return null;
    return "https://" + h.toLowerCase() + (u.getPort() > 0 ? ":" + u.getPort() : "");
  }

  // --- pantalla de dirección ---

  private int dp(float n) { return Math.round(n * getResources().getDisplayMetrics().density); }

  private GradientDrawable pastilla(int color, int borde) {
    GradientDrawable g = new GradientDrawable();
    g.setColor(color);
    g.setCornerRadius(dp(29));
    if (borde != 0) g.setStroke(dp(1), borde);
    return g;
  }

  private TextView texto(String s, int sp, int color, boolean fuerte) {
    TextView t = new TextView(this);
    t.setText(s);
    t.setTextSize(sp);
    t.setTextColor(color);
    t.setGravity(Gravity.CENTER);
    if (fuerte) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
    return t;
  }

  private LinearLayout.LayoutParams sitio(int ancho, int alto, int arriba) {
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ancho, alto);
    p.topMargin = dp(arriba);
    return p;
  }

  private void preguntar(String aviso) {
    if (web != null) { web.destroy(); web = null; }
    raiz.removeAllViews();
    final int todo = ViewGroup.LayoutParams.MATCH_PARENT, justo = ViewGroup.LayoutParams.WRAP_CONTENT;
    LinearLayout c = new LinearLayout(this);
    c.setOrientation(LinearLayout.VERTICAL);
    c.setGravity(Gravity.CENTER);
    c.setPadding(dp(24), dp(24), dp(24), dp(24));
    ImageView m = new ImageView(this);
    m.setImageResource(R.drawable.mascota);
    c.addView(m, sitio(dp(220), dp(184), 0));
    c.addView(texto("¿Dónde vive tu agente?", 28, Color.WHITE, true), sitio(todo, justo, 34));
    final TextView nota = texto(aviso.isEmpty() ? "Escribe la dirección de tu app publicada." : aviso, 17, 0xFFA0A0A0, false);
    c.addView(nota, sitio(todo, justo, 10));
    final EditText e = new EditText(this);
    e.setHint("mi-agente.vercel.app");
    e.setText(datos.getString("casa", "").replace("https://", ""));
    e.setTextColor(Color.WHITE);
    e.setHintTextColor(0xFF6E6E6E);
    e.setTextSize(17);
    e.setSingleLine();
    e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
    e.setImeOptions(EditorInfo.IME_ACTION_GO);
    e.setPadding(dp(22), 0, dp(22), 0);
    e.setBackground(pastilla(0xFF131313, 0x40FFFFFF));
    c.addView(e, sitio(todo, dp(58), 28));
    Button s = new Button(this);
    s.setText("Entrar");
    s.setAllCaps(false);
    s.setTextSize(17);
    s.setTextColor(Color.BLACK);
    s.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
    s.setStateListAnimator(null);
    s.setBackground(pastilla(Color.WHITE, 0));
    c.addView(s, sitio(todo, dp(54), 12));
    final Runnable ir = new Runnable() { @Override public void run() {
      String casa = limpiar(e.getText().toString());
      if (casa == null) { nota.setText("Esa dirección no es válida. Cópiala del navegador."); return; }
      datos.edit().putString("casa", casa).apply();
      abrir(casa);
    } };
    s.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { ir.run(); } });
    e.setOnEditorActionListener(new TextView.OnEditorActionListener() { @Override public boolean onEditorAction(TextView v, int a, KeyEvent k) { ir.run(); return true; } });
    ScrollView r = new ScrollView(this);
    r.setFillViewport(true);
    r.addView(c, new ViewGroup.LayoutParams(todo, todo));
    raiz.addView(r);
  }

  // --- la app ---

  private boolean propia(Uri u, String casa) {
    return ("https://" + (u.getHost() == null ? "" : u.getHost().toLowerCase()) + (u.getPort() > 0 ? ":" + u.getPort() : "")).equals(casa) && "https".equals(u.getScheme());
  }

  private void fuera(Uri u) {
    String s = u.getScheme();
    if (!"https".equals(s) && !"http".equals(s) && !"mailto".equals(s) && !"tel".equals(s)) return;
    try { startActivity(new Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (ActivityNotFoundException ignored) {}
  }

  private void abrir(final String casa) {
    raiz.removeAllViews();
    web = new WebView(this);
    web.setBackgroundColor(Color.BLACK);
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    WebSettings a = web.getSettings();
    a.setJavaScriptEnabled(true);
    a.setDomStorageEnabled(true);
    a.setMediaPlaybackRequiresUserGesture(false);
    a.setTextZoom(100);
    a.setAllowFileAccess(false);
    a.setAllowContentAccess(false);
    a.setSupportMultipleWindows(true);
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (propia(r.getUrl(), casa)) return false;
        fuera(r.getUrl());
        return true;
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) raiz.post(new Runnable() { @Override public void run() { preguntar("No he podido conectar. Revisa la dirección y tu conexión."); } });
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      /** Los enlaces que abren otra ventana van al navegador: ahí ya tienes tus cuentas y Google deja iniciar sesión. */
      @Override public boolean onCreateWindow(WebView v, boolean dialogo, boolean gesto, android.os.Message m) {
        final WebView puente = new WebView(Main.this);
        puente.setWebViewClient(new WebViewClient() {
          @Override public boolean shouldOverrideUrlLoading(WebView x, WebResourceRequest r) { fuera(r.getUrl()); x.destroy(); return true; }
        });
        ((WebView.WebViewTransport) m.obj).setWebView(puente);
        m.sendToTarget();
        return true;
      }
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (eleccion != null) eleccion.onReceiveValue(null);
        eleccion = cb;
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
        try { startActivityForResult(i, ELEGIR); } catch (ActivityNotFoundException e) { eleccion = null; return false; }
        return true;
      }
      @Override public void onShowCustomView(View v, CustomViewCallback cb) {
        if (completa != null) { cb.onCustomViewHidden(); return; }
        completa = v;
        alSalir = cb;
        raiz.addView(v, new FrameLayout.LayoutParams(-1, -1));
        barras(false);
      }
      @Override public void onHideCustomView() { encoger(); }
    });
    web.setDownloadListener(new DownloadListener() {
      @Override public void onDownloadStart(String url, String agente, String disp, String tipo, long n) {
        if (!propia(Uri.parse(url), casa)) return;
        String nombre = nombre(url, disp, tipo);
        DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url))
          .addRequestHeader("Cookie", CookieManager.getInstance().getCookie(url)).setTitle(nombre)
          .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        // Antes de Android 10 la carpeta pública exige un permiso; se usa la de la app, a la que lleva el aviso.
        if (Build.VERSION.SDK_INT >= 29) r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, nombre);
        else r.setDestinationInExternalFilesDir(Main.this, Environment.DIRECTORY_DOWNLOADS, nombre);
        ((DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(r);
      }
    });
    raiz.addView(web, new FrameLayout.LayoutParams(-1, -1));
    web.loadUrl(casa + "/");
    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != 0 && !datos.getBoolean("pedido", false)) {
      datos.edit().putBoolean("pedido", true).apply();
      requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 1);
    }
    Avisos.programar(this);
  }

  /** `guessFileName` no entiende filename*=UTF-8''…, que es como envía los nombres el servidor. */
  static String nombre(String url, String disp, String tipo) {
    int n = disp == null ? -1 : disp.indexOf("UTF-8''");
    if (n < 0) return URLUtil.guessFileName(url, disp, tipo);
    return Uri.decode(disp.substring(n + 7).split(";")[0]).replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
  }

  private void barras(boolean ver) {
    if (Build.VERSION.SDK_INT >= 30) {
      WindowInsetsController c = getWindow().getInsetsController();
      if (c == null) return;
      c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
      if (ver) c.show(WindowInsets.Type.systemBars()); else c.hide(WindowInsets.Type.systemBars());
    } else getWindow().getDecorView().setSystemUiVisibility(ver ? 0 : View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
  }

  private void encoger() {
    if (completa == null) return;
    raiz.removeView(completa);
    completa = null;
    barras(true);
    if (alSalir != null) alSalir.onCustomViewHidden();
    alSalir = null;
  }

  @Override protected void onActivityResult(int codigo, int res, Intent i) {
    super.onActivityResult(codigo, res, i);
    if (codigo != ELEGIR || eleccion == null) return;
    Uri[] r = null;
    if (res == RESULT_OK && i != null) {
      if (i.getClipData() != null) {
        r = new Uri[i.getClipData().getItemCount()];
        for (int n = 0; n < r.length; n++) r[n] = i.getClipData().getItemAt(n).getUri();
      } else if (i.getData() != null) r = new Uri[] { i.getData() };
    }
    eleccion.onReceiveValue(r);
    eleccion = null;
  }

  /** Atrás: sale de pantalla completa, luego vuelve al chat y por último deja la app en segundo plano. */
  @Override public void onBackPressed() {
    if (completa != null) { encoger(); return; }
    if (web == null) { moveTaskToBack(true); return; }
    web.evaluateJavascript("(function(){var b=document.querySelector('.dock button');if(!b||b.hasAttribute('aria-current'))return 0;b.click();return 1})()", new ValueCallback<String>() {
      @Override public void onReceiveValue(String v) { if (!"1".equals(v)) moveTaskToBack(true); }
    });
  }

  @Override protected void onResume() {
    super.onResume();
    visible = true;
    if (web != null) web.onResume();
    Avisos.limpiar(this);
  }

  @Override protected void onPause() {
    visible = false;
    datos.edit().putLong("visto", System.currentTimeMillis()).apply();
    CookieManager.getInstance().flush();
    if (web != null) web.onPause();
    super.onPause();
  }

  @Override protected void onDestroy() {
    if (web != null) web.destroy();
    super.onDestroy();
  }
}
