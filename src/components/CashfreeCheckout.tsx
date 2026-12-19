import InsetSafeAreaView from "@/components/InsetSafeAreaView";
import AppModal from "@/components/AppModal";
import type { CashfreeSession, MandateSession } from "@/types/live";
import { livePost } from "@/utils/liveApi";
import { HIDE_WEBVIEW_UA_JS } from "@/utils/paymentWebView";
import { isPaymentAppUrl, openPaymentApp } from "@/utils/upiIntent";
import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { WebView } from "react-native-webview";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL ?? "https://testkart.in";
// A new autopay mandate can take a few seconds to show as active at the bank.
const MANDATE_CHECKS = 6;
const MANDATE_CHECK_GAP_MS = 4000;

export type CashfreeOutcome =
  | { status: "completed" }
  | { status: "pending"; message: string }
  | { status: "failed"; message: string };

type Props = {
  /** A one-time payment: a trial, a live course or an overdue plan renewal. */
  session?: CashfreeSession | null;
  /** A weekly plan: autopay set up and the first 4 weeks paid in one go. */
  mandate?: MandateSession | null;
  token: string;
  onDone: (outcome: CashfreeOutcome) => void;
  /** "order" for cart, bundle, live test and retry payments; changes where the messages point. */
  purpose?: "live" | "order";
};

// Live classes are always paid through Cashfree; cart, bundle, live test and
// retry payments are when it is the gateway set in admin Settings (the server
// then answers with a Cashfree session instead of PayU's form). The web opens Cashfree's
// SDK on a server page only because of its own Content Security Policy; here
// the SDK runs in a local page whose origin is the site (baseUrl), which is
// the domain Cashfree has whitelisted. Cashfree finishes by sending the page
// to the return URL on the site - ?order_id=...&gateway=cashfree for a payment,
// ?package=...&gateway=cashfree_mandate for autopay - which is caught here and
// settled through payment/cashfree/verify or mentorship/packages/verify.
const checkoutHtml = (cfg: {
  kind: "order" | "subscription";
  sessionId: string;
  mode: string;
}) => {
  const json = JSON.stringify(cfg).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;font-family:sans-serif;color:#21283B;background:#fff}</style>
<script src="https://sdk.cashfree.com/js/v3/cashfree.js"></script></head>
<body><p id="msg">Opening secure payment...</p>
<script>
(function () {
  var cfg = ${json};
  function post(m) { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(m)); }
  if (!window.Cashfree) return post({ type: "error", message: "The payment window could not be loaded. Check your connection and try again." });
  var cashfree = window.Cashfree({ mode: cfg.mode });
  var started = cfg.kind === "subscription"
    ? cashfree.subscriptionsCheckout({ subsSessionId: cfg.sessionId, redirectTarget: "_self" })
    : cashfree.checkout({ paymentSessionId: cfg.sessionId, redirectTarget: "_self" });
  Promise.resolve(started).then(function (r) {
    if (r && r.error) post({ type: "error", message: r.error.message });
  }, function (e) { post({ type: "error", message: e && e.message }); });
})();
</script></body></html>`;
};

const isReturnUrl = (url: string, gateway: string) =>
  url.startsWith(BASE_URL) && new RegExp(`[?&]gateway=${gateway}(&|$)`).test(url);

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function CashfreeCheckout({
  session,
  mandate,
  token,
  onDone,
  purpose = "live",
}: Props) {
  const { colorScheme } = useColorScheme();
  const where = purpose === "order" ? "your orders" : "your live classes";
  const [verifying, setVerifying] = useState(false);
  const settled = useRef(false);

  // A screen can open a second checkout after the first one ends; each starts unsettled.
  const sessionKey = mandate?.subsSessionId ?? session?.paymentSessionId ?? null;
  useEffect(() => {
    settled.current = false;
  }, [sessionKey]);

  const verifyOrder = async (
    orderId: number,
    returned: boolean,
  ): Promise<CashfreeOutcome> => {
    const result = await livePost<{ orderStatus: string | null; message: string }>(
      "payment/cashfree/verify",
      { orderId },
      token,
    );
    if (result.orderStatus === "completed") return { status: "completed" };
    if (result.orderStatus === "pending") {
      return returned
        ? {
            status: "pending",
            message:
              `Your payment is still being confirmed. Check ${where} in a minute.`,
          }
        : {
            status: "failed",
            message:
              `The payment was not completed. If money left your account, it will show in ${where} within a few minutes.`,
          };
    }
    if (result.orderStatus === "refunded") {
      return {
        status: "failed",
        message:
          "That checkout had already been replaced, so this payment is being refunded in full. Please try again.",
      };
    }
    return {
      status: "failed",
      message: result.message || "The payment did not go through.",
    };
  };

  const verifyMandate = async (
    packageId: string,
    returned: boolean,
  ): Promise<CashfreeOutcome> => {
    let last: { status: string; message: string } | null = null;
    for (let i = 0; i < (returned ? MANDATE_CHECKS : 1); i++) {
      if (i > 0) await wait(MANDATE_CHECK_GAP_MS);
      last = await livePost<{ status: string; message: string }>(
        "mentorship/packages/verify",
        { packageId },
        token,
      );
      if (last.status !== "pending") break;
    }
    if (last?.status === "active") return { status: "completed" };
    if (last?.status === "pending") {
      return returned
        ? {
            status: "pending",
            message:
              "Your bank is still confirming autopay. We will email you once it is done.",
          }
        : {
            status: "failed",
            message:
              "Autopay was not set up, so nothing was charged. You can try again.",
          };
    }
    return {
      status: "failed",
      message: last?.message || "Autopay was not set up. Nothing was charged.",
    };
  };

  const settle = async (returned: boolean) => {
    if (settled.current || (!session && !mandate)) return;
    settled.current = true;
    setVerifying(true);
    try {
      onDone(
        mandate
          ? await verifyMandate(mandate.packageId, returned)
          : await verifyOrder(session!.orderId, returned),
      );
    } catch (e: any) {
      onDone({
        status: "pending",
        message:
          e?.message ||
          `Could not check the payment. Check ${where} in a minute.`,
      });
    } finally {
      setVerifying(false);
    }
  };

  if (!session && !mandate) return null;

  const cfg = mandate
    ? { kind: "subscription" as const, sessionId: mandate.subsSessionId, mode: mandate.mode }
    : { kind: "order" as const, sessionId: session!.paymentSessionId, mode: session!.mode };
  const gateway = mandate ? "cashfree_mandate" : "cashfree";

  return (
    <AppModal
      visible
      animationType="slide"
      onRequestClose={() => !verifying && settle(false)}
    >
      <InsetSafeAreaView className="flex-1 bg-paper dark:bg-night">
        <View className="flex-row items-center px-4 py-3 border-b border-line dark:border-night-line">
          <TouchableOpacity
            onPress={() => !verifying && settle(false)}
            disabled={verifying}
            accessibilityRole="button"
            accessibilityLabel="Close payment"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Feather
              name="x"
              size={24}
              color={colorScheme === "dark" ? "#fff" : "#21283B"}
            />
          </TouchableOpacity>
          <Text className="ml-4 text-base font-extrabold text-ink dark:text-white">
            {mandate ? "Set up autopay" : "Complete payment"}
          </Text>
        </View>

        {verifying ? (
          <View className="flex-1 items-center justify-center px-8">
            <ActivityIndicator size="large" color="#3A9590" />
            <Text className="mt-4 text-base font-bold text-ink dark:text-white text-center">
              {mandate ? "Confirming your autopay..." : "Confirming your payment..."}
            </Text>
            <Text className="mt-1 text-sm text-ink-soft dark:text-night-soft text-center">
              This can take up to half a minute. Please keep the app open.
            </Text>
          </View>
        ) : (
          <WebView
            source={{ html: checkoutHtml(cfg), baseUrl: BASE_URL }}
            // The default list drops UPI links on iOS.
            originWhitelist={["*"]}
            injectedJavaScriptBeforeContentLoaded={HIDE_WEBVIEW_UA_JS}
            onShouldStartLoadWithRequest={({ url }) => {
              if (isReturnUrl(url, gateway)) {
                settle(true);
                return false;
              }
              if (isPaymentAppUrl(url)) {
                openPaymentApp(url);
                return false;
              }
              return true;
            }}
            onMessage={(event) => {
              try {
                const data = JSON.parse(event.nativeEvent.data);
                if (data?.type === "error" && !settled.current) {
                  settled.current = true;
                  onDone({
                    status: "failed",
                    message: data.message || "The payment could not start.",
                  });
                }
              } catch {}
            }}
            setSupportMultipleWindows={false}
            javaScriptEnabled
            domStorageEnabled
            startInLoadingState
            renderLoading={() => (
              <View className="flex-1 items-center justify-center">
                <ActivityIndicator size="large" color="#3A9590" />
              </View>
            )}
          />
        )}
      </InsetSafeAreaView>
    </AppModal>
  );
}
