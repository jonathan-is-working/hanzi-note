package com.jonathan.hanzinote;

import android.content.res.Configuration;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Material You : couleur source dérivée du fond d'écran par Android 12+ (palettes système
 * system_accent1_*). La WebView n'y a pas accès ; l'app régénère le schéma complet avec
 * Material Color Utilities à partir de cette graine.
 */
@CapacitorPlugin(name = "SystemTheme")
public class SystemThemePlugin extends Plugin {

    @PluginMethod
    public void getInfo(PluginCall call) {
        JSObject ret = new JSObject();
        boolean dynamic = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S;
        ret.put("dynamicColorAvailable", dynamic);
        if (dynamic) {
            // Tonalité 500 de la palette d'accent principale (ton ≈ 50) : bonne graine HCT.
            int accent = getContext().getColor(android.R.color.system_accent1_500);
            ret.put("seed", String.format("#%06X", 0xFFFFFF & accent));
        }
        int night = getContext().getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        ret.put("systemDark", night == Configuration.UI_MODE_NIGHT_YES);
        call.resolve(ret);
    }
}
