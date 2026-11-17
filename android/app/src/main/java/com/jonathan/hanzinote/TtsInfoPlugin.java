package com.jonathan.hanzinote;

import android.speech.tts.TextToSpeech;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * TTS engine identity (FR-AUDIO-02: voice_engine). The
 * @capacitor-community/text-to-speech 8.0.2 plugin uses the default engine but
 * does not expose it; read it here without synthesizing anything.
 */
@CapacitorPlugin(name = "TtsInfo")
public class TtsInfoPlugin extends Plugin {

    @PluginMethod
    public void getEngineInfo(PluginCall call) {
        TextToSpeech tts = new TextToSpeech(getContext(), status -> {});
        try {
            JSObject ret = new JSObject();
            ret.put("defaultEngine", tts.getDefaultEngine());
            JSArray engines = new JSArray();
            for (TextToSpeech.EngineInfo e : tts.getEngines()) {
                JSObject o = new JSObject();
                o.put("name", e.name);
                o.put("label", e.label);
                engines.put(o);
            }
            ret.put("engines", engines);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Moteur TTS illisible : " + e.getMessage(), e);
        } finally {
            tts.shutdown();
        }
    }
}
