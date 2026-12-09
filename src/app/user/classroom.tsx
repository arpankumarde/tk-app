import { useAuth } from "@/context/AuthContext";
import Feather from "@react-native-vector-icons/feather";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useColorScheme } from "nativewind";
import { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL ?? "https://testkart.in";
const ORIGIN = new URL(BASE_URL).origin;

// The web session cookie holds the same token the app signs in with, and the
// server takes an Authorization header before the cookie. So the web
// classroom (video room, chat, whiteboard, materials) runs here as it is: this
// script adds the app's token to the page's own calls to the site, before any
// page script runs, and hides Android's WebView marker so the video provider
// treats the page as Chrome. The token never goes to any other origin.
const bridgeScript = (token: string) => `
(function () {
  var TOKEN = ${JSON.stringify(token)};
  var ORIGIN = ${JSON.stringify(ORIGIN)};
  try {
    var ua = navigator.userAgent;
    Object.defineProperty(navigator, "userAgent", { get: function () { return ua.replace("; wv", ""); } });
  } catch (e) {}
  if (location.origin !== ORIGIN) return;
  function sameSite(url) {
    try { return new URL(url, location.href).origin === ORIGIN; } catch (e) { return false; }
  }
  var nativeFetch = window.fetch;
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : input instanceof URL ? input.href : input && input.url;
    if (url && sameSite(url)) {
      init = init || {};
      var headers = new Headers(init.headers || (typeof input !== "string" && input.headers) || {});
      if (!headers.has("Authorization")) headers.set("Authorization", "Bearer " + TOKEN);
      init.headers = headers;
    }
    return nativeFetch.call(window, input, init);
  };
  var open = XMLHttpRequest.prototype.open;
  var send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__tkSameSite = sameSite(String(url));
    return open.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    if (this.__tkSameSite) {
      try { this.setRequestHeader("Authorization", "Bearer " + TOKEN); } catch (e) {}
    }
    return send.apply(this, arguments);
  };
})();
true;
`;

const inClassroom = (url: string) => {
  try {
    const u = new URL(url);
    return u.origin === ORIGIN && u.pathname.startsWith("/mentorship/classroom/");
  } catch {
    return false;
  }
};

// A live class, joined inside the app: a 1:1 class (kind "booking") or a live
// course class (kind "group"). The room opens 10 minutes before the start.
export default function Classroom() {
  const { kind, id } = useLocalSearchParams<{ kind: string; id: string }>();
  const { token } = useAuth();
  const { colorScheme } = useColorScheme();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const valid = (kind === "booking" || kind === "group") && !!id && /^[0-9a-f-]{36}$/i.test(id);
  const uri = `${BASE_URL}/mentorship/classroom/${kind}/${id}`;
  const script = useMemo(() => (token ? bridgeScript(token) : ""), [token]);

  const left = useRef(false);
  const leave = () => {
    if (left.current) return;
    left.current = true;
    if (router.canGoBack()) router.back();
    else router.replace("/user/live-teaching" as any);
  };

  const confirmLeave = () =>
    Alert.alert("Leave the class?", "You can join again while the class is on.", [
      { text: "Stay", style: "cancel" },
      { text: "Leave", style: "destructive", onPress: leave },
    ]);

  const ink = colorScheme === "dark" ? "#EEF0F5" : "#21283B";

  if (!valid || !token) {
    return (
      <SafeAreaView className="flex-1 bg-paper dark:bg-night items-center justify-center px-8">
        <Text className="text-base font-bold text-ink dark:text-white text-center">
          This class link is not valid.
        </Text>
        <TouchableOpacity
          onPress={leave}
          className="mt-5 px-5 h-11 rounded-lg items-center justify-center bg-primary-deep"
        >
          <Text className="text-white font-bold">Back to my live classes</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} className="flex-1 bg-paper dark:bg-night">
      <Stack.Screen options={{ gestureEnabled: false }} />
      <View className="flex-row items-center px-4 py-2.5 border-b border-line dark:border-night-line">
        <TouchableOpacity
          onPress={confirmLeave}
          accessibilityRole="button"
          accessibilityLabel="Leave the class"
          className="w-10 h-10 rounded-full items-center justify-center bg-sand dark:bg-night-raised"
        >
          <Feather name="x" size={20} color={ink} />
        </TouchableOpacity>
        <Text className="flex-1 mx-3 text-base font-bold text-ink dark:text-white" numberOfLines={1}>
          Live class
        </Text>
      </View>

      {failed ? (
        <View className="flex-1 items-center justify-center px-8">
          <Feather name="wifi-off" size={28} color="#3A9590" />
          <Text className="mt-3 text-base font-bold text-ink dark:text-white text-center">
            The classroom could not be opened.
          </Text>
          <Text className="mt-1 text-sm text-ink-soft dark:text-night-soft text-center">
            Check your connection and try again.
          </Text>
          <TouchableOpacity
            onPress={() => {
              setFailed(false);
              setAttempt((a) => a + 1);
            }}
            className="mt-5 px-5 h-11 rounded-lg items-center justify-center bg-primary-deep"
          >
            <Text className="text-white font-bold">Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <WebView
          key={attempt}
          source={{ uri }}
          injectedJavaScriptBeforeContentLoaded={script}
          injectedJavaScriptBeforeContentLoadedForMainFrameOnly
          javaScriptEnabled
          domStorageEnabled
          mediaPlaybackRequiresUserAction={false}
          allowsInlineMediaPlayback
          mediaCapturePermissionGrantType="grant"
          allowsFullscreenVideo
          setSupportMultipleWindows={false}
          startInLoadingState
          renderLoading={() => (
            <View className="absolute inset-0 items-center justify-center bg-paper dark:bg-night">
              <ActivityIndicator size="large" color="#3A9590" />
              <Text className="mt-3 text-sm text-ink-soft dark:text-night-soft">Opening the classroom...</Text>
            </View>
          )}
          onError={() => setFailed(true)}
          onShouldStartLoadWithRequest={({ url, isTopFrame }) => {
            if (isTopFrame === false) return true;
            if (url.startsWith("about:") || inClassroom(url)) return true;
            if (url.startsWith(ORIGIN)) {
              leave();
              return false;
            }
            return true;
          }}
          onNavigationStateChange={({ url }) => {
            if (url && url.startsWith(ORIGIN) && !inClassroom(url)) leave();
          }}
        />
      )}
    </SafeAreaView>
  );
}
