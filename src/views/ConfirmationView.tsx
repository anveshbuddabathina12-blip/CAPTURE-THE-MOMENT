import { AlertTriangle, ArrowRight, CheckCircle2, Clock, CreditCard, ShieldCheck } from 'lucide-react';
import {
  computeEndTime,
  formatCurrency,
  formatDurationLabel,
  formatInr,
  formatReadableDate,
  toInrAmount,
} from '../lib/api';
import type { BookingRecord } from '../types';

interface ConfirmationViewProps {
  booking: BookingRecord;
  onGoToDashboard: (tab: 'bookings' | 'gallery') => void;
  onBookAnother: () => void;
  onPayNow: () => void;
}

export function ConfirmationView({
  booking,
  onGoToDashboard,
  onBookAnother,
  onPayNow,
}: ConfirmationViewProps) {
  const isPaid = booking.paymentStatus === 'Paid' && Boolean(booking.payment);
  const verificationStatus = isPaid
    ? booking.payment?.verificationStatus || 'Pending Verification'
    : null;
  const isVerified = verificationStatus === 'Verified';
  const isRejected = verificationStatus === 'Rejected';
  const canPay = (!isPaid || isRejected) && booking.status !== 'Cancelled';
  const selectedInr = toInrAmount(booking.priceUsd);
  const paidInr = booking.payment?.amountInr ?? null;
  const amountsMatch = paidInr !== null && paidInr === selectedInr;

  return (
    <div className="animate-view-enter max-w-[760px] mx-auto px-6 py-16">
      <div className="border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] rounded-2xl p-8 md:p-12 space-y-8">
        <div className="space-y-3">
          {isVerified ? (
            <ShieldCheck className="w-9 h-9 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          ) : isRejected ? (
            <AlertTriangle className="w-9 h-9 text-red-600 dark:text-red-400" aria-hidden="true" />
          ) : isPaid ? (
            <CheckCircle2 className="w-9 h-9 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
          ) : (
            <Clock className="w-9 h-9 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          )}
          <p className="text-xs font-medium text-[#71717A] dark:text-[#8B8B96]">
            Booking Confirmation · {booking.status} ·{' '}
            {isVerified
              ? 'Payment Verified'
              : isRejected
                ? 'Payment Rejected'
                : isPaid
                  ? 'Pending Verification'
                  : 'Payment Pending'}
          </p>
          <h1 className="font-editorial text-4xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tracking-tight">
            {isVerified
              ? 'Payment verified & session confirmed.'
              : isRejected
                ? 'Payment verification rejected.'
                : isPaid
                  ? 'Payment submitted & awaiting verification.'
                  : 'Your session slot is reserved.'}
          </h1>
          <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
            {isVerified
              ? 'Your photographer verified the payment amount and confirmed your session. Your private online gallery is ready for your photos.'
              : isRejected
                ? booking.payment?.verificationNote
                  ? `Your photographer could not verify this payment: "${booking.payment.verificationNote}". Please resubmit payment below.`
                  : 'Your photographer could not verify this payment. Please resubmit payment details below.'
                : isPaid
                  ? 'We recorded your payment receipt matching your selected booking amount. Your photographer will verify and confirm your payment shortly.'
                  : 'Your booking is saved as pending. Complete payment via UPI, Credit Card, Debit Card, or Net Banking anytime to confirm your date.'}
          </p>
        </div>

        <dl className="border-y border-[#E4E4E7] dark:border-[#27272A] py-6 grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
          <div>
            <dt className="text-xs text-[#71717A] dark:text-[#8B8B96]">Reference Number</dt>
            <dd className="font-mono font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1 tabular-nums">
              {booking.referenceCode}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#71717A] dark:text-[#8B8B96]">Booking Status</dt>
            <dd className="font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1">{booking.status}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#71717A] dark:text-[#8B8B96]">Session Title</dt>
            <dd className="font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1">{booking.eventTitle}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#71717A] dark:text-[#8B8B96]">Package &amp; Rate</dt>
            <dd className="text-[#0D0D0F] dark:text-[#F4F4F5] mt-1">
              {booking.packageName} ·{' '}
              {booking.couponCode && booking.originalPriceUsd ? (
                <>
                  <span className="font-mono line-through text-[#71717A] dark:text-[#8B8B96] mr-1.5 tabular-nums">
                    {formatCurrency(booking.originalPriceUsd)}
                  </span>
                  <span className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatCurrency(booking.priceUsd)}
                  </span>
                </>
              ) : (
                <span className="font-mono tabular-nums">{formatCurrency(booking.priceUsd)}</span>
              )}
            </dd>
          </div>
          {booking.couponCode && booking.discountAmountUsd ? (
            <div>
              <dt className="text-xs text-[#71717A] dark:text-[#8B8B96]">Coupon Applied</dt>
              <dd className="text-emerald-700 dark:text-emerald-400 mt-1 text-sm font-medium">
                <span className="font-mono">{booking.couponCode}</span> · Saved{' '}
                <span className="font-mono tabular-nums">
                  {formatCurrency(booking.discountAmountUsd)}
                </span>
              </dd>
            </div>
          ) : null}
          <div>
            <dt className="text-xs text-[#71717A] dark:text-[#8B8B96]">Date &amp; Time</dt>
            <dd className="text-[#0D0D0F] dark:text-[#F4F4F5] mt-1">
              {formatReadableDate(booking.eventDate)} at {booking.eventTime}
              {booking.durationHours ? (
                <span className="text-[#52525B] dark:text-[#A1A1AA]">
                  {' '}– {computeEndTime(booking.eventTime, booking.durationHours)} ·{' '}
                  {formatDurationLabel(booking.durationHours)}
                  {booking.isCustomDuration ? ' (custom)' : ''}
                </span>
              ) : null}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#71717A] dark:text-[#8B8B96]">Location</dt>
            <dd className="text-[#0D0D0F] dark:text-[#F4F4F5] mt-1">{booking.location}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#71717A] dark:text-[#8B8B96]">Assigned Photographer</dt>
            <dd className="text-[#0D0D0F] dark:text-[#F4F4F5] mt-1">
              {booking.photographerName || 'Auto-assigned by Studio'}
            </dd>
          </div>

          {isPaid && booking.payment && (
            <div className="sm:col-span-2 bg-[#F7F7F8] dark:bg-[#1C1C21] border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <dt className="text-xs text-[#71717A] dark:text-[#8B8B96]">Transaction ID</dt>
                  <dd className="font-mono text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1 break-all">
                    {booking.payment.transactionRef}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#71717A] dark:text-[#8B8B96]">Payment Method</dt>
                  <dd className="text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1">
                    {booking.payment.methodLabel} · {booking.payment.summary}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#71717A] dark:text-[#8B8B96]">Selected Booking Amount</dt>
                  <dd className="font-mono text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1 tabular-nums">
                    {formatInr(selectedInr)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#71717A] dark:text-[#8B8B96]">Amount Paid</dt>
                  <dd
                    className={`font-mono text-xs font-medium mt-1 tabular-nums ${
                      amountsMatch
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {paidInr !== null ? formatInr(paidInr) : '—'}{' '}
                    {amountsMatch ? '(Matched)' : '(Mismatch)'}
                  </dd>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#71717A] dark:text-[#8B8B96]">Verification Status</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                    isVerified
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70'
                      : isRejected
                        ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/70'
                        : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70'
                  }`}
                >
                  {verificationStatus}
                </span>
              </div>

              {(booking.payment.verifiedBy || booking.payment.verificationNote) && (
                <div className="text-xs text-[#52525B] dark:text-[#A1A1AA] space-y-0.5">
                  {booking.payment.verifiedBy && (
                    <p>
                      {isVerified ? 'Verified' : 'Reviewed'} by{' '}
                      <span className="font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
                        {booking.payment.verifiedBy}
                      </span>
                      {booking.payment.verifiedAt
                        ? ` · ${new Date(booking.payment.verifiedAt).toLocaleString()}`
                        : ''}
                    </p>
                  )}
                  {booking.payment.verificationNote && (
                    <p>Note: {booking.payment.verificationNote}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </dl>

        <div className="flex flex-wrap items-center gap-3">
          {canPay && (
            <button
              type="button"
              onClick={onPayNow}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white transition-colors cursor-pointer"
            >
              <CreditCard className="w-4 h-4" aria-hidden="true" />
              {isRejected
                ? `Resubmit Payment (${formatCurrency(booking.priceUsd)})`
                : `Complete Payment (${formatCurrency(booking.priceUsd)})`}
            </button>
          )}
          <button
            type="button"
            onClick={() => onGoToDashboard('gallery')}
            className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${
              canPay
                ? 'text-[#0D0D0F] dark:text-[#F4F4F5] border border-[#D4D4D8] dark:border-[#3F3F46] bg-white dark:bg-[#1C1C21] hover:bg-[#F7F7F8] dark:hover:bg-[#23232A]'
                : 'text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white'
            }`}
          >
            Upload Photos to Gallery
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onGoToDashboard('bookings')}
            className="px-5 py-2.5 text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md hover:bg-[#F7F7F8] dark:hover:bg-[#23232A] dark:bg-[#1C1C21] transition-colors cursor-pointer"
          >
            View My Bookings
          </button>
          <button
            type="button"
            onClick={onBookAnother}
            className="px-4 py-2.5 text-sm font-medium text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white transition-colors cursor-pointer"
          >
            Book another session
          </button>
        </div>
      </div>
    </div>
  );
}
