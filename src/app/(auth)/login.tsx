import AppleSignIn from "@/components/AppleSignIn";
import LoginIllustration from "@/components/LoginIllustration";
import TeacherAccountModal from "@/components/TeacherAccountNotice";
import { themeColors } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { safeReturnPath } from "@/utils/returnPath";
import { useGoogleAuth } from "@/hooks/useGoogleAuth";
import {
  otpContactProblem,
  sendLoginOtp,
  verifyLoginOtp,
  type OtpMethod,
} from "@/utils/otpLogin";
import {
  SignInError,
  TeacherAccountError,
  type TeacherAccount,
} from "@/utils/studentAccount";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Link, router, useLocalSearchParams } from "expo-router";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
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

const Login = () => {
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
  const [authMethod, setAuthMethod] = useState<OtpMethod>("mobile");
  const [mobileNumber, setMobileNumber] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);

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
          "Sign-in failed",
          err instanceof SignInError ? err.message : "Please try again.",
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const switchAuthMethod = (method: OtpMethod) => {
    setAuthMethod(method);
    setOtpSent(false);
    setOtp("");
  };

  const contact = authMethod === "mobile" ? mobileNumber : email;

  const handleSendOtp = async () => {
    const problem = otpContactProblem(authMethod, contact);
    if (problem) {
      Alert.alert(
        authMethod === "mobile" ? "Invalid number" : "Invalid email",
        problem,
      );
      return;
    }
    setOtpLoading(true);
    try {
      await sendLoginOtp(authMethod, contact);
      setOtpSent(true);
    } catch (err) {
      if (!(err instanceof SignInError)) {
        console.error("[LoginScreen] sendOtp error:", err);
      }
      Alert.alert(
        "Error",
        err instanceof SignInError
          ? err.message
          : "Failed to send OTP. Please try again.",
      );
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otp.trim().length === 0) {
      Alert.alert(
        "Enter OTP",
        `Please enter the OTP sent to your ${authMethod === "mobile" ? "mobile" : "email"}.`,
      );
      return;
    }
    setOtpLoading(true);
    try {
      const session = await verifyLoginOtp(authMethod, contact, otp);
      await setAuth(session.user, session.token);
    } catch (err) {
      if (err instanceof TeacherAccountError) {
        setTeacherAccount(err.account);
        setOtpSent(false);
        setOtp("");
      } else if (err instanceof SignInError) {
        Alert.alert("Verification failed", err.message);
      } else {
        console.error("[LoginScreen] verifyOtp error:", err);
        Alert.alert("Error", "Failed to verify OTP. Please try again.");
      }
    } finally {
      setOtpLoading(false);
    }
  };

  const inputClass =
    "border border-line dark:border-night-line rounded-2xl h-14 px-5 text-ink dark:text-white text-base bg-white dark:bg-night-raised";

  const tabClass = (active: boolean) =>
    `flex-1 h-11 items-center justify-center rounded-xl ${
      active ? "bg-white dark:bg-night-line" : ""
    }`;

  const tabTextClass = (active: boolean) =>
    active
      ? "font-bold text-ink dark:text-white"
      : "font-semibold text-ink-soft dark:text-night-soft";

  return (
    <SafeAreaView
      edges={["left", "right", "bottom"]}
      className="flex-1 bg-paper dark:bg-night"
    >
      <StatusBar
        barStyle={isDark ? "light-content" : "dark-content"}
        backgroundColor={isDark ? "#202D33" : "#DDEFF6"}
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, paddingBottom: 48 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <SafeAreaView
            edges={["top"]}
            className="bg-sky-tint dark:bg-[#202D33] rounded-b-[32px] overflow-hidden"
          >
            <View className="px-4 pt-2">
              <LoginIllustration height={130} />
              <TouchableOpacity
                onPress={() => router.replace("/(main)" as any)}
                accessibilityRole="button"
                className="absolute top-2 right-5 px-4 h-9 rounded-full bg-white dark:bg-night-raised items-center justify-center"
              >
                <Text className="text-sm font-bold text-ink dark:text-white">
                  Skip
                </Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>

          <View className="px-6 pt-7">
            <Text className="text-[28px] leading-9 font-extrabold text-ink dark:text-white">
              Study smarter for your exam
            </Text>
            <Text className="mt-2 text-[15px] leading-6 text-ink-soft dark:text-night-soft">
              Mock tests, notes and courses from teachers you trust. Log in to
              pick up where you left off.
            </Text>

            <View className="mt-4">
              <AppleSignIn mode="login" disabled={loading || otpLoading} />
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
                or use a one-time code
              </Text>
              <View className="flex-1 h-px bg-line dark:bg-night-line" />
            </View>

            <View className="flex-row bg-sand dark:bg-night-raised rounded-2xl p-1 mb-5">
              <TouchableOpacity
                className={tabClass(authMethod === "mobile")}
                onPress={() => switchAuthMethod("mobile")}
                disabled={otpLoading}
                accessibilityRole="tab"
                accessibilityState={{ selected: authMethod === "mobile" }}
              >
                <Text className={tabTextClass(authMethod === "mobile")}>
                  Mobile
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                className={tabClass(authMethod === "email")}
                onPress={() => switchAuthMethod("email")}
                disabled={otpLoading}
                accessibilityRole="tab"
                accessibilityState={{ selected: authMethod === "email" }}
              >
                <Text className={tabTextClass(authMethod === "email")}>
                  Email
                </Text>
              </TouchableOpacity>
            </View>

            {authMethod === "mobile" ? (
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
            ) : (
              <View className="mb-5">
                <Text className="text-ink dark:text-white font-semibold mb-2 text-sm">
                  Email address
                </Text>
                <TextInput
                  placeholder="name@example.com"
                  placeholderTextColor={c.inkSoft}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={email}
                  onChangeText={setEmail}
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
                  placeholder={
                    authMethod === "mobile" ? "4-digit code" : "6-digit code"
                  }
                  placeholderTextColor={c.inkSoft}
                  keyboardType="number-pad"
                  maxLength={authMethod === "mobile" ? 4 : 6}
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
                  {otpSent ? "Verify and log in" : "Send code"}
                </Text>
              )}
            </TouchableOpacity>

            <View className="flex-row justify-center items-center mt-8">
              <Text className="text-ink-soft dark:text-night-soft text-[15px]">
                New to Testkart?{" "}
              </Text>
              <Link
                href={
                  (returnTo
                    ? { pathname: "/signup", params: { returnTo } }
                    : "/signup") as any
                }
                asChild
              >
                <TouchableOpacity>
                  <Text className="text-primary-deep dark:text-primary-light font-bold text-[15px]">
                    Create an account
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

export default Login;
