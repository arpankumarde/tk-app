import type { LivePackageView, LiveSlot } from "@/types/live";
import { formatTime, liveGet, livePost } from "@/utils/liveApi";
import Feather from "@react-native-vector-icons/feather";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const DAY_MS = 24 * 3600 * 1000;
const RANGE_DAYS = 35;

type Pattern = { key: string; weekday: number; times: number[] };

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
// each free week of that slot is filled; with "Same time every week" off,
// single dates are picked instead. One class a day, and the server checks
// every time again before booking.
export default function LivePlanScheduler({
  pkg,
  token,
  onBooked,
}: {
  pkg: LivePackageView;
  token: string;
  onBooked: (waiting: number) => void;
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
    if (selected.length === 0) return;
    setBooking(true);
    try {
      const r = await livePost<{
        booked: string[];
        skipped: { startTime: string; reason: string }[];
        waiting: number;
      }>(
        "mentorship/credits/schedule-many",
        {
          packageId: pkg.id,
          startTimes: selected.map((ms) => new Date(ms).toISOString()),
        },
        token,
      );
      setPicks([]);
      setSingles([]);
      const n = r.booked.length;
      if (r.skipped.length > 0) {
        Alert.alert(
          "Some times were taken",
          `${n} class${n === 1 ? "" : "es"} booked. ${r.skipped.length} time${r.skipped.length === 1 ? " was" : "s were"} just taken, please pick ${r.skipped.length === 1 ? "it" : "them"} again.`,
        );
      } else {
        Alert.alert(
          "Classes booked",
          r.waiting > 0
            ? `${n} class${n === 1 ? "" : "es"} booked. ${r.waiting} still need a time.`
            : "All your classes are booked.",
        );
      }
      onBooked(r.waiting);
    } catch (e: any) {
      Alert.alert("Could not book these classes", e?.message || "Please try again.");
    } finally {
      setBooking(false);
    }
  };

  if (waiting === 0) return null;

  const chip = (on: boolean) =>
    on
      ? "bg-primary-deep border-primary-deep"
      : "bg-white dark:bg-night-raised border-line dark:border-night-line";
  const chipText = (on: boolean) => (on ? "text-white" : "text-ink dark:text-white");

  return (
    <View>
      <View className="flex-row items-center justify-between">
        <View>
          <Text className="text-lg font-extrabold text-ink dark:text-white">
            {remaining > 0 ? `Pick ${remaining} more class${remaining > 1 ? "es" : ""}` : "All classes picked"}
          </Text>
          <Text className="text-sm text-ink-soft dark:text-night-soft">
            {selected.length} of {waiting} picked, already paid
          </Text>
        </View>
        {waiting >= 2 && (
          <View className="flex-row items-center">
            <Text className="mr-2 text-xs font-bold text-ink-soft dark:text-night-soft">
              Same time{"\n"}every week
            </Text>
            <Switch
              value={weekly}
              onValueChange={setWeekly}
              trackColor={{ true: "#1F5C63", false: "#C9CDD6" }}
              thumbColor="#FFFFFF"
            />
          </View>
        )}
      </View>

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
            <Text className="mt-4 mb-2 text-sm font-extrabold text-ink dark:text-white">
              Pick a day, then a time
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {weekdays.map((d) => {
                const sample = [...patterns.values()].find((p) => p.weekday === d)!;
                const on = d === shownDay;
                return (
                  <TouchableOpacity
                    key={d}
                    onPress={() => setActiveDay(d)}
                    className={`px-4 h-10 rounded-lg flex-row items-center border ${chip(on)}`}
                  >
                    <Text className={`font-bold ${chipText(on)}`}>{weekdayName(sample.times[0])}</Text>
                    {pickedDays.has(d) && (
                      <Feather name="check" size={13} color={on ? "#FFFFFF" : "#3A9590"} style={{ marginLeft: 4 }} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <View className="mt-3 flex-row flex-wrap gap-2">
              {dayPatterns.map((p) => {
                const on = picks.includes(p.key);
                const blocked = !on && !pickedDays.has(p.weekday) && remaining <= 0;
                return (
                  <TouchableOpacity
                    key={p.key}
                    onPress={() => pickPattern(p)}
                    disabled={blocked}
                    className={`px-4 h-11 rounded-lg items-center justify-center border ${chip(on)} ${blocked ? "bg-sand dark:bg-night" : ""}`}
                  >
                    <Text className={`font-bold ${chipText(on)}`}>{formatTime(new Date(p.times[0]).toISOString())}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {chosen.map((p) => (
              <View
                key={p.key}
                className="mt-3 flex-row items-center rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-raised p-3"
              >
                <View className="flex-1">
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
          <Text className="mt-4 mb-2 text-sm font-extrabold text-ink dark:text-white">
            Pick dates and times, one a day
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {singleDays.map((d) => {
              const on = d.key === shownSingleDay;
              const date = new Date(d.ms);
              return (
                <TouchableOpacity
                  key={d.key}
                  onPress={() => setSingleDay(d.key)}
                  className={`w-16 py-2 rounded-xl items-center border ${chip(on)}`}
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
          <View className="mt-3 flex-row flex-wrap gap-2">
            {singleTimes.map((ms) => {
              const on = singles.includes(ms);
              return (
                <TouchableOpacity
                  key={ms}
                  onPress={() => toggleSingle(ms)}
                  className={`px-4 h-11 rounded-lg items-center justify-center border ${chip(on)}`}
                >
                  <Text className={`font-bold ${chipText(on)}`}>{formatTime(new Date(ms).toISOString())}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </>
      )}

      <TouchableOpacity
        onPress={book}
        disabled={selected.length === 0 || booking}
        className={`mt-5 py-3.5 rounded-lg items-center justify-center ${
          selected.length === 0 || booking ? "bg-line dark:bg-night-raised" : "bg-primary-deep"
        }`}
      >
        {booking ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text
            className={`text-base font-extrabold ${selected.length === 0 ? "text-ink-soft dark:text-night-soft" : "text-white"}`}
          >
            {selected.length === 0
              ? "Book classes"
              : `Book ${selected.length} class${selected.length === 1 ? "" : "es"}`}
          </Text>
        )}
      </TouchableOpacity>
      {selected.length > 0 && remaining > 0 && (
        <Text className="mt-2 text-xs text-center text-ink-soft dark:text-night-soft">
          The other {remaining} stay paid. Pick their times any time.
        </Text>
      )}
    </View>
  );
}
