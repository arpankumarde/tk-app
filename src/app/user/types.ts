export interface EnrolledCourse {
  id: number;
  courseId: number;
  title: string;
  slug: string;
  thumbnailUrl: string | null;
  thumbnailImageUrl?: string | null;
  teacherName: string;
  completionPercentage: number;
  totalLessons: number;
  completedLessons: number;
  lastAccessedAt: string | null;
  /** When access ends; null = no expiry. Sent by servers with access plans (04-12-2026). */
  accessExpiresAt?: string | null;
}

export interface EnrolledTest {
  id: number;
  testId?: number;
  title: string;
  slug: string;
  thumbnailUrl: string | null;
  thumbnailImageUrl?: string | null;
  creatorName?: string;
  teacherName?: string;
  teacherAvatar?: string;
  examName?: string;
  category?: string;
  language?: string;
  totalQuestions?: number;
  durationMinutes?: number;
  enrolledAt?: string;
  publishedAt?: string;
  pdfUrl?: string;
  lastAttemptedAt?: string | null;
  totalItems?: number;
  completedItems?: number;
  progressPercentage?: number;
  averageScore?: number | string | null;
  /** When access ends; null = no expiry. Sent by servers with access plans (04-12-2026). */
  accessExpiresAt?: string | null;
  testItems?: {
    id: number;
    title: string;
    durationMinutes: number;
    totalQuestions: number;
    attemptsCount: number;
    isCompleted: boolean;
    bestScore?: number | null;
    scheduledDate?: string | null;
  }[];
}

export interface CourseProgressResponse {
  completionPercentage: number;
  completedLessonIds: number[];
  lastAccessedAt: string;
}

export interface EnrolledTestsResponse {
  tests: EnrolledTest[];
  total: number;
}

export interface EnrolledCoursesResponse {
  enrolledCourses: EnrolledCourse[];
  total: number;
}

export type DownloadRequestStatus = "pending" | "approved" | "declined";

export interface PurchasedProduct {
  purchaseId: number;
  purchasedAt: string;
  downloadCount: number;
  lastDownloadedAt: string | null;
  productId: number;
  title: string;
  slug: string;
  thumbnailUrl: string | null;
  category: string;
  teacherName: string;
  pdfUrl?: string;
  fileCount?: number;
  /** The teacher lets buyers save this note's PDFs and open them elsewhere. */
  allowDownload?: boolean;
  /** The student's own request to turn downloads on. Absent on older servers. */
  downloadRequestStatus?: DownloadRequestStatus | null;
  /** When access ends; null = no expiry. Sent by servers with access plans (04-12-2026). */
  accessExpiresAt?: string | null;
}

// Public (purchase-verified) file metadata — no fileUrl/fileId exposed.
// Returned by GET /_api/student/shop/files?productId=
export interface PurchasedProductFile {
  id: number;
  title: string;
  fileSizeBytes: number | null;
  pageCount: number | null;
  orderIndex: number;
  /** Its chapter in `sections`; null when the note has no chapters. */
  sectionId?: number | null;
}

// Individual question (without sensitive fields)
export interface Question {
  id: number;
  questionText: string;
  options?: string[];
  optionA?: string | null;
  optionB?: string | null;
  optionC?: string | null;
  optionD?: string | null;
  optionE?: string | null;
  type?:
    | "MCQ"
    | "MSQ"
    | "NUMERIC"
    | "single_correct_mcq"
    | "multiple_correct_mcq"
    | "numerical"
    | "assertion_reason"
    | "comprehension";
  questionType?:
    | "single_correct_mcq"
    | "multiple_correct_mcq"
    | "numerical"
    | "assertion_reason"
    | "comprehension"
    | string;
  marks?: number;
  positiveMarks?: string | number;
  negativeMarks?: string | number;
  paragraphText?: string | null;
  subjectName?: string;
}

export interface GetTestQuestionsResponse {
  questions: Question[];
  calculatorEnabled: boolean;
}

export interface TestItemInstructionsResponse {
  testItem: {
    id: number;
    title: string;
    description?: string | null;
    durationMinutes: number;
    totalQuestions: number;
    totalMarks: number;
    positiveMarks: number;
    negativeMarks: number;
    isFree: boolean;
    calculatorEnabled: boolean;
    subjectWiseTiming: boolean;
    questionWiseTiming: boolean;
    scheduledDate: string | null;
  };
  package: {
    id: number;
    title: string;
    teacherName: string;
    thumbnailUrl: string | null;
  };
  subjects: {
    id: number;
    subjectName: string;
    durationMinutes: number;
    questionCount: number;
    maxAttemptsAllowed: number | null;
    sections: {
      id: number;
      sectionName: string;
      maxAttemptsAllowed: number | null;
      questionCount: number;
    }[];
  }[];
  access: { hasAccess: boolean; isFree: boolean };
  previousAttempt: {
    hasAttempted: boolean;
    attemptCount: number;
    lastAttempt: {
      score: number;
      totalQuestions: number;
      startedAt: string;
      completedAt: string;
    } | null;
  };
}

export interface StartAttemptRequest {
  testItemId: number;
}

export interface StartAttemptResponse {
  attemptId: number;
  startedAt: string;
}

export type OptionLetter = "A" | "B" | "C" | "D" | "E";

export type SingleAnswer = {
  questionId: number;
  answerType: "single";
  selectedOption: OptionLetter;
};

export type MultipleAnswer = {
  questionId: number;
  answerType: "multiple";
  selectedOptions: OptionLetter[];
};

export type NumericalAnswer = {
  questionId: number;
  answerType: "numerical";
  numericalAnswer: number;
};

export type MatchAnswer = {
  questionId: number;
  answerType: "match";
  matchedPairs: {
    left: string;
    right: string;
  }[];
};

export type StudentAnswer =
  | SingleAnswer
  | MultipleAnswer
  | NumericalAnswer
  | MatchAnswer;

export interface SubmitAttemptRequest {
  attemptId: number;
  answers: StudentAnswer[];
}

export interface AttemptQuestionResult {
  questionId: number;
  isCorrect?: boolean;
  marksObtained?: number;
  maxMarks?: number;
  correctAnswers?: unknown;
  studentAnswer?: unknown;
}

export interface SubmitAttemptResponse {
  score: number;
  totalMarks: number;
  maxPossibleMarks: number;
  correctAnswers: number;
  results: AttemptQuestionResult[];
}

export interface LatestAttemptDetails {
  id?: number;
  testItemId?: number;
  startedAt?: string;
  completedAt?: string;
  score?: number;
  totalMarks?: number;
  maxPossibleMarks?: number;
}

export interface LatestAttemptResultsResponse {
  attempt: LatestAttemptDetails | null;
  results: AttemptQuestionResult[];
}

export interface LatestAttemptResultItem {
  questionId: number;
  questionText: string;
  questionType?: string;
  paragraphText?: string | null;
  optionA?: string | null;
  optionB?: string | null;
  optionC?: string | null;
  optionD?: string | null;
  optionE?: string | null;
  selectedOption?: OptionLetter | null;
  selectedOptions?: OptionLetter[] | null;
  studentNumericalAnswer?: number | null;
  matchAnswers?: Record<string, string> | null;
  correctOption?: OptionLetter | null;
  correctOptions?: OptionLetter[] | null;
  correctNumericalAnswer?: number | null;
  positiveMarks?: number;
  negativeMarks?: number;
  marksObtained?: number;
  isCorrect?: boolean | null;
  explanation?: string | null;
}

// Orders
export type OrderItemType = "test" | "course" | "product" | "bundle";

export type OrderStatus = "pending" | "completed" | "cancelled" | "failed" | "refunded";

export interface OrderItem {
  orderItemId: number;
  title: string;
  itemType: OrderItemType;
  priceAtPurchase: number;
  thumbnailUrl: string | null;
  mockTestId?: number | null;
  courseId?: number | null;
  digitalProductId?: number | null;
  bundleId?: number | null;
  // Only on bundle items, so the item can link back to the bundle page
  bundleSlug?: string | null;
  // The access plan bought (null = the main plan). Sent by servers since 07-12-2026.
  accessPlanId?: number | null;
}

export interface OrderSummary {
  id: number;
  status: OrderStatus;
  totalAmount: number | string;
  createdAt: string;
  itemCount: number;
  // What was bought: the bundle's name, or the first item's with "and N more"
  title?: string;
}

export interface Order {
  id: number;
  status: OrderStatus;
  totalAmount: number | string;
  createdAt: string;
  items: OrderItem[];
  paymentTransactionId?: string | null;
  // Price breakdown from orders/details; subtotal = totalAmount + discountAmount
  subtotal?: number;
  discountAmount?: number;
  promoCode?: string | null;
  // Sent by orders/details for failed and cancelled orders with a PayU reason on record
  paymentFailure?: { reason: string; message: string } | null;
  // Sent by orders/details for refunded orders; refundedAt is null for refunds made before it was recorded
  refund?: { refundedAt: string | null; reason: string | null } | null;
  // True when Retry Payment pays this same order again through orders/retry-payment
  retryInPlace?: boolean;
}

export interface OrdersListResponse {
  orders: Order[];
  total: number;
}

export interface OrderDetailsResponse {
  order: Order;
  error?: string;
}

// Wallet
export interface WalletBalance {
  availableBalance: number;
  totalCredits: number;
  totalWithdrawn: number;
  totalPurchased: number;
  breakdown: {
    credits: { count: number; amount: number };
    withdrawals: { count: number; amount: number };
    purchases: { count: number; amount: number };
  };
}

export type WalletTransactionType =
  | "prize_credit"
  | "prize_lock_refund"
  | "purchase_debit"
  | "withdrawal_debit";

export type WithdrawalStatus = "pending" | "completed" | "rejected";

export interface WalletTransaction {
  id: number;
  transactionType: WalletTransactionType;
  amount: number;
  description: string;
  createdAt: string;
  referenceId?: number | null;
  studentId?: number;
  withdrawalStatus?: WithdrawalStatus;
}

export interface WalletTransactionsResponse {
  transactions: WalletTransaction[];
  total: number;
  page: number;
  limit: number;
}

export interface WalletTabHandle {
  refresh: () => Promise<void>;
}

export interface LatestAttemptResultsPayload {
  attemptId: number;
  completedAt?: string;
  score: number;
  totalMarks: number;
  maxPossibleMarks: number;
  correctAnswers: number;
  totalQuestions?: number;
  timeTaken?: number;
  mockTestId?: number;
  testPackageTitle?: string;
  // The student's own series review; canReview is false for live test papers. Missing on servers before 25-10-2026.
  canReview?: boolean;
  myRating?: number | null;
  myReviewText?: string | null;
  results: LatestAttemptResultItem[];
}
