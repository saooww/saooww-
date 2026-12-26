/** Parse an amount in the app's two number formats. Never treat a date, a name
 * containing digits or a rounded neighbouring amount as a money query. */
export function amountQuery(input: string): number | undefined {
  const clean = input.trim().replace(/^[+−-]/, '')
    .replace(/(?:₽|€|R?\$|£|¥|₸|Br|₺|₾|֏|₹|RUB|USD|EUR|CNY|KZT|BYN|GBP|TRY|AED|GEL|AMD|JPY|INR|BRL|руб\.?)$/i, '')
    .trim()
  const parts = clean.match(/^(\d+|\d{1,3}(?:\s\d{3})+)(?:[.,](\d{1,2}))?$/)
    ?? clean.match(/^(\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/)
    ?? clean.match(/^(\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/)
  if (!parts) return undefined
  const amount = Number(parts[1].replace(/\D/g, '')) * 100 + Number((parts[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(amount) ? amount : undefined
}

export function amountMatches(amount: number, parsed: number | undefined): boolean {
  return parsed !== undefined && Math.abs(amount) === parsed
}
