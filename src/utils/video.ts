export const isYouTubeUrl = (url: string) =>
  url.includes("youtube.com/") || url.includes("youtu.be/");

// Watch links (with v= anywhere in the query), shorts, live, embed and youtu.be.
const YOUTUBE_VIDEO_ID =
  /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/|v\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/;

export const getYouTubeEmbedUrl = (url: string) => {
  const match = url.match(YOUTUBE_VIDEO_ID);
  return match
    ? `https://www.youtube-nocookie.com/embed/${match[1]}?rel=0&modestbranding=1&controls=1&playsinline=1&autoplay=1`
    : url;
};

// A lesson URL is teacher-entered text. Only an http(s) address goes into a
// player page, escaped so it cannot close the attribute it sits in.
export const mediaSrc = (url: string) => {
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return "about:blank";
  return trimmed
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
};

// Top-frame pages the Gumlet player WebView may show. Frames inside Gumlet's player are not
// restricted: on iOS an originWhitelist also applies to iframes and hands any miss to Safari.
const GUMLET_PLAYER_PAGE =
  /^https:\/\/(testkart\.in|([a-z0-9-]+\.)+gumlet\.io)(\/|\?|#|$)/i;

export const isGumletPlayerPageAllowed = (url: string) =>
  url.startsWith("about:") || GUMLET_PLAYER_PAGE.test(url);

// DRM lessons play only in Gumlet's hosted player. The iframe sits in a testkart.in page so the
// embed sees testkart.in as its referrer, which a Gumlet domain restriction checks.
export const getGumletPlayerHTML = (embedUrl: string) => `<!DOCTYPE html>
<html><head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: #000; }
    iframe { position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: none; }
  </style>
</head><body>
  <iframe src="${encodeURI(embedUrl)}" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe>
</body></html>`;

export const getYouTubePlayerHTML = (embedUrl: string) => `<!DOCTYPE html>
<html><head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: #000; }
    iframe { position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: none; }
  </style>
</head><body>
  <iframe src="${mediaSrc(embedUrl)}" allow="autoplay; fullscreen; encrypted-media" allowfullscreen></iframe>
</body></html>`;
