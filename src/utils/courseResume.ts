import * as SecureStore from "expo-secure-store";

/**
 * Where a student stopped in a course, kept on this device only: the server
 * records completed lessons but not the last lesson opened or the video time.
 * One SecureStore value per course (key course_resume_<courseId>), holding the
 * last lesson and the playback position of the most recent videos.
 */
export interface CourseResume {
  lessonId: number | null;
  positions: Record<string, number>;
}

const MAX_POSITIONS = 25;
const key = (courseId: number) => `course_resume_${courseId}`;
// Prefixed so the object keeps insertion order (integer keys sort by value).
const posKey = (lessonId: number) => `l${lessonId}`;

const cache = new Map<number, CourseResume>();

export const readCourseResume = async (
  courseId: number,
): Promise<CourseResume> => {
  const cached = cache.get(courseId);
  if (cached) return cached;
  let value: CourseResume = { lessonId: null, positions: {} };
  try {
    const raw = await SecureStore.getItemAsync(key(courseId));
    if (raw) {
      const parsed = JSON.parse(raw);
      value = {
        lessonId: typeof parsed.lessonId === "number" ? parsed.lessonId : null,
        positions:
          parsed.positions && typeof parsed.positions === "object"
            ? parsed.positions
            : {},
      };
    }
  } catch {}
  cache.set(courseId, value);
  return value;
};

// Applies the change to the cached value as it is at write time, so two saves
// that overlap (a lesson switch also saves the old video's position) never
// overwrite each other with a stale copy.
const update = async (
  courseId: number,
  change: (current: CourseResume) => CourseResume,
) => {
  await readCourseResume(courseId);
  const value = change(cache.get(courseId)!);
  cache.set(courseId, value);
  SecureStore.setItemAsync(key(courseId), JSON.stringify(value)).catch(
    () => {},
  );
};

export const saveLastLesson = (courseId: number, lessonId: number) =>
  update(courseId, (current) => ({ ...current, lessonId }));

/** Seconds into a video; 0 clears it (the video was finished). Oldest entries drop off first. */
export const saveVideoPosition = (
  courseId: number,
  lessonId: number,
  seconds: number,
) =>
  update(courseId, (current) => {
    const positions = { ...current.positions };
    delete positions[posKey(lessonId)];
    if (seconds > 0) positions[posKey(lessonId)] = Math.floor(seconds);
    const keys = Object.keys(positions);
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_POSITIONS)))
      delete positions[k];
    return { ...current, positions };
  });

export const readVideoPosition = async (courseId: number, lessonId: number) =>
  (await readCourseResume(courseId)).positions[posKey(lessonId)] ?? 0;
