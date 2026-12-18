import type { FeatherIconName } from "@react-native-vector-icons/feather";

export type LessonKind = "video" | "text" | "quiz" | "pdf";

export interface CourseLesson {
  id: number;
  sectionId: number;
  title: string;
  description: string | null;
  contentType: LessonKind;
  /** Null for a PDF the server only shows as page images (see LessonPdfPages). */
  contentUrl: string | null;
  allowDownload?: boolean | null;
  textContent: string | null;
  durationMinutes: number | null;
  orderIndex: number;
  isPreview: boolean;
  createdAt: string;
  updatedAt: string;
  contentFileId: string | null;
}

export interface CourseSection {
  id: number;
  courseId: number;
  title: string;
  description: string | null;
  orderIndex: number;
  lessons: CourseLesson[];
}

export interface CourseDetail {
  id: number;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  thumbnailImageUrl: string | null;
  price: number;
  level: string;
  slug: string;
  language: string;
}

export interface CourseProgress {
  enrollmentId: number;
  completionPercentage: number;
  completedLessonIds: number[];
}

export interface QuizQuestion {
  id: string;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  optionE?: string;
  correctAnswer: string;
  explanation: string;
}

export const LESSON_KIND: Record<
  LessonKind,
  { label: string; icon: FeatherIconName }
> = {
  video: { label: "Video", icon: "play" },
  text: { label: "Reading", icon: "align-left" },
  pdf: { label: "PDF", icon: "file-text" },
  quiz: { label: "Quiz", icon: "help-circle" },
};

export const lessonKind = (type: string) =>
  LESSON_KIND[type as LessonKind] ?? LESSON_KIND.text;

export const formatMinutes = (minutes: number) => {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};

export const sumMinutes = (lessons: CourseLesson[]) =>
  lessons.reduce((sum, l) => sum + (l.durationMinutes || 0), 0);

export const parseQuizQuestions = (
  textContent: string | null,
): QuizQuestion[] => {
  if (!textContent) return [];
  try {
    const parsed = JSON.parse(textContent);
    return Array.isArray(parsed.questions) ? parsed.questions : [];
  } catch {
    return [];
  }
};

/**
 * The lesson Continue opens: the last lesson opened on this device while it is
 * unfinished, else the first unfinished lesson after it, else the first
 * unfinished lesson in the course, else the first lesson.
 */
export const pickResumeLesson = (
  lessons: CourseLesson[],
  completed: Set<number>,
  lastLessonId: number | null,
) => {
  if (lessons.length === 0) return null;
  const lastIdx =
    lastLessonId == null ? -1 : lessons.findIndex((l) => l.id === lastLessonId);
  if (lastIdx >= 0) {
    const after = lessons.slice(lastIdx).find((l) => !completed.has(l.id));
    if (after) return after;
  }
  return lessons.find((l) => !completed.has(l.id)) ?? lessons[0];
};
