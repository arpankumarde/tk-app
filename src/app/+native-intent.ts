import { recordLinkTouch } from "@/utils/attribution";

export function redirectSystemPath({
  path,
  initial: _initial,
}: {
  path: string;
  initial: boolean;
}): string {
  try {
    const { pathname, search, hash } = parsePath(path);
    recordLinkTouch(search);
    const segments = pathname.split("/").filter(Boolean);
    const [first, second] = segments;
    const out = (target: string) => `${target}${search}`;

    // The sign-in token travels in the fragment, which routes cannot read.
    if (first === "login-link") {
      const token = hash || new URLSearchParams(search).get("token") || "";
      return `/login-link?token=${encodeURIComponent(token)}`;
    }

    // Affiliate links. The server route would set a cookie, which only helps a browser.
    if (first === "_api" && second === "affiliate" && segments[2] === "visit") {
      const code = new URLSearchParams(search).get("ref") || "";
      return `/affiliate-link?code=${encodeURIComponent(code)}`;
    }

    if (first === "order" && second) return out(`/user/orders/${second}`);

    if (first === "course" && !second) return out("/courses");
    if (first === "course" && second === "live") return out("/live-courses");

    if (first === "live-teaching") {
      if (second === "book" && segments[2]) return out(`/tutor/${segments[2]}`);
      return out("/one-on-one");
    }

    if (first === "expert" && !second) return out("/one-on-one");

    if (first === "live-test") {
      return out(second ? `/live/${second}` : "/live");
    }

    if (first === "mock-test") {
      if (!second) return out("/tests");
      if (second === "live") return out("/live");
      return out(`/tests/${second}`);
    }

    if (first === "bundle" || first === "bundles") {
      if (!second) return out("/bundles");
      return out(`/bundles/${second}`);
    }

    if (first === "study-notes") {
      if (!second) return out("/shop");
      return out(`/product/${second}`);
    }

    if (first === "student") {
      if (!second || second === "dashboard") return out("/user");
      if (second === "shop") return out("/user/products");
      if (second === "live-courses") return out("/user/live-teaching");
      if (second === "live") return out("/user/live-tests");
      if (second === "tests" && segments[3] === "leaderboard" && segments[4]) {
        return out(`/user/tests/leaderboard/${segments[4]}`);
      }
      return out(`/user/${segments.slice(1).join("/")}`);
    }

    return out(pathname);
  } catch {
    return path;
  }
}

function parsePath(input: string): { pathname: string; search: string; hash: string } {
  let s = input;
  const protoIdx = s.indexOf("://");
  if (protoIdx >= 0) {
    s = s.slice(protoIdx + 3);
    const slashIdx = s.indexOf("/");
    s = slashIdx >= 0 ? s.slice(slashIdx) : "/";
  }
  if (!s.startsWith("/")) s = `/${s}`;
  if (s === "/--" || s.startsWith("/--/")) s = s.slice(3) || "/";
  const qIdx = s.indexOf("?");
  const hIdx = s.indexOf("#");
  let endIdx = s.length;
  if (qIdx >= 0) endIdx = Math.min(endIdx, qIdx);
  if (hIdx >= 0) endIdx = Math.min(endIdx, hIdx);
  return {
    pathname: s.slice(0, endIdx) || "/",
    search: qIdx >= 0 ? s.slice(qIdx, hIdx >= 0 ? hIdx : undefined) : "",
    hash: hIdx >= 0 ? s.slice(hIdx + 1) : "",
  };
}
