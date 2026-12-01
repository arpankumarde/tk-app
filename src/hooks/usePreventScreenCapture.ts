import { useEffect } from "react";
import {
  allowScreenCaptureAsync,
  preventScreenCaptureAsync,
} from "expo-screen-capture";
import { SCREEN_CAPTURE_BLOCKED } from "@/constants/screenCapture";

/** expo-screen-capture's hook, gated on SCREEN_CAPTURE_BLOCKED. */
export function usePreventScreenCapture(key: string) {
  useEffect(() => {
    if (!SCREEN_CAPTURE_BLOCKED) return;
    preventScreenCaptureAsync(key).catch(() => {});
    return () => {
      allowScreenCaptureAsync(key).catch(() => {});
    };
  }, [key]);
}
