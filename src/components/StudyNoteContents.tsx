import { KindTint, tintColors } from "@/constants/theme";
import {
  groupNoteChapters,
  plural,
  readTimeLabel,
  type NoteChapter,
  type StudyNoteFileRef,
  type StudyNoteSection,
  type StudyNoteText,
} from "@/types/studyNotes";
import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { type ReactNode, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";

type ContentsFile = StudyNoteFileRef & {
  pageCount: number | null;
  previewPages?: number | null;
  fileSizeBytes?: number | null;
};

interface StudyNoteContentsProps<F extends ContentsFile> {
  files: F[];
  sections: StudyNoteSection[];
  texts: StudyNoteText[];
  /** The student owns the note: every row opens. */
  owned: boolean;
  onOpenFile: (file: F) => void;
  onOpenText: (text: StudyNoteText) => void;
  /** Extra control at the end of a PDF row, such as saving it. */
  fileAction?: (file: F) => ReactNode;
}

/** null shows a lock. */
type Badge = { label: string; tone: "open" | "preview" } | null;

const ALL_FILES_ID = -2;

const formatSize = (bytes: number | null | undefined) =>
  bytes ? `${(bytes / (1024 * 1024)).toFixed(2)} MB` : null;

/** One line for the contents heading: chapters, PDFs, texts, pages and what is free. */
export function contentsSummary(
  files: ContentsFile[],
  sections: StudyNoteSection[],
  texts: StudyNoteText[],
  owned: boolean,
) {
  const hasChapters = sections.length > 0;
  const totalPages = files.reduce((acc, f) => acc + (f.pageCount ?? 0), 0);
  const free =
    files.filter((f) => (f.previewPages ?? 0) > 0).length + texts.filter((t) => t.isPreview).length;
  return [
    hasChapters ? plural(sections.length, "chapter") : null,
    plural(files.length, hasChapters ? "PDF" : "file"),
    texts.length > 0 ? plural(texts.length, "text note") : null,
    !hasChapters && totalPages > 0 ? plural(totalPages, "page") : null,
    !owned && free > 0
      ? free === files.length + texts.length
        ? "Free preview on everything"
        : `${free} free to preview`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Contents of a study note, as on the web. Notes with chapters list each
 * chapter's PDFs and text notes in order; notes without chapters list every
 * PDF under one "All files" group.
 */
export default function StudyNoteContents<F extends ContentsFile>({
  files,
  sections,
  texts,
  owned,
  onOpenFile,
  onOpenText,
  fileAction,
}: StudyNoteContentsProps<F>) {
  const { colorScheme } = useColorScheme();
  const kind = tintColors(KindTint.note, colorScheme);
  const softIcon = colorScheme === "dark" ? "#A9B0C2" : "#4A5063";

  const grouped = groupNoteChapters(files, sections, texts);
  const chapters: NoteChapter<F>[] =
    grouped.length > 0
      ? grouped
      : [
          {
            id: ALL_FILES_ID,
            title: "All files",
            rows: [...files]
              .sort((a, b) => a.orderIndex - b.orderIndex)
              .map((file) => ({ kind: "pdf" as const, key: `pdf-${file.id}`, file })),
          },
        ];

  const [open, setOpen] = useState<Set<number>>(
    () => new Set(chapters.slice(0, chapters.length <= 3 ? chapters.length : 1).map((c) => c.id)),
  );

  const toggle = (id: number) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const renderRow = (
    key: string,
    icon: "file-text" | "align-left",
    title: string,
    meta: string | null,
    badge: Badge,
    onPress: (() => void) | null,
    action: ReactNode,
    last: boolean,
  ) => {
    const body = (
      <>
        <Feather name={icon} size={16} color={kind.fg} />
        <View className="ml-3 flex-1 pr-2">
          <Text className="text-sm font-bold text-ink dark:text-white" numberOfLines={2}>
            {title}
          </Text>
          {meta ? (
            <Text className="mt-0.5 text-xs text-ink-soft dark:text-night-soft">{meta}</Text>
          ) : null}
        </View>
        {badge?.tone === "preview" ? (
          <View
            accessibilityLabel="Free preview"
            className="h-8 w-8 items-center justify-center rounded-full bg-butter-tint dark:bg-butter-night"
          >
            <Feather name="eye" size={15} color={kind.fg} />
          </View>
        ) : badge ? (
          <View
            className={`rounded-full px-2.5 py-1 ${
              badge.tone === "open"
                ? "bg-mint-tint dark:bg-mint-night"
                : "bg-butter-tint dark:bg-butter-night"
            }`}
          >
            <Text
              className={`text-[11px] font-extrabold ${
                badge.tone === "open"
                  ? "text-mint dark:text-mint-light"
                  : "text-butter dark:text-butter-light"
              }`}
            >
              {badge.label}
            </Text>
          </View>
        ) : (
          <Feather name="lock" size={14} color={softIcon} />
        )}
        {action}
      </>
    );
    const className = `flex-row items-center px-4 py-3 bg-paper dark:bg-night-raised ${
      last ? "" : "border-b border-line dark:border-night-line"
    }`;
    return onPress ? (
      <TouchableOpacity key={key} onPress={onPress} className={className} accessibilityRole="button">
        {body}
      </TouchableOpacity>
    ) : (
      <View key={key} className={className}>
        {body}
      </View>
    );
  };

  return (
    <View>
      {chapters.map((chapter, index) => {
        const pdfs = chapter.rows.filter((r) => r.kind === "pdf").length;
        const textCount = chapter.rows.length - pdfs;
        const expanded = open.has(chapter.id);
        const isAllFiles = chapter.id === ALL_FILES_ID;
        const counts =
          [pdfs > 0 ? plural(pdfs, "PDF") : "", textCount > 0 ? plural(textCount, "text") : ""]
            .filter(Boolean)
            .join(", ") || "Nothing here yet";
        return (
          <View
            key={chapter.id}
            className="mb-3 overflow-hidden rounded-2xl border border-line dark:border-night-line"
          >
            <TouchableOpacity
              onPress={() => toggle(chapter.id)}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              className="flex-row items-center bg-sand px-4 py-3 dark:bg-night"
            >
              <View
                className="mr-3 h-7 w-7 items-center justify-center rounded-lg"
                style={{ backgroundColor: kind.bg }}
              >
                {isAllFiles ? (
                  <Feather name="folder" size={14} color={kind.fg} />
                ) : (
                  <Text className="text-xs font-extrabold" style={{ color: kind.fg }}>
                    {index + 1}
                  </Text>
                )}
              </View>
              <View className="flex-1 pr-2">
                <Text className="text-[15px] font-extrabold text-ink dark:text-white" numberOfLines={2}>
                  {chapter.title}
                </Text>
                {!isAllFiles && (
                  <Text className="mt-0.5 text-xs text-ink-soft dark:text-night-soft">{counts}</Text>
                )}
              </View>
              {isAllFiles && (
                <Text className="mr-2 text-xs text-ink-soft dark:text-night-soft">{counts}</Text>
              )}
              <Feather name={expanded ? "chevron-up" : "chevron-down"} size={18} color={softIcon} />
            </TouchableOpacity>

            {expanded &&
              chapter.rows.map((row, i) => {
                const last = i === chapter.rows.length - 1;
                if (row.kind === "pdf") {
                  const file = row.file;
                  const preview = file.previewPages ?? 0;
                  const canOpen = owned || preview > 0;
                  return renderRow(
                    row.key,
                    "file-text",
                    file.title || "PDF",
                    [file.pageCount ? plural(file.pageCount, "page") : null, formatSize(file.fileSizeBytes)]
                      .filter(Boolean)
                      .join(" - ") || null,
                    owned
                      ? { label: "Read", tone: "open" }
                      : preview > 0
                        ? { label: "Preview", tone: "preview" }
                        : null,
                    canOpen ? () => onOpenFile(file) : null,
                    fileAction ? fileAction(file) : null,
                    last,
                  );
                }
                const text = row.text;
                const canOpen = owned || text.isPreview;
                return renderRow(
                  row.key,
                  "align-left",
                  text.title,
                  text.wordCount > 0 ? `Text note - ${readTimeLabel(text.wordCount)}` : "Text note",
                  owned
                    ? { label: "Read", tone: "open" }
                    : text.isPreview
                      ? { label: "Preview", tone: "preview" }
                      : null,
                  canOpen ? () => onOpenText(text) : null,
                  null,
                  last,
                );
              })}
          </View>
        );
      })}
    </View>
  );
}
