import { useState, useEffect, useCallback } from "react";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

export type BankVerificationStatus = "verified" | "pending" | "rejected";

export type GuardianRelationship = "mother" | "father" | "legal_guardian";

// Under 18s submit only a guardian's name, so their bank fields come back null.
export interface StudentBankDetails {
  id: number;
  studentId: number;
  ageDeclaration?: "adult" | "minor" | null;
  guardianName?: string | null;
  guardianRelationship?: GuardianRelationship | null;
  bankAccountHolderName: string | null;
  bankAccountNumber: string | null;
  bankIfscCode: string | null;
  bankName: string | null;
  upiId?: string | null;
  panNumber: string | null;
  panCardImageBase64?: string | null;
  payoutEligibility?: string | null;
  payoutReviewedAt?: string | null;
  payoutReviewedBy?: number | null;
  verificationStatus: BankVerificationStatus;
  rejectionReason?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

/** The server pays out only once an admin has approved the student as an adult. */
export const isPayoutEligible = (details: StudentBankDetails | null) =>
  details?.verificationStatus === "verified" &&
  details.ageDeclaration !== "minor" &&
  details.payoutEligibility === "adult_verified" &&
  !!details.payoutReviewedAt &&
  details.payoutReviewedBy != null;

export interface AdultBankDetailsInput {
  ageDeclaration: "adult";
  bankAccountHolderName: string;
  bankAccountNumber: string;
  bankIfscCode: string;
  bankName: string;
  upiId?: string;
  panNumber: string;
  panCardImageBase64: string;
}

export interface GuardianInput {
  ageDeclaration: "minor";
  guardianName: string;
  guardianRelationship: GuardianRelationship;
}

export type BankDetailsInput = AdultBankDetailsInput | GuardianInput;

export const useBankDetails = (token: string | null) => {
  const [bankDetails, setBankDetails] = useState<StudentBankDetails | null>(
    null,
  );
  const [loading, setLoading] = useState(!!token);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchBankDetails = useCallback(async () => {
    if (!token) return;
    try {
      setLoading(true);
      const res = await fetch(`${BASE_URL}/_api/student/bank-details`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const payload =
          data && typeof data === "object" && "json" in data ? data.json : data;
        setBankDetails(
          payload && typeof payload === "object" && payload.verificationStatus
            ? payload
            : null,
        );
        setLoaded(true);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [token]);

  const saveBankDetails = useCallback(
    async (
      input: BankDetailsInput,
    ): Promise<
      { ok: true; data: StudentBankDetails } | { ok: false; error: string }
    > => {
      if (!token) return { ok: false, error: "Not authenticated" };
      try {
        setSaving(true);
        const res = await fetch(`${BASE_URL}/_api/student/bank-details/add`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ json: input }),
        });
        const data = await res.json().catch(() => ({}));
        const payload = data.json || data;

        if (!res.ok || payload?.error) {
          const errMsg = Array.isArray(payload?.error)
            ? payload.error
                .map((e: { message: string }) => e.message)
                .join("\n")
            : payload?.error || "Failed to save bank details.";
          return { ok: false, error: errMsg };
        }

        setBankDetails(payload);
        return { ok: true, data: payload };
      } catch {
        return { ok: false, error: "Network error. Try again." };
      } finally {
        setSaving(false);
      }
    },
    [token],
  );

  useEffect(() => {
    fetchBankDetails();
  }, [fetchBankDetails]);

  return {
    bankDetails,
    loading,
    loaded,
    saving,
    refetch: fetchBankDetails,
    saveBankDetails,
  };
};

export default useBankDetails;
