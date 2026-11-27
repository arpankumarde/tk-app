// Shapes of the web's test endpoints used by the leaderboard, results and
// live test screens. Dates arrive as ISO strings.

// GET tests/leaderboard?testItemId= - one paper's best attempt per student.
export type LeaderboardEntry = {
  rank: number;
  studentName: string;
  score: number;
  timeTaken: number;
  completedAt: string;
  attemptNumber: number;
};

export type LeaderboardResponse = {
  leaderboard: LeaderboardEntry[];
  currentUserBestRank: LeaderboardEntry | null;
};

// GET student/leaderboards - series the student may see the rankings of.
export type LeaderboardSeries = {
  id: number;
  title: string;
  slug: string;
  thumbnailUrl: string | null;
  examName: string | null;
  access: "enrolled" | "attempted";
  items: { id: number; title: string }[];
};

export type LiveTestStatus =
  | "upcoming"
  | "live"
  | "ended"
  | "registration_closed"
  | "seats_full";

// GET student/enrolled-live-tests
export type EnrolledLiveTest = {
  id: number;
  slug: string;
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  price: string | number;
  startTime: string | null;
  endTime: string;
  teacherName: string;
  enrolledCount: number;
  maxSeats: number;
  hasPrizes: boolean;
  totalPrizePool: string | number;
  firstPrize: string | number;
  secondPrize: string | number;
  thirdPrize: string | number;
  status: LiveTestStatus;
  hasAttempted: boolean;
  mockTestId: number;
  enrolledAt: string;
};

// The subject each question belongs to, from GET student/test-item/questions.
export type QuestionSubject = {
  id: number;
  subjectId: number | null;
  subjectName: string | null;
  subjectOrderIndex: number | null;
};
