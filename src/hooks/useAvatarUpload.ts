import { useAuth } from "@/context/AuthContext";
import { isAuthError } from "@/utils/authError";
import { File, UploadTask } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Alert } from "react-native";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const AVATAR_FOLDER = "/avatars/students";
const DEFAULT_MAX_MB = 2;

class SessionEndedError extends Error {}

function errorText(payload: any, fallback: string): string {
  if (payload && typeof payload.error === "string") return payload.error;
  if (Array.isArray(payload?.error)) {
    return payload.error
      .map((e: { message?: string }) => e?.message ?? String(e))
      .join("\n");
  }
  return fallback;
}

async function readPayload(res: Response): Promise<any> {
  try {
    const data = await res.json();
    return data?.json ?? data;
  } catch {
    return undefined;
  }
}

async function fetchMaxMb(): Promise<number> {
  try {
    const res = await fetch(`${BASE_URL}/_api/upload-limits`, {
      credentials: "omit",
    });
    const payload = await readPayload(res);
    const mb = Number(payload?.profilePictureMaxMb);
    return res.ok && mb > 0 ? mb : DEFAULT_MAX_MB;
  } catch {
    return DEFAULT_MAX_MB;
  }
}

// Same steps as the web profile: a square crop goes to storage through a
// presigned PUT, then student/profile/update saves its URL and key.
export function useAvatarUpload() {
  const { user, token, setAuth, refreshSession, invalidateSession } = useAuth();
  const [busy, setBusy] = useState(false);

  const postJson = async (path: string, body: unknown) => {
    const res = await fetch(`${BASE_URL}/_api/${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ json: body }),
      credentials: "omit",
    });
    const payload = await readPayload(res);
    if (isAuthError(res.status, payload)) {
      await invalidateSession();
      throw new SessionEndedError();
    }
    return { ok: res.ok, payload };
  };

  const saveAvatar = async (avatarUrl: string, avatarFileId: string | null) => {
    const { ok, payload } = await postJson("student/profile/update", {
      avatarUrl,
      avatarFileId,
    });
    if (!ok) throw new Error(errorText(payload, "Could not save your photo."));
    if (user && token) {
      await setAuth({ ...user, avatarUrl, avatarFileId }, token);
    }
    await refreshSession();
  };

  const run = async (task: () => Promise<void>) => {
    if (busy || !token) return;
    setBusy(true);
    try {
      await task();
    } catch (error) {
      if (error instanceof SessionEndedError) return;
      console.error("Profile photo error:", error);
      Alert.alert(
        "Error",
        error instanceof Error && error.message
          ? error.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const pickAndUpload = async () => {
    if (busy || !token) return;

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        "Permission required",
        "Allow photo library access to choose a profile photo.",
      );
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (res.canceled) return;
    const asset = res.assets?.[0];
    if (!asset?.uri) {
      Alert.alert("Error", "Could not read the selected photo.");
      return;
    }

    await run(async () => {
      const file = new File(asset.uri);
      const size = asset.fileSize || file.size || 0;
      const maxMb = await fetchMaxMb();
      if (size > maxMb * 1024 * 1024) {
        throw new Error(`Photo must be under ${maxMb}MB. Try a smaller one.`);
      }

      const isPng = (asset.mimeType ?? "").toLowerCase() === "image/png";
      const contentType = isPng ? "image/png" : "image/jpeg";
      const fileName = `${Date.now().toString(36)}${Math.random()
        .toString(36)
        .slice(2, 10)}.${isPng ? "png" : "jpg"}`;

      const presign = await postJson("upload/presign", {
        fileName,
        contentType,
        folder: AVATAR_FOLDER,
        fileSize: Math.max(1, size),
      });
      const { presignedUrl, key, publicUrl } = presign.payload ?? {};
      if (!presign.ok || !presignedUrl || !key || !publicUrl) {
        throw new Error(
          errorText(presign.payload, "Could not start the upload."),
        );
      }

      const task = new UploadTask(file, presignedUrl, {
        httpMethod: "PUT",
        headers: { "Content-Type": contentType },
        mimeType: contentType,
        sessionType: "foreground",
      });
      try {
        const put = await task.uploadAsync();
        if (put.status < 200 || put.status >= 300) {
          throw new Error("Upload failed. Please try again.");
        }
      } finally {
        task.release();
      }

      await saveAvatar(publicUrl, key);
    });
  };

  // The web clears the saved URL the same way; students cannot call
  // upload/delete, so the old file stays in storage.
  const removePhoto = () => run(() => saveAvatar("", null));

  return { busy, pickAndUpload, removePhoto };
}
