import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Calendar, Camera, Clock, MapPin, ShieldCheck, Sparkles } from 'lucide-react';
import { AVAILABLE_TIME_SLOTS } from '../data/studioShowcase';
import {
  api,
  computeEndTime,
  formatCurrency,
  formatDurationLabel,
  formatReadableDate,
  parsePackageHours,
} from '../lib/api';
import type {
  BookingRecord,
  PhotographyPackage,
  PhotographerDirectoryItem,
  PublicUser,
} from '../types';

const DURATION_PRESETS = [1, 2, 3, 4, 6, 8, 10, 12] as const;

interface BookingViewProps {
  packages: PhotographyPackage[];
  photographers: PhotographerDirectoryItem[];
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
  photographers,
  initialPackageId,
  user,
  token,
  onRequireAuth,
  onBooked,
}: BookingViewProps) {
  const [packageId, setPackageId] = useState(
    initialPackageId || packages[0]?.id || 'wedding-signature'
  );
  const [photographerId, setPhotographerId] = useState<string>('auto');
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState(getDefaultDate());
  const [eventTime, setEventTime] = useState<string>(AVAILABLE_TIME_SLOTS[2]);
  const [durationHours, setDurationHours] = useState<number>(10);
  const [hasCustomDuration, setHasCustomDuration] = useState<boolean>(false);
  const [location, setLocation] = useState('');
  const [guestCount, setGuestCount] = useState(40);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const selectedPhotographer = useMemo(
    () => photographers.find((p) => p.id === photographerId) ?? null,
    [photographers, photographerId]
  );

  const selectedPackage = useMemo(
    () => packages.find((p) => p.id === packageId) ?? packages[0],
    [packages, packageId]
  );

  const baseHours = useMemo(
    () => (selectedPackage ? parsePackageHours(selectedPackage.duration) : 2),
    [selectedPackage]
  );

  useEffect(() => {
    if (!hasCustomDuration && selectedPackage) {
      setDurationHours(baseHours);
    }
  }, [selectedPackage, baseHours, hasCustomDuration]);

  const isCustomDuration = Math.abs(durationHours - baseHours) > 0.01;
  const hourlyRateUsd = selectedPackage ? selectedPackage.priceUsd / baseHours : 0;
  const estimatedPriceUsd = selectedPackage
    ? isCustomDuration
      ? Math.max(1, Math.round(durationHours * hourlyRateUsd))
      : selectedPackage.priceUsd
    : 0;
  const endTimeLabel = useMemo(
    () => computeEndTime(eventTime, durationHours),
    [eventTime, durationHours]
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

    if (!Number.isFinite(durationHours) || durationHours < 1 || durationHours > 16) {
      setError('Please choose a session time limit between 1 and 16 hours.');
      return;
    }

    if (!selectedPackage) {
      setError('Photography packages are still loading. Please try again in a moment.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createBooking(token, {
        packageId: selectedPackage.id,
        eventTitle,
        eventDate,
        eventTime,
        durationHours,
        photographerId,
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
        <p className="text-xs font-medium text-[#71717A] dark:text-[#8B8B96]">Session Reservation</p>
        <h1 className="font-editorial text-5xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tracking-tight leading-tight">
          Book a photography session
        </h1>
        <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
          Select your package, preferred date, and venue. Confirming reserves a dedicated Amazon S3 folder prefix and records your reservation in DynamoDB.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Form column */}
        <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-8">
          {/* Step 1: Select Package */}
          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">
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
                        ? 'border-[#0D0D0F] dark:border-white bg-[#F7F7F8] dark:bg-[#1C1C21]'
                        : 'border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] hover:border-[#A1A1AA] dark:hover:border-[#52525B]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs text-[#71717A] dark:text-[#8B8B96]">{pkg.category} · {pkg.duration}</span>
                      <span className="font-mono text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums">
                        {formatCurrency(pkg.priceUsd)}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1">{pkg.name}</p>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Step 2: Date & Time */}
          <fieldset className="space-y-4">
            <legend className="text-sm font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">
              02. Preferred date &amp; time
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="book-date" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                  Event Date
                </label>
                <input
                  id="book-date"
                  type="date"
                  required
                  min={minDate}
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="book-guests" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                  Estimated Guests
                </label>
                <input
                  id="book-guests"
                  type="number"
                  min={1}
                  max={1000}
                  value={guestCount}
                  onChange={(e) => setGuestCount(Number(e.target.value) || 1)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">Start Time</span>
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
                          ? 'bg-[#0D0D0F] dark:bg-white text-white dark:text-[#0D0D0F] border-[#0D0D0F] dark:border-white'
                          : 'bg-white dark:bg-[#141417] text-[#52525B] dark:text-[#A1A1AA] border-[#E4E4E7] dark:border-[#27272A] hover:border-[#0D0D0F] dark:hover:border-white'
                      }`}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Session Time Limit (Duration) */}
            <div className="space-y-2.5 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="book-duration" className="text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                  Session Time Limit (Duration)
                </label>
                {isCustomDuration && (
                  <button
                    type="button"
                    onClick={() => {
                      setHasCustomDuration(false);
                      setDurationHours(baseHours);
                    }}
                    className="text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
                  >
                    Reset to package default ({formatDurationLabel(baseHours)})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {DURATION_PRESETS.map((hrs) => {
                  const active = Math.abs(durationHours - hrs) < 0.01;
                  return (
                    <button
                      key={hrs}
                      type="button"
                      onClick={() => {
                        setHasCustomDuration(Math.abs(hrs - baseHours) > 0.01);
                        setDurationHours(hrs);
                      }}
                      className={`py-2 px-2 text-xs font-mono rounded-md border transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                        active
                          ? 'bg-[#0D0D0F] dark:bg-white text-white dark:text-[#0D0D0F] border-[#0D0D0F] dark:border-white'
                          : 'bg-white dark:bg-[#141417] text-[#52525B] dark:text-[#A1A1AA] border-[#E4E4E7] dark:border-[#27272A] hover:border-[#0D0D0F] dark:hover:border-white'
                      }`}
                    >
                      {hrs}h
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#71717A] dark:text-[#8B8B96] whitespace-nowrap">
                    Custom hours:
                  </span>
                  <input
                    id="book-duration"
                    type="number"
                    min={1}
                    max={16}
                    step={0.5}
                    value={durationHours}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setHasCustomDuration(true);
                      if (Number.isFinite(val)) {
                        setDurationHours(Math.min(16, Math.max(1, val)));
                      }
                    }}
                    className="w-24 px-3 py-1.5 text-sm font-mono tabular-nums border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417] text-[#0D0D0F] dark:text-[#F4F4F5] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                  <span className="text-xs text-[#71717A] dark:text-[#8B8B96]">hrs (1–16)</span>
                </div>
                {endTimeLabel && (
                  <p className="font-mono text-xs text-[#52525B] dark:text-[#A1A1AA] tabular-nums sm:ml-auto">
                    {eventTime} → {endTimeLabel}
                  </p>
                )}
              </div>
            </div>
          </fieldset>

          {/* Step 3: Choose Photographer */}
          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">
              03. Choose your photographer
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPhotographerId('auto')}
                className={`p-4 text-left border rounded-xl transition-colors cursor-pointer flex items-start gap-3 ${
                  photographerId === 'auto'
                    ? 'border-[#0D0D0F] dark:border-white bg-[#F7F7F8] dark:bg-[#1C1C21]'
                    : 'border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] hover:border-[#A1A1AA] dark:hover:border-[#52525B]'
                }`}
              >
                <Sparkles
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    photographerId === 'auto'
                      ? 'text-[#1D4ED8] dark:text-[#60A5FA]'
                      : 'text-[#71717A] dark:text-[#8B8B96]'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
                    Auto-assign best match
                  </p>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96] mt-0.5 leading-relaxed">
                    Studio assigns an available photographer matched to your category and date.
                  </p>
                </div>
              </button>

              {photographers.map((pg) => {
                const active = photographerId === pg.id;
                const initials = pg.fullName
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();
                return (
                  <button
                    key={pg.id}
                    type="button"
                    onClick={() => setPhotographerId(pg.id)}
                    className={`p-4 text-left border rounded-xl transition-colors cursor-pointer flex items-start gap-3 ${
                      active
                        ? 'border-[#0D0D0F] dark:border-white bg-[#F7F7F8] dark:bg-[#1C1C21]'
                        : 'border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] hover:border-[#A1A1AA] dark:hover:border-[#52525B]'
                    }`}
                  >
                    <span className="w-8 h-8 rounded-full bg-[#0D0D0F] dark:bg-white text-white dark:text-[#0D0D0F] text-xs font-semibold flex items-center justify-center shrink-0">
                      {initials}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] truncate">
                        {pg.fullName}
                      </p>
                      <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] truncate">
                        {pg.studioSpecialty} · {pg.studioCity}
                      </p>
                      <p className="text-[11px] text-[#71717A] dark:text-[#8B8B96] font-mono tabular-nums">
                        {pg.experienceYears} yrs exp
                        {pg.completedShoots > 0 ? ` · ${pg.completedShoots} completed` : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
            {photographers.length === 0 && (
              <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">
                Registered studio photographers appear here automatically once they join via the Photographer Studio Portal.
              </p>
            )}
          </fieldset>

          {/* Step 4: Event Details */}
          <fieldset className="space-y-4">
            <legend className="text-sm font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">
              04. Event &amp; venue details
            </legend>
            <div className="space-y-1.5">
              <label htmlFor="book-title" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                Session or Event Title
              </label>
              <input
                id="book-title"
                type="text"
                required
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="Maya & Jordan Courtyard Wedding"
                className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="book-location" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                Venue or Studio Location
              </label>
              <input
                id="book-location"
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Conservatory Garden, Brooklyn"
                className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="book-notes" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                Creative Notes or Shot Requests <span className="text-[#71717A] dark:text-[#8B8B96] font-normal">(optional)</span>
              </label>
              <textarea
                id="book-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Lighting preferences, must-capture moments, schedule highlights..."
                className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>
          </fieldset>

          {error && (
            <p role="alert" className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-md px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !selectedPackage}
            className="w-full sm:w-auto px-8 py-3 text-sm font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting
              ? 'Reserving Session...'
              : user
                ? 'Continue to Payment'
                : 'Sign In to Book & Pay'}
          </button>
        </form>

        {/* Summary panel */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-xl p-7 space-y-6">
          <div className="space-y-1">
            <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Reservation Summary</p>
            <h2 className="font-editorial text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
              {selectedPackage?.name}
            </h2>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
              {selectedPackage?.category} · {formatDurationLabel(durationHours)}
              {isCustomDuration ? ' (custom)' : ''} · {selectedPackage?.turnaround} delivery
            </p>
          </div>

          <div className="border-t border-[#E4E4E7] dark:border-[#27272A] pt-5 space-y-3 text-sm text-[#52525B] dark:text-[#A1A1AA]">
            <div className="flex items-center gap-2.5">
              <Calendar className="w-4 h-4 text-[#71717A] dark:text-[#8B8B96] shrink-0" aria-hidden="true" />
              <span>{eventDate ? formatReadableDate(eventDate) : 'Select a date'}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-[#71717A] dark:text-[#8B8B96] shrink-0" aria-hidden="true" />
              <span className="font-mono tabular-nums">
                {eventTime}
                {endTimeLabel ? ` – ${endTimeLabel}` : ''} ({formatDurationLabel(durationHours)})
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <MapPin className="w-4 h-4 text-[#71717A] dark:text-[#8B8B96] shrink-0" aria-hidden="true" />
              <span>{location || 'Venue to be entered'}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Camera className="w-4 h-4 text-[#71717A] dark:text-[#8B8B96] shrink-0" aria-hidden="true" />
              <span>
                {selectedPhotographer ? selectedPhotographer.fullName : 'Auto-assigned by Studio'}
              </span>
            </div>
          </div>

          <div className="border-t border-[#E4E4E7] dark:border-[#27272A] pt-5 space-y-2">
            <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Reserved Amazon S3 Prefix</p>
            <p className="font-mono text-xs text-[#0D0D0F] dark:text-[#F4F4F5] bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] rounded-md px-3 py-2 break-all">
              {s3PreviewPrefix}
            </p>
          </div>

          <div className="border-t border-[#E4E4E7] dark:border-[#27272A] pt-5 space-y-1.5">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">Estimated Total</span>
              <span className="font-mono text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums">
                {formatCurrency(estimatedPriceUsd)}
              </span>
            </div>
            <p className="font-mono text-[11px] text-[#71717A] dark:text-[#8B8B96] text-right">
              {isCustomDuration
                ? `${formatDurationLabel(durationHours)} × ${formatCurrency(hourlyRateUsd)}/hr · 1 USDT = ₹92.50`
                : 'Converted at 1 USDT = ₹92.50'}
            </p>
          </div>

          <div className="flex items-start gap-2.5 text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {user
                ? 'Next step: choose UPI, Credit Card, Debit Card, or Net Banking to confirm your booking.'
                : 'Sign in or register next, then pay via UPI, Credit Card, Debit Card, or Net Banking.'}
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
