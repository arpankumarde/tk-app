import Stars from "@/components/detail/Stars";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const MAX_VOICES = 8;

export type VoiceSource = { id: number; slug: string; title: string };

type Voice = {
  id: number;
  rating: number;
  text: string;
  name: string;
  itemTitle: string;
  href: string;
};

/**
 * Real reviews from the given test series: 4 and 5 star reviews with enough
 * text to be useful, newest first, each linking back to its series.
 */
const StudentVoices = ({ sources }: { sources: VoiceSource[] }) => {
  const [voices, setVoices] = useState<Voice[]>([]);
  const key = sources.map((s) => s.id).join(",");

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    (async () => {
      const lists = await Promise.all(
        sources.map(async (source) => {
          try {
            const res = await fetch(`${BASE_URL}/_api/reviews/list?mockTestId=${source.id}`);
            const data = await res.json();
            const reviews: any[] = (data.json || data).reviews || [];
            return reviews
              .filter((r) => Number(r.rating) >= 4 && (r.reviewText?.trim().length ?? 0) >= 30)
              .map((r) => ({
                id: r.id,
                rating: Number(r.rating),
                text: r.reviewText.trim(),
                name: r.reviewerName?.trim() || "Student",
                itemTitle: source.title,
                href: `/tests/${source.slug}`,
                at: r.createdAt ? new Date(r.createdAt).getTime() : 0,
              }));
          } catch {
            return [];
          }
        }),
      );
      if (cancelled) return;
      setVoices(
        lists
          .flat()
          .sort((a, b) => b.at - a.at)
          .slice(0, MAX_VOICES),
      );
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (voices.length === 0) return null;

  return (
    <View className="pb-9">
      <View className="px-5 mb-3">
        <Text className="text-[22px] font-extrabold text-ink dark:text-white">
          What students say
        </Text>
        <Text className="text-sm text-ink-soft dark:text-night-soft mt-1">
          Reviews from students who took these tests
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
      >
        {voices.map((v) => (
          <TouchableOpacity
            key={v.id}
            onPress={() => router.push(v.href as any)}
            style={{ width: 280 }}
            className="rounded-2xl border border-line dark:border-night-line bg-paper dark:bg-night-raised p-4"
          >
            <Stars rating={v.rating} size={14} />
            <Text numberOfLines={5} className="text-[15px] leading-6 text-ink dark:text-night-soft mt-2 min-h-[96px]">
              {v.text}
            </Text>
            <View className="flex-row items-center mt-3">
              <View className="w-8 h-8 rounded-full bg-primary-tint dark:bg-primary-night items-center justify-center mr-2">
                <Text className="text-sm font-extrabold text-primary-deep dark:text-primary-light">
                  {v.name.charAt(0).toUpperCase()}
                </Text>
              </View>
              <View className="flex-1">
                <Text numberOfLines={1} className="text-sm font-bold text-ink dark:text-white">
                  {v.name}
                </Text>
                <Text numberOfLines={1} className="text-xs text-ink-soft dark:text-night-soft">
                  On {v.itemTitle}
                </Text>
              </View>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
};

export default StudentVoices;
