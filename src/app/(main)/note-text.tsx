import ReaderHeader from "@/components/ReaderHeader";
import { useAuth } from "@/context/AuthContext";
import { isAuthError } from "@/utils/authError";
import { sanitizeHtml } from "@/utils/questionHtml";
import Feather from "@react-native-vector-icons/feather";
import { router, useLocalSearchParams } from "expo-router";
import { usePreventScreenCapture } from "@/hooks/usePreventScreenCapture";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const LOAD_ERROR = "This text could not be loaded.";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; title: string; content: string };

const PALETTE = {
  light: { bg: "#FFFFFF", text: "#21283B", soft: "#4A5063", link: "#1F5C63", line: "#E3E5EB", raised: "#F3F4F7" },
  dark: { bg: "#151925", text: "#EEF0F5", soft: "#A9B0C2", link: "#86D0CA", line: "#2F3546", raised: "#1E2331" },
};

// The teacher's rich text in a plain reading page. Wide tables scroll inside
// their own frame, as on the web, and nothing can be selected or copied.
const buildTextHtml = (body: string, dark: boolean) => {
  const c = dark ? PALETTE.dark : PALETTE.light;
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5">
<style>
  * { box-sizing: border-box; -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; }
  html, body { margin: 0; background: ${c.bg}; color: ${c.text}; }
  body { padding: 20px 18px 48px; font-family: -apple-system, Roboto, "Segoe UI", sans-serif; font-size: 16px; line-height: 1.7; overflow-wrap: anywhere; }
  p { margin: 0 0 16px; }
  h1, h2, h3, h4, h5, h6 { margin: 22px 0 10px; font-size: 18px; line-height: 1.35; }
  h1:first-child, h2:first-child, h3:first-child { margin-top: 0; }
  ul, ol { margin: 0 0 16px; padding-left: 24px; }
  li { margin-bottom: 6px; }
  a { color: ${c.link}; }
  img, video, iframe { max-width: 100%; height: auto; border-radius: 8px; }
  iframe { width: 100%; aspect-ratio: 16 / 9; border: 0; }
  blockquote { margin: 0 0 16px; padding: 10px 14px; border: 1px solid ${c.line}; border-radius: 10px; background: ${c.raised}; color: ${c.soft}; }
  hr { border: 0; height: 1px; background: ${c.line}; margin: 20px 0; }
  pre, code { font-family: monospace; background: ${c.raised}; border-radius: 6px; }
  pre { padding: 12px; overflow-x: auto; }
  .tk-table { overflow-x: auto; margin: 0 0 16px; border: 1px solid ${c.line}; border-radius: 10px; }
  table { border-collapse: collapse; min-width: 100%; font-size: 14px; }
  th, td { padding: 8px 10px; border: 1px solid ${c.line}; text-align: left; vertical-align: top; }
  th { background: ${c.raised}; }
</style></head><body>${body}
<script>document.addEventListener('contextmenu', function (e) { e.preventDefault(); });</script>
</body></html>`;
};

const wrapTables = (html: string) => {
  let depth = 0;
  return html.replace(/<table\b[^>]*>|<\/table\s*>/gi, (tag) => {
    if (tag[1] === "/") {
      if (depth === 0) return tag;
      depth -= 1;
      return depth === 0 ? `${tag}</div>` : tag;
    }
    depth += 1;
    return depth === 1 ? `<div class="tk-table">${tag}` : tag;
  });
};

/** Reads one text note of a study note. The server decides access: free-preview texts are public, the rest need a purchase. */
export default function NoteTextScreen() {
  const { productId, textId, title, preview } = useLocalSearchParams<{
    productId: string;
    textId: string;
    title?: string;
    preview?: string;
  }>();
  usePreventScreenCapture("study-note-text");
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const { token, invalidateSession } = useAuth();
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(async () => {
    let response: Response;
    let payload: any;
    try {
      response = await fetch(
        `${BASE_URL}/_api/shop/note-text?productId=${encodeURIComponent(productId)}&textId=${encodeURIComponent(textId)}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      );
      const data = await response.json();
      payload = data?.json || data;
    } catch {
      return { status: "error", message: LOAD_ERROR } as State;
    }
    // 403 here means the note is not bought, not a dead session.
    if (token && response.status !== 403 && isAuthError(response.status, payload)) {
      invalidateSession();
      return { status: "error", message: "Your session has ended. Sign in again." } as State;
    }
    if (!response.ok || typeof payload?.content !== "string") {
      return {
        status: "error",
        message: typeof payload?.error === "string" ? payload.error : LOAD_ERROR,
      } as State;
    }
    return {
      status: "ready",
      title: payload.title || title || "Text note",
      content: payload.content,
    } as State;
  }, [productId, textId, token, title, invalidateSession]);

  useEffect(() => {
    let active = true;
    load().then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, [load, attempt]);

  const retry = () => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  };

  const heading = state.status === "ready" ? state.title : title || "Text note";

  const renderBody = () => {
    if (state.status === "loading") {
      return (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#3A9590" />
        </View>
      );
    }
    if (state.status === "error") {
      return (
        <View className="flex-1 items-center justify-center px-8">
          <Feather name="alert-circle" size={36} color="#9B3559" />
          <Text className="mt-4 text-center text-base font-extrabold text-ink dark:text-white">
            {state.message}
          </Text>
          <TouchableOpacity
            onPress={retry}
            className="mt-5 flex-row items-center rounded-2xl bg-primary-deep px-6 py-3"
          >
            <Feather name="refresh-cw" size={14} color="#fff" />
            <Text className="ml-2 text-sm font-extrabold text-white">Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <WebView
        key={isDark ? "dark" : "light"}
        source={{ html: buildTextHtml(wrapTables(sanitizeHtml(state.content)), isDark) }}
        // With a narrower list iOS opens embedded videos in Safari.
        originWhitelist={["*"]}
        onShouldStartLoadWithRequest={(request) => {
          if (
            request.url === "about:blank" ||
            request.url.startsWith("data:") ||
            request.isTopFrame === false
          ) {
            return true;
          }
          if (/^(https?:|mailto:|tel:)/i.test(request.url)) {
            Linking.openURL(request.url).catch(() => {});
          }
          return false;
        }}
        setSupportMultipleWindows={false}
        javaScriptCanOpenWindowsAutomatically={false}
        allowFileAccess={false}
        allowsLinkPreview={false}
        allowsInlineMediaPlayback
        style={{ flex: 1, backgroundColor: isDark ? PALETTE.dark.bg : PALETTE.light.bg }}
      />
    );
  };

  return (
    <SafeAreaView edges={["top", "left", "right"]} className="flex-1 bg-white dark:bg-night">
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      <ReaderHeader
        title={heading}
        subtitle={preview === "1" ? "Free preview" : undefined}
        onClose={() => router.back()}
      />
      {renderBody()}
    </SafeAreaView>
  );
}
