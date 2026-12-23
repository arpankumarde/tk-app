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
  Alert,
} from "react-native";
import Feather, {
  type FeatherIconName,
} from "@react-native-vector-icons/feather";
import { useWithdrawals, Withdrawal } from "../../_hooks/useWithdrawals";
import {
  isPayoutEligible,
  useBankDetails,
  type StudentBankDetails,
} from "../../_hooks/useBankDetails";
import type { WalletTabHandle } from "../../types";

// The server rejects requests under this amount (student/withdrawal/request).
const MIN_WITHDRAWAL = 50;

function formatCurrency(amount: number) {
  return `₹${amount.toLocaleString("en-IN")}`;
}

// The server pays out only to a verified adult account, so say what is missing.
function bankHold(details: StudentBankDetails | null) {
  if (isPayoutEligible(details)) return null;
  if (!details) {
    return {
      title: "Add your bank details first",
      text: "Open the Bank tab to add the account your withdrawals should go to.",
    };
  }
  if (details.ageDeclaration === "minor") {
    return {
      title: "Withdrawals are on hold",
      text: "Your guardian information has been submitted. Withdrawals remain on hold.",
    };
  }
  if (details.verificationStatus === "rejected") {
    return {
      title: "Your bank details were rejected",
      text: details.rejectionReason || "Open the Bank tab to correct them.",
    };
  }
  if (details.verificationStatus === "verified") {
    return {
      title: "Payout eligibility is not approved",
      text: "Your bank details are verified. Contact Testkart support to have your eligibility reviewed.",
    };
  }
  return {
    title: "Your bank details are being checked",
    text: "You can request a withdrawal once your bank details and eligibility are approved.",
  };
}

function formatDate(dateStr: string) {
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const STATUS_STYLE: Record<
  Withdrawal["status"],
  {
    label: string;
    bg: string;
    text: string;
    icon: FeatherIconName;
  }
> = {
  pending: { label: "Pending", bg: "#FEF3C7", text: "#B45309", icon: "clock" },
  completed: {
    label: "Completed",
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
  failed: {
    label: "Failed",
    bg: "#FEE2E2",
    text: "#B91C1C",
    icon: "x-circle",
  },
  cancelled: {
    label: "Cancelled",
    bg: "#E3E5EB",
    text: "#4A5063",
    icon: "slash",
  },
};

function WithdrawalItem({
  item,
  cancelling,
  onCancel,
}: {
  item: Withdrawal;
  cancelling: boolean;
  onCancel: () => void;
}) {
  const style = STATUS_STYLE[item.status] ?? STATUS_STYLE.pending;

  return (
    <View className="py-4 border-b border-line dark:border-night-line">
      <View className="flex-row items-center">
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: style.bg,
            marginRight: 12,
          }}
        >
          <Feather name={style.icon} size={18} color={style.text} />
        </View>
        <View className="flex-1 pr-2">
          <Text
            className="text-ink dark:text-night-soft font-bold text-[15px]"
            numberOfLines={1}
          >
            Withdrawal #{item.id}
          </Text>
          <Text className="text-ink-soft text-xs mt-0.5">
            Requested {formatDate(item.requestedDate || item.createdAt || "")}
          </Text>
        </View>
        <View className="items-end">
          <Text className="font-extrabold text-base text-ink dark:text-white">
            {formatCurrency(Math.abs(item.amount))}
          </Text>
          <View
            style={{
              marginTop: 4,
              paddingHorizontal: 8,
              paddingVertical: 2,
              borderRadius: 6,
              backgroundColor: style.bg,
            }}
          >
            <Text
              style={{
                fontSize: 10,
                fontWeight: "700",
                textTransform: "uppercase",
                color: style.text,
              }}
            >
              {style.label}
            </Text>
          </View>
        </View>
      </View>
      {item.notes && (
        <Text className="text-ink-soft dark:text-night-soft text-xs mt-2 ml-[52px]">
          {item.notes}
        </Text>
      )}
      {item.transactionId && (
        <Text className="text-ink-soft text-[11px] mt-1 ml-[52px] font-mono">
          Txn ID: {item.transactionId}
        </Text>
      )}
      {item.status === "pending" && (
        <TouchableOpacity
          onPress={onCancel}
          disabled={cancelling}
          activeOpacity={0.7}
          className="self-start mt-2 ml-[52px] flex-row items-center rounded-lg border border-line dark:border-night-line px-3 py-1.5"
        >
          {cancelling ? (
            <ActivityIndicator size="small" color="#3A9590" />
          ) : (
            <Text className="text-xs font-extrabold text-ink dark:text-white">
              Cancel request
            </Text>
          )}
        </TouchableOpacity>
      )}
    </View>
  );
}

export default function WalletWithdrawl({
  token,
  availableBalance,
  colorScheme,
  onWithdrawalCreated,
  ref,
}: {
  token: string | null;
  availableBalance: number;
  colorScheme?: "light" | "dark";
  onWithdrawalCreated?: () => void;
  ref?: Ref<WalletTabHandle>;
}) {
  const {
    withdrawals,
    loading,
    refetch: refetchWithdrawals,
  } = useWithdrawals(token);

  const {
    bankDetails,
    loaded: bankLoaded,
    refetch: refetchBank,
  } = useBankDetails(token);

  useImperativeHandle(
    ref,
    () => ({
      refresh: async () => {
        await Promise.all([refetchWithdrawals(), refetchBank()]);
      },
    }),
    [refetchWithdrawals, refetchBank],
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const cancelWithdrawal = async (item: Withdrawal) => {
    try {
      setCancellingId(item.id);
      const res = await fetch(
        `${process.env.EXPO_PUBLIC_BASE_URL}/_api/student/withdrawal/cancel`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ json: { withdrawalId: item.id } }),
        },
      );
      const data = await res.json().catch(() => ({}));
      const payload = data.json || data;
      if (!res.ok || payload?.error) {
        Alert.alert(
          "Could not cancel",
          typeof payload?.error === "string"
            ? payload.error
            : "Please refresh and try again.",
        );
      } else {
        Alert.alert(
          "Request cancelled",
          `${formatCurrency(Math.abs(item.amount))} is back in your available balance.`,
        );
      }
    } catch (error) {
      console.error("Withdrawal cancel error:", error);
      Alert.alert("Network error", "Could not cancel the request. Try again.");
    } finally {
      setCancellingId(null);
      refetchWithdrawals();
      onWithdrawalCreated?.();
    }
  };

  const confirmCancel = (item: Withdrawal) => {
    Alert.alert(
      "Cancel this withdrawal?",
      `${formatCurrency(Math.abs(item.amount))} goes back to your available balance.`,
      [
        { text: "Keep it", style: "cancel" },
        {
          text: "Cancel request",
          style: "destructive",
          onPress: () => void cancelWithdrawal(item),
        },
      ],
    );
  };

  const pending = withdrawals.find((w) => w.status === "pending");
  const hasPending = !!pending;
  const belowMinimum = availableBalance < MIN_WITHDRAWAL;
  // A failed bank read shows no hold; the server still checks the request.
  const hold = bankLoaded ? bankHold(bankDetails) : null;
  const canRequest = !hasPending && !belowMinimum && !hold;

  const openModal = () => {
    if (hasPending) {
      Alert.alert(
        "Withdrawal in progress",
        "You already have a pending withdrawal. Please wait until it is processed before requesting another.",
      );
      return;
    }
    setAmount("");
    setNotes("");
    setModalOpen(true);
  };

  const submit = async () => {
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      Alert.alert("Invalid amount", "Enter a valid withdrawal amount.");
      return;
    }
    if (num < MIN_WITHDRAWAL) {
      Alert.alert(
        "Minimum amount",
        `Minimum withdrawal amount is ${formatCurrency(MIN_WITHDRAWAL)}.`,
      );
      return;
    }
    if (num > availableBalance) {
      Alert.alert(
        "Insufficient balance",
        `Your available balance is ${formatCurrency(availableBalance)}.`,
      );
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch(
        `${process.env.EXPO_PUBLIC_BASE_URL}/_api/student/withdrawal/request`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            json: {
              amount: num,
              ...(notes.trim() ? { notes: notes.trim() } : {}),
            },
          }),
        },
      );

      const data = await res.json().catch(() => ({}));
      const payload = data.json || data;

      if (!res.ok || payload?.error) {
        const errMsg = Array.isArray(payload?.error)
          ? payload.error.map((e: { message: string }) => e.message).join("\n")
          : payload?.error || "Failed to submit withdrawal request.";
        Alert.alert("Request failed", errMsg);
        return;
      }

      setModalOpen(false);
      Alert.alert("Request submitted", "Your withdrawal request is pending.");
      refetchWithdrawals();
      onWithdrawalCreated?.();
    } catch (error) {
      console.error("Withdrawal request error:", error);
      Alert.alert("Network error", "Could not submit request. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <View className="flex-row items-center justify-between mb-3">
        <Text className="text-base font-extrabold text-ink dark:text-white">
          Withdrawal Requests
        </Text>
        {canRequest ? (
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={openModal}
            className="bg-primary-deep rounded-xl px-4 py-2 flex-row items-center"
          >
            <Feather name="plus" size={14} color="#fff" />
            <Text className="text-white font-extrabold text-xs ml-1">
              Request
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {!loading && !canRequest ? (
        <View className="mb-4 flex-row items-start rounded-2xl border border-line dark:border-night-line bg-sand dark:bg-night-raised p-4">
          <Feather
            name={hasPending ? "clock" : "info"}
            size={16}
            color={colorScheme === "dark" ? "#A9B0C2" : "#4A5063"}
            style={{ marginTop: 1 }}
          />
          <View className="flex-1 ml-3">
            <Text className="text-sm font-bold text-ink dark:text-white">
              {hasPending
                ? `Your request for ${formatCurrency(pending!.amount)} is being processed`
                : belowMinimum
                  ? `Withdrawals open at ${formatCurrency(MIN_WITHDRAWAL)}`
                  : hold?.title}
            </Text>
            <Text className="mt-0.5 text-xs leading-[18px] text-ink-soft dark:text-night-soft">
              {hasPending
                ? "You can request another once it is paid, or cancel it below."
                : belowMinimum
                  ? `Your available balance is ${formatCurrency(availableBalance)}.`
                  : hold?.text}
            </Text>
          </View>
        </View>
      ) : null}

      {loading && withdrawals.length === 0 ? (
        <View key="loading" className="py-10 items-center">
          <ActivityIndicator color="#3A9590" />
        </View>
      ) : withdrawals.length > 0 ? (
        <View className="bg-white dark:bg-night rounded-3xl px-5 border border-line dark:border-night-line">
          {withdrawals.map((w) => (
            <WithdrawalItem
              key={w.id}
              item={w}
              cancelling={cancellingId === w.id}
              onCancel={() => confirmCancel(w)}
            />
          ))}
        </View>
      ) : (
        <View className="bg-sand dark:bg-night-raised px-6 py-10 rounded-3xl items-center">
          <Feather name="download" size={32} color="#A9B0C2" />
          <Text className="text-ink dark:text-night-soft font-extrabold text-base mt-3">
            No withdrawals yet
          </Text>
          <Text className="text-ink-soft font-bold text-xs mt-1 text-center">
            {canRequest
              ? "Request a withdrawal from your available balance"
              : "Your withdrawals will show here"}
          </Text>
        </View>
      )}

      <Modal
        visible={modalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => !submitting && setModalOpen(false)}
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
              padding: 24,
            }}
          >
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-ink dark:text-white text-xl font-extrabold">
                Request Withdrawal
              </Text>
              <TouchableOpacity
                onPress={() => !submitting && setModalOpen(false)}
                activeOpacity={0.7}
              >
                <Feather
                  name="x"
                  size={22}
                  color={colorScheme === "dark" ? "#7C8396" : "#4A5063"}
                />
              </TouchableOpacity>
            </View>

            <Text className="text-ink-soft dark:text-night-soft text-xs font-bold uppercase tracking-widest mb-2">
              Available Balance
            </Text>
            <Text className="text-primary-deep dark:text-primary-light text-2xl font-extrabold mb-5">
              {formatCurrency(availableBalance)}
            </Text>

            <Text className="text-ink dark:text-night-soft text-sm font-bold mb-2">
              Amount (min {formatCurrency(MIN_WITHDRAWAL)})
            </Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              keyboardType="numeric"
              placeholder="Enter amount"
              placeholderTextColor={
                colorScheme === "dark" ? "#4A5063" : "#7C8396"
              }
              editable={!submitting}
              style={{
                borderWidth: 1,
                borderColor: colorScheme === "dark" ? "#2F3546" : "#E3E5EB",
                borderRadius: 12,
                paddingHorizontal: 14,
                paddingVertical: 12,
                fontSize: 16,
                fontWeight: "700",
                color: colorScheme === "dark" ? "#F3F4F7" : "#1E2331",
                marginBottom: 16,
              }}
            />

            <Text className="text-ink dark:text-night-soft text-sm font-bold mb-2">
              Notes (optional)
            </Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Add a note"
              placeholderTextColor={
                colorScheme === "dark" ? "#4A5063" : "#7C8396"
              }
              editable={!submitting}
              multiline
              style={{
                borderWidth: 1,
                borderColor: colorScheme === "dark" ? "#2F3546" : "#E3E5EB",
                borderRadius: 12,
                paddingHorizontal: 14,
                paddingVertical: 12,
                fontSize: 14,
                color: colorScheme === "dark" ? "#F3F4F7" : "#1E2331",
                minHeight: 70,
                textAlignVertical: "top",
                marginBottom: 20,
              }}
            />

            <TouchableOpacity
              onPress={submit}
              disabled={submitting}
              activeOpacity={0.8}
              style={{
                backgroundColor: "#1F5C63",
                borderRadius: 16,
                paddingVertical: 14,
                alignItems: "center",
                opacity: submitting ? 0.7 : 1,
              }}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text className="text-white font-extrabold text-base">
                  Submit Request
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
