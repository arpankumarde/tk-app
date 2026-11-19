import type { LiveBooking, LiveSlot } from "@/types/live";
import { formatDayTime, formatTime, liveGet, livePost } from "@/utils/liveApi";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const SLOT_DAYS = 21;

const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

// Moves a booked 1:1 class to another of the teacher's open times, up to 6
// hours before it starts (POST mentorship/bookings/reschedule). The class
// keeps its payment; the old booking is replaced by a new one.
export default function RescheduleSheet({
  booking,
  token,
  onClose,
  onMoved,
}: {
  booking: LiveBooking | null;
  token: string | null;
  onClose: () => void;
  onMoved: () => void;
}) {
  const [slotData, setSlotData] = useState<{ id: string; slots: LiveSlot[] } | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!booking) return;
    let cancelled = false;
    const from = new Date();
    const to = new Date(from.getTime() + SLOT_DAYS * 24 * 3600 * 1000);
    liveGet<{ slots: LiveSlot[] }>(
      `mentorship/slots?teacherId=${booking.teacherId}&durationMinutes=${booking.durationMinutes}&from=${from.toISOString()}&to=${to.toISOString()}`,
    )
      .then((d) => !cancelled && setSlotData({ id: booking.id, slots: d.slots ?? [] }))
      .catch(() => !cancelled && setSlotData({ id: booking.id, slots: [] }));
    return () => {
      cancelled = true;
    };
  }, [booking]);

  const loading = !booking || slotData?.id !== booking.id;
  const slots = useMemo(
    () =>
      loading
        ? []
        : slotData!.slots.filter((s) => s.startTime !== booking!.scheduledAt),
    [loading, slotData, booking],
  );
  const days = useMemo(() => {
    const seen = new Map<string, string>();
    for (const s of slots) if (!seen.has(dayKey(s.startTime))) seen.set(dayKey(s.startTime), s.startTime);
    return [...seen.entries()].map(([key, iso]) => ({ key, iso }));
  }, [slots]);
  const shownDay = day && days.some((d) => d.key === day) ? day : (days[0]?.key ?? null);
  const daySlots = slots.filter((s) => dayKey(s.startTime) === shownDay);

  const close = () => {
    if (saving) return;
    setPicked(null);
    setDay(null);
    onClose();
  };

  const save = async () => {
    if (!booking || !token || !picked) return;
    setSaving(true);
    try {
      await livePost(
        "mentorship/bookings/reschedule",
        { bookingId: booking.id, newStartTime: picked },
        token,
      );
      Alert.alert("Class moved", `Your class is now on ${formatDayTime(picked)}.`);
      setPicked(null);
      setDay(null);
      onMoved();
    } catch (e: any) {
      Alert.alert("Could not move the class", e?.message || "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={!!booking} transparent animationType="fade" onRequestClose={close}>
      <View className="flex-1 justify-end bg-black/50">
        <View className="bg-white dark:bg-night rounded-t-3xl p-6 pb-10 max-h-[85%]">
          <Text className="text-xl font-extrabold text-ink dark:text-white">Move this class</Text>
          {booking && (
            <Text className="mt-1 text-sm text-ink-soft dark:text-night-soft">
              {booking.teacherName}, now on {formatDayTime(booking.scheduledAt)}. Pick a new time.
            </Text>
          )}

          {loading ? (
            <View className="py-10 items-center">
              <ActivityIndicator color="#3A9590" />
            </View>
          ) : days.length === 0 ? (
            <Text className="mt-4 text-sm text-ink-soft dark:text-night-soft">
              No other open times in the next 3 weeks.
            </Text>
          ) : (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
                className="mt-4 grow-0"
              >
                {days.map((d) => {
                  const on = d.key === shownDay;
                  const date = new Date(d.iso);
                  return (
                    <TouchableOpacity
                      key={d.key}
                      onPress={() => {
                        setDay(d.key);
                        setPicked(null);
                      }}
                      className={`w-16 py-2 rounded-xl items-center border ${
                        on ? "bg-primary-deep border-primary-deep" : "bg-white dark:bg-night-raised border-line dark:border-night-line"
                      }`}
                    >
                      <Text className={`text-xs font-bold ${on ? "text-white" : "text-ink-soft dark:text-night-soft"}`}>
                        {date.toLocaleDateString("en-IN", { weekday: "short" })}
                      </Text>
                      <Text className={`text-lg font-extrabold ${on ? "text-white" : "text-ink dark:text-white"}`}>
                        {date.getDate()}
                      </Text>
                      <Text className={`text-xs font-bold ${on ? "text-white" : "text-ink-soft dark:text-night-soft"}`}>
                        {date.toLocaleDateString("en-IN", { month: "short" })}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <ScrollView className="mt-3 grow-0" style={{ maxHeight: 220 }}>
                <View className="flex-row flex-wrap gap-2">
                  {daySlots.map((s) => {
                    const on = s.startTime === picked;
                    return (
                      <TouchableOpacity
                        key={s.startTime}
                        onPress={() => setPicked(s.startTime)}
                        className={`px-4 h-11 rounded-lg items-center justify-center border ${
                          on ? "bg-primary-deep border-primary-deep" : "bg-white dark:bg-night-raised border-line dark:border-night-line"
                        }`}
                      >
                        <Text className={`font-bold ${on ? "text-white" : "text-ink dark:text-white"}`}>
                          {formatTime(s.startTime)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
            </>
          )}

          <View className="flex-row gap-3 mt-5">
            <TouchableOpacity
              onPress={close}
              disabled={saving}
              className="flex-1 h-12 rounded-lg items-center justify-center border border-line dark:border-night-line"
            >
              <Text className="font-bold text-ink dark:text-night-soft">Keep time</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={save}
              disabled={!picked || saving}
              className={`flex-1 h-12 rounded-lg items-center justify-center ${
                !picked || saving ? "bg-line dark:bg-night-raised" : "bg-primary-deep"
              }`}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text className={`font-extrabold ${picked ? "text-white" : "text-ink-soft dark:text-night-soft"}`}>
                  Move class
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}
