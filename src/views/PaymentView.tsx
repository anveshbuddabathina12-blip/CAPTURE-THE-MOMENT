import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Lock,
  MapPin,
  QrCode,
  ShieldCheck,
  Smartphone,
  Tag,
  X,
} from 'lucide-react';
import {
  api,
  computeEndTime,
  formatCurrency,
  formatDurationLabel,
  formatInr,
  formatReadableDate,
  toInrAmount,
} from '../lib/api';
import type { BookingRecord, CouponInfo, PaymentMethod } from '../types';

interface PaymentViewProps {
  booking: BookingRecord;
  token: string;
  merchantUpiId?: string;
  onApplyCoupon?: (booking: BookingRecord, code: string) => Promise<BookingRecord>;
  onPayBooking?: (
    booking: BookingRecord,
    payload: Parameters<typeof api.payBooking>[2]
  ) => Promise<BookingRecord>;
  onBookingUpdated?: (booking: BookingRecord) => void;
  onPaid: (booking: BookingRecord) => void;
  onPayLater: () => void;
}

const PAYMENT_METHODS: {
  id: PaymentMethod;
  label: string;
  subtitle: string;
  icon: typeof Smartphone;
}[] = [
  { id: 'upi_qr', label: 'UPI QR Code', subtitle: 'Scan with any UPI app', icon: QrCode },
  { id: 'upi', label: 'UPI ID', subtitle: 'GPay, PhonePe, Paytm, BHIM', icon: Smartphone },
  { id: 'credit_card', label: 'Credit Card', subtitle: 'Visa, Mastercard, RuPay, Amex', icon: CreditCard },
  { id: 'debit_card', label: 'Debit Card', subtitle: 'All major Indian bank cards', icon: CreditCard },
  { id: 'net_banking', label: 'Net Banking', subtitle: '12 major Indian banks', icon: Building2 },
];

const UPI_APPS = ['Google Pay', 'PhonePe', 'Paytm', 'BHIM'] as const;

const POPULAR_BANKS = [
  'HDFC Bank',
  'ICICI Bank',
  'State Bank of India',
  'Axis Bank',
  'Kotak Mahindra Bank',
  'Punjab National Bank',
] as const;

const ALL_BANKS = [
  ...POPULAR_BANKS,
  'Bank of Baroda',
  'Canara Bank',
  'IndusInd Bank',
  'IDFC FIRST Bank',
  'Yes Bank',
  'Union Bank of India',
] as const;

function formatCardNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiry(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

function detectCardBrand(digits: string): string {
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^(34|37)/.test(digits)) return 'American Express';
  if (/^(60|65|81|82|508)/.test(digits)) return 'RuPay';
  return 'Card';
}

function passesLuhn(digits: string): boolean {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function isValidExpiry(expiry: string): boolean {
  const match = expiry.match(/^(\d{2})\/(\d{2})$/);
  if (!match) return false;
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  if (month < 1 || month > 12) return false;
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  return year > currentYear || (year === currentYear && month >= currentMonth);
}

export function PaymentView({
  booking,
  token,
  merchantUpiId = 'capturingmoments@okaxis',
  onApplyCoupon,
  onPayBooking,
  onBookingUpdated,
  onPaid,
  onPayLater,
}: PaymentViewProps) {
  const [method, setMethod] = useState<PaymentMethod>('upi_qr');

  // Coupon state
  const [availableCoupons, setAvailableCoupons] = useState<CouponInfo[]>([]);
  const [couponInput, setCouponInput] = useState(booking.couponCode || '');
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState('');

  // UPI state
  const [upiApp, setUpiApp] = useState<string>(UPI_APPS[0]);
  const [upiId, setUpiId] = useState('');
  const [utr, setUtr] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Card state (never transmitted raw; only masked last4/brand/holder sent after local validation)
  const [cardHolder, setCardHolder] = useState(booking.userName || '');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');

  // Net Banking state
  const [bankName, setBankName] = useState<string>(POPULAR_BANKS[0]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getCoupons()
      .then((res) => setAvailableCoupons(res.coupons))
      .catch(() => setAvailableCoupons([]));
  }, []);

  useEffect(() => {
    setCouponInput(booking.couponCode || '');
  }, [booking.couponCode]);

  const handleApplyCoupon = async (rawCode?: string) => {
    const code = (rawCode ?? couponInput).trim().toUpperCase();
    setCouponError('');
    if (!code) {
      setCouponError('Please enter a coupon code.');
      return;
    }
    setCouponInput(code);
    setCouponLoading(true);
    try {
      const updated = onApplyCoupon
        ? await onApplyCoupon(booking, code)
        : (await api.applyBookingCoupon(token, booking.id, code)).booking;
      onBookingUpdated?.(updated);
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Unable to apply coupon.');
    } finally {
      setCouponLoading(false);
    }
  };

  const handleRemoveCoupon = async () => {
    setCouponError('');
    setCouponLoading(true);
    try {
      const updated = onApplyCoupon
        ? await onApplyCoupon(booking, '')
        : (await api.applyBookingCoupon(token, booking.id, '')).booking;
      setCouponInput('');
      onBookingUpdated?.(updated);
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Unable to remove coupon.');
    } finally {
      setCouponLoading(false);
    }
  };

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(merchantUpiId);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const cardDigits = cardNumber.replace(/\D/g, '');
  const detectedBrand = detectCardBrand(cardDigits);
  const isCardMethod = method === 'credit_card' || method === 'debit_card';

  const handleMethodChange = (next: PaymentMethod) => {
    setMethod(next);
    setError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const payableInr = toInrAmount(booking.priceUsd);
    let payload: Parameters<typeof api.payBooking>[2];

    if (method === 'upi_qr') {
      const cleanedUtr = utr.replace(/\s+/g, '').trim();
      if (cleanedUtr && !/^\d{12}$/.test(cleanedUtr)) {
        setError('UTR reference number must be 12 digits, or leave it blank for demo confirmation.');
        return;
      }
      payload = { method: 'upi_qr', utr: cleanedUtr || undefined };
    } else if (method === 'upi') {
      const normalized = upiId.trim().toLowerCase();
      if (!/^[a-z0-9._-]{2,64}@[a-z0-9.-]{2,32}$/.test(normalized)) {
        setError('Please enter a valid UPI ID (for example, name@okaxis or name@ybl).');
        return;
      }
      payload = { method: 'upi', upiId: normalized, upiApp };
    } else if (isCardMethod) {
      const holder = cardHolder.trim();
      if (holder.length < 2) {
        setError('Please enter the name printed on your card.');
        return;
      }
      if (cardDigits.length < 13 || cardDigits.length > 16 || !passesLuhn(cardDigits)) {
        setError('Please enter a valid card number.');
        return;
      }
      if (!isValidExpiry(cardExpiry)) {
        setError('Please enter a valid future expiry date (MM/YY).');
        return;
      }
      if (!/^\d{3,4}$/.test(cardCvv.trim())) {
        setError('Please enter a valid 3- or 4-digit CVV.');
        return;
      }
      // Send only masked verification summary; full card number & CVV never leave the browser
      payload = {
        method,
        cardLast4: cardDigits.slice(-4),
        cardBrand: detectedBrand,
        cardHolder: holder,
      };
    } else {
      if (!bankName) {
        setError('Please choose your bank to continue.');
        return;
      }
      payload = { method: 'net_banking', bankName };
    }

    payload = { ...payload, expectedAmountInr: payableInr };

    setSubmitting(true);
    try {
      const paidBooking = onPayBooking
        ? await onPayBooking(booking, payload)
        : (await api.payBooking(token, booking.id, payload)).booking;
      // Clear sensitive card fields from component state immediately
      setCardNumber('');
      setCardExpiry('');
      setCardCvv('');
      onPaid(paidBooking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete payment right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const payableInr = toInrAmount(booking.priceUsd);
  const formattedTotal = formatInr(payableInr);
  const activeMethodMeta = PAYMENT_METHODS.find((m) => m.id === method) ?? PAYMENT_METHODS[0];
  const wasRejected =
    booking.paymentStatus === 'Paid' && booking.payment?.verificationStatus === 'Rejected';

  return (
    <div className="animate-view-enter max-w-[1160px] mx-auto px-6 py-12 lg:py-16 space-y-8">
      <div className="space-y-3 max-w-2xl">
        <button
          type="button"
          onClick={onPayLater}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Skip for now (pay later)
        </button>
        <p className="text-xs font-medium text-[#71717A] dark:text-[#8B8B96]">
          Step 2 of 2 · Payment Checkout · {booking.referenceCode}
        </p>
        <h1 className="font-editorial text-4xl md:text-5xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tracking-tight leading-tight">
          Complete your payment
        </h1>
        <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
          Your session slot is held as pending. Pay via UPI, Credit Card, Debit Card, or Net Banking so the photographer can verify and confirm your booking.
        </p>
        {wasRejected && (
          <div
            role="alert"
            className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 rounded-lg px-4 py-3"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="font-medium">Previous payment verification was rejected</p>
              <p>
                {booking.payment?.verificationNote ||
                  'Please submit your payment details again ensuring the amount matches your selected package total.'}
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Payment methods column */}
        <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-6">
          {/* Method selector grid */}
          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">
              Choose payment method
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PAYMENT_METHODS.map((item) => {
                const Icon = item.icon;
                const active = method === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleMethodChange(item.id)}
                    className={`p-4 text-left border rounded-xl transition-colors flex items-start gap-3 cursor-pointer ${
                      active
                        ? 'border-[#0D0D0F] dark:border-white bg-[#F7F7F8] dark:bg-[#1C1C21]'
                        : 'border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] hover:border-[#A1A1AA] dark:hover:border-[#52525B]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        active ? 'text-[#1D4ED8] dark:text-[#60A5FA]' : 'text-[#71717A] dark:text-[#8B8B96]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] truncate">
                          {item.label}
                        </p>
                        <span className="font-mono text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums shrink-0">
                          {formattedTotal}
                        </span>
                      </div>
                      <p className="text-xs text-[#71717A] dark:text-[#8B8B96] mt-0.5">
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Active payment method panel */}
          <div className="border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] rounded-xl p-6 space-y-5">
            {/* Exact Amount Match Header (shared across every payment method) */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30">
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <div className="text-xs leading-snug">
                  <p className="font-medium text-emerald-900 dark:text-emerald-200">
                    Selected amount matches {activeMethodMeta.label}
                  </p>
                  <p className="text-emerald-800/80 dark:text-emerald-300/80">
                    Booking total: <span className="font-mono tabular-nums">{formattedTotal}</span> · {activeMethodMeta.label} charge:{' '}
                    <span className="font-mono tabular-nums">{formattedTotal}</span>
                  </p>
                </div>
              </div>
              <span className="font-mono text-lg font-semibold text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums shrink-0">
                {formattedTotal}
              </span>
            </div>

            {method === 'upi_qr' && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">
                    Scan &amp; Pay with any UPI App
                  </h2>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">
                    Open PhonePe, Google Pay, Paytm, BHIM, or any UPI app and scan the QR code below.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-6 p-5 border border-[#E4E4E7] dark:border-[#27272A] rounded-xl bg-[#F7F7F8] dark:bg-[#1C1C21]">
                  {/* Preserve the QR image's native black background for reliable scanning in both light and dark modes */}
                  <div className="p-2 bg-black rounded-xl border border-[#E4E4E7] dark:border-[#3F3F46] shrink-0">
                    <img
                      src="/assets/aistudio/qr_14c96526.jpeg"
                      alt="PhonePe UPI payment QR code"
                      className="w-44 h-44 object-contain rounded-lg"
                    />
                  </div>

                  <div className="space-y-3 text-center sm:text-left min-w-0 flex-1">
                    <div>
                      <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Exact Payable Amount</p>
                      <p className="font-mono text-2xl font-semibold text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums">
                        {formattedTotal}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Merchant UPI ID</p>
                      <div className="inline-flex items-center gap-2 bg-white dark:bg-[#141417] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md px-3 py-1.5 max-w-full">
                        <span className="font-mono text-xs text-[#0D0D0F] dark:text-[#F4F4F5] truncate">
                          {merchantUpiId}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          aria-label="Copy merchant UPI ID"
                          className="text-[#52525B] dark:text-[#A1A1AA] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] cursor-pointer shrink-0"
                        >
                          {copiedUpi ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#71717A] dark:text-[#8B8B96]">
                      Add reference note when paying: <span className="font-mono">{booking.referenceCode}</span>
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="pay-utr" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                    12-digit UTR / Reference Number{' '}
                    <span className="font-normal text-[#71717A] dark:text-[#8B8B96]">(optional for demo)</span>
                  </label>
                  <input
                    id="pay-utr"
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    value={utr}
                    onChange={(e) => setUtr(e.target.value.replace(/\D/g, '').slice(0, 12))}
                    placeholder="Enter 12-digit UPI reference after scanning"
                    autoComplete="off"
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#1C1C21] text-[#0D0D0F] dark:text-[#F4F4F5] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                </div>
              </div>
            )}

            {method === 'upi' && (
              <>
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">
                    Pay with UPI
                  </h2>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">
                    Choose your preferred UPI app and enter your Virtual Payment Address (VPA).
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {UPI_APPS.map((app) => {
                    const active = upiApp === app;
                    return (
                      <button
                        key={app}
                        type="button"
                        onClick={() => setUpiApp(app)}
                        className={`py-2 px-3 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#0D0D0F] dark:bg-white text-white dark:text-[#0D0D0F] border-[#0D0D0F] dark:border-white'
                            : 'bg-white dark:bg-[#1C1C21] text-[#52525B] dark:text-[#A1A1AA] border-[#E4E4E7] dark:border-[#3F3F46] hover:border-[#0D0D0F] dark:hover:border-white'
                        }`}
                      >
                        {app}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="pay-upi" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                    UPI ID
                  </label>
                  <input
                    id="pay-upi"
                    type="text"
                    required
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="yourname@okaxis"
                    autoComplete="off"
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#1C1C21] text-[#0D0D0F] dark:text-[#F4F4F5] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                  <p className="text-[11px] text-[#71717A] dark:text-[#8B8B96]">
                    Common handles: @okaxis, @okhdfcbank, @ybl, @ibl, @paytm
                  </p>
                </div>
              </>
            )}

            {isCardMethod && (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="text-sm font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">
                      {method === 'credit_card' ? 'Credit Card Details' : 'Debit Card Details'}
                    </h2>
                    <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">
                      Validated locally in your browser. Only the card brand and last 4 digits are saved.
                    </p>
                  </div>
                  {cardDigits.length >= 2 && (
                    <span className="font-mono text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] shrink-0">
                      {detectedBrand}
                    </span>
                  )}
                </div>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="pay-holder" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                      Cardholder Name
                    </label>
                    <input
                      id="pay-holder"
                      type="text"
                      required
                      value={cardHolder}
                      onChange={(e) => setCardHolder(e.target.value)}
                      placeholder="Name on card"
                      autoComplete="cc-name"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#1C1C21] text-[#0D0D0F] dark:text-[#F4F4F5] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pay-number" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                      Card Number
                    </label>
                    <input
                      id="pay-number"
                      type="text"
                      inputMode="numeric"
                      required
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                      placeholder="1234 5678 9012 3456"
                      autoComplete="cc-number"
                      className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums tracking-wider border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#1C1C21] text-[#0D0D0F] dark:text-[#F4F4F5] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="pay-expiry" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                        Expiry (MM/YY)
                      </label>
                      <input
                        id="pay-expiry"
                        type="text"
                        inputMode="numeric"
                        required
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                        placeholder="08/29"
                        autoComplete="cc-exp"
                        className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#1C1C21] text-[#0D0D0F] dark:text-[#F4F4F5] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="pay-cvv" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                        CVV
                      </label>
                      <input
                        id="pay-cvv"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        required
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="•••"
                        autoComplete="cc-csc"
                        className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#1C1C21] text-[#0D0D0F] dark:text-[#F4F4F5] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            {method === 'net_banking' && (
              <>
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">
                    Net Banking
                  </h2>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">
                    Select your bank from the popular options below or choose from the full list.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {POPULAR_BANKS.map((bank) => {
                    const active = bankName === bank;
                    return (
                      <button
                        key={bank}
                        type="button"
                        onClick={() => setBankName(bank)}
                        className={`py-2.5 px-3 text-xs font-medium rounded-md border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0D0D0F] dark:bg-white text-white dark:text-[#0D0D0F] border-[#0D0D0F] dark:border-white'
                            : 'bg-white dark:bg-[#1C1C21] text-[#52525B] dark:text-[#A1A1AA] border-[#E4E4E7] dark:border-[#3F3F46] hover:border-[#0D0D0F] dark:hover:border-white'
                        }`}
                      >
                        {bank}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="pay-bank" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                    All Supported Banks
                  </label>
                  <select
                    id="pay-bank"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#1C1C21] text-[#0D0D0F] dark:text-[#F4F4F5] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  >
                    {ALL_BANKS.map((bank) => (
                      <option key={bank} value={bank}>
                        {bank}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-md px-3.5 py-2.5"
            >
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 flex-1 sm:flex-none px-8 py-3 text-sm font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              {submitting
                ? 'Processing Payment...'
                : method === 'upi_qr'
                  ? `Confirm QR Payment (${formattedTotal})`
                  : `Pay ${formattedTotal}`}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={onPayLater}
              className="px-5 py-3 text-sm font-medium text-[#52525B] dark:text-[#A1A1AA] border border-[#E4E4E7] dark:border-[#27272A] rounded-md hover:text-[#0D0D0F] dark:hover:text-white hover:border-[#A1A1AA] dark:hover:border-[#52525B] transition-colors cursor-pointer"
            >
              Pay Later
            </button>
          </div>
        </form>

        {/* Booking & INR Invoice Summary */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-xl p-7 space-y-6">
          <div className="space-y-1">
            <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">
              Invoice Summary · <span className="font-mono">{booking.referenceCode}</span>
            </p>
            <h2 className="font-editorial text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
              {booking.eventTitle}
            </h2>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
              {booking.packageName} · {booking.serviceCategory}
            </p>
          </div>

          <div className="border-t border-[#E4E4E7] dark:border-[#27272A] pt-5 space-y-3 text-sm text-[#52525B] dark:text-[#A1A1AA]">
            <div className="flex items-center gap-2.5">
              <Calendar className="w-4 h-4 text-[#71717A] dark:text-[#8B8B96] shrink-0" aria-hidden="true" />
              <span>{formatReadableDate(booking.eventDate)}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-[#71717A] dark:text-[#8B8B96] shrink-0" aria-hidden="true" />
              <span className="font-mono tabular-nums">
                {booking.eventTime}
                {booking.durationHours
                  ? ` – ${computeEndTime(booking.eventTime, booking.durationHours)} (${formatDurationLabel(booking.durationHours)})`
                  : ''}
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <MapPin className="w-4 h-4 text-[#71717A] dark:text-[#8B8B96] shrink-0" aria-hidden="true" />
              <span>{booking.location}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Camera className="w-4 h-4 text-[#71717A] dark:text-[#8B8B96] shrink-0" aria-hidden="true" />
              <span>{booking.photographerName || 'Auto-assigned by Studio'}</span>
            </div>
          </div>

          <div className="border-t border-[#E4DDD1] dark:border-[#27242E] pt-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pay-coupon" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
                <Tag className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
                Coupon Code
              </label>
              {booking.couponCode && (
                <button
                  type="button"
                  disabled={couponLoading}
                  onClick={() => void handleRemoveCoupon()}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#71717A] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                  Remove
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <input
                id="pay-coupon"
                type="text"
                value={couponInput}
                onChange={(e) => {
                  setCouponInput(e.target.value.toUpperCase());
                  if (couponError) setCouponError('');
                }}
                placeholder="Enter promo code"
                className="flex-1 min-w-0 px-3 py-2 text-xs font-mono uppercase border border-[#D4CFC5] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417] text-[#0D0D0F] dark:text-[#F4F4F5] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
              <button
                type="button"
                disabled={couponLoading}
                onClick={() => void handleApplyCoupon()}
                className="px-4 py-2 text-xs font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white disabled:opacity-60 transition-colors shrink-0 cursor-pointer"
              >
                {couponLoading ? '...' : 'Apply'}
              </button>
            </div>
            {couponError && (
              <p role="alert" className="text-[11px] text-red-700 dark:text-red-300">
                {couponError}
              </p>
            )}
            {availableCoupons.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {availableCoupons.map((c) => {
                  const active = booking.couponCode === c.code;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      disabled={couponLoading}
                      onClick={() => void handleApplyCoupon(c.code)}
                      title={c.description}
                      className={`px-2 py-1 text-[11px] font-mono rounded-md border transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                          : 'bg-white/80 dark:bg-[#141417] border-[#E4DDD1] dark:border-[#3F3F46] text-[#52525B] dark:text-[#A1A1AA] hover:border-[#0D0D0F] dark:hover:border-white'
                      }`}
                    >
                      {c.code}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-[#E4DDD1] dark:border-[#27242E] pt-5 space-y-2 text-sm">
            <div className="flex items-baseline justify-between text-[#52525B] dark:text-[#A1A1AA]">
              <span>Session package</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(booking.originalPriceUsd ?? booking.priceUsd)}
              </span>
            </div>
            {booking.couponCode && booking.discountAmountUsd ? (
              <div className="flex items-baseline justify-between text-emerald-700 dark:text-emerald-400">
                <span>Discount ({booking.couponCode})</span>
                <span className="font-mono tabular-nums">
                  −{formatCurrency(booking.discountAmountUsd)}
                </span>
              </div>
            ) : null}
            <div className="flex items-baseline justify-between text-[#52525B] dark:text-[#A1A1AA]">
              <span>Private online gallery</span>
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Included</span>
            </div>
            <div className="flex items-baseline justify-between pt-3 border-t border-[#E4DDD1] dark:border-[#27242E]">
              <span className="font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">Selected Amount Due</span>
              <span className="font-mono text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums">
                {formattedTotal}
              </span>
            </div>
            <div className="flex items-baseline justify-between text-xs text-emerald-700 dark:text-emerald-400">
              <span>{activeMethodMeta.label} payment amount</span>
              <span className="font-mono font-medium tabular-nums">{formattedTotal} (Matched)</span>
            </div>
          </div>

          <div className="flex items-start gap-2.5 text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Demo checkout mode: no real funds are charged. Your photographer verifies each submitted payment in the Studio Portal. Full card numbers and CVVs are never sent to or stored on the server.
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
