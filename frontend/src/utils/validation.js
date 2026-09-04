/**
 * Phone-number shaped check used by the contact fields (e.g. student
 * "Contact Information" and "Relative Phone"). Accepts an empty value since
 * the fields are optional. Otherwise only digits plus spaces, dashes and a
 * single leading `+` are allowed (e.g. `+93 70 012-3456`); letters and other
 * symbols are rejected.
 *
 * `\p{Nd}` (Unicode decimal digit) instead of `\d` accepts Persian/Arabic-
 * Indic digits (۰۱۲۳۴۵۶۷۸۹ / ٠١٢٣٤٥٦٧٨٩), which Afghan users commonly type.
 * Previously those legitimately phone-shaped values failed the check, so a
 * student whose contact fields contained them could not be saved at all.
 */
export function isPhoneNumberLike(value) {
  if (value == null || value === '') return true
  return /^\+?\p{Nd}[\p{Nd}\s-]*$/u.test(value)
}
