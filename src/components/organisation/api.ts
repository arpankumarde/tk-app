import { socialRequest } from "@/components/teacher/api";
import type { FollowResult, OrgProfile, OrgReview, OrgReviewsPage } from "@/types/organisation";

export const fetchOrgProfile = (slug: string, token: string | null) =>
  socialRequest<OrgProfile>(`organizations/profile?orgSlug=${encodeURIComponent(slug)}`, token);

export const followOrg = (token: string, organizationId: string) =>
  socialRequest<FollowResult>("organizations/follow", token, { organizationId });

export const fetchOrgReviews = (organizationId: string, page: number, token: string | null) =>
  socialRequest<OrgReviewsPage>(
    `organizations/reviews?organizationId=${encodeURIComponent(organizationId)}&page=${page}`,
    token,
  );

export const submitOrgReview = (
  token: string,
  organizationId: string,
  rating: number,
  reviewText: string | null,
) =>
  socialRequest<{ review: OrgReview; averageRating: number | null; totalCount: number }>(
    "organizations/reviews",
    token,
    { organizationId, rating, reviewText },
  );
