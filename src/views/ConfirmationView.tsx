import { ArrowRight, CheckCircle2, FolderOpen } from 'lucide-react';
import { formatCurrency, formatReadableDate } from '../lib/api';
import type { BookingRecord } from '../types';

interface ConfirmationViewProps {
  booking: BookingRecord;
  onGoToDashboard: (tab: 'bookings' | 'gallery') => void;
  onBookAnother: () => void;
}

export function ConfirmationView({
  booking,
  onGoToDashboard,
  onBookAnother,
}: ConfirmationViewProps) {
  return (
    <div className="animate-view-enter max-w-[760px] mx-auto px-6 py-16">
      <div className="border border-[#E4E4E7] bg-white rounded-2xl p-8 md:p-12 space-y-8">
        <div className="space-y-3">
          <CheckCircle2 className="w-9 h-9 text-[#1D4ED8]" aria-hidden="true" />
          <p className="text-xs font-medium text-[#71717A]">
            Booking Confirmation · {booking.status}
          </p>
          <h1 className="font-editorial text-4xl font-medium text-[#0D0D0F] tracking-tight">
            Your photography session is reserved.
          </h1>
          <p className="text-sm text-[#52525B] leading-relaxed">
            We stored your booking in Amazon DynamoDB and prepared a dedicated S3 prefix for your upcoming gallery uploads and final edited delivery.
          </p>
        </div>

        <dl className="border-y border-[#E4E4E7] py-6 grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
          <div>
            <dt className="text-xs text-[#71717A]">Reference Number</dt>
            <dd className="font-mono font-medium text-[#0D0D0F] mt-1 tabular-nums">
              {booking.referenceCode}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#71717A]">Booking Status</dt>
            <dd className="font-medium text-[#0D0D0F] mt-1">{booking.status}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#71717A]">Session Title</dt>
            <dd className="font-medium text-[#0D0D0F] mt-1">{booking.eventTitle}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#71717A]">Package &amp; Rate</dt>
            <dd className="text-[#0D0D0F] mt-1">
              {booking.packageName} ·{' '}
              <span className="font-mono tabular-nums">{formatCurrency(booking.priceUsd)}</span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#71717A]">Date &amp; Time</dt>
            <dd className="text-[#0D0D0F] mt-1">
              {formatReadableDate(booking.eventDate)} at {booking.eventTime}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#71717A]">Location</dt>
            <dd className="text-[#0D0D0F] mt-1">{booking.location}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-[#71717A]">Reserved Amazon S3 Folder Prefix</dt>
            <dd className="font-mono text-xs text-[#0D0D0F] bg-[#F7F7F8] border border-[#E4E4E7] rounded-md px-3 py-2 mt-1.5 flex items-center gap-2 break-all">
              <FolderOpen className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
              {booking.s3Prefix}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onGoToDashboard('gallery')}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0D0D0F] rounded-md hover:bg-[#1D4ED8] transition-colors cursor-pointer"
          >
            Upload Photos to Gallery
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onGoToDashboard('bookings')}
            className="px-5 py-2.5 text-sm font-medium text-[#0D0D0F] border border-[#D4D4D8] rounded-md hover:bg-[#F7F7F8] transition-colors cursor-pointer"
          >
            View My Bookings
          </button>
          <button
            type="button"
            onClick={onBookAnother}
            className="px-4 py-2.5 text-sm font-medium text-[#52525B] hover:text-[#0D0D0F] transition-colors cursor-pointer"
          >
            Book another session
          </button>
        </div>
      </div>
    </div>
  );
}
