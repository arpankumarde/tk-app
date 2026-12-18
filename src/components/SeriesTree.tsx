import { Fragment, type ReactNode, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { tintColors } from "@/constants/theme";
import type { SeriesFolders } from "@/hooks/useSeriesFolders";

// Folders nest at most three deep (series-folders on the server).
const MAX_DEPTH = 3;
const FOLDER_PREVIEW = 10;

type Item = { id: number; title: string; isCompleted?: boolean };

/**
 * A test series sorted into its teacher's folders, as the web's SeriesTree
 * shows it. `progress` counts finished tests per folder (enrolled students);
 * without it a long folder starts at ten tests. `search` opens every folder
 * with a match.
 */
export default function SeriesTree<T extends Item>({
  items,
  tree,
  progress = false,
  search = "",
  renderItem,
}: {
  items: T[];
  tree: SeriesFolders;
  progress?: boolean;
  search?: string;
  renderItem: (item: T, index: number) => ReactNode;
}) {
  const { colorScheme } = useColorScheme();
  const mint = tintColors("mint", colorScheme);
  const { folders, folderOf } = tree;
  const term = search.trim().toLowerCase();

  const rows = items
    .map((item, index) => ({
      item,
      index,
      parent: folderOf.get(item.id) ?? null,
    }))
    .filter((row) => !term || row.item.title.toLowerCase().includes(term));

  const rowsUnder = (folderId: number) => {
    const ids = new Set([folderId]);
    for (let level = 1; level < MAX_DEPTH; level++) {
      for (const folder of folders) {
        if (folder.parentId != null && ids.has(folder.parentId)) {
          ids.add(folder.id);
        }
      }
    }
    return rows.filter((row) => row.parent != null && ids.has(row.parent));
  };

  // Enrolled students start at the first folder with a test left to finish.
  const [open, setOpen] = useState<number[]>(() => {
    const roots = folders.filter(
      (f) => f.parentId === null && rowsUnder(f.id).length > 0,
    );
    const first =
      (progress &&
        roots.find((f) => rowsUnder(f.id).some((r) => !r.item.isCompleted))) ||
      roots[0];
    return first ? [first.id] : [];
  });
  const [expanded, setExpanded] = useState<number[]>([]);

  const flip = (list: number[], id: number) =>
    list.includes(id) ? list.filter((v) => v !== id) : [...list, id];

  const branch = (parent: number | null, depth: number): ReactNode => {
    const direct = rows.filter((row) => row.parent === parent);
    const limited =
      !progress && !term && parent !== null && direct.length > FOLDER_PREVIEW;
    const showAll = parent !== null && expanded.includes(parent);
    const remaining = direct.length - FOLDER_PREVIEW;

    return (
      <>
        {depth <= MAX_DEPTH &&
          folders
            .filter((folder) => folder.parentId === parent)
            .map((folder) => {
              const inside = rowsUnder(folder.id);
              if (inside.length === 0) return null;
              const active = !!term || open.includes(folder.id);
              const done = inside.filter((r) => r.item.isCompleted).length;
              return (
                <View
                  key={`folder-${folder.id}`}
                  className="mb-3 overflow-hidden rounded-2xl border border-line bg-paper dark:border-night-line dark:bg-night"
                >
                  <TouchableOpacity
                    onPress={() => setOpen((list) => flip(list, folder.id))}
                    disabled={!!term}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: active }}
                    className="flex-row items-center px-3 py-3"
                  >
                    <View
                      className="mr-3 h-9 w-9 items-center justify-center rounded-xl"
                      style={{ backgroundColor: mint.bg }}
                    >
                      <Feather name="folder" size={17} color={mint.fg} />
                    </View>
                    <View className="mr-2 flex-1">
                      <Text className="text-[15px] font-bold text-ink dark:text-white">
                        {folder.title}
                      </Text>
                      <Text className="mt-0.5 text-xs text-ink-soft dark:text-night-soft">
                        {progress
                          ? `${done}/${inside.length} done · ${Math.round((done * 100) / inside.length)}%`
                          : `${inside.length} ${inside.length === 1 ? "test" : "tests"}`}
                      </Text>
                    </View>
                    <Feather
                      name={active ? "chevron-up" : "chevron-down"}
                      size={18}
                      color="#3A9590"
                    />
                  </TouchableOpacity>
                  {active && (
                    <View className="border-t border-line px-3 pt-3 dark:border-night-line">
                      {branch(folder.id, depth + 1)}
                    </View>
                  )}
                </View>
              );
            })}
        {(limited && !showAll ? direct.slice(0, FOLDER_PREVIEW) : direct).map(
          ({ item, index }) => (
            <Fragment key={item.id}>{renderItem(item, index)}</Fragment>
          ),
        )}
        {limited && parent !== null && (
          <TouchableOpacity
            onPress={() => setExpanded((list) => flip(list, parent))}
            accessibilityRole="button"
            accessibilityState={{ expanded: showAll }}
            className="mb-3 h-11 items-center justify-center rounded-xl border border-line dark:border-night-line"
          >
            <Text className="text-sm font-bold text-ink dark:text-white">
              {showAll
                ? "Show less"
                : `+${remaining} more ${remaining === 1 ? "test" : "tests"}`}
            </Text>
          </TouchableOpacity>
        )}
      </>
    );
  };

  if (term && rows.length === 0) {
    return (
      <Text className="py-6 text-center text-sm text-ink-soft dark:text-night-soft">
        No matching tests.
      </Text>
    );
  }
  return branch(null, 1);
}
