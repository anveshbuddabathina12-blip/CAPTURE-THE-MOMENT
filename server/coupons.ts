export interface CouponDefinition {
  code: string;
  label: string;
  description: string;
  type: 'percent' | 'flat_inr';
  value: number;
  minOrderUsd: number;
  maxDiscountUsd?: number;
  categories?: string[];
}

export interface AppliedCouponResult {
  code: string;
  label: string;
  originalPriceUsd: number;
  discountAmountUsd: number;
  finalPriceUsd: number;
  discountInr: number;
}

export const USDT_TO_INR_RATE = 92.5;

export const STUDIO_COUPONS: CouponDefinition[] = [
  {
    code: 'WELCOME10',
    label: '10% off any session',
    description: 'Enjoy 10% off your wedding, portrait, event, or family booking.',
    type: 'percent',
    value: 10,
    minOrderUsd: 0,
    maxDiscountUsd: 600,
  },
  {
    code: 'FESTIVE15',
    label: '15% off Weddings & Events',
    description: 'Seasonal offer for Weddings and Cultural Events.',
    type: 'percent',
    value: 15,
    minOrderUsd: 500,
    maxDiscountUsd: 900,
    categories: ['Weddings', 'Events'],
  },
  {
    code: 'HERITAGE20',
    label: '20% off Grand Packages',
    description: '20% savings on full-day bookings of ₹1,38,750 or more.',
    type: 'percent',
    value: 20,
    minOrderUsd: 1500,
    maxDiscountUsd: 1200,
  },
  {
    code: 'SAVE5000',
    label: '₹5,000 flat off',
    description: 'Instant ₹5,000 discount on bookings of ₹37,000 or more.',
    type: 'flat_inr',
    value: 5000,
    minOrderUsd: 400,
  },
  {
    code: 'FAMILY12',
    label: '12% off Portraits & Family',
    description: 'Special savings for Family, Portrait, and Birthday shoots.',
    type: 'percent',
    value: 12,
    minOrderUsd: 0,
    maxDiscountUsd: 400,
    categories: ['Family', 'Portraits', 'Birthdays'],
  },
];

export function evaluateCoupon(
  rawCode: string,
  originalPriceUsd: number,
  category: string
): { ok: true; applied: AppliedCouponResult } | { ok: false; error: string } {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) {
    return { ok: false, error: 'Please enter a coupon code.' };
  }

  const def = STUDIO_COUPONS.find((c) => c.code === code);
  if (!def) {
    return {
      ok: false,
      error: `Coupon "${code}" is not valid. Try WELCOME10, FESTIVE15, HERITAGE20, SAVE5000, or FAMILY12.`,
    };
  }

  if (def.categories && !def.categories.includes(category)) {
    return {
      ok: false,
      error: `Coupon ${def.code} applies to ${def.categories.join(', ')} packages only.`,
    };
  }

  if (originalPriceUsd < def.minOrderUsd) {
    const minInr = Math.round(def.minOrderUsd * USDT_TO_INR_RATE).toLocaleString('en-IN');
    return {
      ok: false,
      error: `Coupon ${def.code} requires a minimum booking value of ₹${minInr}.`,
    };
  }

  let rawDiscountUsd =
    def.type === 'percent'
      ? (originalPriceUsd * def.value) / 100
      : def.value / USDT_TO_INR_RATE;

  if (def.maxDiscountUsd !== undefined) {
    rawDiscountUsd = Math.min(rawDiscountUsd, def.maxDiscountUsd);
  }

  // Round to nearest whole unit while ensuring payable total stays >= 1
  const discountAmountUsd = Math.min(
    Math.max(1, Math.round(rawDiscountUsd)),
    Math.max(0, Math.round(originalPriceUsd) - 1)
  );
  const finalPriceUsd = Math.max(1, Math.round(originalPriceUsd) - discountAmountUsd);
  const discountInr = Math.round(discountAmountUsd * USDT_TO_INR_RATE);

  return {
    ok: true,
    applied: {
      code: def.code,
      label: def.label,
      originalPriceUsd: Math.round(originalPriceUsd),
      discountAmountUsd,
      finalPriceUsd,
      discountInr,
    },
  };
}
