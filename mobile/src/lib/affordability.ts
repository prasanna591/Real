/**
 * Affordability calculator — determines how much property a buyer can afford
 * based on monthly income, existing obligations, down payment, and loan terms.
 *
 * Uses the standard "28/36 rule" as a guideline:
 * - Housing expense (EMI + tax + insurance) should be ≤ 28% of gross monthly income
 * - Total debt (housing + other obligations) should be ≤ 36% of gross monthly income
 */

export interface AffordabilityInputs {
  monthlyIncome: number;        // Gross monthly income (₹)
  monthlyObligations: number;   // Existing EMIs/loans (₹)
  downPayment: number;          // Down payment amount (₹)
  annualInterestRate: number;   // Loan interest rate % p.a.
  tenureYears: number;          // Loan tenure in years
  propertyTaxPercent?: number;  // Annual property tax % of property value (default 1%)
  insurancePercent?: number;    // Annual insurance % of property value (default 0.5%)
  maintenancePercent?: number;  // Annual maintenance % of property value (default 1%)
}

export interface AffordabilityResult {
  maxPropertyValue: number;     // Maximum property price affordable
  maxLoanAmount: number;        // Maximum loan amount
  monthlyEMI: number;           // Monthly EMI at max property value
  monthlyHousingExpense: number; // EMI + tax + insurance + maintenance
  monthlyIncome: number;
  housingExpenseRatio: number;  // Housing expense / income
  totalDebtRatio: number;       // Total debt / income
  downPayment: number;
  totalUpfrontCost: number;     // Down payment + closing costs estimate
  affordable: boolean;          // Whether the target is affordable
  warnings: string[];
}

const DEFAULT_PROPERTY_TAX_PERCENT = 1;
const DEFAULT_INSURANCE_PERCENT = 0.5;
const DEFAULT_MAINTENANCE_PERCENT = 1;
const MAX_HOUSING_RATIO = 28;   // 28% of income
const MAX_TOTAL_DEBT_RATIO = 36; // 36% of income
const CLOSING_COST_PERCENT = 2; // 2% of property value

/**
 * Standard amortization EMI calculation.
 */
function calculateEMI(principal: number, annualRate: number, tenureYears: number): {
  monthlyEmi: number;
  monthlyRate: number;
  tenureMonths: number;
} {
  if (principal <= 0 || annualRate <= 0 || tenureYears <= 0) {
    return { monthlyEmi: 0, monthlyRate: 0, tenureMonths: 0 };
  }
  const monthlyRate = annualRate / 12 / 100;
  const tenureMonths = tenureYears * 12;
  const emi =
    (principal * monthlyRate * Math.pow(1 + monthlyRate, tenureMonths)) /
    (Math.pow(1 + monthlyRate, tenureMonths) - 1);
  return { monthlyEmi: emi, monthlyRate, tenureMonths };
}

export function calculateAffordability(inputs: AffordabilityInputs): AffordabilityResult {
  const {
    monthlyIncome,
    monthlyObligations,
    downPayment,
    annualInterestRate,
    tenureYears,
    propertyTaxPercent = DEFAULT_PROPERTY_TAX_PERCENT,
    insurancePercent = DEFAULT_INSURANCE_PERCENT,
    maintenancePercent = DEFAULT_MAINTENANCE_PERCENT,
  } = inputs;

  const warnings: string[] = [];

  // Max housing expense allowed by 28% rule
  const maxHousingExpense = (monthlyIncome * MAX_HOUSING_RATIO) / 100;
  // Max total debt allowed by 36% rule
  const maxTotalDebt = (monthlyIncome * MAX_TOTAL_DEBT_RATIO) / 100;
  // Max EMI after accounting for other obligations (36% rule)
  const maxEMIByDebtRatio = maxTotalDebt - monthlyObligations;

  // The EMI is constrained by both rules
  const maxAllowableEMI = Math.min(maxHousingExpense, maxEMIByDebtRatio);

  if (maxAllowableEMI <= 0) {
    return {
      maxPropertyValue: 0,
      maxLoanAmount: 0,
      monthlyEMI: 0,
      monthlyHousingExpense: 0,
      monthlyIncome,
      housingExpenseRatio: 0,
      totalDebtRatio: monthlyObligations > 0 ? (monthlyObligations / monthlyIncome) * 100 : 0,
      downPayment,
      totalUpfrontCost: 0,
      affordable: false,
      warnings: [
        'Your current obligations exceed the recommended debt-to-income ratio.',
        'Consider paying down existing loans before taking a housing loan.',
      ],
    };
  }

  // Annual ownership cost as % of property value (tax + insurance + maintenance)
  const annualOwnershipPercent =
    propertyTaxPercent + insurancePercent + maintenancePercent;
  const monthlyOwnershipPercent = annualOwnershipPercent / 12 / 100;

  // Solve for max loan amount where:
  // EMI(loan) + monthlyOwnershipPercent * propertyValue <= maxAllowableEMI
  // propertyValue = loan + downPayment
  // EMI(loan) + monthlyOwnershipPercent * (loan + downPayment) = maxAllowableEMI
  // EMI(loan) ≈ loan * (monthlyRate / (1 - (1+monthlyRate)^-tenureMonths))
  // Let factor = monthlyRate / (1 - (1+monthlyRate)^-tenureMonths)
  // EMI = loan * factor
  // loan * factor + monthlyOwnershipPercent * loan + monthlyOwnershipPercent * downPayment = maxAllowableEMI
  // loan * (factor + monthlyOwnershipPercent) = maxAllowableEMI - monthlyOwnershipPercent * downPayment
  // loan = (maxAllowableEMI - monthlyOwnershipPercent * downPayment) / (factor + monthlyOwnershipPercent)

  const { monthlyRate, tenureMonths } = calculateEMI(1, annualInterestRate, tenureYears);
  const emiFactor =
    monthlyRate / (1 - Math.pow(1 + monthlyRate, -tenureMonths));

  const numerator = maxAllowableEMI - monthlyOwnershipPercent * downPayment;
  const denominator = emiFactor + monthlyOwnershipPercent;

  let maxLoanAmount = numerator / denominator;
  if (maxLoanAmount < 0) maxLoanAmount = 0;

  const maxPropertyValue = maxLoanAmount + downPayment;
  const monthlyEMI = calculateEMI(maxLoanAmount, annualInterestRate, tenureYears).monthlyEmi;
  const monthlyOwnershipCost = monthlyOwnershipPercent * maxPropertyValue;
  const monthlyHousingExpense = monthlyEMI + monthlyOwnershipCost;

  const housingExpenseRatio = (monthlyHousingExpense / monthlyIncome) * 100;
  const totalDebtRatio = ((monthlyHousingExpense + monthlyObligations) / monthlyIncome) * 100;

  const closingCost = (CLOSING_COST_PERCENT / 100) * maxPropertyValue;
  const totalUpfrontCost = downPayment + closingCost;

  if (housingExpenseRatio > MAX_HOUSING_RATIO) {
    warnings.push(
      `Housing expense (${housingExpenseRatio.toFixed(1)}%) exceeds the recommended ${MAX_HOUSING_RATIO}% of income.`,
    );
  }
  if (totalDebtRatio > MAX_TOTAL_DEBT_RATIO) {
    warnings.push(
      `Total debt (${totalDebtRatio.toFixed(1)}%) exceeds the recommended ${MAX_TOTAL_DEBT_RATIO}% of income.`,
    );
  }
  if (downPayment < maxPropertyValue * 0.1) {
    warnings.push(
      'Down payment is less than 10% of property value. Consider increasing it to reduce loan burden.',
    );
  }
  if (maxPropertyValue === 0) {
    warnings.push(
      'No affordable property value found with current inputs. Increase income or reduce obligations.',
    );
  }

  return {
    maxPropertyValue,
    maxLoanAmount,
    monthlyEMI,
    monthlyHousingExpense,
    monthlyIncome,
    housingExpenseRatio,
    totalDebtRatio,
    downPayment,
    totalUpfrontCost,
    affordable: maxPropertyValue > 0 && totalDebtRatio <= MAX_TOTAL_DEBT_RATIO,
    warnings,
  };
}
