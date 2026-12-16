/**
 * Property comparison utilities — side-by-side comparison of projects
 * with scoring, EMI estimation, and pros/cons analysis.
 */

import type { Project } from '@/types/api';
import { calculateEMI } from '@/lib/emi';

export interface ComparisonColumn {
  project: Project;
  emi: number;              // Estimated monthly EMI (80% LTV)
  pricePerSqFt: number | null;
  amenitiesCount: number;
  possessionYear: number | null;
  score: number;            // 0-100 composite score
  pros: string[];
  cons: string[];
}

export interface ComparisonResult {
  columns: ComparisonColumn[];
  bestValue: Project | null;      // Best price per sq ft
  bestAmenities: Project | null;  // Most amenities
  earliestPossession: Project | null;
  lowestEMI: Project | null;
}

const DEFAULT_DOWN_PAYMENT_PERCENT = 20;
const DEFAULT_INTEREST_RATE = 8.5;
const DEFAULT_TENURE_YEARS = 20;

function getPossessionYear(project: Project): number | null {
  if (!project.possession_date) return null;
  const d = new Date(project.possession_date);
  return Number.isNaN(d.getTime()) ? null : d.getFullYear();
}

function scoreProject(
  project: Project,
  emi: number,
  pricePerSqFt: number | null,
  allColumns: ComparisonColumn[],
): { score: number; pros: string[]; cons: string[] } {
  const pros: string[] = [];
  const cons: string[] = [];
  let score = 50; // base

  // Amenities score (0-20)
  const amenityCount = project.amenities.length;
  if (amenityCount >= 6) {
    score += 15;
    pros.push('Rich amenity package');
  } else if (amenityCount >= 3) {
    score += 8;
    pros.push('Good amenity selection');
  } else if (amenityCount === 0) {
    score -= 10;
    cons.push('No listed amenities');
  }

  // Price competitiveness (0-25)
  const ppSfValues = allColumns.map((c) => c.pricePerSqFt).filter((v): v is number => v !== null);
  if (pricePerSqFt !== null && ppSfValues.length > 1) {
    const minPPSF = Math.min(...ppSfValues);
    const maxPPSF = Math.max(...ppSfValues);
    const range = maxPPSF - minPPSF;
    if (range === 0) {
      score += 12;
    } else if (pricePerSqFt <= minPPSF + range * 0.33) {
      score += 15;
      pros.push('Competitive pricing');
    } else if (pricePerSqFt >= maxPPSF - range * 0.33) {
      score -= 10;
      cons.push('Premium pricing');
    }
  }

  // Possession timeline (0-20)
  const possessionYear = getPossessionYear(project);
  const currentYear = new Date().getFullYear();
  if (possessionYear) {
    const yearsOut = possessionYear - currentYear;
    if (yearsOut <= 2) {
      score += 15;
      pros.push('Near-term possession');
    } else if (yearsOut <= 4) {
      score += 10;
      pros.push('Mid-term possession');
    } else if (yearsOut > 6) {
      score -= 5;
      cons.push('Long wait for possession');
    }
  } else {
    cons.push('Possession date not announced');
  }

  // EMI affordability (0-15)
  const emiValues = allColumns.map((c) => c.emi).filter((v) => v > 0);
  if (emiValues.length > 1) {
    const minEMI = Math.min(...emiValues);
    if (emi <= minEMI * 1.1) {
      score += 10;
      pros.push('Affordable EMI');
    } else if (emi > minEMI * 1.5) {
      score -= 5;
      cons.push('Higher EMI burden');
    }
  }

  // Status
  if (project.status === 'sold_out') {
    score -= 20;
    cons.push('Project is sold out');
  } else if (project.status === 'draft') {
    score -= 15;
    cons.push('Project not yet launched');
  } else {
    pros.push('Active project');
  }

  // Clamp score
  score = Math.max(0, Math.min(100, score));

  return { score, pros, cons };
}

export function compareProjects(
  projects: Project[],
  downPaymentPercent = DEFAULT_DOWN_PAYMENT_PERCENT,
  interestRate = DEFAULT_INTEREST_RATE,
  tenureYears = DEFAULT_TENURE_YEARS,
): ComparisonResult {
  const columns: ComparisonColumn[] = projects.map((project) => {
    const startingPrice = project.starting_price ? Number(project.starting_price) : 0;
    const loanAmount = startingPrice * (1 - downPaymentPercent / 100);
    const emi = calculateEMI(loanAmount, interestRate, tenureYears).monthlyEmi;

    // Estimate price per sq ft — use a typical area if not available
    // We don't have area on Project level, so approximate from price
    const pricePerSqFt = startingPrice > 0 ? startingPrice / 1500 : null; // assume 1500 sq ft typical

    return {
      project,
      emi,
      pricePerSqFt,
      amenitiesCount: project.amenities.length,
      possessionYear: getPossessionYear(project),
      score: 0,
      pros: [],
      cons: [],
    };
  });

  // Score each column relative to others
  columns.forEach((col) => {
    const { score, pros, cons } = scoreProject(
      col.project,
      col.emi,
      col.pricePerSqFt,
      columns,
    );
    col.score = score;
    col.pros = pros;
    col.cons = cons;
  });

  const sorted = [...columns].sort((a, b) => b.score - a.score);

  const bestValue =
    columns.reduce((best, c) =>
      c.pricePerSqFt !== null && (!best || c.pricePerSqFt < best.pricePerSqFt!) ? c : best,
      null as ComparisonColumn | null,
    )?.project ?? null;

  const bestAmenities = columns.reduce((best, c) =>
    c.amenitiesCount > (best?.amenitiesCount ?? -1) ? c : best,
    null as ComparisonColumn | null,
  )?.project ?? null;

  const earliestPossession =
    columns
      .filter((c) => c.possessionYear !== null)
      .sort((a, b) => (a.possessionYear ?? 9999) - (b.possessionYear ?? 9999))[0]?.project ??
    null;

  const lowestEMI =
    columns.reduce((best, c) => (c.emi < (best?.emi ?? Infinity) ? c : best), null as ComparisonColumn | null)
      ?.project ?? null;

  return {
    columns: sorted,
    bestValue,
    bestAmenities,
    earliestPossession,
    lowestEMI,
  };
}

export function getComparisonBadge(score: number): {
  label: string;
  color: string;
} {
  if (score >= 80) return { label: 'Excellent', color: '#16A34A' };
  if (score >= 65) return { label: 'Good', color: '#4ADE80' };
  if (score >= 50) return { label: 'Fair', color: '#D97706' };
  return { label: 'Poor', color: '#DC2626' };
}

export function getPropertyTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    luxury_apartment: 'Luxury Apartment',
    villa: 'Villa',
    premium_residence: 'Premium Residence',
    waterfront: 'Waterfront',
  };
  return labels[type] ?? type;
}
