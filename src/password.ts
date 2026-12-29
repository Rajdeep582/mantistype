export const passwordMin = 6;
export const passwordMax = 128;
export const passwordHint =
  "Use at least 6 characters with an uppercase letter, a number and a special character (such as ! or #).";

// Apply composition rules only to new passwords. Existing accounts may use passphrases.
export function passwordIssue(value: string) {
  if (Array.from(value).length < passwordMin) return "Use at least 6 characters.";
  if (Array.from(value).length > passwordMax) return "Use at most 128 characters.";
  if (!/\p{Lu}/u.test(value)) return "Add an uppercase letter.";
  if (!/\p{Nd}/u.test(value)) return "Add a number.";
  if (!/[\p{P}\p{S}]/u.test(value)) return "Add a special character, such as ! or #.";
  return "";
}
