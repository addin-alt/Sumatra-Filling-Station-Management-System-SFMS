// =====================================================
// SECTION: INPUT VALIDATION AND ERROR HANDLING
// =====================================================
export function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}
export function required(value, label, max = 120) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) fail(`${label} is required (maximum ${max} characters).`);
  return value.trim();
}
export function integer(value, label, min = 0, max = 1_000_000_000) {
  if (!Number.isSafeInteger(value) || value < min || value > max) fail(`${label} must be a whole number from ${min} to ${max}.`);
  return value;
}
export function choice(value, options, label) {
  if (!options.includes(value)) fail(`Invalid ${label}.`);
  return value;
}
export function identifier(value) { return integer(Number(value), 'Record ID', 1); }
export function found(row) { if (!row) fail('Record not found.', 404); return row; }
export const now = () => new Date().toISOString();

// =====================================================
// SECTION: EXACT FUEL SALE CALCULATION
// =====================================================
export function totalPoisha(quantityMl, pricePoisha) {
  // Round half up to one poisha. BigInt avoids floating point financial arithmetic.
  return Number((BigInt(quantityMl) * BigInt(pricePoisha) + 500n) / 1000n);
}
export function amountPresetMl(amountPoisha, pricePoisha) {
  // Floor to whole millilitres so the final rounded charge cannot exceed the preset.
  return Number(BigInt(amountPoisha) * 1000n / BigInt(pricePoisha));
}
