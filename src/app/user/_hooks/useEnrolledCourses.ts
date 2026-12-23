import { useState, useEffect, useCallback } from "react";
import { EnrolledCourse, CourseProgressResponse } from "../types";
import Placeholder from "@/constants/placeholder";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

export const useEnrolledCourses = (
  token: string | null,
  // withProgress: false skips the per-course progress calls, for callers that
  // only need the list or its count.
  options?: { limit?: number; withProgress?: boolean },
) => {
  const limit = options?.limit ?? 5;
  const withProgress = options?.withProgress ?? true;
  const [courses, setCourses] = useState<EnrolledCourse[]>([]);
  const [loading, setLoading] = useState(!!token);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState(false);

  const fetchCourses = useCallback(async () => {
    if (!token) return;

    try {
      setLoading(true);
      const response = await fetch(
        `${BASE_URL}/_api/student/enrolled-courses?limit=${limit}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (!response.ok) throw new Error("Failed to fetch courses");

      const data = await response.json();
      const payload = data.json || data;
      const baseCourses: EnrolledCourse[] = (payload.enrolledCourses || []).map(
        (c: any) => {
          const thumbUrl = c.thumbnailUrl || c.thumbnailImageUrl;
          const isVideo =
            thumbUrl?.toLowerCase().endsWith(".mp4") ||
            thumbUrl?.includes("/course_videos/");
          return {
            ...c,
            thumbnailUrl: !isVideo && thumbUrl ? thumbUrl : Placeholder.COURSE,
            completionPercentage: Number(c.completionPercentage) || 0,
            completedLessons: Number(c.completedLessons) || 0,
            totalLessons: Number(c.totalLessons) || 0,
          };
        },
      );

      const detailedCourses = withProgress
        ? await Promise.all(
            baseCourses.map(async (c) => {
              try {
                const progressRes = await fetch(
                  `${BASE_URL}/_api/student/course/progress?courseId=${c.id}`,
                  {
                    headers: { Authorization: `Bearer ${token}` },
                  },
                );
                if (!progressRes.ok) return c;
                const progressData = await progressRes.json();
                const progressPayload: CourseProgressResponse =
                  progressData.json || progressData;

                return {
                  ...c,
                  completionPercentage:
                    Number(progressPayload.completionPercentage) ||
                    c.completionPercentage,
                  completedLessons:
                    progressPayload.completedLessonIds?.length ??
                    c.completedLessons,
                };
              } catch (e) {
                console.error("Error fetching course progress:", e);
                return c;
              }
            }),
          )
        : baseCourses;

      setCourses(detailedCourses);
      setTotal(detailedCourses.length);
      setError(false);
    } catch (error) {
      console.error("Error fetching enrolled courses:", error);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [token, limit, withProgress]);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);

  return { courses, loading, total, error, refetch: fetchCourses };
};
