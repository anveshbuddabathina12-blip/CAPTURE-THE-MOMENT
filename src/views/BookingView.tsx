import { useMemo, useState, type FormEvent } from 'react';
import { Calendar, Clock, MapPin, ShieldCheck } from 'lucide-react';
import { AVAILABLE_TIME_SLOTS } from '../data/studioShowcase';
import { api, formatCurrency, formatReadableDate } from '../lib/api';
import type { BookingRecord, PhotographyPackage, PublicUser } from '../types';

interface BookingViewProps {
  packages: PhotographyPackage[];
  initialPackageId: string;
  user: PublicUser | null;
  token: string | null;
  onRequireAuth: (message: string) => void;
  onBooked: (booking: BookingRecord) => void;
}

function getDefaultDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  return d.toISOString().slice(0, 10);
}

export function BookingView({
  packages,
  initialPackageId,
  user,
  token,
  onRequireAuth,
  onBooked,
}: BookingViewProps) {
  const [packageId, setPackageId] = useState(
    initialPackageId || packages[0]?.id || 'wedding-signature'
  );
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState(getDefaultDate());
  const [eventTime, setEventTime] = useState<string>(AVAILABLE_TIME_SLOTS[2]);
  const [location, setLocation] = useState('');
  const [guestCount, setGuestCount] = useState(40);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const selectedPackage = useMemo(
    () => packages.find((p) => p.id === packageId) ?? packages[0],
    [packages, packageId]
  );

  const s3PreviewPrefix = useMemo(() => {
    const cat = (selectedPackage?.category || 'events').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const slug = (eventTitle || 'session-name')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'session-name';
    return `users/${user?.id || 'your-account'}/${cat}/${slug}/`;
  }, [selectedPackage, eventTitle, user]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!user || !token) {
      onRequireAuth('Sign in or create an account to confirm and save your photography booking.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createBooking(token, {
        packageId: selectedPackage.id,
        eventTitle,
        eventDate,
        eventTime,
        location,
        guestCount,
        notes,
      });
      onBooked(res.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save booking.');
    } finally {
      setSubmitting(false);
    }
  };

  const minDate = new Date().toISOString().slice(0, 10);

  return (
    <div className="animate-view-enter max-w-[1280px] mx-auto px-6 py-14">
      <div className="max-w-2xl space-y-3 mb-10">
        <p className="text-xs font-medium text-[#71717A]">Session Reservation</p>
        <h1 className="font-editorial text-5xl font-medium text-[#0D0D0F] tracking-tight leading-tight">
          Book a photography session
        </h1>
        <p className="text-sm text-[#52525B] leading-relaxed">
          Select your package, preferred date, and venue. Confirming reserves a dedicated Amazon S3 folder prefix and records your reservation in DynamoDB.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Form column */}
        <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-8">
          {/* Step 1: Select Package */}
          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold text-[#0D0D0F]">
              01. Choose service &amp; package
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {packages.map((pkg) => {
                const active = pkg.id === selectedPackage?.id;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setPackageId(pkg.id)}
                    className={`p-4 text-left border rounded-xl transition-colors cursor-pointer ${
                      active
                        ? 'border-[#0D0D0F] bg-[#F7F7F8]'
                        : 'border-[#E4E4E7] bg-white hover:border-[#A1A1AA]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs text-[#71717A]">{pkg.category} · {pkg.duration}</span>
                      <span className="font-mono text-xs font-medium text-[#0D0D0F] tabular-nums">
                        {formatCurrency(pkg.priceUsd)}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#0D0D0F] mt-1">{pkg.name}</p>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Step 2: Date & Time */}
          <fieldset className="space-y-4">
            <legend className="text-sm font-semibold text-[#0D0D0F]">
              02. Preferred date &amp; time
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="book-date" className="block text-xs font-medium text-[#52525B]">
                  Event Date
                </label>
                <input
                  id="book-date"
                  type="date"
                  required
                  min={minDate}
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D8] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="book-guests" className="block text-xs font-medium text-[#52525B]">
                  Estimated Guests
                </label>
                <input
                  id="book-guests"
                  type="number"
                  min={1}
                  max={1000}
                  value={guestCount}
                  onChange={(e) => setGuestCount(Number(e.target.value) || 1)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D8] rounded-md bg-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#52525B]">Start Time</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {AVAILABLE_TIME_SLOTS.map((slot) => {
                  const active = eventTime === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setEventTime(slot)}
                      className={`py-2 px-3 text-xs font-mono rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#0D0D0F] text-white border-[#0D0D0F]'
                          : 'bg-white text-[#52525B] border-[#E4E4E7] hover:border-[#0D0D0F]'
                      }`}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            </div>
          </fieldset>

          {/* Step 3: Event Details */}
          <fieldset className="space-y-4">
            <legend className="text-sm font-semibold text-[#0D0D0F]">
              03. Event &amp; venue details
            </legend>
            <div className="space-y-1.5">
              <label htmlFor="book-title" className="block text-xs font-medium text-[#52525B]">
                Session or Event Title
              </label>
              <input
                id="book-title"
                type="text"
                required
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="Maya & Jordan Courtyard Wedding"
                className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D8] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="book-location" className="block text-xs font-medium text-[#52525B]">
                Venue or Studio Location
              </label>
              <input
                id="book-location"
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Conservatory Garden, Brooklyn"
                className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D8] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="book-notes" className="block text-xs font-medium text-[#52525B]">
                Creative Notes or Shot Requests <span className="text-[#71717A] font-normal">(optional)</span>
              </label>
              <textarea
                id="book-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Lighting preferences, must-capture moments, schedule highlights..."
                className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D8] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>
          </fieldset>

          {error && (
            <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto px-8 py-3 text-sm font-medium text-white bg-[#0D0D0F] rounded-md hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting
              ? 'Confirming Reservation...'
              : user
                ? 'Confirm Booking'
                : 'Sign In to Confirm Booking'}
          </button>
        </form>

        {/* Summary panel */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 border border-[#E4E4E7] bg-[#F7F7F8] rounded-xl p-7 space-y-6">
          <div className="space-y-1">
            <p className="text-xs text-[#71717A]">Reservation Summary</p>
            <h2 className="font-editorial text-2xl font-medium text-[#0D0D0F]">
              {selectedPackage?.name}
            </h2>
            <p className="text-xs text-[#52525B]">
              {selectedPackage?.category} · {selectedPackage?.duration} · {selectedPackage?.turnaround} delivery
            </p>
          </div>

          <div className="border-t border-[#E4E4E7] pt-5 space-y-3 text-sm text-[#52525B]">
            <div className="flex items-center gap-2.5">
              <Calendar className="w-4 h-4 text-[#71717A] shrink-0" aria-hidden="true" />
              <span>{eventDate ? formatReadableDate(eventDate) : 'Select a date'}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-[#71717A] shrink-0" aria-hidden="true" />
              <span className="font-mono">{eventTime}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <MapPin className="w-4 h-4 text-[#71717A] shrink-0" aria-hidden="true" />
              <span>{location || 'Venue to be entered'}</span>
            </div>
          </div>

          <div className="border-t border-[#E4E4E7] pt-5 space-y-2">
            <p className="text-xs text-[#71717A]">Reserved Amazon S3 Prefix</p>
            <p className="font-mono text-xs text-[#0D0D0F] bg-white border border-[#E4E4E7] rounded-md px-3 py-2 break-all">
              {s3PreviewPrefix}
            </p>
          </div>

          <div className="border-t border-[#E4E4E7] pt-5 space-y-1.5">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-[#0D0D0F]">Estimated Total</span>
              <span className="font-mono text-2xl font-medium text-[#0D0D0F] tabular-nums">
                {formatCurrency(selectedPackage?.priceUsd || 0)}
              </span>
            </div>
            <p className="font-mono text-[11px] text-[#71717A] text-right">
              Converted at 1 USDT = ₹92.50
            </p>
          </div>

          <div className="flex items-start gap-2.5 text-xs text-[#52525B] leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {user
                ? `Signed in as ${user.fullName}. Reservation writes directly to DynamoDB.`
                : 'No payment charged today. You will sign in or register on confirmation.'}
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
