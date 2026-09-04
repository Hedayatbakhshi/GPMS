/**
 * Phone-number shaped check used by the contact fields (e.g. student
 * "Contact Information" and "Relative Phone"). Accepts an empty value since
 * the fields are optional. Otherwise only digits plus spaces, dashes and a
 * single leading `+` are allowed (e.g. `+93 70 012-3456`); letters and other
 * symbols are rejected.
 */
export function isPhoneNumberLike(value) {
  if (value == null || value === '') return true
  return /^\+?\d[\d\s-]*$/.test(value)
}
