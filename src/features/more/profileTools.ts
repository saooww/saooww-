/** Token search across localized titles, descriptions and aliases. */
export function matchesSetting(query: string, ...fields: string[]) {
  const clean = (s:string) => s.normalize("NFKD").toLowerCase().replace(/\p{M}/gu,"").replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const haystack = clean(fields.join(" "));
  return clean(query).split(" ").every(part=>haystack.includes(part));
}

/** Never present a partial total as if it included foreign currency holdings. */
export function profileSum(values: (number | null)[]) {
  let total = 0;
  for (const value of values) {
    if (value === null || !Number.isSafeInteger(value) || !Number.isSafeInteger(total + value)) return null;
    total += value;
  }
  return total;
}
