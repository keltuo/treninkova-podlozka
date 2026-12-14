package cz.kufi.fotbal;

import android.app.UiModeManager;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.res.Configuration;
import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.security.MessageDigest;

/**
 * Údaje o nainstalované aplikaci pro kontrolu aktualizací (volá src/core/update.js):
 * balíček, číslo verze, otisk SHA-256 podpisového certifikátu, ladicí sestavení a jestli běží na televizi.
 * Podle otisku aplikace pozná, jestli jde nové APK z vydání nainstalovat přes to stávající.
 */
@CapacitorPlugin(name = "AppInfo")
public class AppInfoPlugin extends Plugin {

    @PluginMethod
    @SuppressWarnings("deprecation")
    public void get(PluginCall call) {
        JSObject out = new JSObject();
        try {
            Context ctx = getContext();
            PackageManager pm = ctx.getPackageManager();
            String pkg = ctx.getPackageName();
            long code;
            String name;
            Signature signer = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo pi = pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES);
                code = pi.getLongVersionCode();
                name = pi.versionName;
                if (pi.signingInfo != null) {
                    // při rotaci klíče je historie od nejstaršího po současný; současný je poslední
                    Signature[] list = pi.signingInfo.hasMultipleSigners()
                            ? pi.signingInfo.getApkContentsSigners()
                            : pi.signingInfo.getSigningCertificateHistory();
                    if (list != null && list.length > 0) {
                        signer = pi.signingInfo.hasMultipleSigners() ? list[0] : list[list.length - 1];
                    }
                }
            } else {
                PackageInfo pi = pm.getPackageInfo(pkg, PackageManager.GET_SIGNATURES);
                code = pi.versionCode;
                name = pi.versionName;
                if (pi.signatures != null && pi.signatures.length > 0) signer = pi.signatures[0];
            }
            out.put("appId", pkg);
            out.put("versionCode", code);
            out.put("versionName", name == null ? "" : name);
            out.put("signer", signer == null ? "" : sha256(signer.toByteArray()));
            out.put("debuggable", (ctx.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
            UiModeManager ui = (UiModeManager) ctx.getSystemService(Context.UI_MODE_SERVICE);
            boolean tv = (ui != null && ui.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION)
                    || pm.hasSystemFeature(PackageManager.FEATURE_LEANBACK);
            out.put("tv", tv);
            call.resolve(out);
        } catch (Exception e) {
            call.reject("AppInfo: " + e.getMessage());
        }
    }

    private static String sha256(byte[] data) throws Exception {
        byte[] d = MessageDigest.getInstance("SHA-256").digest(data);
        StringBuilder sb = new StringBuilder(d.length * 2);
        for (byte b : d) sb.append(String.format("%02x", b));
        return sb.toString();
    }
}
