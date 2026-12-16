/**
 * Amortization schedule — month-by-month breakdown of EMI into principal
 * and interest components, with running balance and totals.
 */

export interface AmortizationEntry {
  month: number;           // 1-based month number
  payment: number;         // Total EMI paid this month
  principal: number;       // Principal portion of this month's payment
  interest: number;        // Interest portion of this month's payment
  balance: number;         // Remaining loan balance after this payment
  cumulativePrincipal: number; // Total principal paid to date
  cumulativeInterest: number;  // Total interest paid to date
}

export interface AmortizationResult {
  entries: AmortizationEntry[];
  monthlyEmi: number;
  totalInterest: number;
  totalPrincipal: number;
  totalAmount: number;
  payoffMonth: number;
  principalPaidByYear: Record<number, number>; // year -> principal paid
  interestPaidByYear: Record<number, number>;  // year -> interest paid
}

export function generateAmortizationSchedule(
  principal: number,
  annualRate: number,
  tenureYears: number,
  startMonth = 1,
  startYear = new Date().getFullYear(),
): AmortizationResult {
  if (principal <= 0 || annualRate <= 0 || tenureYears <= 0) {
    return {
      entries: [],
      monthlyEmi: 0,
      totalInterest: 0,
      totalPrincipal: 0,
      totalAmount: 0,
      payoffMonth: 0,
      principalPaidByYear: {},
      interestPaidByYear: {},
    };
  }

  const monthlyRate = annualRate / 12 / 100;
  const tenureMonths = tenureYears * 12;

  const emi =
    (principal * monthlyRate * Math.pow(1 + monthlyRate, tenureMonths)) /
    (Math.pow(1 + monthlyRate, tenureMonths) - 1);

  const entries: AmortizationEntry[] = [];
  let balance = principal;
  let cumulativePrincipal = 0;
  let cumulativeInterest = 0;
  let totalInterest = 0;
  let totalPrincipal = 0;
  const principalPaidByYear: Record<number, number> = {};
  const interestPaidByYear: Record<number, number> = {};

  for (let month = 1; month <= tenureMonths; month++) {
    const interestForMonth = balance * monthlyRate;
    const principalForMonth = emi - interestForMonth;

    // Last month adjustment: don't overpay
    let actualPrincipal = principalForMonth;
    let actualPayment = emi;
    if (balance + interestForMonth < emi) {
      actualPrincipal = balance;
      actualPayment = balance + interestForMonth;
    }

    balance -= actualPrincipal;
    cumulativePrincipal += actualPrincipal;
    cumulativeInterest += interestForMonth;
    totalInterest += interestForMonth;
    totalPrincipal += actualPrincipal;

    const year = startYear + Math.floor((month - 1) / 12);
    principalPaidByYear[year] = (principalPaidByYear[year] || 0) + actualPrincipal;
    interestPaidByYear[year] = (interestPaidByYear[year] || 0) + interestForMonth;

    entries.push({
      month: startMonth + month - 1,
      payment: actualPayment,
      principal: actualPrincipal,
      interest: interestForMonth,
      balance: Math.max(0, balance),
      cumulativePrincipal,
      cumulativeInterest,
    });

    if (balance <= 0) break;
  }

  return {
    entries,
    monthlyEmi: emi,
    totalInterest,
    totalPrincipal,
    totalAmount: totalPrincipal + totalInterest,
    payoffMonth: entries.length,
    principalPaidByYear,
    interestPaidByYear,
  };
}

export function formatCurrency(amount: number): string {
  if (amount >= 10000000) {
    return `₹${(amount / 10000000).toFixed(2)} Cr`;
  }
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(2)} L`;
  }
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatMonthYear(month: number, year: number): string {
  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${monthNames[month - 1]} ${year}`;
}
