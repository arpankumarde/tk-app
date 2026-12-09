import * as Application from "expo-application";
import Constants from "expo-constants";
import { Linking, Platform } from "react-native";

const STORE_URL = Platform.select({
  android: `https://play.google.com/store/apps/details?id=${Application.applicationId}`,
  default: Constants.expoConfig?.ios?.appStoreUrl ?? "https://testkart.in",
});

export function openStore() {
  if (STORE_URL) Linking.openURL(STORE_URL).catch(() => {});
}
