// Rupee amounts as the UI shows them: "Free" for zero, Indian digit grouping otherwise.
export const formatAmount = (value: number | string) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return `₹${value}`;
  if (amount === 0) return "Free";
  return `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
};
