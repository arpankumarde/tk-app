import { useAuth } from "@/context/AuthContext";
import Feather from "@react-native-vector-icons/feather";
import MaterialIcons from "@react-native-vector-icons/material-icons";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const RESEND_COOLDOWN = 30;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Step = "email" | "otp";

function extractError(payload: any, fallback: string): string {
  if (payload && typeof payload.error === "string") return payload.error;
  if (Array.isArray(payload?.error)) {
    return payload.error
      .map((e: { message?: string }) => e?.message ?? String(e))
      .join("\n");
  }
  if (payload && typeof payload.message === "string") return payload.message;
  return fallback;
}

// Live class bookings need a verified email as well as a verified mobile (the
// teacher gets both). Uses the same send-email-otp / verify-email-otp pair as
// the web profile; a verified address can no longer be changed in the app.
export default function EmailVerification() {
  const { user, token, refreshSession } = useAuth();
  const { colorScheme } = useColorScheme();

  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => setCooldown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [cooldown]);

  if (!user) return null;

  const verified = !!user.email && user.emailVerified === true;

  const openModal = () => {
    setEmail(user.email ?? "");
    setOtp("");
    setStep("email");
    setCooldown(0);
    setVisible(true);
  };

  const closeModal = () => {
    if (sending || verifying) return;
    setVisible(false);
  };

  const post = async (path: string, body: unknown) => {
    const res = await fetch(`${BASE_URL}/_api/${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ json: body }),
      credentials: "omit",
    });
    let data: any = null;
    try {
      data = await res.json();
    } catch {}
    return { ok: res.ok, payload: data?.json ?? data };
  };

  const handleSendOtp = async () => {
    const trimmed = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(trimmed)) {
      Alert.alert("Invalid email", "Enter a valid email address.");
      return;
    }
    setSending(true);
    try {
      const { ok, payload } = await post("auth/send-email-otp", {
        email: trimmed,
      });
      if (!ok || payload?.success === false) {
        Alert.alert("Error", extractError(payload, "Failed to send the code."));
        return;
      }
      setEmail(trimmed);
      setStep("otp");
      setCooldown(RESEND_COOLDOWN);
    } catch {
      Alert.alert("Error", "Something went wrong. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    const code = otp.trim();
    if (code.length !== 6) {
      Alert.alert("Invalid code", "Enter the 6-digit code sent to your email.");
      return;
    }
    setVerifying(true);
    try {
      const { ok, payload } = await post("auth/verify-email-otp", {
        email,
        otpCode: code,
      });
      if (!ok || payload?.success === false) {
        Alert.alert(
          "Verification failed",
          extractError(payload, "Invalid code. Please try again."),
        );
        return;
      }
      await refreshSession();
      setVisible(false);
      Alert.alert("Success", "Email address verified.");
    } catch {
      Alert.alert("Error", "Something went wrong. Please try again.");
    } finally {
      setVerifying(false);
    }
  };

  const placeholder = colorScheme === "dark" ? "#4A5063" : "#7C8396";

  return (
    <>
      <View className="flex-row items-center p-5 border-b border-line dark:border-night-line">
        <View className="w-10 h-10 rounded-xl bg-sky-tint dark:bg-night-raised items-center justify-center mr-4">
          <Feather name="mail" size={18} color="#2E598A" />
        </View>
        <View className="flex-1">
          <Text className="text-xs font-bold text-ink-soft dark:text-night-soft uppercase tracking-widest mb-0.5">
            Email
          </Text>
          {user.email ? (
            <View className="flex-row items-center flex-wrap">
              <Text
                className="text-ink dark:text-night-soft font-bold text-[15px] shrink"
                numberOfLines={1}
              >
                {user.email}
              </Text>
              {verified ? (
                <View className="flex-row items-center ml-2">
                  <MaterialIcons name="verified" size={16} color="#1E6B4F" />
                  <Text className="text-mint dark:text-mint-light font-bold text-xs ml-1">
                    Verified
                  </Text>
                </View>
              ) : (
                <View className="flex-row items-center ml-2 bg-butter-tint dark:bg-butter-night px-2 py-0.5 rounded-full">
                  <Feather name="alert-circle" size={12} color="#8F4E0E" />
                  <Text className="text-butter dark:text-butter-light font-bold text-xs ml-1">
                    Unverified
                  </Text>
                </View>
              )}
            </View>
          ) : null}
          {verified ? (
            <Text className="text-xs text-ink-soft dark:text-night-soft mt-1">
              Your email address cannot be changed.
            </Text>
          ) : (
            <TouchableOpacity
              onPress={openModal}
              className="bg-primary-deep self-start px-3 py-1.5 rounded-lg mt-2"
            >
              <Text className="text-white font-bold text-xs">
                {user.email ? "Verify Now" : "Add Email"}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={closeModal}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          className="flex-1 justify-end bg-black/50"
        >
          <View className="bg-white dark:bg-night rounded-t-3xl p-6 pb-10">
            <View className="flex-row items-center justify-between mb-6">
              <Text className="text-xl font-extrabold text-ink dark:text-white">
                {step === "email" ? "Email address" : "Verify email"}
              </Text>
              <TouchableOpacity
                onPress={closeModal}
                disabled={sending || verifying}
                className="w-9 h-9 rounded-full bg-sand dark:bg-night-raised items-center justify-center"
              >
                <Feather
                  name="x"
                  size={18}
                  color={colorScheme === "dark" ? "#A9B0C2" : "#4A5063"}
                />
              </TouchableOpacity>
            </View>

            {step === "email" ? (
              <>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={placeholder}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoFocus
                  editable={!sending}
                  className="bg-sand dark:bg-night-raised rounded-xl px-4 py-3.5 text-ink dark:text-white font-bold text-base border border-line dark:border-night-line"
                />
                <Text className="text-xs text-ink-soft dark:text-night-soft mt-2 mb-6">
                  We&apos;ll email a 6-digit code to confirm this address.
                </Text>
                <TouchableOpacity
                  onPress={handleSendOtp}
                  disabled={sending}
                  className={`rounded-2xl py-4 items-center ${
                    sending ? "bg-line dark:bg-night-raised" : "bg-primary-deep"
                  }`}
                >
                  {sending ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text className="text-white font-extrabold text-base">
                      Send code
                    </Text>
                  )}
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text className="text-sm font-bold text-ink-soft dark:text-night-soft mb-2">
                  Enter the 6-digit code sent to{" "}
                  <Text className="text-ink dark:text-white">{email}</Text>
                </Text>
                <TextInput
                  value={otp}
                  onChangeText={(t) => setOtp(t.replace(/[^0-9]/g, ""))}
                  placeholder="------"
                  placeholderTextColor={placeholder}
                  keyboardType="number-pad"
                  maxLength={6}
                  autoFocus
                  editable={!verifying}
                  className="w-full bg-sand dark:bg-night-raised rounded-xl px-4 py-3.5 text-ink dark:text-white font-extrabold text-2xl tracking-[8px] text-center border border-line dark:border-night-line"
                />
                <View className="flex-row items-center justify-between mt-3 mb-6">
                  <TouchableOpacity
                    onPress={() => {
                      setStep("email");
                      setOtp("");
                    }}
                    disabled={verifying}
                  >
                    <Text className="text-ink-soft dark:text-night-soft font-bold text-xs">
                      Change email
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={handleSendOtp}
                    disabled={cooldown > 0 || sending || verifying}
                  >
                    <Text
                      className={`font-bold text-xs ${
                        cooldown > 0
                          ? "text-ink-soft dark:text-night-soft"
                          : "text-primary-deep dark:text-primary-light"
                      }`}
                    >
                      {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
                    </Text>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity
                  onPress={handleVerifyOtp}
                  disabled={verifying}
                  className={`rounded-2xl py-4 items-center ${
                    verifying ? "bg-line dark:bg-night-raised" : "bg-primary-deep"
                  }`}
                >
                  {verifying ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text className="text-white font-extrabold text-base">
                      Verify
                    </Text>
                  )}
                </TouchableOpacity>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
