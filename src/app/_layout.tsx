import ForceUpdate from "@/components/ForceUpdate";
import UpdateAvailableSheet from "@/components/UpdateAvailableSheet";
// Spin and Win is paused; restore this import and the launcher below to bring it back.
// import SpinWinLauncher from "@/components/spin-win/SpinWinLauncher";
import { AuthProvider } from "@/context/AuthContext";
import { CartProvider } from "@/context/CartContext";
import { CheckoutSignInProvider } from "@/context/CheckoutSignInContext";
import { PurchaseDetailsProvider } from "@/context/PurchaseDetailsContext";
import { EnrollmentProvider } from "@/context/EnrollmentContext";
import { useForceUpdate } from "@/hooks/useForceUpdate";
import { initAttribution } from "@/utils/attribution";
import { restoreThemePreference } from "@/utils/themePreference";
import * as Clarity from "@microsoft/react-native-clarity";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "../../global.css";

export { default as ErrorBoundary } from "@/components/ScreenError";

const CLARITY_ID = process.env.EXPO_PUBLIC_CLARITY_ID;
if (
  CLARITY_ID &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
) {
  try {
    Clarity.initialize(CLARITY_ID);
  } catch (e) {
    console.warn("Clarity failed to initialize:", e);
  }
}

export default function RootLayout() {
  const { forceUpdate, currentVersion } = useForceUpdate();
  const [themeReady, setThemeReady] = useState(false);

  useEffect(() => {
    restoreThemePreference().finally(() => setThemeReady(true));
    void initAttribution();
  }, []);

  if (!themeReady) return null;

  if (forceUpdate?.required) {
    return (
      <SafeAreaProvider>
        <ForceUpdate
          latestVersion={forceUpdate.latestVersion}
          currentVersion={currentVersion}
        />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <EnrollmentProvider>
          <CartProvider>
            <PurchaseDetailsProvider>
              <CheckoutSignInProvider>
                <Stack screenOptions={{ headerShown: false }} />
                {forceUpdate?.available && (
                  <UpdateAvailableSheet
                    latestVersion={forceUpdate.latestVersion}
                    currentVersion={currentVersion}
                  />
                )}
                {/* <SpinWinLauncher /> */}
              </CheckoutSignInProvider>
            </PurchaseDetailsProvider>
          </CartProvider>
        </EnrollmentProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
