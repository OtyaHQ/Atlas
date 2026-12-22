// Present only status categories, never upstream error bodies or raw exceptions.
export function workspaceRequestFeedback(status: number, readOnly: boolean) {
  if (status === 401) return "Your session has expired. Sign in again.";
  if (status === 403) return "You do not have permission to perform this action.";
  if (status === 404) return "This item is no longer available.";
  if (status === 409) return "This action conflicts with the current workspace state. Refresh and review it.";
  if (status === 429) return "Too many requests. Wait a moment before trying again.";
  if (status === 400 || status === 413 || status === 422) return "Review the information you entered and try again.";
  if (!readOnly) return "The result could not be confirmed. Check the workspace before repeating this change.";
  return "The workspace is temporarily unavailable. Check your connection and try again.";
}
