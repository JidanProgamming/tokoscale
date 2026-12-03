// Centralized deterministic financial calculations & formatting for TokoScale
// All monetary values are handled in integer IDR (Rupiah) where possible.

export function formatIDR(amount: number | string | null | undefined): string {
  const num = typeof amount === 'string' ? Number(amount) : (amount ?? 0);
  if (!Number.isFinite(num)) return 'Rp0';
  const rounded = Math.round(num);
  const absFormatted = new Intl.NumberFormat('id-ID').format(Math.abs(rounded));
  return rounded < 0 ? `-Rp${absFormatted}` : `Rp${absFormatted}`;
}

export function formatNumberID(num: number | null | undefined): string {
  if (num === null || num === undefined || !Number.isFinite(num)) return '0';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(num);
}

export function formatDateID(dateStr: string | Date | null | undefined): string {
  if (!dateStr) return '-';
  const d = typeof dateStr === 'string' ? new Date(dateStr + (dateStr.length === 10 ? 'T00:00:00' : '')) : dateStr;
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(d);
}

export function formatShortDateID(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr + (dateStr.length === 10 ? 'T00:00:00' : ''));
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(d);
}

export function getTodayJakartaISO(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '11';
  const day = parts.find((p) => p.type === 'day')?.value ?? '20';
  return `${year}-${month}-${day}`;
}

export function addDaysISO(baseISO: string, deltaDays: number): string {
  const d = new Date(`${baseISO}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export interface HppCalculationInput {
  productionQuantity: number;
  items: Array<{ quantity: number; unitPrice: number }>;
  packagingCost: number;
  laborCost: number;
  operationalCost: number;
  otherCost: number;
}

export function calculateHPP(input: HppCalculationInput) {
  const qty = Math.max(1, Math.round(input.productionQuantity || 1));
  const materialsCost = input.items.reduce((sum, item) => {
    const lineCost = Math.round((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0));
    return sum + Math.max(0, lineCost);
  }, 0);
  const packagingCost = Math.max(0, Math.round(input.packagingCost || 0));
  const laborCost = Math.max(0, Math.round(input.laborCost || 0));
  const operationalCost = Math.max(0, Math.round(input.operationalCost || 0));
  const otherCost = Math.max(0, Math.round(input.otherCost || 0));
  const totalCost = materialsCost + packagingCost + laborCost + operationalCost + otherCost;
  const costPerUnit = Math.round(totalCost / qty);

  return {
    productionQuantity: qty,
    materialsCost,
    packagingCost,
    laborCost,
    operationalCost,
    otherCost,
    totalCost,
    costPerUnit,
  };
}

export interface SellingPriceInput {
  hppPerUnit: number;
  extraCostPerUnit: number;
  mode: 'markup' | 'margin';
  targetPercent: number;
  plannedDiscountPercent: number;
  platformFeePercent: number;
  paymentFeePercent: number;
}

export function calculateSellingPrice(input: SellingPriceInput) {
  const baseHpp = Math.max(0, Math.round(input.hppPerUnit || 0));
  const extraCost = Math.max(0, Math.round(input.extraCostPerUnit || 0));
  const effectiveCost = baseHpp + extraCost;
  const pct = Math.max(0, Number(input.targetPercent) || 0);
  const feeRatio = Math.min(
    0.85,
    Math.max(0, ((Number(input.platformFeePercent) || 0) + (Number(input.paymentFeePercent) || 0)) / 100)
  );
  const discountRatio = Math.min(0.9, Math.max(0, (Number(input.plannedDiscountPercent) || 0) / 100));

  let netTargetPrice = effectiveCost;
  if (input.mode === 'markup') {
    netTargetPrice = Math.round(effectiveCost * (1 + pct / 100));
  } else {
    const marginRatio = Math.min(0.95, pct / 100);
    netTargetPrice = marginRatio >= 1 ? effectiveCost : Math.round(effectiveCost / (1 - marginRatio));
  }

  // Account for platform & payment fees taken from selling price
  const priceAfterFees = feeRatio < 0.99 ? Math.round(netTargetPrice / (1 - feeRatio)) : netTargetPrice;
  // Listed price before planned discount
  const recommendedPrice = discountRatio < 0.99 ? Math.round(priceAfterFees / (1 - discountRatio)) : priceAfterFees;

  const actualSellingNet = Math.round(recommendedPrice * (1 - discountRatio) * (1 - feeRatio));
  const profitPerUnit = actualSellingNet - effectiveCost;
  const actualMarginPercent = actualSellingNet > 0 ? (profitPerUnit / actualSellingNet) * 100 : 0;
  const actualMarkupPercent = effectiveCost > 0 ? (profitPerUnit / effectiveCost) * 100 : 0;
  const minBreakEvenPrice =
    1 - discountRatio - feeRatio > 0.01
      ? Math.ceil(effectiveCost / ((1 - discountRatio) * (1 - feeRatio)))
      : effectiveCost;

  return {
    effectiveCost,
    recommendedPrice,
    netSellingPrice: priceAfterFees,
    profitPerUnit,
    actualMarginPercent: Number(actualMarginPercent.toFixed(1)),
    actualMarkupPercent: Number(actualMarkupPercent.toFixed(1)),
    minBreakEvenPrice,
  };
}

export function calculateProfitAndMargin(params: {
  revenue: number;
  cogs: number;
  operatingExpenses: number;
  marketingExpenses?: number;
  platformExpenses?: number;
  otherExpenses?: number;
}) {
  const revenue = Math.max(0, Math.round(params.revenue || 0));
  const cogs = Math.max(0, Math.round(params.cogs || 0));
  const opEx =
    Math.max(0, Math.round(params.operatingExpenses || 0)) +
    Math.max(0, Math.round(params.marketingExpenses || 0)) +
    Math.max(0, Math.round(params.platformExpenses || 0)) +
    Math.max(0, Math.round(params.otherExpenses || 0));

  const grossProfit = revenue - cogs;
  const netProfit = grossProfit - opEx;
  const grossMargin = revenue > 0 ? Number(((grossProfit / revenue) * 100).toFixed(1)) : 0;
  const netMargin = revenue > 0 ? Number(((netProfit / revenue) * 100).toFixed(1)) : 0;

  return {
    revenue,
    cogs,
    grossProfit,
    operatingExpenses: opEx,
    netProfit,
    grossMargin,
    netMargin,
  };
}
