/*
 * Access plans (web, 04-12-2026): a test series, course, study note or bundle
 * can be sold for a period (e.g. 3 months, 6 months, No expiry), each at its
 * own price. The main plan (id null) is the item's own price; clients that
 * send no plan buy it. Mirrors helpers/accessPlans in the Floot project.
 */

export type AccessPlanKind = "mock_test" | "course" | "digital_product" | "course_bundle";

export type AccessPlan = {
  /** null for the main plan (the item's own price). */
  id: number | null;
  /** null = No expiry. */
  months: number | null;
  price: number;
  discountPrice: number | null;
};

export type AccessState = {
  /** Has a row, active or not. */
  owned: boolean;
  /** Can open the content now. */
  active: boolean;
  /** null = No expiry (or not owned). ISO string over the wire. */
  expiresAt: string | null;
  /** Owned for good: nothing to renew. */
  lifetime: boolean;
};

export const NO_ACCESS: AccessState = { owned: false, active: false, expiresAt: null, lifetime: false };

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export const normalizePlan = (raw: any): AccessPlan => ({
  id: num(raw?.id),
  months: num(raw?.months),
  price: num(raw?.price) ?? 0,
  discountPrice: num(raw?.discountPrice),
});

/** The discount counts only when it sits strictly between 0 and the list price. */
export const accessPlanDiscount = (plan: Pick<AccessPlan, "price" | "discountPrice">): number | null =>
  plan.discountPrice !== null && plan.discountPrice > 0 && plan.discountPrice < plan.price
    ? plan.discountPrice
    : null;

export const accessPlanPrice = (plan: Pick<AccessPlan, "price" | "discountPrice">): number =>
  accessPlanDiscount(plan) ?? plan.price;

/** "No expiry", "1 month", "3 months", "1 year", "18 months", "2 years". */
export function accessLengthLabel(months: number | null | undefined): string {
  if (months === null || months === undefined) return "No expiry";
  if (months % 12 === 0) {
    const years = months / 12;
    return years === 1 ? "1 year" : `${years} years`;
  }
  return months === 1 ? "1 month" : `${months} months`;
}

/** "4 Dec 2026" in IST. */
export function formatAccessDate(value: string | Date): string {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export const isAccessActive = (expiresAt: string | Date | null | undefined, now: number): boolean =>
  expiresAt === null || expiresAt === undefined || new Date(expiresAt).getTime() > now;

/** Time-limited access that has run out; the content itself is locked until renewed. */
export const isAccessEnded = (expiresAt: string | Date | null | undefined, now: number): boolean =>
  !!expiresAt && !isAccessActive(expiresAt, now);

/** The plan to buy: the student's pick, else the main plan. */
export function selectedPlan(plans: AccessPlan[], chosenId: number | null | undefined): AccessPlan | null {
  if (plans.length === 0) return null;
  if (chosenId !== undefined) {
    const match = plans.find((p) => p.id === chosenId);
    if (match) return match;
  }
  return plans.find((p) => p.id === null) ?? plans[0];
}

export const planKey = (plan: AccessPlan) => (plan.id === null ? "main" : String(plan.id));
