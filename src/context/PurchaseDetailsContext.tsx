import AppModal from "@/components/AppModal";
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
import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { useAuth } from "./AuthContext";
import {
  INDIAN_STATES,
  isIndianState,
  isPlaceholderName,
} from "@/constants/indianStates";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

type Needs = { name: boolean; state: boolean };

const errorText = (payload: any, fallback: string) =>
  typeof payload?.error === "string"
    ? payload.error
    : Array.isArray(payload?.error)
      ? payload.error.map((e: { message: string }) => e.message).join("\n")
      : fallback;

const PurchaseDetailsContext = createContext<(() => Promise<boolean>) | null>(
  null,
);

/**
 * The web's PurchaseDetailsGate. Before a paid checkout starts, a student still
 * on a generated User_ name, with a phone number as their name, or with no
 * billing state saved is asked for just what is missing; both go on the tax
 * invoice. A failed read never blocks a payment. Resolves false when the student
 * closes the sheet.
 */
export const PurchaseDetailsProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const { user, token } = useAuth();
  const [needs, setNeeds] = useState<Needs | null>(null);
  const resolveRef = useRef<((ok: boolean) => void) | null>(null);
  // Saved this session, so the next checkout does not read the server again.
  const stateSavedRef = useRef(false);
  // A check in progress: a second tap on a pay button is dropped, not run twice.
  const busyRef = useRef(false);

  useEffect(() => {
    stateSavedRef.current = false;
  }, [user?.id]);

  const finish = useCallback((ok: boolean) => {
    resolveRef.current?.(ok);
    resolveRef.current = null;
    setNeeds(null);
  }, []);

  const check = useCallback(async (): Promise<boolean> => {
    if (!token || !user || user.role !== "student") return true;

    const name = isPlaceholderName(user.displayName);
    let state = false;
    if (!stateSavedRef.current) {
      try {
        const res = await fetch(`${BASE_URL}/_api/account/billing-details`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => null);
        const payload = data?.json || data;
        if (res.ok) {
          state = !isIndianState(payload?.billingDetails?.state);
          if (!state) stateSavedRef.current = true;
        }
      } catch {
        state = false;
      }
    }
    if (!name && !state) return true;

    resolveRef.current?.(false);
    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve;
      setNeeds({ name, state });
    });
  }, [token, user]);

  const ensure = useCallback(async (): Promise<boolean> => {
    if (busyRef.current) return false;
    busyRef.current = true;
    try {
      return await check();
    } finally {
      busyRef.current = false;
    }
  }, [check]);

  return (
    <PurchaseDetailsContext.Provider value={ensure}>
      {children}
      {needs && (
        <PurchaseDetailsSheet
          needs={needs}
          onDone={() => {
            if (needs.state) stateSavedRef.current = true;
            finish(true);
          }}
          onCancel={() => finish(false)}
        />
      )}
    </PurchaseDetailsContext.Provider>
  );
};

/** Call before any paid checkout; continue only when it resolves true. */
export const usePurchaseDetailsGate = () => {
  const ensure = useContext(PurchaseDetailsContext);
  if (!ensure) {
    throw new Error(
      "usePurchaseDetailsGate must be used within a PurchaseDetailsProvider",
    );
  }
  return ensure;
};

function PurchaseDetailsSheet({
  needs,
  onDone,
  onCancel,
}: {
  needs: Needs;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { user, token, setAuth } = useAuth();
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const [name, setName] = useState("");
  const [state, setState] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [nameSaved, setNameSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const askName = needs.name && !nameSaved;
  const title =
    needs.name && needs.state
      ? "Add your name and state"
      : needs.name
        ? "Add your full name"
        : "Select your state";

  const submit = async () => {
    const trimmed = name.trim();
    if (askName) {
      if (trimmed.length < 2) return setError("Please enter your full name.");
      if (trimmed.length > 80)
        return setError("Name must be 80 characters or less.");
      if (isPlaceholderName(trimmed))
        return setError("Please enter your real name, not a phone number.");
    }
    if (needs.state && !state) return setError("Please select your state.");
    setError(null);
    setSaving(true);
    try {
      const headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      };
      if (askName) {
        const res = await fetch(`${BASE_URL}/_api/student/profile/update`, {
          method: "POST",
          headers,
          body: JSON.stringify({ json: { displayName: trimmed } }),
        });
        const data = await res.json().catch(() => null);
        const payload = data?.json || data;
        if (!res.ok || payload?.error) {
          throw new Error(errorText(payload, "Could not save your name."));
        }
        setNameSaved(true);
        if (user && token) await setAuth({ ...user, ...payload }, token);
      }
      if (needs.state && state) {
        const res = await fetch(`${BASE_URL}/_api/account/billing-state`, {
          method: "POST",
          headers,
          body: JSON.stringify({ json: { state } }),
        });
        const data = await res.json().catch(() => null);
        const payload = data?.json || data;
        if (!res.ok || payload?.error) {
          throw new Error(errorText(payload, "Could not save your state."));
        }
      }
      onDone();
    } catch (e) {
      setError(
        e instanceof Error && e.message
          ? e.message
          : "Could not save. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  const fieldStyle = {
    borderWidth: 1,
    borderColor: dark ? "#2F3546" : "#E3E5EB",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: "700" as const,
    color: dark ? "#F3F4F7" : "#1E2331",
  };

  return (
    <AppModal
      visible
      transparent
      animationType="fade"
      onRequestClose={() => !saving && onCancel()}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{
          flex: 1,
          justifyContent: "center",
          backgroundColor: "rgba(0,0,0,0.5)",
          paddingHorizontal: 24,
        }}
      >
        <View
          style={{
            backgroundColor: dark ? "#151925" : "#FFFFFF",
            borderRadius: 24,
            padding: 24,
            maxHeight: "85%",
          }}
        >
          <View className="flex-row items-center justify-between mb-1">
            <Text className="text-ink dark:text-white text-xl font-extrabold">
              {title}
            </Text>
            <TouchableOpacity
              onPress={() => !saving && onCancel()}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Feather name="x" size={22} color={dark ? "#A9B0C2" : "#4A5063"} />
            </TouchableOpacity>
          </View>
          <Text className="text-sm text-ink-soft dark:text-night-soft font-bold mb-5">
            These go on your invoice. You only need to add them once.
          </Text>

          {askName && (
            <>
              <Text className="text-ink dark:text-night-soft text-sm font-bold mb-2">
                Full name
              </Text>
              <TextInput
                value={name}
                onChangeText={(v) => {
                  setName(v);
                  setError(null);
                }}
                placeholder="Enter your full name"
                placeholderTextColor={dark ? "#7C8396" : "#7C8396"}
                autoComplete="name"
                editable={!saving}
                style={{ ...fieldStyle, marginBottom: 16 }}
              />
            </>
          )}

          {needs.state && (
            <>
              <Text className="text-ink dark:text-night-soft text-sm font-bold mb-2">
                State
              </Text>
              <TouchableOpacity
                onPress={() => setPicking((p) => !p)}
                disabled={saving}
                activeOpacity={0.7}
                style={{
                  ...fieldStyle,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: picking ? 8 : 16,
                }}
              >
                <Text
                  className={`text-base font-bold ${state ? "text-ink dark:text-white" : "text-ink-soft dark:text-night-soft"}`}
                >
                  {state ?? "Select state"}
                </Text>
                <Feather
                  name={picking ? "chevron-up" : "chevron-down"}
                  size={18}
                  color={dark ? "#A9B0C2" : "#4A5063"}
                />
              </TouchableOpacity>
              {picking && (
                <ScrollView
                  style={{
                    maxHeight: 220,
                    marginBottom: 16,
                    borderWidth: 1,
                    borderColor: dark ? "#2F3546" : "#E3E5EB",
                    borderRadius: 12,
                  }}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                >
                  {INDIAN_STATES.map((option) => (
                    <TouchableOpacity
                      key={option}
                      onPress={() => {
                        setState(option);
                        setPicking(false);
                        setError(null);
                      }}
                      className={`px-4 py-3 ${option === state ? "bg-primary-tint dark:bg-primary-night" : ""}`}
                    >
                      <Text className="text-base font-bold text-ink dark:text-white">
                        {option}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
            </>
          )}

          {error && (
            <Text className="text-sm font-bold text-red-600 dark:text-red-400 mb-3">
              {error}
            </Text>
          )}

          <TouchableOpacity
            onPress={submit}
            disabled={saving}
            activeOpacity={0.8}
            className="bg-primary-deep rounded-2xl py-3.5 items-center"
            style={{ opacity: saving ? 0.7 : 1 }}
          >
            {saving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text className="text-white font-extrabold text-base">
                Continue to payment
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </AppModal>
  );
}
