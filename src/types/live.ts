// Live classes: 1:1 trials and classes with a tutor, and live courses (group
// classes). Shapes mirror the web endpoints under _api/mentorship/* and
// _api/live-courses/*; dates arrive as ISO strings.

export type LivePrices = {
  classShort: number;
  classFull: number;
  trialShort: number;
  trialFull: number;
  trialDiscount: boolean;
};

export type TrialState = "eligible" | "booked" | "done" | string;

export type TeacherOfferings = {
  teacher: {
    id: number;
    slug: string | null;
    displayName: string;
    avatarUrl: string | null;
    bio: string | null;
    tagline: string | null;
    timezone: string;
  };
  enabled: boolean;
  durations: { durationMinutes: number; price: number }[];
  prices: LivePrices | null;
  maxClassesPerWeek: number;
  isTrialEligible: boolean;
  trialState: TrialState | null;
  activePackageId: string | null;
  balance: number | null;
};

export type LiveSlot = { startTime: string; endTime: string };

export type Tutor = {
  id: number;
  slug: string;
  displayName: string;
  avatarUrl: string | null;
  tagline: string | null;
  isVerified: boolean;
  languages: string[];
  expertiseAreas: string[];
  mentorshipEnabled: boolean;
  trialFrom: number | null;
  rating: number | null;
  reviewsCount: number;
  lessonsCount: number;
  studentsCount?: number;
  yearsOfExperience?: number | null;
  location?: string | null;
  priceFull?: number | null;
  trialPriceFull?: number | null;
};

export type CashfreeSession = {
  orderId: number;
  cashfreeOrderId: string;
  paymentSessionId: string;
  mode: "sandbox" | "production";
};

export type MandateSession = {
  packageId: string;
  subsSessionId: string;
  mode: "sandbox" | "production";
};

export type TrialPurchaseResult =
  | { kind: "checkout"; session: CashfreeSession }
  | { kind: "completed"; orderId: number };

export type LiveCourseSummary = {
  id: string;
  slug: string;
  title: string;
  thumbnailUrl: string | null;
  examName: string | null;
  languages: string[];
  level: string;
  price: number;
  originalPrice: number | null;
  seatLimit: number;
  enrolledCount: number;
  registrationDeadline: string | null;
  startsOn: string | null;
  endsOn: string | null;
  status: string;
  classCount: number;
  teacher: {
    id: number;
    name: string;
    slug: string | null;
    avatarUrl: string | null;
  };
};

export type LiveCourseClass = {
  id: string;
  title: string;
  startTime: string;
  durationMinutes: number;
  status: "scheduled" | "cancelled" | "completed";
  missed: boolean;
  cancellationReason: string | null;
};

export type LiveCourseDetail = LiveCourseSummary & {
  description: string;
  defaultClassMinutes: number;
  modules: { id: string; title: string; topics: { id: string; title: string }[] }[];
  classes: LiveCourseClass[];
  teacherBio: string | null;
  teacherTagline: string | null;
};

export type LiveCourseResponse = {
  course: LiveCourseDetail;
  seatsLeft: number;
  closedReason: "full" | "deadline" | "not_open" | "ended" | null;
  refundClosesAt: string | null;
  viewer: {
    role: string;
    isOwner: boolean;
    enrollment: {
      id: string;
      status: "enrolled" | "refunded" | "removed";
      refundStatus: string | null;
    } | null;
    canRefund: boolean;
  };
};

export type MyLiveCourse = LiveCourseSummary & {
  enrollmentStatus: "enrolled" | "refunded" | "removed";
  classesHeld: number;
  classesAttended: number;
  nextClass: {
    id: string;
    title: string;
    startTime: string;
    durationMinutes: number;
  } | null;
};

export type TimetableEntry = {
  classId: string;
  title: string;
  startTime: string;
  durationMinutes: number;
  courseId: string;
  courseTitle: string;
  teacherName: string;
};

export type LiveBooking = {
  id: string;
  status: string;
  scheduledAt: string;
  durationMinutes: number;
  sessionTitle: string;
  isTrial: boolean;
  teacherId: number;
  teacherName: string;
  teacherAvatarUrl: string | null;
  kind: "trial" | "package" | "single";
  freeChange: boolean;
  /** Past paid classes: the student can report the teacher did not take it. */
  canReport?: boolean;
  issue?: { reportedAt: string; resolution: string | null } | null;
  noShowParty?: string | null;
};

export type TrialFollowUp = {
  bookingId: string;
  teacherId: number;
  teacherSlug: string | null;
  teacherName: string;
  teacherAvatarUrl: string | null;
  classAt: string;
};

// A weekly 1:1 plan ("package" on the web): N classes a week for 4 weeks,
// renewed by Cashfree autopay. Paid classes start as credits waiting for a
// time and are booked from the teacher's open slots.
export type LivePackageView = {
  id: string;
  status: "active" | "past_due";
  teacher: { id: number; displayName: string; avatarUrl: string | null };
  classesPerWeek: number;
  nextClassesPerWeek: number | null;
  maxClassesPerWeek: number;
  classMinutes: number;
  pricePerClass: number;
  autoRenew: boolean;
  autopayActive: boolean;
  cycle: { number: number; startsAt: string; endsAt: string; amount: number } | null;
  renewal: {
    number: number;
    status: "pending" | "failed";
    startsAt: string;
    amount: number;
    failureReason: string | null;
    graceUntil: string | null;
  } | null;
  waitingCredits: { id: string; amount: number }[];
  upcoming: {
    bookingId: string;
    scheduledAt: string;
    durationMinutes: number;
    freeChange: boolean;
  }[];
  heldCount: number;
};

export type LivePackagesPayload = {
  balance: number;
  packages: LivePackageView[];
  trialFollowUps: TrialFollowUp[];
};
