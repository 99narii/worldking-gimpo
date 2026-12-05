export function formatMobilePhone(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  const middle = !digits.startsWith("010") && digits.length === 10 ? 3 : 4;
  if (digits.length <= 3 + middle) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 3 + middle)}-${digits.slice(3 + middle)}`;
}

export function isValidMobilePhone(value: string) {
  return /^(?:010\d{8}|01[16789]\d{7,8})$/.test(value.replace(/-/g, ""));
}
