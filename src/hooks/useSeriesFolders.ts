import { useEffect, useState } from "react";
import { plainPost } from "@/utils/plainApi";

export type SeriesFolder = { id: number; title: string; parentId: number | null };

export type SeriesFolders = {
  folders: SeriesFolder[];
  /** Test id to the folder it sits in. A test outside every folder is absent. */
  folderOf: Map<number, number>;
};

/**
 * The folders a teacher sorted a test series into, or null when it has none.
 * The server refuses unpublished series, and a failed read is not worth an
 * error either: the plain test list shows in both cases.
 */
export const useSeriesFolders = (packageId: number | null | undefined) => {
  const [result, setResult] = useState<{
    packageId: number;
    data: SeriesFolders;
  } | null>(null);

  useEffect(() => {
    if (!packageId) return;
    let active = true;
    plainPost<{
      folders: SeriesFolder[];
      items: { id: number; folderId: number | null }[];
    }>("series-folders", { packageId, op: { kind: "read", edit: false } })
      .then(({ folders, items }) => {
        if (!active || !folders?.length) return;
        const folderOf = new Map<number, number>();
        for (const item of items) {
          if (item.folderId != null) folderOf.set(item.id, item.folderId);
        }
        setResult({ packageId, data: { folders, folderOf } });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [packageId]);

  return result && result.packageId === packageId ? result.data : null;
};
