export type ExamFocusItem = {
  id: number;
  examName: string;
  examSlug: string;
};

export const MAX_EXAM_FOCUS = 5;

export type DirectoryExam = {
  id: number;
  examName: string;
  fullName: string;
  examSlug: string;
};

export type DirectoryCategory = {
  id: number;
  categoryName: string;
  exams: DirectoryExam[];
};

export type ExamDirectory = {
  categories: DirectoryCategory[];
  hotExamIds: number[];
};

export type PopularExam = {
  id: number;
  examName: string;
  examSlug: string;
  seriesCount: number;
};
