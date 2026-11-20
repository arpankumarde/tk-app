// Sent on the login and signup send-otp calls in place of a Turnstile token.
// The server skips the captcha for it and relies on its OTP rate limits.
export const APP_CLIENT_HEADERS = { "X-Testkart-Client": "app" } as const;
