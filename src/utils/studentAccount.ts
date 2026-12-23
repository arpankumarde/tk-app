import type { User } from "@/context/AuthContext";
import { trackingHeaders } from "@/utils/clientHeaders";

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

export type Session = { user: User; token: string };

/** An answer meant for the student, as opposed to a dropped connection. */
export class SignInError extends Error {}

export type TeacherAccount = {
  name: string | null;
  /** Makes the student account with the same login and signs in to it. */
  createStudent: () => Promise<Session>;
};

export const TEACHER_ACCOUNT_MESSAGE =
  "This is a teacher account, and the app is for students. To teach, use testkart.in.";

/** The sign-in was right, but it belongs to a teacher account only. */
export class TeacherAccountError extends Error {
  constructor(readonly account: TeacherAccount) {
    super("This is a teacher account.");
  }
}

export const apiErrorText = (error: unknown) =>
  Array.isArray(error)
    ? error.map((e: any) => e.message ?? e).join("\n")
    : String(error);

/** choiceToken proves the email or number was just verified; it lasts 10 minutes. */
export const teacherAccountFrom = (
  choiceToken: string,
  name: string | null,
): TeacherAccount => ({
  name,
  createStudent: async () => {
    const res = await fetch(`${BASE_URL}/_api/auth/account-choice`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...trackingHeaders() },
      body: JSON.stringify({ json: { choiceToken, choice: "create" } }),
      credentials: "omit",
    });
    const data = await res.json();
    const result = data.json || data;
    if (result.error) throw new SignInError(apiErrorText(result.error));
    if (!result.user || !result.token) {
      throw new SignInError("Unexpected response from server.");
    }
    return { user: result.user, token: result.token };
  },
});
