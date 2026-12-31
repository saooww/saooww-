/** Only payment coverage is shown here. Actual income can exceed the
 * contract or belong to a different calendar month. */
export function IncomeStack({ expected, covered }: { expected: number; covered: number }) {
  if (expected <= 0) return null;
  const width = Math.max(0, Math.min(1, covered / expected)) * 100;
  return <div className="income-meter" aria-hidden="true">
    <span style={{width: width + "%"}} />
  </div>;
}
