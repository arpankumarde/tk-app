import { useAuth } from "@/context/AuthContext";
import { SignInError, type TeacherAccount } from "@/utils/studentAccount";
import { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import AppModal from "./AppModal";

const WEB_URL = process.env.EXPO_PUBLIC_BASE_URL ?? "https://testkart.in";

type Props = { account: TeacherAccount; onClose: () => void };

/** For a teacher who signs in to this app: it is for students, and they can add a student account. */
export function TeacherAccountNotice({ account, onClose }: Props) {
  const { setAuth } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const session = await account.createStudent();
      await setAuth(session.user, session.token);
      onClose();
    } catch (e) {
      setError(
        e instanceof SignInError
          ? e.message
          : "Could not create the account. Check your connection and try again.",
      );
      setBusy(false);
    }
  };

  return (
    <View>
      <Text className="text-xl font-extrabold text-ink dark:text-white">
        You have a teacher account
      </Text>
      <Text className="mt-2 text-sm leading-5 text-ink-soft dark:text-night-soft">
        {account.name
          ? `This login belongs to ${account.name}, a teacher account. `
          : ""}
        The Testkart app is for students. Do you want to create a student
        account with the same login?
      </Text>
      <Text className="mt-3 text-sm leading-5 text-ink-soft dark:text-night-soft">
        Your teacher account stays as it is. Keep using it on testkart.in to
        teach.
      </Text>

      {error && (
        <Text
          accessibilityLiveRegion="polite"
          className="mt-3 text-sm font-bold text-red-600 dark:text-red-400"
        >
          {error}
        </Text>
      )}

      <TouchableOpacity
        onPress={create}
        disabled={busy}
        accessibilityRole="button"
        className="mt-5 h-14 items-center justify-center rounded-2xl bg-primary-deep"
      >
        {busy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text className="text-base font-extrabold text-white">
            Create student account
          </Text>
        )}
      </TouchableOpacity>
      <TouchableOpacity
        onPress={onClose}
        disabled={busy}
        accessibilityRole="button"
        className="mt-3 h-12 items-center justify-center rounded-2xl border border-line dark:border-night-line"
      >
        <Text className="text-base font-bold text-ink dark:text-white">
          Not now
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => Linking.openURL(WEB_URL).catch(() => {})}
        disabled={busy}
        accessibilityRole="link"
        className="mt-3 items-center py-1"
      >
        <Text className="text-sm font-bold text-primary-deep dark:text-primary-light">
          Open testkart.in to teach
        </Text>
      </TouchableOpacity>
    </View>
  );
}

export default function TeacherAccountModal({
  account,
  onClose,
}: {
  account: TeacherAccount | null;
  onClose: () => void;
}) {
  return (
    <AppModal
      visible={account !== null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          backgroundColor: "rgba(0,0,0,0.5)",
          paddingHorizontal: 20,
        }}
      >
        <View
          className="rounded-3xl bg-white dark:bg-night-raised"
          style={{ maxHeight: "88%" }}
        >
          <ScrollView contentContainerStyle={{ padding: 24 }}>
            {account && (
              <TeacherAccountNotice account={account} onClose={onClose} />
            )}
          </ScrollView>
        </View>
      </View>
    </AppModal>
  );
}
