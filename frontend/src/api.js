let csrfToken='';
export function setCsrf(value) { csrfToken=value || ''; }

// =====================================================
// SECTION: AUTHENTICATED API COMMUNICATION AND ERROR HANDLING
// =====================================================
export async function api(path,body,method=body?'POST':'GET') {
  const response=await fetch(`/api${path}`,{method,credentials:'same-origin',headers:{'Content-Type':'application/json','X-SFMS-Request':'1','X-CSRF-Token':csrfToken},
    ...(body?{body:JSON.stringify(body)}:{})});
  const result=await response.json();
  if (!response.ok) { const error=new Error(result.error?.message || 'Request failed.'); error.status=response.status; throw error; }
  return result.data;
}
export const money=value=>new Intl.NumberFormat('en-BD',{style:'currency',currency:'BDT',minimumFractionDigits:2}).format((value || 0)/100);
export const litres=value=>`${((value || 0)/1000).toLocaleString('en-GB',{minimumFractionDigits:3,maximumFractionDigits:3})} L`;
export const date=value=>value?new Date(value).toLocaleString('en-GB',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'}):'—';
export const today=()=>new Date(Date.now()+6*3600000).toISOString().slice(0,10);
// Decimal strings become exact integers without binary floating-point multiplication.
export function units(value,decimals=2) {
  const text=String(value).trim();
  const pattern=new RegExp(`^-?\\d+(?:\\.\\d{1,${decimals}})?$`);
  if (!pattern.test(text)) throw new Error(`Enter a number with at most ${decimals} decimal places.`);
  const negative=text.startsWith('-'),[whole,fraction='']=text.replace('-','').split('.');
  const integer=Number(BigInt(whole)*10n**BigInt(decimals)+BigInt(fraction.padEnd(decimals,'0')));
  if (!Number.isSafeInteger(integer)) throw new Error('Value is too large.');
  return negative?-integer:integer;
}
export function slipReference(value) {
  const text=value.trim();
  if (/^https?:\/\//i.test(text)) { try { return new URL(text).pathname.split('/').filter(Boolean).at(-1).toUpperCase(); } catch { throw new Error('Enter a valid slip reference or QR link.'); } }
  return text.toUpperCase();
}
