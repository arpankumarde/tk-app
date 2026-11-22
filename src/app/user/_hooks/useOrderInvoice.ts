import { useCallback, useRef, useState } from "react";
import { Alert, Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import * as IntentLauncher from "expo-intent-launcher";
import * as Sharing from "expo-sharing";
import { useAuth } from "@/context/AuthContext";
import { isAuthError } from "@/utils/authError";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const PDF_MIME = "application/pdf";
// Intent.FLAG_GRANT_READ_URI_PERMISSION
const GRANT_READ = 1;
const DOWNLOAD_ERROR =
  "Could not download the invoice. Check your connection and try again.";

/**
 * Downloads the tax invoice PDF for one of the student's own orders and opens
 * it (Android: straight into a PDF app, iOS: the share sheet). The server only
 * issues invoices for completed paid orders, so callers gate the button on
 * that; server-side refusals still surface as alerts.
 */
export const useOrderInvoice = (orderId: number) => {
  const { token, invalidateSession } = useAuth();
  const [downloading, setDownloading] = useState(false);
  const busy = useRef(false);

  const open = useCallback(
    async (file: File) => {
      if (Platform.OS === "android") {
        try {
          await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
            data: file.contentUri,
            type: PDF_MIME,
            flags: GRANT_READ,
          });
          return;
        } catch (err: any) {
          console.warn("No app opened the invoice:", err?.message);
        }
      }
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, {
          mimeType: PDF_MIME,
          UTI: "com.adobe.pdf",
          dialogTitle: `Invoice for order #${orderId}`,
        });
      } else {
        Alert.alert("Invoice", "No app on this device can open a PDF.");
      }
    },
    [orderId],
  );

  const download = useCallback(async () => {
    if (!token || busy.current) return;
    busy.current = true;
    setDownloading(true);

    try {
      const response = await fetch(
        `${BASE_URL}/_api/student/orders/invoice?orderId=${orderId}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );

      const contentType = response.headers.get("Content-Type") || "";
      if (!response.ok || !contentType.includes("pdf")) {
        let message = DOWNLOAD_ERROR;
        try {
          const data = await response.json();
          const payload = data.json || data;
          if (isAuthError(response.status, payload)) {
            await invalidateSession();
            return;
          }
          if (typeof payload.error === "string") message = payload.error;
        } catch {
          // Non-JSON error body; keep the generic message.
        }
        Alert.alert("Invoice", message);
        return;
      }

      const buffer = await response.arrayBuffer();
      const folder = new Directory(Paths.cache, "invoices");
      folder.create({ intermediates: true, idempotent: true });
      const file = new File(folder, `testkart-order-${orderId}.pdf`);
      if (file.exists) file.delete();
      file.write(new Uint8Array(buffer));

      // The file is ready; the spinner should not run under the app chooser.
      setDownloading(false);
      await open(file);
    } catch (err: any) {
      console.error("Invoice download error:", err?.message, err);
      Alert.alert("Invoice", DOWNLOAD_ERROR);
    } finally {
      busy.current = false;
      setDownloading(false);
    }
  }, [token, orderId, open, invalidateSession]);

  return { download, downloading };
};

export default useOrderInvoice;
