import { APP_CLIENT_HEADERS } from "@/constants/appClient";
import { trackingHeaders } from "@/utils/clientHeaders";
import {
  apiErrorText,
  SignInError,
  TeacherAccountError,
  teacherAccountFrom,
  type Session,
} from "@/utils/studentAccount";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type OtpMethod = "mobile" | "email";

/** What is wrong with the number or address, or null. */
export function otpContactProblem(
  method: OtpMethod,
  contact: string,
): string | null {
  if (method === "mobile") {
    return contact.trim().length === 10
      ? null
      : "Please enter a valid 10-digit mobile number.";
  }
  return EMAIL_REGEX.test(contact.trim())
    ? null
    : "Please enter a valid email address.";
}

const contactField = (method: OtpMethod, contact: string) =>
  method === "mobile"
    ? { mobileNumber: contact.trim() }
    : { email: contact.trim() };

export async function sendLoginOtp(method: OtpMethod, contact: string) {
  const res = await fetch(`${BASE_URL}/_api/auth/${method}-login/send-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...APP_CLIENT_HEADERS },
    body: JSON.stringify({ json: contactField(method, contact) }),
  });
  const data = await res.json();
  const result = data.json || data;
  if (result.error) throw new SignInError(apiErrorText(result.error));
  if (!res.ok) {
    throw new SignInError("Failed to send OTP. Please try again.");
  }
}

/**
 * Signs in to the student account with the code. A mobile number with no account
 * gets a new one; a teacher-only login throws TeacherAccountError.
 */
export async function verifyLoginOtp(
  method: OtpMethod,
  contact: string,
  otp: string,
): Promise<Session> {
  const res = await fetch(`${BASE_URL}/_api/auth/${method}-login/verify-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...trackingHeaders() },
    body: JSON.stringify({
      json: {
        ...contactField(method, contact),
        otpCode: otp.trim(),
        role: "user",
        studentApp: true,
      },
    }),
    credentials: "omit",
  });
  const data = await res.json();
  const result = data.json || data;
  if (result.error) throw new SignInError(apiErrorText(result.error));
  if (result.accountChoice && result.choiceToken) {
    throw new TeacherAccountError(
      teacherAccountFrom(
        result.choiceToken,
        result.existingAccount?.displayName ?? null,
      ),
    );
  }
  if (!result.user) {
    throw new SignInError("Unexpected response from server.");
  }
  const token =
    result.token ||
    res.headers.get("x-auth-token") ||
    res.headers.get("authorization");
  if (!token) {
    throw new SignInError("Logged in but no auth token received.");
  }
  return { user: result.user, token };
}
