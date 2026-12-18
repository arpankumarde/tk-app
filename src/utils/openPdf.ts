import type { File } from "expo-file-system";
import * as IntentLauncher from "expo-intent-launcher";
import * as Sharing from "expo-sharing";
import { Alert, Platform } from "react-native";

const PDF_MIME = "application/pdf";
// Intent.FLAG_GRANT_READ_URI_PERMISSION
const GRANT_READ = 1;

export const sharePdf = async (file: File, title: string) => {
  if (!(await Sharing.isAvailableAsync())) {
    Alert.alert("Not available", "Sharing is not available on this device.");
    return;
  }
  try {
    await Sharing.shareAsync(file.uri, {
      mimeType: PDF_MIME,
      UTI: "com.adobe.pdf",
      dialogTitle: title,
    });
  } catch (err: any) {
    console.error("PDF share error:", err?.message, err);
  }
};

// Android opens the file straight in a PDF app (or asks which one); iOS has
// no such intent, so its share sheet lists the apps that can open it.
export const openPdf = async (file: File, title: string) => {
  if (Platform.OS === "android") {
    try {
      await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
        data: file.contentUri,
        type: PDF_MIME,
        flags: GRANT_READ,
      });
      return;
    } catch (err: any) {
      console.warn("No app opened the PDF:", err?.message);
    }
  }
  await sharePdf(file, title);
};
