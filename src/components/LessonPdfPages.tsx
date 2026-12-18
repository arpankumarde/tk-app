import { useState } from "react";
import DocumentViewer, {
  type DocumentPageImage,
} from "@/components/DocumentViewer";
import { toBase64 } from "@/utils/base64";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const OPEN_ERROR = "Could not open this PDF. Check your connection and try again.";
const PAGE_ERROR = "This page could not be loaded.";
// Page images are kept as base64, so a long PDF must not hold every page.
const MAX_CACHED_PAGES = 30;

type ReaderInfo = {
  totalPages: number;
  firstPage: { width: number; height: number };
};

const createPageLoader = ({
  courseId,
  lessonId,
  token,
  onSignedOut,
}: {
  courseId: number;
  lessonId: number;
  token: string | null;
  onSignedOut?: () => void;
}) => {
  const type = token ? "lesson" : "lessonPreview";
  const query = `type=${type}&courseId=${courseId}&lessonId=${lessonId}`;
  const headers: Record<string, string> = token
    ? { Authorization: `Bearer ${token}` }
    : {};

  const request = async (path: string, fallback: string) => {
    let response: Response;
    try {
      response = await fetch(`${BASE_URL}/_api/reader/${path}`, { headers });
    } catch {
      throw new Error(fallback);
    }
    if (response.ok) return response;
    // 403 here means no access to this lesson, not a dead session.
    if (response.status === 401 && token) onSignedOut?.();
    const data = await response.json().catch(() => null);
    const message = (data?.json || data)?.error;
    throw new Error(typeof message === "string" && message ? message : fallback);
  };

  let info: Promise<ReaderInfo> | null = null;
  const getInfo = () => {
    if (!info) {
      const next = request(`info?${query}`, OPEN_ERROR)
        .then((response) => response.json())
        .then((data) => (data.json || data) as ReaderInfo);
      info = next;
      next.catch(() => {
        info = null;
      });
    }
    return info;
  };

  const pages = new Map<number, Promise<string>>();
  const getPage = (page: number) => {
    const known = pages.get(page);
    if (known) {
      pages.delete(page);
      pages.set(page, known);
      return known;
    }
    const next = request(`page?${query}&page=${page}`, PAGE_ERROR)
      .then((response) => response.arrayBuffer())
      .then(
        (buffer) =>
          `data:image/webp;base64,${toBase64(new Uint8Array(buffer))}`,
      );
    pages.set(page, next);
    next.catch(() => pages.delete(page));
    if (pages.size > MAX_CACHED_PAGES) {
      pages.delete(pages.keys().next().value as number);
    }
    return next;
  };

  return async (page: number): Promise<DocumentPageImage> => {
    const { totalPages, firstPage } = await getInfo();
    return { url: await getPage(page), totalPages, ...firstPage };
  };
};

/**
 * A course PDF whose link the server withholds (its teacher has not allowed
 * downloads), shown as server-rendered page images from reader/page. With a
 * token it reads an enrolled lesson, without one a public preview lesson.
 * Remount (`key`) to change the lesson.
 */
export default function LessonPdfPages({
  courseId,
  lessonId,
  token = null,
  onSignedOut,
}: {
  courseId: number;
  lessonId: number;
  token?: string | null;
  onSignedOut?: () => void;
}) {
  const [loadPage] = useState(() =>
    createPageLoader({ courseId, lessonId, token, onSignedOut }),
  );
  return <DocumentViewer source={{ kind: "pages", loadPage }} />;
}
