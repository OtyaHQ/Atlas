/** Map authentication responses to safe, actionable messages; never show backend text. */
export function signInFeedback(action: "request" | "verify", status: number, code?: unknown): string {
  if (action === "verify" && code === "TWO_FACTOR_REQUIRED") {
    return "Two-step verification is enabled. Keep your current email code and enter an authenticator or recovery code.";
  }
  if (action === "verify" && code === "TWO_FACTOR_INVALID") {
    return "Your second code was not accepted. Try another authenticator or recovery code. Request a new email code only if the current one expires or is no longer accepted.";
  }
  if (status === 429) return "Too many requests. Please wait a moment before trying again.";
  if (status === 0 || status >= 500) return "Sign-in is temporarily unavailable. Check your connection and try again shortly.";
  if (action === "verify") return "That sign-in code could not be verified. Check the code or request a new one.";
  return "We couldn't send a sign-in code. Check your email address and try again.";
}
