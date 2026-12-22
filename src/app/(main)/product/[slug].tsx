import { KindTint, tintColors } from "@/constants/theme";
import InsetSafeAreaView from "@/components/InsetSafeAreaView";
import BottomTabs from "@/components/BottomTabs";
import BundleCrossSell from "@/components/BundleCrossSell";
import DetailHeader from "@/components/DetailHeader";
import ReaderHeader from "@/components/ReaderHeader";
import StudyNoteContents, { contentsSummary } from "@/components/StudyNoteContents";
import StudyNotePreview, { type StudyNoteFileSummary } from "@/components/StudyNotePreview";
import DetailHero from "@/components/detail/DetailHero";
import DetailSection from "@/components/detail/DetailSection";
import DisclaimerNote from "@/components/detail/DisclaimerNote";
import ExpandableRichText from "@/components/detail/ExpandableRichText";
import GlanceGrid from "@/components/detail/GlanceGrid";
import HowItWorks from "@/components/detail/HowItWorks";
import PriceBar from "@/components/detail/PriceBar";
import { AccessPlanPicker, AccessUntil } from "@/components/AccessPlanPicker";
import { useItemAccessPlans } from "@/hooks/useItemAccessPlans";
import { accessPlanDiscount, accessPlanPrice } from "@/types/accessPlans";
import RelatedRail, { type RelatedItem } from "@/components/detail/RelatedRail";
import ReviewsSection, { type ReviewItem } from "@/components/detail/ReviewsSection";
import TeacherCard from "@/components/detail/TeacherCard";
import { useAuth } from "@/context/AuthContext";
import { useAddToCart } from "@/hooks/useAddToCart";
import { useBuildShareUrl } from "@/hooks/useBuildShareUrl";
import { useSecureModal } from "@/hooks/useSecureModal";
import Feather from "@react-native-vector-icons/feather";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  Share,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { trackBuyClick, trackStorefrontEvent, useTrackView } from "@/utils/analytics";
import { trackingHeaders } from "@/utils/clientHeaders";
import { plural, type StudyNoteSection, type StudyNoteText } from "@/types/studyNotes";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

type NoteFile = StudyNoteFileSummary & { sectionId?: number | null };

interface Product {
  category: string;
  description: string;
  fileSizeBytes: number;
  id: number;
  language: string;
  languages?: string[];
  examName?: string | null;
  pageCount: number;
  previewPages: number | null;
  price: number;
  discountPrice?: number | null;
  rating: number | null;
  reviewsCount: number;
  shortDescription: string;
  slug: string;
  tags: string[];
  teacherAvatar: string;
  teacherBio: string | null;
  teacherName: string;
  teacherSlug: string;
  teacherId?: number;
  teacherVerified: boolean;
  teacherAcademyName: string | null;
  thumbnailUrl: string | null;
  title: string;
  totalPurchases: number;
  disclaimer: string | null;
  fileCount?: number;
  files?: NoteFile[];
  sections?: StudyNoteSection[];
  texts?: StudyNoteText[];
  isPurchased?: boolean;
  allowDownload?: boolean;
}

interface ApiReview {
  id: number;
  reviewerName: string;
  rating: number;
  reviewText: string | null;
  teacherReply: string | null;
  createdAt: string;
  userId: number;
}

interface FreeEnrollResponse {
  json: {
    error?: string;
    message?: string;
    orderId?: number;
  };
}

const formatFileSize = (bytes: number | null | undefined) => {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(mb >= 10 ? 0 : 1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

const ProductDetails = () => {
  const { slug } = useLocalSearchParams();
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const kind = tintColors(KindTint.note, colorScheme);

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [related, setRelated] = useState<RelatedItem[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const preview = useSecureModal("study-note-preview");
  const [previewFileId, setPreviewFileId] = useState<number | undefined>();
  const [enrolling, setEnrolling] = useState(false);
  const [enrollResult, setEnrollResult] = useState<{
    visible: boolean;
    success: boolean;
    orderId?: number;
    message?: string;
  }>({ visible: false, success: false });
  const { user, token } = useAuth();
  const { addToCart, adding: addingToCart } = useAddToCart();
  const accessPlans = useItemAccessPlans("digital_product", product?.id);
  const buildShareUrl = useBuildShareUrl();
  useTrackView("digital_product", product?.id);
  const scrollRef = useRef<ScrollView>(null);
  const reviewsY = useRef(0);
  const contentsY = useRef(0);

  const loadRelated = useCallback(async (productId: number) => {
    try {
      const res = await fetch(`${BASE_URL}/_api/shop/related?productId=${productId}&limit=6`);
      const data = await res.json();
      const list: any[] = (data.json || data).products || [];
      setRelated(
        list.map((p) => ({
          id: p.id,
          title: p.title,
          href: `/product/${p.slug}`,
          imageUrl: p.thumbnailUrl,
          price: Number(p.price),
          discountPrice: p.discountPrice == null ? null : Number(p.discountPrice),
          rating: p.rating,
          ratingsCount: p.ratingsCount,
          teacherName: p.teacherName,
          meta: p.pageCount ? `${p.pageCount} pages` : null,
        })),
      );
    } catch {
      setRelated([]);
    }
  }, []);

  const fetchProductDetails = useCallback(
    async (quiet = false) => {
      try {
        if (!quiet) setLoading(true);
        const response = await fetch(`${BASE_URL}/_api/shop/details?slug=${slug}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await response.json();
        const payload = data.json || data;
        setProduct(payload.product);
        setReviews(
          ((payload.reviews || []) as ApiReview[]).map((r) => ({
            id: r.id,
            rating: Number(r.rating),
            reviewText: r.reviewText,
            reviewerName: r.reviewerName,
            createdAt: r.createdAt,
            teacherReply: r.teacherReply,
            userId: r.userId,
          })),
        );
        if (!quiet && payload.product?.id) loadRelated(payload.product.id);
      } catch (error: any) {
        console.error("Error fetching product details:", error);
      } finally {
        setLoading(false);
      }
    },
    [slug, token, loadRelated],
  );

  useEffect(() => {
    if (slug) fetchProductDetails();
  }, [slug, fetchProductDetails]);

  const handleEnrollFree = async () => {
    if (!product) return;
    trackBuyClick("digital_product", product.id, "enroll_free", token);
    if (!token) {
      router.push("/login");
      return;
    }
    try {
      setEnrolling(true);
      const response = await fetch(`${BASE_URL}/_api/shop/enroll-free`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...trackingHeaders(),
        },
        credentials: "omit",
        body: JSON.stringify({ json: { digitalProductId: product.id } }),
      });
      const data: FreeEnrollResponse = await response.json();
      if (data.json.orderId) {
        setProduct((prev) => (prev ? { ...prev, isPurchased: true } : prev));
        setEnrollResult({ visible: true, success: true, orderId: data.json.orderId });
      } else {
        setEnrollResult({
          visible: true,
          success: false,
          message: data.json.message || data.json.error || "Failed to enroll. Please try again.",
        });
      }
    } catch (error: any) {
      console.error("Enrollment error:", error);
      setEnrollResult({
        visible: true,
        success: false,
        message: "Something went wrong. Please try again.",
      });
    } finally {
      setEnrolling(false);
    }
  };

  const handleShare = async () => {
    try {
      trackStorefrontEvent("share", "digital_product", product?.id, token);
      await Share.share({
        message: `Check out this study note: ${product?.title}\n${buildShareUrl(`${BASE_URL}/study-notes/${product?.slug}`)}`,
      });
    } catch (error: any) {
      console.error(error.message);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 bg-paper dark:bg-night items-center justify-center">
        <ActivityIndicator size="large" color="#3A9590" />
      </View>
    );
  }

  if (!product) {
    return (
      <View className="flex-1 bg-paper dark:bg-night items-center justify-center px-10">
        <Text className="text-xl font-bold text-ink dark:text-white mb-4">Product not found</Text>
        <TouchableOpacity onPress={() => router.back()} className="bg-primary-deep px-8 py-3 rounded-lg">
          <Text className="text-white font-bold">Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const hasPreview = (product.previewPages ?? 0) > 0;
  const sections = product.sections ?? [];
  const texts = product.texts ?? [];
  const hasChapters = sections.length > 0;
  const previewTextCount = texts.filter((t) => t.isPreview).length;
  const price = Number(product.price) || 0;
  const baseSalePrice =
    typeof product.discountPrice === "number" && product.discountPrice < price
      ? product.discountPrice
      : price;
  const isFree = baseSalePrice === 0;
  const plan = accessPlans.multiple ? accessPlans.plan : null;
  const salePrice = plan ? accessPlanPrice(plan) : baseSalePrice;
  const listPrice = plan ? (accessPlanDiscount(plan) !== null ? plan.price : null) : salePrice < price ? price : null;
  const timeLimited = accessPlans.plans.some((p) => p.months !== null);
  const owned = !!product.isPurchased;
  const files = product.files ?? [];
  const languageLabel =
    product.languages && product.languages.length > 0
      ? product.languages.join(", ")
      : product.language || "";

  const openPreview = (fileId?: number) => {
    setPreviewFileId(fileId);
    preview.open();
  };

  const openFile = (file: NoteFile) => {
    if (!owned) {
      openPreview(file.id);
      return;
    }
    router.push({
      pathname: "/user/reader/[productId]",
      params: {
        productId: String(product.id),
        ...(file.id > 0 ? { fileId: String(file.id) } : {}),
        title: file.title || product.title,
        ...(product.allowDownload ? { downloadable: "1" } : {}),
      },
    } as any);
  };

  const openText = (text: StudyNoteText) =>
    router.push({
      pathname: "/note-text",
      params: {
        productId: String(product.id),
        textId: String(text.id),
        title: text.title,
        ...(owned ? {} : { preview: "1" }),
      },
    } as any);

  const buyPlan = async (planId: number | null | undefined) => {
    const result = await addToCart(product.id, "digitalProduct", planId);
    if (result.success) {
      router.push("/user/cart");
    } else {
      setEnrollResult({ visible: true, success: false, message: result.message });
    }
  };

  const ctaLabel = owned ? "Read now" : isFree ? (token ? "Get it free" : "Login to get it") : "Add to cart";
  const onCta = owned
    ? () => router.push("/user/products")
    : isFree
      ? handleEnrollFree
      : () => buyPlan(accessPlans.planId);

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-paper dark:bg-night">
      <DetailHeader title="Study notes" onShare={handleShare} />
      <ScrollView ref={scrollRef} className="flex-1" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <DetailHero
          tint={KindTint.note}
          kindLabel={product.category || "Study notes"}
          chips={[
            product.examName ? { icon: "award", label: product.examName } : null,
            languageLabel ? { icon: "globe", label: languageLabel } : null,
          ]}
          title={product.title}
          summary={product.shortDescription}
          imageUrl={product.thumbnailUrl}
          coverKind="note"
          coverSeed={product.id}
          coverStat={product.pageCount ? `${product.pageCount} pages` : null}
          rating={product.rating}
          reviewsCount={product.reviewsCount}
          learners={product.totalPurchases}
          learnersLabel="students got this"
          teacherName={product.teacherName}
          teacherSlug={product.teacherSlug}
          teacherVerified={product.teacherVerified}
          onRatingPress={() =>
            scrollRef.current?.scrollTo({ y: reviewsY.current - 12, animated: true })
          }
        />

        {owned ? (
          <View className="mx-5 mt-3 rounded-xl bg-butter-tint dark:bg-butter-night px-4 py-3 flex-row items-center">
            <Feather name="check-circle" size={18} color={kind.fg} />
            <Text className="ml-2 flex-1 text-sm font-bold" style={{ color: kind.fg }}>
              {hasChapters
                ? "You own these notes. Open any chapter below or from My study notes."
                : "You own these notes. Open them from My study notes."}
            </Text>
          </View>
        ) : hasPreview ? (
          <TouchableOpacity
            onPress={() => openPreview()}
            className="mx-5 mt-3 rounded-xl border border-butter-blob dark:border-night-line bg-butter-tint dark:bg-butter-night px-4 py-3 flex-row items-center"
          >
            <Feather name="eye" size={20} color={kind.fg} />
            <View className="ml-3 flex-1">
              <Text className="text-sm font-extrabold" style={{ color: kind.fg }}>
                Read {product.previewPages} free preview pages
              </Text>
              <Text className="text-xs text-ink dark:text-night-soft mt-0.5">
                See the quality before you buy
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color={kind.fg} />
          </TouchableOpacity>
        ) : previewTextCount > 0 ? (
          <TouchableOpacity
            onPress={() => scrollRef.current?.scrollTo({ y: contentsY.current - 12, animated: true })}
            className="mx-5 mt-3 rounded-xl border border-butter-blob dark:border-night-line bg-butter-tint dark:bg-butter-night px-4 py-3 flex-row items-center"
          >
            <Feather name="align-left" size={20} color={kind.fg} />
            <View className="ml-3 flex-1">
              <Text className="text-sm font-extrabold" style={{ color: kind.fg }}>
                Read {plural(previewTextCount, "free text note")}
              </Text>
              <Text className="text-xs text-ink dark:text-night-soft mt-0.5">
                See the quality before you buy
              </Text>
            </View>
            <Feather name="chevron-down" size={18} color={kind.fg} />
          </TouchableOpacity>
        ) : null}

        {owned && !isFree && (
          <AccessUntil
            access={accessPlans}
            onExtend={buyPlan}
            pending={addingToCart}
            className="mx-5 mt-3"
          />
        )}

        {!owned && !isFree && <AccessPlanPicker access={accessPlans} className="mx-5 mt-4" />}

        <View className="px-5 mt-6 mb-9">
          <GlanceGrid
            tint={KindTint.note}
            items={[
              { icon: "file-text", value: product.pageCount ? String(product.pageCount) : "", label: "Pages" },
              {
                icon: "layers",
                value: (product.fileCount ?? 0) > 1 ? String(product.fileCount) : "",
                label: "Files",
              },
              { icon: "hard-drive", value: formatFileSize(product.fileSizeBytes), label: "Total size" },
              { icon: "eye", value: hasPreview ? String(product.previewPages) : "", label: "Preview pages" },
            ]}
          />
        </View>

        {files.length > 0 && (
          <View onLayout={(e) => (contentsY.current = e.nativeEvent.layout.y)}>
            <DetailSection
              title={hasChapters ? "What is inside" : files.length > 1 ? "Files included" : "File included"}
              subtitle={contentsSummary(files, sections, texts, owned)}
            >
              <StudyNoteContents
                files={files}
                sections={sections}
                texts={texts}
                owned={owned}
                onOpenFile={openFile}
                onOpenText={openText}
              />
            </DetailSection>
          </View>
        )}

        {product.description ? (
          <DetailSection title="About these notes">
            <ExpandableRichText content={product.description} />
          </DetailSection>
        ) : null}

        {product.tags?.length > 0 && (
          <DetailSection title="Topics covered">
            <View className="flex-row flex-wrap -m-1">
              {product.tags.map((tag) => (
                <TouchableOpacity
                  key={tag}
                  onPress={() =>
                    router.push({ pathname: "/search", params: { q: tag } } as any)
                  }
                  className="m-1 px-3 py-1.5 rounded-full border border-line dark:border-night-line bg-paper dark:bg-night-raised"
                >
                  <Text className="text-sm text-ink dark:text-night-soft">{tag}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </DetailSection>
        )}

        <View onLayout={(e) => (reviewsY.current = e.nativeEvent.layout.y)}>
          <ReviewsSection
            reviews={reviews}
            rating={product.rating}
            total={product.reviewsCount}
            target={{ digitalProductId: product.id }}
            itemTitle={product.title}
            teacherName={product.teacherName}
            canReview={!!user && owned}
            eligibilityHint="Students who bought these notes can review them."
            onSubmitted={() => fetchProductDetails(true)}
          />
        </View>

        <DetailSection title="How it works">
          <HowItWorks
            tint={KindTint.note}
            steps={[
              {
                icon: "shopping-bag",
                title: isFree ? "Get it free" : timeLimited ? "Pick a period and buy" : "Buy once",
                body: isFree
                  ? "Sign in and add it to your library at no cost."
                  : timeLimited
                    ? "Choose how long you want access, then pay. The preview pages are free to read first."
                    : "Add it to your cart and pay. The preview pages are free to read first.",
              },
              {
                icon: "book-open",
                title: "Read in the app",
                body: "Open your notes any time from My study notes, with pinch to zoom and smooth scrolling.",
              },
              {
                icon: "message-square",
                title: "Rate the notes",
                body: "Share a review once you own them to help other students.",
              },
            ]}
          />
        </DetailSection>

        {!owned && (
          <View className="px-5">
            <BundleCrossSell itemType="digital_product" itemId={product.id} teacherId={product.teacherId} />
          </View>
        )}

        <DetailSection title="Your educator">
          <TeacherCard
            name={product.teacherName || "Educator"}
            slug={product.teacherSlug}
            avatarUrl={product.teacherAvatar}
            verified={product.teacherVerified}
            academyName={product.teacherAcademyName}
            bio={product.teacherBio}
          />
        </DetailSection>

        <RelatedRail title="Similar study notes" items={related} kind="note" />

        <DisclaimerNote text={product.disclaimer} />

        <View className="h-6" />
      </ScrollView>

      <PriceBar
        price={salePrice}
        listPrice={listPrice}
        note={owned ? "In your library" : product.pageCount ? `${product.pageCount} pages` : null}
      >
        <View className="flex-row items-center">
          {hasPreview && !owned && (
            <TouchableOpacity
              onPress={() => openPreview()}
              accessibilityLabel="Preview pages"
              className="h-12 w-12 rounded-xl border border-line dark:border-night-line items-center justify-center mr-2"
            >
              <Feather name="eye" size={18} color={colorScheme === "dark" ? "#86D0CA" : "#1F5C63"} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={onCta}
            disabled={addingToCart || enrolling}
            className={`${isFree || owned ? "bg-mint" : "bg-primary-deep"} h-12 px-5 min-w-[130px] rounded-xl flex-row items-center justify-center disabled:opacity-60`}
          >
            {addingToCart || enrolling ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text className="text-white text-base font-extrabold">{ctaLabel}</Text>
            )}
          </TouchableOpacity>
        </View>
      </PriceBar>
      <BottomTabs />

      <Modal visible={preview.visible} animationType="slide" onRequestClose={preview.close}>
        <InsetSafeAreaView edges={["top", "left", "right"]} className="flex-1 bg-white dark:bg-night-line">
          <ReaderHeader title={product.title} subtitle="Free preview" icon="x" onClose={preview.close} />
          <StudyNotePreview
            key={previewFileId ?? 0}
            productId={product.id}
            files={files}
            initialFileId={previewFileId}
          />
        </InsetSafeAreaView>
      </Modal>

      <Modal
        visible={enrollResult.visible}
        transparent
        animationType="fade"
        onRequestClose={() => setEnrollResult((prev) => ({ ...prev, visible: false }))}
      >
        <View className="flex-1 bg-black/50 items-center justify-center px-6">
          <View className="bg-white dark:bg-night-raised rounded-xl p-8 w-full max-w-sm items-center shadow-2xl">
            {enrollResult.success ? (
              <>
                <View className="w-16 h-16 rounded-full bg-mint-tint dark:bg-mint-night items-center justify-center mb-5">
                  <Feather name="check-circle" size={32} color="#1E6B4F" />
                </View>
                <Text className="text-2xl font-extrabold text-ink dark:text-white mb-2">
                  Added to your library
                </Text>
                <Text className="text-ink-soft dark:text-night-soft text-center text-sm leading-5 mb-6">
                  Open it any time from My study notes.
                </Text>
                <TouchableOpacity
                  className="bg-mint w-full h-14 rounded-xl items-center justify-center mb-3"
                  onPress={() => {
                    setEnrollResult((prev) => ({ ...prev, visible: false }));
                    router.push("/user/products");
                  }}
                >
                  <Text className="text-white font-extrabold text-base">Read now</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  className="w-full h-12 rounded-xl items-center justify-center"
                  onPress={() => setEnrollResult((prev) => ({ ...prev, visible: false }))}
                >
                  <Text className="text-ink-soft dark:text-night-soft font-bold text-sm">
                    Continue browsing
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <View className="w-16 h-16 rounded-full bg-rose-tint dark:bg-rose-night items-center justify-center mb-5">
                  <Feather name="alert-circle" size={32} color="#9B3559" />
                </View>
                <Text className="text-2xl font-extrabold text-ink dark:text-white mb-2">
                  That did not work
                </Text>
                <Text className="text-ink-soft dark:text-night-soft text-center text-sm leading-5 mb-6">
                  {enrollResult.message}
                </Text>
                <TouchableOpacity
                  className="bg-primary-deep w-full h-14 rounded-xl items-center justify-center"
                  onPress={() => setEnrollResult((prev) => ({ ...prev, visible: false }))}
                >
                  <Text className="text-white font-extrabold text-base">OK</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default ProductDetails;
