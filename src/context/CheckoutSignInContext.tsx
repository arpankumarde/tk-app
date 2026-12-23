import AppModal from "@/components/AppModal";
import { TeacherAccountNotice } from "@/components/TeacherAccountNotice";
import { useAuth } from "@/context/AuthContext";
import { useCartContext } from "@/context/CartContext";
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
import Feather from "@react-native-vector-icons/feather";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

type Checkout = {
  /** Where the login screen comes back to when the student signs in there instead. */
  returnTo: string;
  /** Runs once signed in. Read the cart or bundle from a ref: it renders again with the new session first. */
  pay: () => Promise<void>;
};

const CheckoutSignInContext = createContext<
  ((checkout: Checkout) => void) | null
>(null);

/**
 * The web's sign-in step at Pay. A signed-out student who presses pay verifies a
 * mobile number or email in a sheet and the checkout carries on by itself.
 * Closing the sheet leaves the cart as it was.
 */
export const CheckoutSignInProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const { token, user } = useAuth();
  const { setCheckoutActive } = useCartContext();
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const startedRef = useRef(false);

  const signInToPay = useCallback(
    (next: Checkout) => {
      startedRef.current = false;
      setCheckoutActive(true);
      setCheckout(next);
    },
    [setCheckoutActive],
  );

  const close = () => {
    setCheckout(null);
    setCheckoutActive(false);
  };

  const goToLogin = () => {
    const returnTo = checkout?.returnTo;
    close();
    router.replace({ pathname: "/login", params: { returnTo } } as any);
  };

  useEffect(() => {
    if (!checkout || !token || !user || startedRef.current) return;
    startedRef.current = true;
    const run = async () => {
      try {
        await checkout.pay();
      } finally {
        setCheckout(null);
        setCheckoutActive(false);
      }
    };
    void run();
  }, [checkout, token, user, setCheckoutActive]);

  return (
    <CheckoutSignInContext.Provider value={signInToPay}>
      {children}
      {checkout && !token && (
        <SignInSheet onClose={close} onAnotherWay={goToLogin} />
      )}
    </CheckoutSignInContext.Provider>
  );
};

/** For a pay button pressed while signed out. */
export const useSignInToPay = () => {
  const signInToPay = useContext(CheckoutSignInContext);
  if (!signInToPay) {
    throw new Error(
      "useSignInToPay must be used within a CheckoutSignInProvider",
    );
  }
  return signInToPay;
};

const METHODS: { key: OtpMethod; label: string }[] = [
  { key: "mobile", label: "Mobile" },
  { key: "email", label: "Email" },
];

function SignInSheet({
  onClose,
  onAnotherWay,
}: {
  onClose: () => void;
  onAnotherWay: () => void;
}) {
  const { setAuth } = useAuth();
  const { colorScheme } = useColorScheme();
  const soft = colorScheme === "dark" ? "#A9B0C2" : "#4A5063";
  const [method, setMethod] = useState<OtpMethod>("mobile");
  const [contact, setContact] = useState("");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [teacherAccount, setTeacherAccount] = useState<TeacherAccount | null>(
    null,
  );
  const [message, setMessage] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);
  const isMobile = method === "mobile";
  const codeLength = isMobile ? 4 : 6;

  const fail = (text: string) => setMessage({ text, isError: true });

  const startOver = (next: OtpMethod) => {
    if (next !== method) setContact("");
    setMethod(next);
    setSent(false);
    setOtp("");
    setMessage(null);
  };

  const send = async () => {
    const problem = otpContactProblem(method, contact);
    if (problem) return fail(problem);
    setBusy(true);
    setMessage(null);
    try {
      await sendLoginOtp(method, contact);
      setSent(true);
      setOtp("");
      setMessage({ text: `Code sent to ${contact.trim()}.`, isError: false });
    } catch (e) {
      fail(
        e instanceof SignInError
          ? e.message
          : "Could not send the code. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (otp.trim().length !== codeLength) {
      return fail(`Enter the ${codeLength}-digit code.`);
    }
    setBusy(true);
    setMessage(null);
    try {
      const session = await verifyLoginOtp(method, contact, otp);
      await setAuth(session.user, session.token);
    } catch (e) {
      if (e instanceof TeacherAccountError) {
        setTeacherAccount(e.account);
        startOver(method);
        setBusy(false);
        return;
      }
      fail(
        e instanceof SignInError
          ? e.message
          : "Could not check the code. Check your connection and try again.",
      );
      setBusy(false);
    }
  };

  const close = () => {
    if (!busy) onClose();
  };

  const inputClass =
    "h-14 rounded-2xl border border-line dark:border-night-line bg-white dark:bg-night px-4 text-base font-bold text-ink dark:text-white";

  return (
    <AppModal visible transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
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
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ padding: 24 }}
          >
            {teacherAccount ? (
              <TeacherAccountNotice
                account={teacherAccount}
                onClose={() => setTeacherAccount(null)}
              />
            ) : (
              <>
                <View className="mb-1 flex-row items-start justify-between">
                  <Text className="mr-3 flex-1 text-xl font-extrabold text-ink dark:text-white">
                    Verify to continue to payment
                  </Text>
                  <TouchableOpacity
                    onPress={close}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Close"
                  >
                    <Feather name="x" size={22} color={soft} />
                  </TouchableOpacity>
                </View>
                <Text className="mb-5 text-sm leading-5 text-ink-soft dark:text-night-soft">
                  Your purchase is saved to this account.
                </Text>

                <View className="mb-4 flex-row rounded-2xl bg-sand p-1 dark:bg-night">
                  {METHODS.map(({ key, label }) => (
                    <TouchableOpacity
                      key={key}
                      onPress={() => startOver(key)}
                      disabled={busy}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: key === method }}
                      className={`h-10 flex-1 items-center justify-center rounded-xl ${
                        key === method ? "bg-white dark:bg-night-line" : ""
                      }`}
                    >
                      <Text
                        className={
                          key === method
                            ? "font-bold text-ink dark:text-white"
                            : "font-semibold text-ink-soft dark:text-night-soft"
                        }
                      >
                        {label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View className="mb-2 flex-row items-center justify-between">
                  <Text className="text-sm font-semibold text-ink dark:text-white">
                    {isMobile ? "Mobile number" : "Email address"}
                  </Text>
                  {sent && (
                    <TouchableOpacity
                      onPress={() => startOver(method)}
                      disabled={busy}
                      hitSlop={8}
                    >
                      <Text className="text-sm font-bold text-primary-deep dark:text-primary-light">
                        Change
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
                <TextInput
                  key={method}
                  value={contact}
                  onChangeText={(value) => {
                    setContact(isMobile ? value.replace(/\D/g, "") : value);
                    setMessage(null);
                  }}
                  placeholder={
                    isMobile ? "10-digit mobile number" : "name@example.com"
                  }
                  placeholderTextColor={soft}
                  keyboardType={isMobile ? "phone-pad" : "email-address"}
                  autoComplete={isMobile ? "tel-national" : "email"}
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={isMobile ? 10 : undefined}
                  editable={!sent && !busy}
                  onSubmitEditing={send}
                  className={inputClass}
                />
                {!sent && (
                  <Text className="mt-2 text-xs leading-4 text-ink-soft dark:text-night-soft">
                    {isMobile
                      ? "New to Testkart? We create your account with this number."
                      : "Email works for accounts you already have. New here? Use your mobile number."}
                  </Text>
                )}

                {sent && (
                  <>
                    <View className="mb-2 mt-4 flex-row items-center justify-between">
                      <Text className="text-sm font-semibold text-ink dark:text-white">
                        One-time code
                      </Text>
                      <TouchableOpacity
                        onPress={send}
                        disabled={busy}
                        hitSlop={8}
                      >
                        <Text className="text-sm font-bold text-primary-deep dark:text-primary-light">
                          Resend code
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <TextInput
                      value={otp}
                      onChangeText={(value) => {
                        setOtp(value.replace(/\D/g, ""));
                        setMessage(null);
                      }}
                      placeholder={`${codeLength}-digit code`}
                      placeholderTextColor={soft}
                      keyboardType="number-pad"
                      textContentType="oneTimeCode"
                      autoComplete={
                        Platform.OS === "android" ? "sms-otp" : "one-time-code"
                      }
                      maxLength={codeLength}
                      autoFocus
                      editable={!busy}
                      onSubmitEditing={verify}
                      className={inputClass}
                    />
                  </>
                )}

                {message && (
                  <Text
                    accessibilityLiveRegion="polite"
                    className={`mt-3 text-sm font-bold ${
                      message.isError
                        ? "text-red-600 dark:text-red-400"
                        : "text-green-700 dark:text-green-400"
                    }`}
                  >
                    {message.text}
                  </Text>
                )}

                <TouchableOpacity
                  onPress={sent ? verify : send}
                  disabled={busy}
                  className="mt-5 h-14 items-center justify-center rounded-2xl bg-primary-deep"
                >
                  {busy ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text className="text-base font-extrabold text-white">
                      {sent ? "Verify and continue" : "Send code"}
                    </Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={onAnotherWay}
                  disabled={busy}
                  className="mt-4 items-center py-1"
                >
                  <Text className="text-sm font-bold text-primary-deep dark:text-primary-light">
                    {Platform.OS === "ios"
                      ? "Use Apple or Google instead"
                      : "Use Google instead"}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </AppModal>
  );
}
