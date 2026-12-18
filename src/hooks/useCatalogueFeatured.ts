import { liveGet } from "@/utils/liveApi";
import { useEffect, useState } from "react";

type Section = "courses" | "tests" | "notes";

const NONE: never[] = [];

/**
 * The row the Testkart team picks for a catalogue screen (often empty). Items
 * have the shape of that screen's own list. Off while the student searches,
 * filters or pages; a failure only hides the row.
 */
export function useCatalogueFeatured<T extends { id: number }>(
  section: Section,
  enabled: boolean,
): T[] {
  const [items, setItems] = useState<T[]>(NONE);

  useEffect(() => {
    let cancelled = false;
    liveGet<{ items?: T[] }>(`catalogue/featured?section=${section}`)
      .then((res) => {
        if (!cancelled) setItems(res.items ?? NONE);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [section]);

  return enabled ? items : NONE;
}
