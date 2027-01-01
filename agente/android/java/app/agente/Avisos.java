package app.agente;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.webkit.CookieManager;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONArray;
import org.json.JSONObject;

/** Con la app cerrada, mira cada cuarto de hora si tu agente te ha escrito y te avisa. */
public class Avisos extends JobService {
  private static final int TAREA = 1, AVISO = 1;

  static void programar(Context c) {
    JobScheduler j = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
    if (j.getPendingJob(TAREA) != null) return;
    j.schedule(new JobInfo.Builder(TAREA, new ComponentName(c, Avisos.class)).setPeriodic(15 * 60_000L).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
  }

  static void limpiar(Context c) { ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(AVISO); }

  /** Lo último que te ha dicho o pedido después de `visto`: { nombre, texto, hora }. Null si no hay nada. */
  static String[] nuevo(String json, long visto) throws Exception {
    JSONObject o = new JSONObject(json);
    JSONArray items = o.optJSONArray("items");
    String texto = null;
    long hora = visto;
    for (int n = 0; items != null && n < items.length(); n++) {
      JSONObject i = items.getJSONObject(n);
      if (i.optLong("at") <= hora || i.optBoolean("live")) continue;
      String k = i.optString("kind"), t = null;
      if ("agent".equals(k)) t = i.optString("text");
      else if ("approval".equals(k) && "open".equals(i.optString("state"))) t = "¿Me das permiso? " + i.optString("title");
      else if ("takeover".equals(k) && "open".equals(i.optString("state"))) t = i.optString("reason");
      if (t == null || t.trim().isEmpty()) continue;
      texto = t.replace("**", "").trim();
      hora = i.optLong("at");
    }
    if (texto == null) return null;
    JSONObject p = o.optJSONObject("profile");
    return new String[] { p == null ? "Agente" : p.optString("name", "Agente"), texto, String.valueOf(hora) };
  }

  @Override public boolean onStartJob(final JobParameters p) {
    if (Main.visible) return false;
    final SharedPreferences d = getSharedPreferences("agente", MODE_PRIVATE);
    final String casa = d.getString("casa", ""), galleta = casa.isEmpty() ? null : CookieManager.getInstance().getCookie(casa);
    if (galleta == null) return false;
    new Thread(new Runnable() { @Override public void run() {
      try {
        HttpURLConnection c = (HttpURLConnection) new URL(casa + "/api/state?since=0").openConnection();
        c.setConnectTimeout(15_000);
        c.setReadTimeout(20_000);
        c.setInstanceFollowRedirects(false);
        c.setRequestProperty("Cookie", galleta);
        if (c.getResponseCode() == 200) {
          ByteArrayOutputStream b = new ByteArrayOutputStream();
          InputStream in = c.getInputStream();
          byte[] x = new byte[16384];
          for (int n; (n = in.read(x)) > 0; ) b.write(x, 0, n);
          String[] r = nuevo(b.toString("UTF-8"), d.getLong("visto", 0));
          if (r != null && !Main.visible) { avisar(r[0], r[1]); d.edit().putLong("visto", Long.parseLong(r[2])).apply(); }
        }
        c.disconnect();
      } catch (Exception ignored) { /* sin red: se vuelve a mirar en la próxima */ }
      jobFinished(p, false);
    } }).start();
    return true;
  }
  @Override public boolean onStopJob(JobParameters p) { return false; }

  void avisar(String nombre, String texto) {
    NotificationManager m = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    m.createNotificationChannel(new NotificationChannel("mensajes", "Mensajes de tu agente", NotificationManager.IMPORTANCE_HIGH));
    PendingIntent abrir = PendingIntent.getActivity(this, 0, new Intent(this, Main.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    m.notify(AVISO, new Notification.Builder(this, "mensajes").setSmallIcon(R.drawable.aviso).setContentTitle(nombre).setContentText(texto)
      .setStyle(new Notification.BigTextStyle().bigText(texto)).setContentIntent(abrir).setAutoCancel(true).build());
  }
}
