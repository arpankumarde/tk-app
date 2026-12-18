import AppModal from "@/components/AppModal";
import { useAuth } from "@/context/AuthContext";
import { LiveApiError, livePost } from "@/utils/liveApi";
import Feather from "@react-native-vector-icons/feather";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

const INDIAN_MOBILE = /^[6-9]\d{9}$/;

/** 10 digits from a number typed or pasted as +91 98765 43210, 091..., and so on. */
const toDigits = (raw: string) => {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
};

/** Optional separate WhatsApp number; when empty, WhatsApp uses the mobile number. */
export default function WhatsAppNumber() {
  const { user, token, refreshSession, invalidateSession } = useAuth();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  if (!user) return null;

  const current = user.whatsappNumber || null;
  const digits = toDigits(draft);
  const valid = INDIAN_MOBILE.test(digits);

  const save = async (whatsappNumber: string | null) => {
    if (!token || saving) return;
    setSaving(true);
    try {
      await livePost("account/whatsapp-number", { whatsappNumber }, token);
      await refreshSession();
      setOpen(false);
    } catch (error) {
      if (error instanceof LiveApiError && error.status === 401) {
        void invalidateSession();
        return;
      }
      Alert.alert(
        "Not saved",
        error instanceof LiveApiError
          ? error.message
          : "Could not save your WhatsApp number. Check your connection and try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <View className="flex-row items-center border-b border-line p-5 dark:border-night-line">
        <View className="mr-4 h-10 w-10 items-center justify-center rounded-xl bg-mint-tint dark:bg-mint-night">
          <Feather name="message-circle" size={18} color="#3A9590" />
        </View>
        <View className="flex-1">
          <Text className="mb-0.5 text-xs font-bold uppercase tracking-widest text-ink-soft dark:text-night-soft">
            WhatsApp
          </Text>
          <Text className="text-[15px] font-bold text-ink dark:text-night-soft">
            {current ?? (user.mobileNumber ? "Same as mobile" : "Not added")}
          </Text>
          <Text className="mt-1 text-xs leading-[18px] text-ink-soft dark:text-night-soft">
            Testkart sends WhatsApp messages here. If empty, we use your mobile number.
          </Text>
          <View className="mt-2 flex-row flex-wrap items-center" style={{ columnGap: 16, rowGap: 8 }}>
            <TouchableOpacity
              onPress={() => {
                setDraft(current ?? "");
                setOpen(true);
              }}
              disabled={saving}
              hitSlop={8}
              accessibilityRole="button"
            >
              <Text className="text-xs font-bold text-primary-deep dark:text-primary-light">
                {current ? "Change" : user.mobileNumber ? "Use a different number" : "Add"}
              </Text>
            </TouchableOpacity>
            {current ? (
              <TouchableOpacity
                onPress={() => save(null)}
                disabled={saving}
                hitSlop={8}
                accessibilityRole="button"
              >
                <Text className="text-xs font-bold text-ink-soft dark:text-night-soft">
                  {saving ? "Saving..." : user.mobileNumber ? "Use mobile number" : "Remove"}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </View>

      <AppModal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => !saving && setOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          className="flex-1 justify-end bg-black/50"
        >
          <View className="rounded-t-3xl bg-white p-6 pb-10 dark:bg-night">
            <View className="mb-6 flex-row items-center justify-between">
              <Text className="text-xl font-extrabold text-ink dark:text-white">
                WhatsApp number
              </Text>
              <TouchableOpacity
                onPress={() => setOpen(false)}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="Close"
                className="h-9 w-9 items-center justify-center rounded-full bg-sand dark:bg-night-raised"
              >
                <Feather name="x" size={18} color="#7C8396" />
              </TouchableOpacity>
            </View>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="10-digit mobile number"
              placeholderTextColor="#7C8396"
              keyboardType="phone-pad"
              maxLength={16}
              autoFocus
              editable={!saving}
              accessibilityLabel="WhatsApp number"
              className="rounded-xl border border-line bg-sand px-4 py-3.5 text-base font-bold text-ink dark:border-night-line dark:bg-night-raised dark:text-white"
            />
            <Text className="mb-6 mt-2 text-xs text-ink-soft dark:text-night-soft">
              {draft.length > 0 && !valid && digits.length >= 10
                ? "Enter a valid 10-digit Indian mobile number."
                : "An Indian number that is on WhatsApp."}
            </Text>
            <TouchableOpacity
              onPress={() => save(digits)}
              disabled={!valid || saving}
              accessibilityRole="button"
              className={`items-center rounded-2xl py-4 ${
                valid && !saving ? "bg-primary-deep" : "bg-line dark:bg-night-raised"
              }`}
            >
              {saving ? (
                <ActivityIndicator color="#3A9590" />
              ) : (
                <Text
                  className={`text-base font-extrabold ${
                    valid ? "text-white" : "text-ink-soft dark:text-night-soft"
                  }`}
                >
                  Save
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </AppModal>
    </>
  );
}
