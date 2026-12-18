import AppModal from "@/components/AppModal";
import type { Tutor } from "@/types/live";
import Feather from "@react-native-vector-icons/feather";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export type TutorFilters = {
  languages: string[];
  minExperience: number | null;
  minRating: number | null;
  verifiedOnly: boolean;
  /** Rupees for a 50 min class, as typed. */
  minPrice: string;
  maxPrice: string;
};

export const NO_TUTOR_FILTERS: TutorFilters = {
  languages: [],
  minExperience: null,
  minRating: null,
  verifiedOnly: false,
  minPrice: "",
  maxPrice: "",
};

const EXPERIENCE_OPTIONS = [1, 3, 5, 10];
const RATING_OPTIONS = [4, 4.5];

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const countTutorFilters = (f: TutorFilters) =>
  (f.languages.length > 0 ? 1 : 0) +
  (f.minExperience != null ? 1 : 0) +
  (f.minRating != null ? 1 : 0) +
  (f.verifiedOnly ? 1 : 0) +
  (f.minPrice || f.maxPrice ? 1 : 0);

export const matchesTutorFilters = (t: Tutor, f: TutorFilters) => {
  if (f.verifiedOnly && !t.isVerified) return false;
  if (
    f.languages.length > 0 &&
    !(t.languages ?? []).some((l) => f.languages.some((x) => same(x, l)))
  )
    return false;
  if (f.minExperience != null && (t.yearsOfExperience ?? 0) < f.minExperience) return false;
  if (f.minRating != null && Number(t.rating ?? 0) < f.minRating) return false;
  const price = t.priceFull ?? null;
  if (f.minPrice && (price == null || price < Number(f.minPrice))) return false;
  if (f.maxPrice && (price == null || price > Number(f.maxPrice))) return false;
  return true;
};

const Chip = ({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.85}
    accessibilityRole="button"
    accessibilityState={{ selected: active }}
    className={`h-10 items-center justify-center rounded-full border px-4 ${
      active
        ? "border-primary-deep bg-primary-deep"
        : "border-line bg-white dark:border-night-line dark:bg-night-raised"
    }`}
  >
    <Text className={`text-sm font-bold ${active ? "text-white" : "text-ink dark:text-white"}`}>
      {label}
    </Text>
  </TouchableOpacity>
);

const Label = ({ children }: { children: string }) => (
  <Text className="mb-3 mt-6 text-base font-bold text-ink dark:text-white">{children}</Text>
);

/** Mounted only while open, so each opening starts from the applied filters. */
export default function TutorFilterSheet({
  tutors,
  languages,
  initial,
  onApply,
  onClose,
}: {
  tutors: Tutor[];
  languages: string[];
  initial: TutorFilters;
  onApply: (filters: TutorFilters) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(initial);
  const set = (patch: Partial<TutorFilters>) => setDraft((d) => ({ ...d, ...patch }));
  const matches = tutors.filter((t) => matchesTutorFilters(t, draft)).length;

  const priceField = (key: "minPrice" | "maxPrice", placeholder: string, label: string) => (
    <TextInput
      value={draft[key]}
      onChangeText={(v) => set({ [key]: v.replace(/\D/g, "").slice(0, 6) })}
      placeholder={placeholder}
      placeholderTextColor="#7C8396"
      keyboardType="number-pad"
      accessibilityLabel={label}
      className="h-12 min-w-0 flex-1 rounded-xl border border-line px-4 font-bold text-ink dark:border-night-line dark:text-white"
    />
  );

  return (
    <AppModal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 justify-end bg-black/50"
      >
        <View className="max-h-[85%] rounded-t-3xl bg-white dark:bg-night">
          <View className="flex-row items-center justify-between border-b border-line px-6 py-4 dark:border-night-line">
            <Text className="text-xl font-extrabold text-ink dark:text-white">Filter tutors</Text>
            <TouchableOpacity
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              className="h-9 w-9 items-center justify-center rounded-full bg-sand dark:bg-night-raised"
            >
              <Feather name="x" size={18} color="#7C8396" />
            </TouchableOpacity>
          </View>

          <ScrollView
            className="px-6"
            contentContainerStyle={{ paddingBottom: 24 }}
            keyboardShouldPersistTaps="handled"
          >
            {languages.length > 0 ? (
              <>
                <Label>Language</Label>
                <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                  {languages.map((language) => {
                    const active = draft.languages.some((l) => same(l, language));
                    return (
                      <Chip
                        key={language}
                        label={language}
                        active={active}
                        onPress={() =>
                          set({
                            languages: active
                              ? draft.languages.filter((l) => !same(l, language))
                              : [...draft.languages, language],
                          })
                        }
                      />
                    );
                  })}
                </View>
              </>
            ) : null}

            <Label>Teaching experience</Label>
            <View className="flex-row flex-wrap" style={{ gap: 8 }}>
              {EXPERIENCE_OPTIONS.map((years) => (
                <Chip
                  key={years}
                  label={`${years}+ ${years === 1 ? "year" : "years"}`}
                  active={draft.minExperience === years}
                  onPress={() =>
                    set({ minExperience: draft.minExperience === years ? null : years })
                  }
                />
              ))}
            </View>

            <Label>Rating</Label>
            <View className="flex-row flex-wrap" style={{ gap: 8 }}>
              {RATING_OPTIONS.map((rating) => (
                <Chip
                  key={rating}
                  label={`${rating}+ stars`}
                  active={draft.minRating === rating}
                  onPress={() => set({ minRating: draft.minRating === rating ? null : rating })}
                />
              ))}
            </View>

            <Label>Price of a 50 min class (₹)</Label>
            <View className="flex-row items-center" style={{ gap: 12 }}>
              {priceField("minPrice", "Min", "Minimum price")}
              <Text className="font-bold text-ink-soft dark:text-night-soft">to</Text>
              {priceField("maxPrice", "Max", "Maximum price")}
            </View>

            <Label>Verification</Label>
            <View className="flex-row">
              <Chip
                label="Verified only"
                active={draft.verifiedOnly}
                onPress={() => set({ verifiedOnly: !draft.verifiedOnly })}
              />
            </View>
          </ScrollView>

          <View
            className="flex-row border-t border-line px-6 pt-4 dark:border-night-line"
            style={{ gap: 12, paddingBottom: Math.max(insets.bottom, 16) }}
          >
            <TouchableOpacity
              onPress={() => setDraft(NO_TUTOR_FILTERS)}
              accessibilityRole="button"
              className="h-12 flex-1 items-center justify-center rounded-xl border border-line dark:border-night-line"
            >
              <Text className="font-bold text-ink dark:text-white">Clear</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => onApply(draft)}
              accessibilityRole="button"
              className="h-12 flex-[2] items-center justify-center rounded-xl bg-primary-deep"
            >
              <Text className="font-extrabold text-white">
                Show {matches} {matches === 1 ? "tutor" : "tutors"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </AppModal>
  );
}
