import Feather from "@react-native-vector-icons/feather";
import { Directory, File, Paths } from "expo-file-system";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Text,
  TouchableOpacity,
} from "react-native";
import { useAuth } from "@/context/AuthContext";
import { isAuthError } from "@/utils/authError";
import { openPdf, sharePdf } from "@/utils/openPdf";
import { savedNoteFilename } from "@/utils/savedNotes";

const DOWNLOAD_ERROR =
  "Could not download this PDF. Check your connection and free space, then try again.";

class DownloadRefused extends Error {}

/** Shown only for a PDF lesson whose teacher allows downloads. */
export default function LessonPdfDownload({
  courseId,
  lessonId,
  title,
}: {
  courseId: number;
  lessonId: number;
  title: string;
}) {
  const { token, invalidateSession } = useAuth();
  const [busy, setBusy] = useState(false);

  // The server checks the teacher's setting and returns a link valid for five minutes.
  const requestLink = async (): Promise<string> => {
    const response = await fetch(
      `${process.env.EXPO_PUBLIC_BASE_URL}/_api/student/course/download`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ json: { courseId, lessonId } }),
      },
    );
    const data = await response.json().catch(() => null);
    const payload = data?.json || data;
    if (response.ok && typeof payload?.downloadUrl === "string") {
      return payload.downloadUrl;
    }
    // 403 here means downloads are off or access has ended.
    if (response.status !== 403 && isAuthError(response.status, payload)) {
      void invalidateSession();
      throw new DownloadRefused("Please sign in again to download this PDF.");
    }
    throw new DownloadRefused(
      typeof payload?.error === "string" && payload.error
        ? payload.error
        : DOWNLOAD_ERROR,
    );
  };

  const download = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const url = await requestLink();
      const folder = new Directory(
        Paths.cache,
        "lesson-pdfs",
        `${courseId}-${lessonId}`,
      );
      folder.create({ intermediates: true, idempotent: true });
      const file = new File(folder, savedNoteFilename(title));
      await File.downloadFileAsync(url, file, { idempotent: true });
      if (Platform.OS === "ios") {
        await sharePdf(file, title);
        return;
      }
      Alert.alert("PDF downloaded", title, [
        { text: "Close", style: "cancel" },
        { text: "Share or save", onPress: () => void sharePdf(file, title) },
        { text: "Open", onPress: () => void openPdf(file, title) },
      ]);
    } catch (err: any) {
      if (!(err instanceof DownloadRefused)) {
        console.error("Lesson PDF download error:", err?.message, err);
      }
      Alert.alert(
        "Download failed",
        err instanceof DownloadRefused ? err.message : DOWNLOAD_ERROR,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <TouchableOpacity
      onPress={download}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel="Download PDF"
      accessibilityState={{ busy, disabled: busy }}
      className="ml-3 h-9 flex-row items-center rounded-lg border border-line px-3 dark:border-night-line"
    >
      {busy ? (
        <ActivityIndicator size="small" color="#3A9590" />
      ) : (
        <Feather name="download" size={14} color="#3A9590" />
      )}
      <Text className="ml-1.5 text-xs font-bold text-primary-deep dark:text-primary-light">
        {busy ? "Downloading" : "Download"}
      </Text>
    </TouchableOpacity>
  );
}
