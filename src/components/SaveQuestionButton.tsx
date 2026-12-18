import Ionicons from "@react-native-vector-icons/ionicons";
import { Text, TouchableOpacity } from "react-native";
import type { useSavedQuestions } from "@/hooks/useSavedQuestions";

export default function SaveQuestionButton({
  id,
  saved: collection,
}: {
  id: number;
  saved: ReturnType<typeof useSavedQuestions>;
}) {
  const { ids, loadFailed, pendingId, failedId, load, toggle } = collection;
  const saved = ids?.has(id) ?? false;
  const busy = pendingId !== null || (!ids && !loadFailed);
  const label =
    !ids && loadFailed
      ? "Retry"
      : pendingId === id
        ? "Updating"
        : failedId === id
          ? "Not saved, retry"
          : saved
            ? "Saved"
            : "Save Question";

  return (
    <TouchableOpacity
      onPress={() => (ids ? void toggle(id) : load())}
      disabled={busy}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={saved ? "Remove from saved questions" : "Save question"}
      accessibilityState={{ selected: saved, disabled: busy }}
      className={`h-8 flex-row items-center rounded-lg border px-2.5 ${
        saved
          ? "border-primary-deep bg-primary-tint dark:border-primary-light dark:bg-primary-night"
          : "border-line dark:border-night-line"
      }`}
    >
      <Ionicons
        name={saved ? "bookmark" : "bookmark-outline"}
        size={14}
        color="#3A9590"
      />
      <Text className="ml-1.5 text-xs font-bold text-primary-deep dark:text-primary-light">
        {label}
      </Text>
    </TouchableOpacity>
  );
}
