export type AffiliateKind = "course" | "notes" | "test" | "bundle" | "live-course";

export type AffiliateProduct = {
  kind: AffiliateKind;
  id: string;
  title: string;
  teacher: string;
  exam: string | null;
  price: number;
  thumbnail: string | null;
};

export type AffiliateLink = {
  code: string;
  title: string;
  kind: AffiliateKind;
  url: string;
  clicks: number;
  orders: number;
  estimatedReward: number;
};

export type AffiliateDashboard = {
  products: AffiliateProduct[];
  hasMore: boolean;
  links: AffiliateLink[];
  totals: {
    clicks: number;
    orders: number;
    estimatedReward: number;
    activeLinks: number;
  };
};

export type AffiliateReward = {
  orderId: number;
  title: string;
  paidAt: string;
  amount: number;
  /** "pending" is shown as Approved: it credits by itself after 7 days. */
  status: "pending" | "credited" | "reversed";
};

export type AffiliateRewards = {
  credited: number;
  pending: number;
  reversed: number;
  history: AffiliateReward[];
};

/** The student's part of Testkart's platform share. Mirrors the web's helpers/affiliateRate. */
export const AFFILIATE_RATE_PERCENT = 25;

export const affiliateMoney = (amount: number) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
