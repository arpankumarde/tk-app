import type { LivePackageView, LiveSlot } from "@/types/live";
import { formatTime, liveGet, livePost } from "@/utils/liveApi";
import Feather from "@react-native-vector-icons/feather";
import { type Ref, useEffect, useImperativeHandle, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const DAY_MS = 24 * 3600 * 1000;
const RANGE_DAYS = 35;

type Pattern = { key: string; weekday: number; times: number[] };

export type ScheduleResult = {
  booked: string[];
  skipped: { startTime: string; reason: string }[];
  waiting: number;
};
export type SchedulerSelection = { count: number; remaining: number; booking: boolean };
export type SchedulerHandle = { book: () => void };

const dayKey = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};
const mondayFirst = (weekday: number) => (weekday + 6) % 7;
const weekdayName = (ms: number, long = false) =>
  new Date(ms).toLocaleDateString("en-IN", { weekday: long ? "long" : "short" });
const shortDate = (ms: number) =>
  new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

// Books a plan's paid classes, as on the web's LivePackageScheduler: by
// default a weekday and a time are picked once ("every Monday at 10:00") and
// each free week of that slot is filled; in "Pick dates" mode single dates are
// picked instead. One class a day, and the server checks every time again
// before booking. The Book button lives in the screen's sticky bar, which reads
// the selection through onSelection and books through the ref.
export default function LivePlanScheduler({
  ref,
  pkg,
  token,
  onSelection,
  onBooked,
}: {
  ref?: Ref<SchedulerHandle>;
  pkg: LivePackageView;
  token: string;
  onSelection: (selection: SchedulerSelection) => void;
  onBooked: (result: ScheduleResult) => void;
}) {
  const waiting = pkg.waitingCredits.length;
  const [weekly, setWeekly] = useState(waiting >= 2);
  const [slots, setSlots] = useState<LiveSlot[] | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [singles, setSingles] = useState<number[]>([]);
  const [activeDay, setActiveDay] = useState<number | null>(null);
  const [singleDay, setSingleDay] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);

  const [range] = useState(() => {
    const from = Date.now();
    const cycleEnd = pkg.cycle ? new Date(pkg.cycle.endsAt).getTime() : 0;
    const weeklyTo = cycleEnd > from + 7 * DAY_MS ? cycleEnd : from + 28 * DAY_MS;
    return { from, to: from + RANGE_DAYS * DAY_MS, weeklyTo };
  });

  useEffect(() => {
    let cancelled = false;
    liveGet<{ slots: LiveSlot[] }>(
      `mentorship/slots?teacherId=${pkg.teacher.id}&durationMinutes=${pkg.classMinutes}&from=${new Date(range.from).toISOString()}&to=${new Date(range.to).toISOString()}`,
    )
      .then((d) => !cancelled && setSlots(d.slots ?? []))
      .catch(() => !cancelled && setSlots([]));
    return () => {
      cancelled = true;
    };
  }, [pkg.teacher.id, pkg.classMinutes, range]);

  const busyDays = useMemo(
    () => new Set(pkg.upcoming.map((b) => dayKey(new Date(b.scheduledAt).getTime()))),
    [pkg.upcoming],
  );

  const free = useMemo(
    () =>
      (slots ?? [])
        .map((s) => new Date(s.startTime).getTime())
        .filter((ms) => !busyDays.has(dayKey(ms))),
    [slots, busyDays],
  );

  const patterns = useMemo(() => {
    const map = new Map<string, Pattern>();
    for (const ms of free) {
      if (ms >= range.weeklyTo) continue;
      const d = new Date(ms);
      const key = `${d.getDay()}-${d.getHours() * 60 + d.getMinutes()}`;
      const p = map.get(key) ?? { key, weekday: d.getDay(), times: [] };
      p.times.push(ms);
      map.set(key, p);
    }
    for (const p of map.values()) p.times.sort((a, b) => a - b);
    return map;
  }, [free, range.weeklyTo]);

  const weekdays = useMemo(
    () =>
      [...new Set([...patterns.values()].map((p) => p.weekday))].sort(
        (a, b) => mondayFirst(a) - mondayFirst(b),
      ),
    [patterns],
  );
  const shownDay =
    activeDay !== null && weekdays.includes(activeDay) ? activeDay : (weekdays[0] ?? null);
  const dayPatterns = [...patterns.values()]
    .filter((p) => p.weekday === shownDay)
    .sort((a, b) => {
      const am = new Date(a.times[0]);
      const bm = new Date(b.times[0]);
      return am.getHours() * 60 + am.getMinutes() - (bm.getHours() * 60 + bm.getMinutes());
    });

  const chosen = useMemo(() => {
    const out: Pattern[] = [];
    let used = 0;
    for (const key of picks) {
      const p = patterns.get(key);
      if (!p) continue;
      const times = p.times.slice(0, Math.max(0, waiting - used));
      used += times.length;
      out.push({ ...p, times });
    }
    return out;
  }, [picks, patterns, waiting]);

  const selected = weekly ? chosen.flatMap((p) => p.times) : singles;
  const remaining = waiting - selected.length;
  const pickedDays = new Set(chosen.map((p) => p.weekday));

  const pickPattern = (p: Pattern) => {
    const current = picks.find((k) => patterns.get(k)?.weekday === p.weekday);
    if (current === p.key) {
      setPicks(picks.filter((k) => k !== p.key));
      return;
    }
    if (!current && remaining <= 0) return;
    setPicks([...picks.filter((k) => k !== current), p.key]);
  };

  const singleDays = useMemo(() => {
    const seen = new Map<string, number>();
    for (const ms of free) if (!seen.has(dayKey(ms))) seen.set(dayKey(ms), ms);
    return [...seen.entries()].map(([key, ms]) => ({ key, ms }));
  }, [free]);
  const shownSingleDay =
    singleDay && singleDays.some((d) => d.key === singleDay) ? singleDay : (singleDays[0]?.key ?? null);
  const singleTimes = free.filter((ms) => dayKey(ms) === shownSingleDay);
  const singlePickedDays = new Set(singles.map(dayKey));

  const toggleSingle = (ms: number) => {
    if (singles.includes(ms)) {
      setSingles(singles.filter((x) => x !== ms));
      return;
    }
    const sameDay = singles.find((x) => dayKey(x) === dayKey(ms));
    if (sameDay !== undefined) {
      setSingles([...singles.filter((x) => x !== sameDay), ms]);
      return;
    }
    if (remaining <= 0) return;
    setSingles([...singles, ms]);
  };

  const book = async () => {
    if (selected.length === 0 || booking) return;
    setBooking(true);
    try {
      const r = await livePost<ScheduleResult>(
        "mentorship/credits/schedule-many",
        {
          packageId: pkg.id,
          startTimes: selected.map((ms) => new Date(ms).toISOString()),
        },
        token,
      );
      setPicks([]);
      setSingles([]);
      onBooked(r);
    } catch (e: any) {
      Alert.alert("Could not book these classes", e?.message || "Please try again.");
    } finally {
      setBooking(false);
    }
  };

  useImperativeHandle(ref, () => ({ book }));

  useEffect(() => {
    onSelection({ count: selected.length, remaining, booking });
  }, [selected.length, remaining, booking, onSelection]);

  if (waiting === 0) return null;

  const chip = (on: boolean) =>
    on
      ? "bg-primary-deep border-primary-deep"
      : "bg-white dark:bg-night-raised border-line dark:border-night-line";
  const chipText = (on: boolean) => (on ? "text-white" : "text-ink dark:text-white");

  return (
    <View>
      <View className="flex-row items-center">
        <Text className="flex-1 text-[17px] font-semibold text-ink dark:text-white">
          {remaining > 0 ? "Pick your class times" : "All picked"}
        </Text>
        <View className="px-2.5 py-1 rounded-full bg-primary-tint dark:bg-primary-night">
          <Text className="text-xs font-semibold text-primary-deep dark:text-primary-light">
            {selected.length}/{waiting}
          </Text>
        </View>
      </View>
      {waiting >= 2 && (
        <View className="mt-4 flex-row rounded-full bg-sand dark:bg-night p-1">
          {[
            { on: true, label: "Every week" },
            { on: false, label: "Single dates" },
          ].map((m) => {
            const active = weekly === m.on;
            return (
              <TouchableOpacity
                key={m.label}
                onPress={() => setWeekly(m.on)}
                className={`flex-1 h-9 rounded-full items-center justify-center ${active ? "bg-white dark:bg-night-raised" : ""}`}
              >
                <Text
                  numberOfLines={1}
                  className={`text-sm font-semibold ${active ? "text-ink dark:text-white" : "text-ink-soft dark:text-night-soft"}`}
                >
                  {m.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {slots === null ? (
        <View className="py-10 items-center">
          <ActivityIndicator color="#3A9590" />
        </View>
      ) : weekly ? (
        weekdays.length === 0 ? (
          <Text className="mt-4 text-sm text-ink-soft dark:text-night-soft">
            {pkg.teacher.displayName} has no open times in the next 4 weeks.
          </Text>
        ) : (
          <>
            <View className="mt-4 flex-row gap-1.5">
              {weekdays.map((d) => {
                const sample = [...patterns.values()].find((p) => p.weekday === d)!;
                const on = d === shownDay;
                return (
                  <TouchableOpacity
                    key={d}
                    onPress={() => setActiveDay(d)}
                    className={`flex-1 h-12 rounded-2xl items-center justify-center border ${chip(on)}`}
                  >
                    <Text numberOfLines={1} className={`text-sm font-semibold ${chipText(on)}`}>
                      {weekdayName(sample.times[0])}
                    </Text>
                    {pickedDays.has(d) && (
                      <Feather name="check" size={12} color={on ? "#FFFFFF" : "#3A9590"} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
            <TimeGrid
              times={dayPatterns.map((p) => ({
                key: p.key,
                ms: p.times[0],
                on: picks.includes(p.key),
                blocked: !picks.includes(p.key) && !pickedDays.has(p.weekday) && remaining <= 0,
                onPress: () => pickPattern(p),
              }))}
            />
            {chosen.map((p) => (
              <View
                key={p.key}
                className="mt-3 flex-row items-center rounded-2xl bg-primary-tint dark:bg-primary-night p-3"
              >
                <Feather name="check-circle" size={18} color="#1F5C63" />
                <View className="ml-3 flex-1">
                  <Text className="font-bold text-ink dark:text-white">
                    Every {weekdayName(p.times[0] ?? 0, true)} at {formatTime(new Date(p.times[0] ?? 0).toISOString())}
                  </Text>
                  <Text className="mt-0.5 text-xs text-ink-soft dark:text-night-soft">
                    {p.times.length > 0 ? p.times.map(shortDate).join(", ") : "No classes left to book"}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setPicks(picks.filter((k) => k !== p.key))}
                  accessibilityLabel="Remove"
                  className="w-9 h-9 items-center justify-center"
                >
                  <Feather name="x" size={18} color="#7C8396" />
                </TouchableOpacity>
              </View>
            ))}
          </>
        )
      ) : singleDays.length === 0 ? (
        <Text className="mt-4 text-sm text-ink-soft dark:text-night-soft">
          {pkg.teacher.displayName} has no open times in the next 5 weeks.
        </Text>
      ) : (
        <>
          <ScrollView
            className="mt-4" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {singleDays.map((d) => {
              const on = d.key === shownSingleDay;
              const date = new Date(d.ms);
              return (
                <TouchableOpacity
                  key={d.key}
                  onPress={() => setSingleDay(d.key)}
                  className={`w-16 py-2 rounded-2xl items-center border ${chip(on)}`}
                >
                  <Text className={`text-xs font-bold ${on ? "text-white" : "text-ink-soft dark:text-night-soft"}`}>
                    {weekdayName(d.ms)}
                  </Text>
                  <Text className={`text-lg font-extrabold ${chipText(on)}`}>{date.getDate()}</Text>
                  {singlePickedDays.has(d.key) ? (
                    <Feather name="check" size={12} color={on ? "#FFFFFF" : "#3A9590"} />
                  ) : (
                    <Text className={`text-xs font-bold ${on ? "text-white" : "text-ink-soft dark:text-night-soft"}`}>
                      {date.toLocaleDateString("en-IN", { month: "short" })}
                    </Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <TimeGrid
            times={singleTimes.map((ms) => ({
              key: String(ms),
              ms,
              on: singles.includes(ms),
              blocked: false,
              onPress: () => toggleSingle(ms),
            }))}
          />
        </>
      )}

    </View>
  );
}

type TimeOption = {
  key: string;
  ms: number;
  on: boolean;
  blocked: boolean;
  onPress: () => void;
};

const PARTS = [
  { label: "Morning", icon: "sunrise", until: 12 },
  { label: "Afternoon", icon: "sun", until: 17 },
  { label: "Evening", icon: "moon", until: 24 },
] as const;

// Open times for one day, split into morning, afternoon and evening, three to
// a row so every chip has the same width.
function TimeGrid({ times }: { times: TimeOption[] }) {
  const groups = PARTS.map((part, i) => ({
    ...part,
    items: times.filter((t) => {
      const h = new Date(t.ms).getHours();
      return h < part.until && h >= (i === 0 ? 0 : PARTS[i - 1].until);
    }),
  })).filter((g) => g.items.length > 0);

  return (
    <View className="mt-2">
      {groups.map((g) => (
        <View key={g.label} className="mt-3">
          <View className="mb-1.5 flex-row items-center">
            <Feather name={g.icon} size={13} color="#7C8396" />
            <Text className="ml-1.5 text-xs font-bold uppercase tracking-wide text-ink-soft dark:text-night-soft">
              {g.label}
            </Text>
          </View>
          <View className="flex-row flex-wrap -mx-1">
            {g.items.map((t) => (
              <View key={t.key} className="w-1/3 p-1">
                <TouchableOpacity
                  onPress={t.onPress}
                  disabled={t.blocked}
                  className={`h-11 rounded-full items-center justify-center border ${
                    t.on
                      ? "bg-primary-deep border-primary-deep"
                      : t.blocked
                        ? "bg-sand dark:bg-night border-line dark:border-night-line"
                        : "bg-white dark:bg-night-raised border-line dark:border-night-line"
                  }`}
                >
                  <Text
                    numberOfLines={1}
                    className={`text-sm font-semibold ${
                      t.on
                        ? "text-white"
                        : t.blocked
                          ? "text-ink-soft dark:text-night-soft"
                          : "text-ink dark:text-white"
                    }`}
                  >
                    {formatTime(new Date(t.ms).toISOString())}
                  </Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}
