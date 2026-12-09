import { useState, useEffect } from "react";
import { Platform } from "react-native";
import * as Application from "expo-application";
import Constants from "expo-constants";
import { compareVersions } from "@/utils/compareVersions";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

// iOS never prompts until the server has its own version settings.
const LATEST_KEY = Platform.OS === "ios" ? "ioslatestversion" : "latestversion";
const MIN_KEY = Platform.OS === "ios" ? "iosminversion" : "minversion";

// required: below the server's minversion, the app is blocked.
// available: below latestversion only, the student may update later.
export function useForceUpdate() {
  const [forceUpdate, setForceUpdate] = useState<{
    required: boolean;
    available: boolean;
    latestVersion: string;
  } | null>(null);

  const currentVersion =
    Constants.expoConfig?.version ??
    Application.nativeApplicationVersion ??
    "0.0.0";

  useEffect(() => {
    fetch(`${BASE_URL}/_api/meta?fields=${LATEST_KEY},${MIN_KEY}`)
      .then((res) => res.json())
      .then((data) => {
        const payload = data.json || data;
        const latest =
          typeof payload[LATEST_KEY] === "string" ? payload[LATEST_KEY] : null;
        const required =
          typeof payload[MIN_KEY] === "string" &&
          compareVersions(currentVersion, payload[MIN_KEY]);
        setForceUpdate({
          required,
          available: !!latest && compareVersions(currentVersion, latest),
          latestVersion: latest ?? currentVersion,
        });
      })
      .catch((error) => {
        console.error("Failed to check for updates: ", error);
        setForceUpdate({
          required: false,
          available: false,
          latestVersion: currentVersion,
        });
      });
  }, [currentVersion]);

  return { forceUpdate, currentVersion };
}
