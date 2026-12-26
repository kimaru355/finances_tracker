/** Money is held as whole cents everywhere, so sums never drift. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[\s,]/g, '').replace(/\.$/, '');
  if (!/^(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

function group(whole: number): string {
  return String(whole).replace(/\B(?=(\d{3})+$)/g, ',');
}

/** "1,234" or "1,234.56", without a currency. */
export function formatAmount(cents: number): string {
  const absolute = Math.abs(cents);
  const rest = absolute % 100;
  const text = group(Math.floor(absolute / 100)) + (rest ? `.${String(rest).padStart(2, '0')}` : '');
  return cents < 0 ? `−${text}` : text;
}

export function formatKsh(cents: number): string {
  return cents < 0 ? `−KSh ${formatAmount(-cents)}` : `KSh ${formatAmount(cents)}`;
}
