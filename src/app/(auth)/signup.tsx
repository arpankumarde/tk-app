import AppleSignIn from "@/components/AppleSignIn";
import LoginIllustration from "@/components/LoginIllustration";
import TeacherAccountModal from "@/components/TeacherAccountNotice";
import { APP_CLIENT_HEADERS } from "@/constants/appClient";
import { trackingHeaders } from "@/utils/clientHeaders";
import { themeColors } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { safeReturnPath } from "@/utils/returnPath";
import { useGoogleAuth } from "@/hooks/useGoogleAuth";
import {
  SignInError,
  TeacherAccountError,
  type TeacherAccount,
} from "@/utils/studentAccount";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Link, router, useLocalSearchParams } from "expo-router";
import { useColorScheme } from "nativewind";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

const Signup = () => {
  const { colorScheme } = useColorScheme();
  const c = themeColors(colorScheme);
  const isDark = colorScheme === "dark";
  const { signInWithGoogle } = useGoogleAuth();
  const { user, setAuth } = useAuth();
  const { returnTo: returnToParam } = useLocalSearchParams<{
    returnTo?: string;
  }>();
  const returnTo = safeReturnPath(returnToParam) ?? undefined;
  const [loading, setLoading] = useState(false);
  const [teacherAccount, setTeacherAccount] = useState<TeacherAccount | null>(
    null,
  );
  const [displayName, setDisplayName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const mobileFilled = mobileNumber.trim().length === 10;

  useEffect(() => {
    if (user) {
      router.replace((returnTo ?? "/user") as any);
    }
  }, [user, returnTo]);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      if (err instanceof TeacherAccountError) {
        setTeacherAccount(err.account);
      } else {
        Alert.alert(
          "Sign-up failed",
          err instanceof SignInError ? err.message : "Please try again.",
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async () => {
    if (!mobileFilled) {
      Alert.alert(
        "Invalid number",
        "Please enter a valid 10-digit mobile number.",
      );
      return;
    }
    if (displayName.trim().length === 0) {
      Alert.alert("Name required", "Please enter your full name.");
      return;
    }
    setOtpLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/_api/auth/mobile-signup/send-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...APP_CLIENT_HEADERS },
        body: JSON.stringify({
          json: { mobileNumber: mobileNumber.trim(), role: "student" },
        }),
      });
      const data = await res.json();
      const result = data.json || data;
      if (result.error) {
        const msg = Array.isArray(result.error)
          ? result.error.map((e: any) => e.message ?? e).join("\n")
          : String(result.error);
        Alert.alert("Error", msg);
      } else if (!res.ok) {
        Alert.alert("Error", "Failed to send OTP. Please try again.");
      } else {
        setOtpSent(true);
      }
    } catch (err) {
      console.error("[SignupScreen] sendOtp error:", err);
      Alert.alert("Error", "Failed to send OTP. Please try again.");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otp.trim().length === 0) {
      Alert.alert("Enter OTP", "Please enter the OTP sent to your mobile.");
      return;
    }
    setOtpLoading(true);
    try {
      const res = await fetch(
        `${BASE_URL}/_api/auth/mobile-signup/verify-and-register`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", ...trackingHeaders() },
          body: JSON.stringify({
            json: {
              mobileNumber: mobileNumber.trim(),
              otpCode: otp.trim(),
              displayName: displayName.trim(),
              role: "student",
            },
          }),
          credentials: "omit",
        },
      );
      const data = await res.json();
      const result = data.json || data;
      if (result.error) {
        const msg = Array.isArray(result.error)
          ? result.error.map((e: any) => e.message ?? e).join("\n")
          : String(result.error);
        Alert.alert("Registration failed", msg);
      } else if (result.user) {
        const token =
          result.token ||
          res.headers.get("x-auth-token") ||
          res.headers.get("authorization");
        if (token) {
          await setAuth(result.user, token);
        } else {
          Alert.alert(
            "Error",
            "Signed up but no auth token received. Try logging in.",
          );
        }
      } else {
        Alert.alert("Error", "Unexpected response from server.");
      }
    } catch (err) {
      console.error("[SignupScreen] verifyOtp error:", err);
      Alert.alert("Error", "Failed to verify OTP. Please try again.");
    } finally {
      setOtpLoading(false);
    }
  };

  const inputClass =
    "border border-line dark:border-night-line rounded-2xl h-14 px-5 text-ink dark:text-white text-base bg-white dark:bg-night-raised";

  return (
    <SafeAreaView
      edges={["left", "right", "bottom"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <StatusBar
        barStyle={isDark ? "light-content" : "dark-content"}
        backgroundColor={isDark ? "#27322B" : "#DDF2E9"}
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          ref={scrollRef}
          // The name and code fields appear below the open keyboard.
          onContentSizeChange={() => {
            if (mobileFilled) scrollRef.current?.scrollToEnd();
          }}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: 48 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <SafeAreaView
            edges={["top"]}
            className="bg-sage-tint dark:bg-[#27322B] rounded-b-[32px] overflow-hidden"
          >
            <View className="flex-row justify-end px-5 pt-2">
              <TouchableOpacity
                onPress={() => router.replace("/(main)" as any)}
                accessibilityRole="button"
                className="px-4 h-9 rounded-full bg-white dark:bg-night-raised items-center justify-center"
              >
                <Text className="text-sm font-bold text-ink dark:text-white">
                  Skip
                </Text>
              </TouchableOpacity>
            </View>
            <View className="px-4 pt-1">
              <LoginIllustration height={170} />
            </View>
          </SafeAreaView>

          <View className="px-6 pt-7">
            <Text className="text-[28px] leading-9 font-extrabold text-ink dark:text-white">
              Create your account
            </Text>
            <Text className="mt-2 text-[15px] leading-6 text-ink-soft dark:text-night-soft">
              Save your progress, keep your purchases in one place and attempt
              tests on the web or the app.
            </Text>
            <Text className="mt-2 text-sm leading-5 text-ink-soft dark:text-night-soft">
              This creates a student account. Teachers can add one with their
              own number, and teach on testkart.in.
            </Text>

            <View className="mt-4">
              <AppleSignIn
                mode="signup"
                disabled={loading || otpLoading}
                onHaveAccount={() =>
                  router.replace({
                    pathname: "/login",
                    params: returnTo ? { returnTo } : {},
                  })
                }
              />
            </View>

            <TouchableOpacity
              className="mt-3 flex-row items-center justify-center border border-line dark:border-night-line rounded-2xl h-14 bg-white dark:bg-night-raised"
              onPress={handleGoogleSignIn}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color={c.ink} />
              ) : (
                <>
                  <Ionicons name="logo-google" size={20} color={c.ink} />
                  <Text className="text-ink dark:text-white font-bold ml-3 text-base">
                    Continue with Google
                  </Text>
                </>
              )}
            </TouchableOpacity>

            <View className="flex-row items-center my-6">
              <View className="flex-1 h-px bg-line dark:bg-night-line" />
              <Text className="px-4 text-ink-soft dark:text-night-soft text-sm">
                or sign up with your mobile number
              </Text>
              <View className="flex-1 h-px bg-line dark:bg-night-line" />
            </View>

            <View className="mb-5">
              <Text className="text-ink dark:text-white font-semibold mb-2 text-sm">
                Mobile number
              </Text>
              <TextInput
                placeholder="10-digit mobile number"
                placeholderTextColor={c.inkSoft}
                keyboardType="phone-pad"
                maxLength={10}
                value={mobileNumber}
                onChangeText={setMobileNumber}
                editable={!otpSent}
                className={inputClass}
              />
            </View>

            {mobileFilled && (
              <View className="mb-5">
                <Text className="text-ink dark:text-white font-semibold mb-2 text-sm">
                  Full name
                </Text>
                <TextInput
                  placeholder="Your name as it should appear"
                  placeholderTextColor={c.inkSoft}
                  value={displayName}
                  onChangeText={setDisplayName}
                  editable={!otpSent}
                  className={inputClass}
                />
              </View>
            )}

            {otpSent && (
              <View className="mb-5">
                <Text className="text-ink dark:text-white font-semibold mb-2 text-sm">
                  One-time code
                </Text>
                <TextInput
                  placeholder="4-digit code"
                  placeholderTextColor={c.inkSoft}
                  keyboardType="number-pad"
                  maxLength={4}
                  value={otp}
                  onChangeText={setOtp}
                  className={inputClass}
                />
                <TouchableOpacity
                  onPress={handleSendOtp}
                  disabled={otpLoading}
                  className="mt-2 self-end"
                >
                  <Text className="text-primary-deep dark:text-primary-light font-bold text-sm">
                    Resend code
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity
              className="bg-primary-deep rounded-2xl h-14 items-center justify-center"
              onPress={otpSent ? handleVerifyOtp : handleSendOtp}
              disabled={otpLoading}
            >
              {otpLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text className="text-white text-base font-bold">
                  {otpSent ? "Verify and create account" : "Send code"}
                </Text>
              )}
            </TouchableOpacity>

            <View className="flex-row justify-center items-center mt-8">
              <Text className="text-ink-soft dark:text-night-soft text-[15px]">
                Already have an account?{" "}
              </Text>
              <Link
                href={
                  (returnTo
                    ? { pathname: "/login", params: { returnTo } }
                    : "/login") as any
                }
                asChild
              >
                <TouchableOpacity>
                  <Text className="text-primary-deep dark:text-primary-light font-bold text-[15px]">
                    Log in
                  </Text>
                </TouchableOpacity>
              </Link>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <TeacherAccountModal
        account={teacherAccount}
        onClose={() => setTeacherAccount(null)}
      />
    </SafeAreaView>
  );
};

export default Signup;
