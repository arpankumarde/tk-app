// Question, option and explanation HTML is written in the teacher's editor and
// shown in a WebView. Before it gets there, everything that can run script or
// load another document is taken out: script-like elements, inline event
// handlers and javascript: links. Tags are read the way a browser reads them,
// quotes included, so a handler cannot hide inside an odd attribute.

// Removed together with whatever they contain.
const DROPPED_WITH_CONTENT = new Set([
  "script",
  "style",
  "noscript",
  "template",
  "object",
  "applet",
  "frameset",
  "noembed",
  "noframes",
  "plaintext",
  "textarea",
  "title",
  "xmp",
]);

// Removed, their content stays.
const DROPPED_TAGS = new Set([
  "frame",
  "embed",
  "form",
  "base",
  "meta",
  "link",
  "animate",
  "animatetransform",
  "animatemotion",
  "set",
]);

const URL_ATTRIBUTES = new Set([
  "href",
  "src",
  "xlink:href",
  "action",
  "formaction",
  "poster",
  "background",
  "data",
]);

const TAG_SPACE = /[\t\n\f\r /]/;
const SPACE = /[\t\n\f\r ]/;
const NAME_END = /[\t\n\f\r />=]/;
const UNQUOTED_END = /[\t\n\f\r >]/;

type Attribute = { name: string; value: string; raw: string };

const decodeForCheck = (value: string) =>
  value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) =>
      String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff)),
    )
    .replace(/&#(\d+);?/g, (_, dec: string) =>
      String.fromCodePoint(Math.min(parseInt(dec, 10), 0x10ffff)),
    )
    .replace(/&colon;/gi, ":")
    .replace(/&(tab|newline);/gi, "")
    .replace(/[\u0000- ]/g, "")
    .toLowerCase();

const isSafeAttribute = ({ name, value }: Attribute) => {
  if (name.startsWith("on") || name === "srcdoc") return false;
  if (!URL_ATTRIBUTES.has(name)) return true;
  return !/^(javascript:|vbscript:|data:text\/html|data:application\/xhtml)/.test(
    decodeForCheck(value),
  );
};

// Reads the attributes of a tag from just after its name. Returns null when
// the tag never closes.
const readAttributes = (html: string, start: number) => {
  const attributes: Attribute[] = [];
  let i = start;
  for (;;) {
    while (i < html.length && TAG_SPACE.test(html[i])) i++;
    if (i >= html.length) return null;
    if (html[i] === ">") return { attributes, end: i + 1 };

    const nameStart = i;
    if (html[i] === "=") i++;
    while (i < html.length && !NAME_END.test(html[i])) i++;
    const name = html.slice(nameStart, i).toLowerCase();

    let j = i;
    while (j < html.length && SPACE.test(html[j])) j++;
    let value = "";
    if (html[j] === "=") {
      j++;
      while (j < html.length && SPACE.test(html[j])) j++;
      const quote = html[j];
      if (quote === '"' || quote === "'") {
        const close = html.indexOf(quote, j + 1);
        if (close < 0) return null;
        value = html.slice(j + 1, close);
        j = close + 1;
      } else {
        const valueStart = j;
        while (j < html.length && !UNQUOTED_END.test(html[j])) j++;
        value = html.slice(valueStart, j);
      }
      i = j;
    }
    attributes.push({ name, value, raw: html.slice(nameStart, i) });
  }
};

// Index just past the closing tag of `name`, searching from `from`.
const closingTagEnd = (html: string, name: string, from: number) => {
  const found = new RegExp(`</${name}[\\t\\n\\f\\r />]`, "i").exec(
    html.slice(from),
  );
  if (!found) return -1;
  const close = html.indexOf(">", from + found.index);
  return close < 0 ? -1 : close + 1;
};

const clean = (html: string) => {
  let out = "";
  let i = 0;

  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt < 0) {
      out += html.slice(i);
      break;
    }
    out += html.slice(i, lt);

    if (html.startsWith("<!--", lt)) {
      const close = html.indexOf("-->", lt + 4);
      if (close < 0) break;
      i = close + 3;
      continue;
    }

    const open = /^<(\/?)([a-zA-Z][^\t\n\f\r />]*)/.exec(
      html.slice(lt, lt + 80),
    );
    if (!open) {
      const next = html[lt + 1];
      if (next === "!" || next === "?" || next === "/") {
        const close = html.indexOf(">", lt);
        if (close < 0) break;
        i = close + 1;
      } else {
        out += "&lt;";
        i = lt + 1;
      }
      continue;
    }

    const name = open[2].toLowerCase();
    const tag = readAttributes(html, lt + open[0].length);
    if (!tag) break;

    if (open[1]) {
      if (!DROPPED_WITH_CONTENT.has(name) && !DROPPED_TAGS.has(name)) {
        out += `</${open[2]}>`;
      }
      i = tag.end;
      continue;
    }

    if (DROPPED_WITH_CONTENT.has(name)) {
      const close = closingTagEnd(html, name, tag.end);
      if (close < 0) break;
      i = close;
      continue;
    }

    if (DROPPED_TAGS.has(name)) {
      i = tag.end;
      continue;
    }

    const kept = tag.attributes.filter(isSafeAttribute);
    out +=
      kept.length === tag.attributes.length
        ? html.slice(lt, tag.end)
        : `<${open[2]}${kept.map((a) => ` ${a.raw}`).join("")}>`;
    i = tag.end;

    // A browser reads an iframe's content as text up to its closing tag.
    if (name === "iframe") {
      const close = closingTagEnd(html, name, tag.end);
      if (close < 0) break;
      out += "</iframe>";
      i = close;
    }
  }

  return out.replace(/<p>(\s|&nbsp;|<br\s*\/?\s*>)*<\/p>/gi, "");
};

const cache = new Map<string, string>();
const CACHE_LIMIT = 400;

export const sanitizeHtml = (html: string) => {
  const hit = cache.get(html);
  if (hit !== undefined) return hit;
  const result = clean(html);
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(html, result);
  return result;
};

// For the question WebViews: the document itself and frames inside it may
// load, but a tapped link must not replace the question with another page.
export const isQuestionDocumentLoad = (request: {
  url: string;
  isTopFrame?: boolean;
}) =>
  request.isTopFrame === false ||
  request.url.startsWith("about:") ||
  request.url.startsWith("data:");
