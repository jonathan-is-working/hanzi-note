package com.jonathan.hanzinote;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Sauvegarde HanziNote via Storage Access Framework (aucune permission de stockage).
 * createDocument : ACTION_CREATE_DOCUMENT, renvoie seulement l'URI.
 * writeDocument  : écrit le contenu UTF-8 ("wt" = tronquer) dans l'URI obtenue.
 * openDocument   : ACTION_OPEN_DOCUMENT puis lecture UTF-8 (limite 32 Mo).
 *
 * Constat M0 : passer le contenu dans l'appel qui ouvre le sélecteur fait planter
 * l'app (Capacitor sauvegarde les options de l'appel dans le Bundle d'état ;
 * 2,9 Mo > limite Binder → TransactionTooLargeException). D'où deux appels.
 */
@CapacitorPlugin(name = "DocumentPicker")
public class DocumentPickerPlugin extends Plugin {

    private static final int MAX_BYTES = 32 * 1024 * 1024;

    @PluginMethod
    public void createDocument(PluginCall call) {
        String filename = call.getString("filename", "hanzinote-backup.json");
        String mimeType = call.getString("mimeType", "application/json");
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mimeType);
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        startActivityForResult(call, intent, "onCreateResult");
    }

    @ActivityCallback
    private void onCreateResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.reject("Annulé par l'utilisateur", "CANCELLED");
            return;
        }
        JSObject ret = new JSObject();
        ret.put("uri", result.getData().getData().toString());
        call.resolve(ret);
    }

    @PluginMethod
    public void writeDocument(PluginCall call) {
        String uriString = call.getString("uri");
        String content = call.getString("content");
        if (uriString == null || content == null) {
            call.reject("uri ou content manquant");
            return;
        }
        byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
        try (OutputStream out = getContext().getContentResolver().openOutputStream(Uri.parse(uriString), "wt")) {
            if (out == null) throw new IllegalStateException("flux de sortie nul");
            out.write(bytes);
            out.flush();
            JSObject ret = new JSObject();
            ret.put("bytes", bytes.length);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Écriture impossible : " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void openDocument(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        JSArray types = call.getArray("mimeTypes");
        if (types != null && types.length() > 0) {
            try {
                intent.putExtra(Intent.EXTRA_MIME_TYPES, types.toList().toArray(new String[0]));
            } catch (Exception ignored) {
                // on garde */*
            }
        }
        startActivityForResult(call, intent, "onOpenResult");
    }

    @ActivityCallback
    private void onOpenResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.reject("Annulé par l'utilisateur", "CANCELLED");
            return;
        }
        Uri uri = result.getData().getData();
        try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IllegalStateException("flux d'entrée nul");
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] chunk = new byte[16384];
            int n;
            while ((n = in.read(chunk)) != -1) {
                if (buf.size() + n > MAX_BYTES) throw new IllegalStateException("fichier trop volumineux");
                buf.write(chunk, 0, n);
            }
            JSObject ret = new JSObject();
            ret.put("uri", uri.toString());
            ret.put("name", displayName(uri));
            ret.put("content", new String(buf.toByteArray(), StandardCharsets.UTF_8));
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Lecture impossible : " + e.getMessage(), e);
        }
    }

    private String displayName(Uri uri) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) return c.getString(0);
        } catch (Exception ignored) {
            // nom facultatif
        }
        return null;
    }
}
