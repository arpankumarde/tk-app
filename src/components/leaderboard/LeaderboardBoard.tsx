import { themeColors } from "@/constants/theme";
import { useNow } from "@/hooks/useNow";
import type { LeaderboardEntry } from "@/types/tests-extra";
import Feather, { type FeatherIconName } from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { useMemo, useState } from "react";
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View } from "react-native";
import type { LeaderboardState } from "./useTestLeaderboard";

const PAGE_SIZE = 50;

export const formatAgo = (iso: string, now: number) => {
  const ms = now - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return "";
  const days = Math.floor(ms / 86400000);
  if (days < 1) {
    const hours = Math.floor(ms / 3600000);
    return hours < 1 ? "just now" : `${hours}h ago`;
  }
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
};

const formatMinutes = (minutes: number) => `${Number(minutes.toFixed(1))} min`;

const RANK_STYLE: Record<number, { box: string; text: string }> = {
  1: { box: "bg-butter-tint dark:bg-butter-night", text: "text-butter dark:text-butter-light" },
  2: { box: "bg-sky-tint dark:bg-sky-night", text: "text-sky dark:text-sky-light" },
  3: { box: "bg-peach-tint dark:bg-peach-night", text: "text-peach dark:text-peach-light" },
};

function StateBlock({
  icon,
  title,
  text,
  action,
  onAction,
}: {
  icon: FeatherIconName;
  title: string;
  text: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View className="items-center rounded-3xl bg-sand dark:bg-night-raised px-6 py-10">
      <View className="w-14 h-14 rounded-2xl bg-white dark:bg-night items-center justify-center">
        <Feather name={icon} size={24} color="#3A9590" />
      </View>
      <Text className="mt-4 text-base font-semibold text-ink dark:text-white text-center">
        {title}
      </Text>
      <Text className="mt-1 text-sm text-center text-ink-soft dark:text-night-soft">{text}</Text>
      {action ? (
        <TouchableOpacity
          onPress={onAction}
          className="mt-5 px-5 h-11 rounded-full items-center justify-center bg-primary-deep"
        >
          <Text className="font-bold text-white">{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function Row({ entry, isYou, now }: { entry: LeaderboardEntry; isYou: boolean; now: number }) {
  const medal = RANK_STYLE[entry.rank];
  return (
    <View
      className={`flex-row items-center px-3 py-3 rounded-2xl mb-2 border ${
        isYou
          ? "bg-primary-tint dark:bg-primary-night border-primary-line dark:border-primary"
          : "bg-white dark:bg-night-raised border-line dark:border-night-line"
      }`}
    >
      <View
        className={`w-10 h-10 rounded-xl items-center justify-center ${medal ? medal.box : "bg-sand dark:bg-night"}`}
      >
        <Text
          className={`text-sm font-extrabold ${medal ? medal.text : "text-ink dark:text-white"}`}
        >
          {entry.rank}
        </Text>
      </View>
      <View className="flex-1 ml-3">
        <View className="flex-row items-center">
          <Text
            numberOfLines={1}
            className="flex-shrink text-[15px] font-semibold text-ink dark:text-white"
          >
            {entry.studentName}
          </Text>
          {isYou ? (
            <View className="ml-2 px-2 py-0.5 rounded-full bg-primary-deep">
              <Text className="text-[10px] font-extrabold text-white">You</Text>
            </View>
          ) : null}
        </View>
        <Text className="mt-0.5 text-xs text-ink-soft dark:text-night-soft">
          {formatMinutes(entry.timeTaken)} - {formatAgo(entry.completedAt, now)}
        </Text>
      </View>
      <Text className="ml-2 text-base font-extrabold text-ink dark:text-white">
        {entry.score.toFixed(2)}%
      </Text>
    </View>
  );
}

// One paper's ranking: the student's own standing first, then every student's
// best attempt, searchable by name, 50 rows at a time.
export default function LeaderboardBoard({ state }: { state: LeaderboardState }) {
  const { colorScheme } = useColorScheme();
  const c = themeColors(colorScheme);
  const now = useNow(60000);
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const { data, loading, locked, error, reload } = state;
  const you = data?.currentUserBestRank ?? null;
  const total = data?.leaderboard.length ?? 0;

  const filtered = useMemo(() => {
    const list = data?.leaderboard ?? [];
    const term = search.trim().toLowerCase();
    return term ? list.filter((e) => e.studentName.toLowerCase().includes(term)) : list;
  }, [data, search]);

  if (loading && !data) {
    return (
      <View className="py-16 items-center">
        <ActivityIndicator size="large" color="#3A9590" />
      </View>
    );
  }

  if (locked) {
    return <StateBlock icon="lock" title="Leaderboard locked" text={locked} />;
  }

  if (error || !data) {
    return (
      <StateBlock
        icon="wifi-off"
        title="Could not load the leaderboard"
        text={error || "Check your connection and try again."}
        action="Try again"
        onAction={reload}
      />
    );
  }

  const visible = filtered.slice(0, visibleCount);
  const showMe = () => {
    if (!you) return;
    setSearch("");
    setVisibleCount((n) => Math.max(n, Math.ceil(you.rank / PAGE_SIZE) * PAGE_SIZE));
  };

  return (
    <View>
      {you ? (
        <View className="rounded-3xl bg-primary-tint dark:bg-primary-night border border-primary-line dark:border-night-line p-4 mb-4">
          <Text className="text-xs font-bold text-primary-deep dark:text-primary-light">
            Your rank
          </Text>
          <View className="flex-row items-end mt-1">
            <Text className="text-4xl font-extrabold text-ink dark:text-white">#{you.rank}</Text>
            <Text className="ml-2 mb-1.5 text-sm font-semibold text-ink-soft dark:text-night-soft">
              of {total}
            </Text>
          </View>
          <View className="flex-row mt-3" style={{ gap: 8 }}>
            {[
              { label: "Score", value: `${you.score.toFixed(2)}%` },
              { label: "Time", value: formatMinutes(you.timeTaken) },
              { label: "Best attempt", value: `#${you.attemptNumber}` },
            ].map((s) => (
              <View key={s.label} className="flex-1 rounded-2xl bg-white dark:bg-night px-3 py-2">
                <Text className="text-[11px] font-semibold text-ink-soft dark:text-night-soft">
                  {s.label}
                </Text>
                <Text className="text-base font-extrabold text-ink dark:text-white">{s.value}</Text>
              </View>
            ))}
          </View>
          {you.rank > visibleCount || search ? (
            <TouchableOpacity onPress={showMe} className="mt-3 self-start" hitSlop={8}>
              <Text className="text-sm font-bold text-primary-deep dark:text-primary-light">
                Show my position
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : total > 0 ? (
        <View className="flex-row items-center rounded-2xl bg-sand dark:bg-night-raised px-4 py-3 mb-4">
          <Feather name="award" size={16} color={c.inkSoft} />
          <Text className="ml-2 flex-1 text-sm text-ink dark:text-night-soft">
            Finish this test to get a rank.
          </Text>
        </View>
      ) : null}

      {total === 0 ? (
        <StateBlock
          icon="bar-chart-2"
          title="No finished attempts yet"
          text="Rankings appear here once students complete this test."
        />
      ) : (
        <>
          <View className="flex-row items-center h-11 rounded-xl bg-sand dark:bg-night-raised px-3 mb-3">
            <Feather name="search" size={16} color={c.inkSoft} />
            <TextInput
              value={search}
              onChangeText={(text) => {
                setSearch(text);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Search by student name"
              placeholderTextColor={c.inkSoft}
              className="flex-1 ml-2 text-sm text-ink dark:text-white"
              autoCorrect={false}
            />
          </View>

          {filtered.length === 0 ? (
            <StateBlock
              icon="user"
              title="No matching students"
              text={`No one here matches "${search.trim()}".`}
            />
          ) : (
            visible.map((entry) => (
              <Row key={entry.rank} entry={entry} isYou={you?.rank === entry.rank} now={now} />
            ))
          )}

          {visibleCount < filtered.length ? (
            <TouchableOpacity
              onPress={() => setVisibleCount((n) => n + PAGE_SIZE)}
              className="mt-2 h-11 rounded-xl border border-line dark:border-night-line items-center justify-center"
            >
              <Text className="text-sm font-bold text-ink dark:text-white">Load more</Text>
            </TouchableOpacity>
          ) : null}
        </>
      )}
    </View>
  );
}
