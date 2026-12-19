import InsetSafeAreaView from "@/components/InsetSafeAreaView";
import AppModal from "@/components/AppModal";
import { ActivityIndicator, TouchableOpacity, View, Text } from "react-native";
import { WebView } from "react-native-webview";
import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { useEffect, useRef } from "react";
import { isPaymentAppUrl, openPaymentApp } from "@/utils/upiIntent";
import { HIDE_WEBVIEW_UA_JS } from "@/utils/paymentWebView";

/**
 * Where a checkout ends, on any host: PayU posts back to its callback; a pay
 * link that went to Cashfree passes through Cashfree's return (which settles the
 * order without a session) and lands on /pay-status.
 */
const DONE_PATHS = ["/_api/payment/payu/callback", "/pay-status"];

/**
 * A checkout for flows whose return URL is the website's rather than the app's
 * deep link (order retry on PayU, pay links). `source` is the auto-submitting
 * form from buildPayuForm, or a server page that opens PayU or Cashfree,
 * whichever admin Settings names. `onDone` runs once, when the gateway hands
 * back or the student closes the sheet; the caller then asks the server how the
 * order ended.
 */
export default function PayuSheet({
  source,
  onDone,
}: {
  source: { html: string; baseUrl?: string } | { uri: string; headers?: Record<string, string> } | null;
  onDone: () => void;
}) {
  const { colorScheme } = useColorScheme();
  const doneRef = useRef(false);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone();
  };

  useEffect(() => {
    doneRef.current = false;
  }, [source]);

  if (!source) return null;

  return (
    <AppModal visible animationType="slide" onRequestClose={finish}>
      <InsetSafeAreaView className="flex-1 bg-white dark:bg-night">
        <View className="flex-row items-center justify-between px-4 py-3 border-b border-line dark:border-night-line">
          <Text className="text-base font-extrabold text-ink dark:text-white">
            Secure payment
          </Text>
          <TouchableOpacity
            onPress={finish}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Feather
              name="x"
              size={22}
              color={colorScheme === "dark" ? "#A9B0C2" : "#4A5063"}
            />
          </TouchableOpacity>
        </View>
        <WebView
          source={source}
          onShouldStartLoadWithRequest={({ url }) => {
            if (isPaymentAppUrl(url)) {
              openPaymentApp(url);
              return false;
            }
            return true;
          }}
          onNavigationStateChange={({ url }) => {
            if (url && DONE_PATHS.some((path) => url.includes(path))) finish();
          }}
          // Card and netbanking flows pass through bank 3-D Secure domains.
          originWhitelist={["*"]}
          setSupportMultipleWindows={false}
          injectedJavaScriptBeforeContentLoaded={HIDE_WEBVIEW_UA_JS}
          startInLoadingState
          renderLoading={() => (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="large" color="#3A9590" />
            </View>
          )}
        />
      </InsetSafeAreaView>
    </AppModal>
  );
}
