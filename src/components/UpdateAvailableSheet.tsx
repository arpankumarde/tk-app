import { openStore } from "@/utils/openStore";
import Feather from "@react-native-vector-icons/feather";
import * as SecureStore from "expo-secure-store";
import { useEffect, useState } from "react";
import { Modal, Pressable, Text, TouchableOpacity, View } from "react-native";

const SNOOZE_KEY = "update_prompt_snooze";
const SNOOZE_MS = 3 * 24 * 3600 * 1000;

type Snooze = { version: string; until: number };

async function readSnooze(): Promise<Snooze | null> {
  try {
    const raw = await SecureStore.getItemAsync(SNOOZE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed.version === "string" && typeof parsed.until === "number"
      ? parsed
      : null;
  } catch {
    return null;
  }
}

// Optional update prompt: shown when the app is below the server's
// latestversion but still above minversion. "Later" hides it for this
// version for a few days; a newer latestversion shows it again at once.
export default function UpdateAvailableSheet({
  latestVersion,
  currentVersion,
}: {
  latestVersion: string;
  currentVersion: string;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let cancelled = false;
    readSnooze().then((snooze) => {
      if (cancelled) return;
      const snoozed = snooze?.version === latestVersion && snooze.until > Date.now();
      setVisible(!snoozed);
    });
    return () => {
      cancelled = true;
    };
  }, [latestVersion]);

  const later = () => {
    setVisible(false);
    const snooze: Snooze = { version: latestVersion, until: Date.now() + SNOOZE_MS };
    SecureStore.setItemAsync(SNOOZE_KEY, JSON.stringify(snooze)).catch(() => {});
  };

  const update = () => {
    setVisible(false);
    openStore();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={later}>
      <View className="flex-1 justify-end">
        <Pressable className="absolute inset-0 bg-black/50" onPress={later} />
        <View className="rounded-t-3xl bg-white px-6 pb-10 pt-3 dark:bg-night">
          <View className="mb-5 h-1.5 w-12 self-center rounded-full bg-line dark:bg-night-line" />

          <View className="flex-row items-center gap-4">
            <View className="h-14 w-14 items-center justify-center rounded-xl bg-primary-deep">
              <Feather name="download" size={26} color="#fff" />
            </View>
            <View className="flex-1">
              <Text className="text-xl font-extrabold text-ink dark:text-white">
                Update available
              </Text>
              <Text className="mt-0.5 text-xs font-medium text-ink-soft dark:text-night-soft">
                v{latestVersion} is out - you have v{currentVersion}
              </Text>
            </View>
          </View>

          <Text className="mt-4 text-[15px] leading-[22px] text-ink-soft dark:text-night-soft">
            A newer version of Testkart is ready with fixes and improvements. Update now for
            the best experience.
          </Text>

          <TouchableOpacity
            onPress={update}
            activeOpacity={0.85}
            className="mt-6 h-12 items-center justify-center rounded-lg bg-primary-deep"
          >
            <Text className="text-base font-bold text-white">Update now</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={later}
            className="mt-3 h-12 items-center justify-center rounded-lg border border-line dark:border-night-line"
          >
            <Text className="text-base font-bold text-ink dark:text-white">Later</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
