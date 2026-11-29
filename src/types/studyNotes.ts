// Study notes can be split into chapters ("sections" on the server) that hold
// PDFs and text notes. `shop/details` and `student/shop/files` both return
// `sections` and `texts`; notes saved before chapters existed return neither.

export interface StudyNoteSection {
  id: number;
  title: string;
}

/** A text note as listed. Its HTML comes from `shop/note-text`. */
export interface StudyNoteText {
  id: number;
  sectionId: number | null;
  title: string;
  orderIndex: number;
  wordCount: number;
  /** Anyone can read it before buying. */
  isPreview: boolean;
}

export interface StudyNoteFileRef {
  id: number;
  title: string;
  orderIndex: number;
  sectionId?: number | null;
}

export type ChapterRow<F extends StudyNoteFileRef> =
  | { kind: "pdf"; key: string; file: F }
  | { kind: "text"; key: string; text: StudyNoteText };

export interface NoteChapter<F extends StudyNoteFileRef> {
  id: number;
  title: string;
  rows: ChapterRow<F>[];
}

const LOOSE_FILES_ID = -1;

/**
 * Chapters in order with their PDFs and texts sorted together, as the web
 * lists them. PDFs outside any known chapter go into a trailing "More files".
 * Returns an empty list for notes without chapters.
 */
export function groupNoteChapters<F extends StudyNoteFileRef>(
  files: F[],
  sections: StudyNoteSection[] = [],
  texts: StudyNoteText[] = [],
): NoteChapter<F>[] {
  if (sections.length === 0) return [];
  const known = new Set(sections.map((s) => s.id));
  const isLoose = (f: F) => !f.sectionId || !known.has(f.sectionId);
  const loose = files.filter(isLoose);
  const groups = [
    ...sections,
    ...(loose.length > 0 ? [{ id: LOOSE_FILES_ID, title: "More files" }] : []),
  ];

  return groups.map((group) => {
    const pdfs = files.filter((f) =>
      group.id === LOOSE_FILES_ID ? isLoose(f) : f.sectionId === group.id,
    );
    const rows = [
      ...pdfs.map((file) => ({
        order: file.orderIndex,
        row: { kind: "pdf", key: `pdf-${file.id}`, file } as ChapterRow<F>,
      })),
      ...texts
        .filter((t) => t.sectionId === group.id)
        .map((text) => ({
          order: text.orderIndex,
          row: { kind: "text", key: `text-${text.id}`, text } as ChapterRow<F>,
        })),
    ]
      .sort((a, b) => a.order - b.order)
      .map((r) => r.row);
    return { id: group.id, title: group.title, rows };
  });
}

export const readTimeLabel = (words: number) =>
  `${Math.max(1, Math.round(words / 200))} min read`;

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;
