import { useImperativeHandle, useState, type Ref } from "react";
import {
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  Modal,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  ScrollView,
  Alert,
} from "react-native";
import Feather, {
  type FeatherIconName,
} from "@react-native-vector-icons/feather";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import {
  isPayoutEligible,
  useBankDetails,
  type AdultBankDetailsInput,
  type BankDetailsInput,
  type GuardianRelationship,
} from "../../_hooks/useBankDetails";
import type { WalletTabHandle } from "../../types";

// student/bank-details/add refuses an adult's details under this balance.
const MIN_BALANCE_FOR_BANK = 50;

const RELATIONSHIPS: { value: GuardianRelationship; label: string }[] = [
  { value: "mother", label: "Mother" },
  { value: "father", label: "Father" },
  { value: "legal_guardian", label: "Legal guardian" },
];

type AdultForm = Omit<AdultBankDetailsInput, "ageDeclaration">;

function maskAccount(num: string | null) {
  if (!num) return "";
  if (num.length <= 4) return num;
  return `${"•".repeat(Math.max(num.length - 4, 4))}${num.slice(-4)}`;
}

const STATUS_STYLE: Record<
  "pending" | "verified" | "rejected",
  {
    label: string;
    bg: string;
    text: string;
    icon: FeatherIconName;
  }
> = {
  pending: {
    label: "Pending Verification",
    bg: "#FEF3C7",
    text: "#B45309",
    icon: "clock",
  },
  verified: {
    label: "Verified",
    bg: "#DCFCE7",
    text: "#15803D",
    icon: "check-circle",
  },
  rejected: {
    label: "Rejected",
    bg: "#FEE2E2",
    text: "#B91C1C",
    icon: "x-circle",
  },
};

function StatusPill({
  status,
}: {
  status: "pending" | "verified" | "rejected";
}) {
  const s = STATUS_STYLE[status] ?? STATUS_STYLE.pending;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
        backgroundColor: s.bg,
      }}
    >
      <Feather name={s.icon} size={12} color={s.text} />
      <Text
        style={{
          marginLeft: 6,
          fontSize: 11,
          fontWeight: "700",
          textTransform: "uppercase",
          color: s.text,
        }}
      >
        {s.label}
      </Text>
    </View>
  );
}

function Field({
  label,
  value,
  last,
}: {
  label: string;
  value: string | null | undefined;
  last?: boolean;
}) {
  return (
    <View
      className={`py-2.5 ${last ? "" : "border-b border-line dark:border-night-line"}`}
    >
      <Text className="text-ink-soft text-[11px] font-bold uppercase tracking-widest">
        {label}
      </Text>
      <Text
        className="text-ink dark:text-white font-bold text-[15px] mt-0.5"
        numberOfLines={1}
      >
        {value || "Not added"}
      </Text>
    </View>
  );
}

function Choice({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      className={`mb-2 flex-row items-center rounded-xl border px-3 py-3 ${
        selected
          ? "border-primary-deep bg-primary-tint dark:border-primary-light dark:bg-primary-night"
          : "border-line bg-white dark:border-night-line dark:bg-night-raised"
      }`}
    >
      <Feather
        name={selected ? "check-circle" : "circle"}
        size={16}
        color={selected ? "#3A9590" : "#7C8396"}
      />
      <Text
        className={`ml-2.5 text-sm font-bold ${
          selected
            ? "text-primary-deep dark:text-primary-light"
            : "text-ink dark:text-white"
        }`}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function FormInput({
  label,
  value,
  onChangeText,
  placeholder,
  editable = true,
  keyboardType,
  autoCapitalize,
  multiline,
  minHeight,
  colorScheme,
}: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  editable?: boolean;
  keyboardType?: "default" | "numeric" | "email-address";
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  multiline?: boolean;
  minHeight?: number;
  colorScheme?: "light" | "dark";
}) {
  const isDark = colorScheme === "dark";
  return (
    <View style={{ marginBottom: 12 }}>
      <Text className="text-ink dark:text-night-soft text-xs font-bold mb-1.5">
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={isDark ? "#4A5063" : "#7C8396"}
        editable={editable}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        multiline={multiline}
        style={{
          borderWidth: 1,
          borderColor: isDark ? "#2F3546" : "#E3E5EB",
          borderRadius: 12,
          paddingHorizontal: 12,
          paddingVertical: 10,
          fontSize: 14,
          color: isDark ? "#F3F4F7" : "#1E2331",
          minHeight,
          textAlignVertical: multiline ? "top" : "center",
        }}
      />
    </View>
  );
}

export default function WalletBank({
  token,
  availableBalance,
  colorScheme,
  ref,
}: {
  token: string | null;
  availableBalance: number;
  colorScheme?: "light" | "dark";
  ref?: Ref<WalletTabHandle>;
}) {
  const { bankDetails, loading, saving, refetch, saveBankDetails } =
    useBankDetails(token);

  useImperativeHandle(ref, () => ({ refresh: refetch }), [refetch]);

  const [formOpen, setFormOpen] = useState(false);
  const [age, setAge] = useState<BankDetailsInput["ageDeclaration"] | null>(
    null,
  );
  const [guardianName, setGuardianName] = useState("");
  const [relationship, setRelationship] = useState<GuardianRelationship | null>(
    null,
  );
  const [form, setForm] = useState<AdultForm>({
    bankAccountHolderName: "",
    bankAccountNumber: "",
    bankIfscCode: "",
    bankName: "",
    upiId: "",
    panNumber: "",
    panCardImageBase64: "",
  });

  const isMinor = bankDetails?.ageDeclaration === "minor";

  const openForm = () => {
    setAge(bankDetails?.ageDeclaration ?? null);
    setGuardianName(bankDetails?.guardianName ?? "");
    setRelationship(bankDetails?.guardianRelationship ?? null);
    setForm({
      bankAccountHolderName: bankDetails?.bankAccountHolderName ?? "",
      bankAccountNumber: bankDetails?.bankAccountNumber ?? "",
      bankIfscCode: bankDetails?.bankIfscCode ?? "",
      bankName: bankDetails?.bankName ?? "",
      upiId: bankDetails?.upiId ?? "",
      panNumber: bankDetails?.panNumber ?? "",
      panCardImageBase64: bankDetails?.panCardImageBase64 ?? "",
    });
    setFormOpen(true);
  };

  const updateField = (key: keyof AdultForm, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const pickPanImage = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          "Permission required",
          "Allow photo library access to pick a PAN image.",
        );
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.6,
        base64: true,
      });
      if (res.canceled) return;
      const asset = res.assets?.[0];
      if (!asset?.base64) {
        Alert.alert("Error", "Could not read selected image.");
        return;
      }
      const mime = asset.mimeType || "image/jpeg";
      const dataUri = `data:${mime};base64,${asset.base64}`;
      const sizeBytes = Math.ceil((asset.base64.length * 3) / 4);
      if (sizeBytes > 5 * 1024 * 1024) {
        Alert.alert("Image too large", "Pick an image under 5MB.");
        return;
      }
      setForm((prev) => ({ ...prev, panCardImageBase64: dataUri }));
    } catch (error) {
      console.error("Pick image error:", error);
      Alert.alert("Error", "Could not pick image. Try again.");
    }
  };

  const save = async (input: BankDetailsInput, savedMessage: string) => {
    const result = await saveBankDetails(input);
    if (result.ok) {
      setFormOpen(false);
      Alert.alert("Submitted", savedMessage);
    } else {
      Alert.alert("Save failed", result.error);
    }
  };

  const submitGuardian = () => {
    const name = guardianName.trim();
    if (name.length < 2 || name.length > 120) {
      Alert.alert(
        "Guardian name",
        "Enter your parent or guardian's full name.",
      );
      return;
    }
    if (!relationship) {
      Alert.alert("Relationship", "Choose how this person is related to you.");
      return;
    }
    void save(
      {
        ageDeclaration: "minor",
        guardianName: name,
        guardianRelationship: relationship,
      },
      "Guardian information sent for review. Withdrawals remain on hold.",
    );
  };

  const submit = async () => {
    if (!age) {
      Alert.alert("Your age", "Tell us whether you are 18 or older.");
      return;
    }
    if (age === "minor") {
      submitGuardian();
      return;
    }

    if (availableBalance < MIN_BALANCE_FOR_BANK) {
      Alert.alert(
        "Not enough balance",
        `You need at least ₹${MIN_BALANCE_FOR_BANK} in your wallet before you can add bank details.`,
      );
      return;
    }

    const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
    const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    const UPI_RE = /^[\w.-]+@[\w.-]+$/;

    if (form.bankAccountHolderName.trim().length < 2) {
      Alert.alert(
        "Invalid name",
        "Account holder name must be at least 2 characters.",
      );
      return;
    }
    if (form.bankAccountNumber.trim().length < 5) {
      Alert.alert(
        "Invalid account number",
        "Account number must be at least 5 characters.",
      );
      return;
    }
    if (!IFSC_RE.test(form.bankIfscCode.trim())) {
      Alert.alert("Invalid IFSC", "IFSC must match format like SBIN0001234.");
      return;
    }
    if (form.bankName.trim().length < 2) {
      Alert.alert(
        "Invalid bank name",
        "Bank name must be at least 2 characters.",
      );
      return;
    }
    if (!PAN_RE.test(form.panNumber.trim())) {
      Alert.alert("Invalid PAN", "PAN must match format like ABCDE1234F.");
      return;
    }
    if (form.upiId && form.upiId.trim() && !UPI_RE.test(form.upiId.trim())) {
      Alert.alert("Invalid UPI", "UPI ID must be in format name@provider.");
      return;
    }
    if (!form.panCardImageBase64.trim()) {
      Alert.alert("PAN image required", "Pick a PAN card image to upload.");
      return;
    }
    const sizeBytes = Math.ceil((form.panCardImageBase64.length * 3) / 4);
    if (sizeBytes > 5 * 1024 * 1024) {
      Alert.alert("Image too large", "PAN image must be under 5MB.");
      return;
    }

    await save(
      {
        ageDeclaration: "adult",
        bankAccountHolderName: form.bankAccountHolderName.trim(),
        bankAccountNumber: form.bankAccountNumber.trim(),
        bankIfscCode: form.bankIfscCode.trim().toUpperCase(),
        bankName: form.bankName.trim(),
        upiId: form.upiId?.trim() || undefined,
        panNumber: form.panNumber.trim().toUpperCase(),
        panCardImageBase64: form.panCardImageBase64.trim(),
      },
      "Bank details saved. Verification is pending.",
    );
  };

  return (
    <>
      {loading && !bankDetails ? (
        <View key="loading" className="py-10 items-center">
          <ActivityIndicator color="#3A9590" />
        </View>
      ) : bankDetails ? (
        <>
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-base font-extrabold text-ink dark:text-white">
              Bank Details
            </Text>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={openForm}
              className="bg-primary-deep rounded-xl px-4 py-2 flex-row items-center"
            >
              <Feather name="edit-2" size={12} color="#fff" />
              <Text className="text-white font-extrabold text-xs ml-1">
                Edit
              </Text>
            </TouchableOpacity>
          </View>

          <View className="bg-white dark:bg-night rounded-3xl border border-line dark:border-night-line p-5">
            <StatusPill status={bankDetails.verificationStatus} />
            {bankDetails.verificationStatus === "rejected" &&
              bankDetails.rejectionReason && (
                <View className="mt-3 p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-900/40">
                  <Text className="text-red-700 dark:text-red-300 text-xs font-bold">
                    Reason: {bankDetails.rejectionReason}
                  </Text>
                </View>
              )}
            <Text className="mt-3 text-xs leading-[18px] text-ink-soft dark:text-night-soft">
              {isPayoutEligible(bankDetails)
                ? "Bank details and age reviewed. You can request withdrawals."
                : "Withdrawals stay on hold until Testkart approves your eligibility."}
            </Text>
            {isMinor ? (
              <View className="mt-3">
                <Field
                  label="Parent or guardian"
                  value={bankDetails.guardianName}
                />
                <Field
                  label="Relationship"
                  value={
                    RELATIONSHIPS.find(
                      (r) => r.value === bankDetails.guardianRelationship,
                    )?.label
                  }
                  last
                />
              </View>
            ) : (
              <View className="mt-3">
                <Field
                  label="Account Holder"
                  value={bankDetails.bankAccountHolderName}
                />
                <Field
                  label="Account Number"
                  value={maskAccount(bankDetails.bankAccountNumber)}
                />
                <Field label="IFSC" value={bankDetails.bankIfscCode} />
                <Field label="Bank" value={bankDetails.bankName} />
                {bankDetails.upiId ? (
                  <Field label="UPI ID" value={bankDetails.upiId} />
                ) : null}
                <Field label="PAN" value={bankDetails.panNumber} last />
              </View>
            )}
          </View>
        </>
      ) : (
        <View className="bg-sand dark:bg-night-raised px-6 py-10 rounded-3xl items-center">
          <Feather name="credit-card" size={32} color="#A9B0C2" />
          <Text className="text-ink dark:text-night-soft font-extrabold text-base mt-3">
            No bank account added
          </Text>
          <Text className="text-ink-soft font-bold text-xs mt-1 text-center">
            Add your bank details to withdraw funds
          </Text>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={openForm}
            className="bg-primary-deep rounded-2xl px-6 py-3 mt-4"
          >
            <Text className="text-white font-extrabold text-sm">
              Add Bank Details
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <Modal
        visible={formOpen}
        transparent
        animationType="fade"
        onRequestClose={() => !saving && setFormOpen(false)}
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
              backgroundColor: colorScheme === "dark" ? "#151925" : "#FFFFFF",
              borderRadius: 24,
              padding: 20,
              maxHeight: "90%",
            }}
          >
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-ink dark:text-white text-xl font-extrabold">
                {bankDetails ? "Update Bank Details" : "Add Bank Details"}
              </Text>
              <TouchableOpacity
                onPress={() => !saving && setFormOpen(false)}
                activeOpacity={0.7}
              >
                <Feather
                  name="x"
                  size={22}
                  color={colorScheme === "dark" ? "#7C8396" : "#4A5063"}
                />
              </TouchableOpacity>
            </View>

            {bankDetails?.verificationStatus === "verified" && (
              <Text className="text-amber-600 dark:text-amber-400 text-xs font-bold mb-3">
                Updating will reset verification to pending.
              </Text>
            )}

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text className="text-ink dark:text-night-soft text-xs font-bold mb-1.5">
                Are you 18 years or older?
              </Text>
              <Choice
                label="I am 18 or older"
                selected={age === "adult"}
                disabled={saving}
                onPress={() => setAge("adult")}
              />
              <Choice
                label="I am below 18"
                selected={age === "minor"}
                disabled={saving}
                onPress={() => setAge("minor")}
              />
              {age === "minor" && (
                <View className="mt-2">
                  <Text className="mb-3 text-xs leading-[18px] text-ink-soft dark:text-night-soft">
                    Ask your parent or legal guardian before you submit their
                    name. It is used for manual review only, and withdrawals
                    remain on hold. Do not send their bank or identity documents
                    here.
                  </Text>
                  <FormInput
                    label="Parent or guardian name"
                    value={guardianName}
                    onChangeText={setGuardianName}
                    placeholder="Full name"
                    autoCapitalize="words"
                    editable={!saving}
                    colorScheme={colorScheme}
                  />
                  <Text className="text-ink dark:text-night-soft text-xs font-bold mb-1.5">
                    Relationship to you
                  </Text>
                  {RELATIONSHIPS.map((r) => (
                    <Choice
                      key={r.value}
                      label={r.label}
                      selected={relationship === r.value}
                      disabled={saving}
                      onPress={() => setRelationship(r.value)}
                    />
                  ))}
                </View>
              )}
              {age === "adult" && (
                <View className="mt-2">
                  <FormInput
                    label="Account Holder Name"
                    value={form.bankAccountHolderName}
                    onChangeText={(t) =>
                      updateField("bankAccountHolderName", t)
                    }
                    placeholder="Full name as per bank"
                    editable={!saving}
                    colorScheme={colorScheme}
                  />
                  <FormInput
                    label="Account Number"
                    value={form.bankAccountNumber}
                    onChangeText={(t) => updateField("bankAccountNumber", t)}
                    placeholder="Bank account number"
                    keyboardType="numeric"
                    editable={!saving}
                    colorScheme={colorScheme}
                  />
                  <FormInput
                    label="IFSC Code"
                    value={form.bankIfscCode}
                    onChangeText={(t) =>
                      updateField("bankIfscCode", t.toUpperCase())
                    }
                    placeholder="e.g. SBIN0001234"
                    autoCapitalize="characters"
                    editable={!saving}
                    colorScheme={colorScheme}
                  />
                  <FormInput
                    label="Bank Name"
                    value={form.bankName}
                    onChangeText={(t) => updateField("bankName", t)}
                    placeholder="e.g. State Bank of India"
                    editable={!saving}
                    colorScheme={colorScheme}
                  />
                  <FormInput
                    label="UPI ID (optional)"
                    value={form.upiId ?? ""}
                    onChangeText={(t) => updateField("upiId", t)}
                    placeholder="name@provider"
                    autoCapitalize="none"
                    editable={!saving}
                    colorScheme={colorScheme}
                  />
                  <FormInput
                    label="PAN Number"
                    value={form.panNumber}
                    onChangeText={(t) =>
                      updateField("panNumber", t.toUpperCase())
                    }
                    placeholder="e.g. ABCDE1234F"
                    autoCapitalize="characters"
                    editable={!saving}
                    colorScheme={colorScheme}
                  />
                  <View style={{ marginBottom: 12 }}>
                    <Text className="text-ink dark:text-night-soft text-xs font-bold mb-1.5">
                      PAN Card Image
                    </Text>
                    {form.panCardImageBase64 ? (
                      <View
                        style={{
                          borderWidth: 1,
                          borderColor:
                            colorScheme === "dark" ? "#2F3546" : "#E3E5EB",
                          borderRadius: 12,
                          padding: 8,
                        }}
                      >
                        <Image
                          source={{
                            uri: /^(https?|data):/i.test(
                              form.panCardImageBase64,
                            )
                              ? form.panCardImageBase64
                              : `data:image/jpeg;base64,${form.panCardImageBase64}`,
                          }}
                          style={{
                            width: "100%",
                            height: 160,
                            borderRadius: 8,
                            backgroundColor: "#F3F4F7",
                          }}
                          contentFit="contain"
                        />
                        <View className="flex-row mt-2">
                          <TouchableOpacity
                            onPress={pickPanImage}
                            disabled={saving}
                            activeOpacity={0.8}
                            className="flex-1 bg-sand dark:bg-night-raised rounded-xl py-2.5 items-center mr-2 flex-row justify-center"
                          >
                            <Feather
                              name="refresh-cw"
                              size={14}
                              color={
                                colorScheme === "dark" ? "#A9B0C2" : "#4A5063"
                              }
                            />
                            <Text className="text-ink dark:text-night-soft font-bold text-xs ml-1.5">
                              Replace
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() =>
                              updateField("panCardImageBase64", "")
                            }
                            disabled={saving}
                            activeOpacity={0.8}
                            className="flex-1 bg-red-50 dark:bg-red-900/20 rounded-xl py-2.5 items-center flex-row justify-center"
                          >
                            <Feather name="trash-2" size={14} color="#EF4444" />
                            <Text className="text-red-500 font-bold text-xs ml-1.5">
                              Remove
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ) : (
                      <TouchableOpacity
                        onPress={pickPanImage}
                        disabled={saving}
                        activeOpacity={0.8}
                        style={{
                          borderWidth: 1,
                          borderStyle: "dashed",
                          borderColor:
                            colorScheme === "dark" ? "#2F3546" : "#A9B0C2",
                          borderRadius: 12,
                          paddingVertical: 24,
                          alignItems: "center",
                        }}
                      >
                        <Feather
                          name="upload"
                          size={24}
                          color={colorScheme === "dark" ? "#7C8396" : "#4A5063"}
                        />
                        <Text className="text-ink-soft dark:text-night-soft font-bold text-sm mt-2">
                          Pick PAN Image
                        </Text>
                        <Text className="text-ink-soft text-[11px] mt-0.5">
                          Max 5MB
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              )}
            </ScrollView>

            <TouchableOpacity
              onPress={submit}
              disabled={saving}
              activeOpacity={0.8}
              style={{
                backgroundColor: "#1F5C63",
                borderRadius: 16,
                paddingVertical: 14,
                alignItems: "center",
                marginTop: 12,
                opacity: saving ? 0.7 : 1,
              }}
            >
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text className="text-white font-extrabold text-base">
                  {age === "minor"
                    ? "Submit for review"
                    : bankDetails
                      ? "Update Details"
                      : "Save Details"}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
