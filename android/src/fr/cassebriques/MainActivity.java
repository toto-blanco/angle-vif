package fr.cassebriques;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.os.Vibrator;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.util.Collections;
import java.util.List;

/**
 * Enveloppe Android : une WebView plein écran qui charge le jeu embarqué dans l'APK.
 * Toute la logique du jeu est en JavaScript ; ici, seulement ce que le web ne sait pas faire
 * (vibration, sauvegarde durable, plein écran, bouton retour).
 */
public class MainActivity extends Activity {
  private static final String ACCUEIL = "file:///android_asset/index.html";
  private WebView web;

  @Override
  protected void onCreate(Bundle etat) {
    super.onCreate(etat);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

    web = new WebView(this);
    web.setBackgroundColor(Color.rgb(5, 6, 15));
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.setVerticalScrollBarEnabled(false);
    web.setHorizontalScrollBarEnabled(false);
    web.setHapticFeedbackEnabled(false);
    web.setLongClickable(false);
    web.setOnLongClickListener(new View.OnLongClickListener() {
      @Override
      public boolean onLongClick(View v) {
        return true;
      }
    });

    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setBlockNetworkLoads(true);
    s.setSupportZoom(false);
    s.setTextZoom(100); // la taille de police du système ne doit pas casser la mise en page

    // Aucune navigation possible hors de la page embarquée.
    web.setWebViewClient(new WebViewClient() {
      @Override
      public boolean shouldOverrideUrlLoading(WebView v, String url) {
        return !url.startsWith("file:///android_asset/");
      }
    });
    web.addJavascriptInterface(new Pont(this), "Android");

    // Viser près des bords ne doit pas déclencher le geste « retour » du système.
    web.addOnLayoutChangeListener(new View.OnLayoutChangeListener() {
      @Override
      public void onLayoutChange(View v, int g, int h, int d, int b, int ag, int ah, int ad, int ab) {
        exclureGestes(v, d - g, b - h);
      }
    });

    setContentView(web);
    web.loadUrl(ACCUEIL);
    pleinEcran();
  }

  /** setSystemGestureExclusionRects existe depuis Android 10, absent du SDK de compilation. */
  private static void exclureGestes(View v, int largeur, int hauteur) {
    if (Build.VERSION.SDK_INT < 29) return;
    try {
      List<Rect> zones = Collections.singletonList(new Rect(0, 0, largeur, hauteur));
      View.class.getMethod("setSystemGestureExclusionRects", List.class).invoke(v, zones);
    } catch (Exception e) {
      // Sans gravité : le geste système reste simplement actif sur les bords.
    }
  }

  private void pleinEcran() {
    getWindow().getDecorView().setSystemUiVisibility(
        View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
  }

  @Override
  public void onWindowFocusChanged(boolean actif) {
    super.onWindowFocusChanged(actif);
    if (actif) pleinEcran();
  }

  @Override
  protected void onPause() {
    web.evaluateJavascript("window.surPause && window.surPause()", null);
    web.onPause();
    super.onPause();
  }

  @Override
  protected void onResume() {
    super.onResume();
    web.onResume();
    web.evaluateJavascript("window.surReprise && window.surReprise()", null);
  }

  /** Le jeu décide : il renvoie true s'il a traité le retour, sinon l'application passe en arrière-plan. */
  @Override
  public void onBackPressed() {
    web.evaluateJavascript("!!(window.surRetour && window.surRetour())", new ValueCallback<String>() {
      @Override
      public void onReceiveValue(String traite) {
        if (!"true".equals(traite)) moveTaskToBack(true);
      }
    });
  }

  @Override
  protected void onDestroy() {
    web.destroy();
    super.onDestroy();
  }

  /** Méthodes appelables depuis le jeu sous le nom window.Android. */
  public static final class Pont {
    private final SharedPreferences memoire;
    private final Vibrator vibreur;

    Pont(Context c) {
      memoire = c.getSharedPreferences("jeu", MODE_PRIVATE);
      vibreur = (Vibrator) c.getSystemService(VIBRATOR_SERVICE);
    }

    @JavascriptInterface
    public void vibrer(int ms) {
      if (vibreur != null && ms > 0 && ms <= 200) vibreur.vibrate(ms);
    }

    @JavascriptInterface
    public String lire(String cle) {
      return memoire.getString(cle, null);
    }

    @JavascriptInterface
    public void ecrire(String cle, String valeur) {
      // commit() et non apply() : un tir lâché doit être sur le disque avant l'animation.
      memoire.edit().putString(cle, valeur).commit();
    }
  }
}
