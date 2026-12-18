import { useColorScheme } from "nativewind";
import { useState } from "react";
import { Linking, Text } from "react-native";
import { WebView } from "react-native-webview";
import { isQuestionDocumentLoad, sanitizeHtml } from "@/utils/questionHtml";

const KATEX = "https://cdn.jsdelivr.net/npm/katex@0.16.45/dist";

const NEEDS_WEBVIEW =
  /<img|data-type="(?:mathematics|inline-math|block-math)"|<table|<ol|<ul|<video|<iframe/i;

const toPlainText = (html: string) =>
  html
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const buildDocument = (html: string, dark: boolean) => {
  const color = dark ? "#EEF0F5" : "#21283B";
  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1" />
<link rel="stylesheet" href="${KATEX}/katex.min.css" crossorigin="anonymous" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: transparent; color: ${color}; font: 15px/1.5 -apple-system, 'Segoe UI', sans-serif; overflow-x: hidden; }
  p, li, span, strong, em, b, td, th { color: ${color}; }
  p { margin-bottom: 8px; }
  ol, ul { padding-left: 20px; margin-bottom: 8px; }
  img { display: block; max-width: 100%; height: auto; border-radius: 8px; margin: 4px 0; }
  table { width: 100%; border-collapse: collapse; }
  td, th { border: 1px solid #7C8396; padding: 6px; }
</style>
</head>
<body><div id="content">${html}</div>
<script src="${KATEX}/katex.min.js" crossorigin="anonymous"></script>
<script>
  document.querySelectorAll('[data-type="mathematics"], [data-type="inline-math"], [data-type="block-math"]').forEach(function (el) {
    var math = el.getAttribute('data-latex') || el.getAttribute('data-katex-content') || el.getAttribute('data-math') || el.getAttribute('data-formula');
    if (!math || !window.katex) return;
    try { katex.render(math, el, { throwOnError: false, displayMode: el.getAttribute('data-type') === 'block-math' }); } catch (e) {}
  });
  var content = document.getElementById('content');
  function report() { window.ReactNativeWebView.postMessage(String(Math.ceil(content.getBoundingClientRect().height))); }
  new ResizeObserver(report).observe(content);
  window.addEventListener('load', report);
</script>
</body>
</html>`;
};

/** Question, option or explanation HTML: plain text where possible, else a WebView that sizes itself. */
export default function QuestionHtml({
  html,
  className = "text-[15px] leading-6 text-ink dark:text-white",
}: {
  html: string | null | undefined;
  className?: string;
}) {
  const { colorScheme } = useColorScheme();
  const [height, setHeight] = useState(32);
  if (!html) return null;

  const clean = sanitizeHtml(html);
  if (!NEEDS_WEBVIEW.test(clean)) {
    return (
      <Text className={className}>
        {/<[^>]+>|&\w+;/.test(clean) ? toPlainText(clean) : clean}
      </Text>
    );
  }

  return (
    <WebView
      originWhitelist={["*"]}
      source={{ html: buildDocument(clean, colorScheme === "dark") }}
      style={{ height, backgroundColor: "transparent" }}
      scrollEnabled={false}
      showsVerticalScrollIndicator={false}
      onShouldStartLoadWithRequest={(request) => {
        if (isQuestionDocumentLoad(request)) return true;
        if (/^https?:/i.test(request.url)) void Linking.openURL(request.url);
        return false;
      }}
      onMessage={(event) => {
        const next = Number(event.nativeEvent.data);
        if (next > 0) setHeight(next + 4);
      }}
    />
  );
}
