package com.jonathan.hanzinote;

import android.content.res.Configuration;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Material You: source color derived from the wallpaper by Android 12+ (system palettes
 * system_accent1_*). The WebView cannot read them; the app regenerates the full scheme with
 * Material Color Utilities from this seed.
 */
@CapacitorPlugin(name = "SystemTheme")
public class SystemThemePlugin extends Plugin {

    @PluginMethod
    public void getInfo(PluginCall call) {
        JSObject ret = new JSObject();
        boolean dynamic = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S;
        ret.put("dynamicColorAvailable", dynamic);
        if (dynamic) {
            // Shade 500 of the primary accent palette (tone ≈ 50): a good HCT seed.
            int accent = getContext().getColor(android.R.color.system_accent1_500);
            ret.put("seed", String.format("#%06X", 0xFFFFFF & accent));
        }
        int night = getContext().getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        ret.put("systemDark", night == Configuration.UI_MODE_NIGHT_YES);
        call.resolve(ret);
    }
}
