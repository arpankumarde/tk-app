export type OrgType = "coaching" | "school" | "college" | "university" | "other";

export const ORG_TYPE_LABELS: Record<OrgType, string> = {
  coaching: "Coaching institute",
  school: "School",
  college: "College",
  university: "University",
  other: "Organisation",
};

export type TeacherPost = {
  id: number;
  body: string;
  imageUrl: string | null;
  createdAt: string;
  likeCount: number;
  likedByMe: boolean;
  teacherName?: string;
  teacherSlug?: string | null;
  teacherAvatarUrl?: string | null;
};

export type TeacherPostsResponse = {
  locked: boolean;
  followerCount: number;
  posts: TeacherPost[];
};

export type FollowResult = {
  isFollowing: boolean;
  followerCount: number;
};

export type LikeResult = {
  likedByMe: boolean;
  likeCount: number;
};

export type TeacherOrganization = {
  name: string;
  slug: string;
  orgType: OrgType;
};

export type OrgTeacherCard = {
  id: number;
  slug: string | null;
  displayName: string;
  avatarUrl: string | null;
  tagline: string | null;
  isVerified: boolean;
  yearsOfExperience: number | null;
  subjects: string[];
  rating: number | null;
  ratingCount: number;
};

export type OrgCatalogueKind = "course" | "test" | "live_test" | "product" | "bundle";

export type OrgCatalogueItem = {
  kind: OrgCatalogueKind;
  id: number;
  slug: string;
  title: string;
  examName: string | null;
  price: number;
  discountPrice: number | null;
  thumbnailUrl: string | null;
  pageCount: number | null;
  rating: number | null;
  teacherName: string;
  teacherSlug: string | null;
  teacherAvatarUrl: string | null;
  teacherIsVerified: boolean;
  couponOffer?: { finalPrice: number; originalPrice: number } | null;
};

export type OrgSocialLinks = {
  facebook?: string;
  twitter?: string;
  linkedin?: string;
  instagram?: string;
  youtube?: string;
};

export type OrgGalleryItem = {
  id: number;
  mediaType: string;
  url: string;
  caption: string | null;
};

export type OrgProfile = {
  organization: {
    id: string;
    name: string;
    slug: string;
    orgType: OrgType;
    description: string | null;
    logoUrl: string | null;
    coverImageUrl: string | null;
    location: string | null;
    websiteUrl: string | null;
    phoneNumber: string | null;
    foundedYear: number | null;
    instituteSize: string | null;
    specialties: string[];
    socialLinks: OrgSocialLinks | null;
    affiliatedUniversity: { id: string; name: string; slug: string; logoUrl: string | null } | null;
  };
  teachers: OrgTeacherCard[];
  catalogue: OrgCatalogueItem[];
  posts: TeacherPost[];
  gallery: OrgGalleryItem[];
  followerCount: number;
  isFollowing: boolean;
  reviewCount: number;
  averageRating: number | null;
};

export type OrgReview = {
  id: number;
  rating: number;
  reviewText: string | null;
  createdAt: string;
  isMine: boolean;
};

export type OrgReviewsPage = {
  reviews: OrgReview[];
  totalCount: number;
  averageRating: number | null;
  page: number;
  pageSize: number;
  hasMore: boolean;
  myReview: OrgReview | null;
  distribution: { stars: number; count: number }[];
};
