import { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CalendarPlus,
  Download,
  FolderOpen,
  ImagePlus,
  LogOut,
  Search,
  Trash2,
} from 'lucide-react';
import { LoginHistoryPanel } from '../components/LoginHistoryPanel';
import { MultiPhotoUploader } from '../components/MultiPhotoUploader';
import { LightboxModal, type LightboxSlide } from '../components/LightboxModal';
import { SmartImage } from '../components/SmartImage';
import { api, formatBytes, formatCurrency, formatDurationLabel, formatReadableDate } from '../lib/api';
import type {
  ArchitectureSummary,
  BookingRecord,
  DashboardTab,
  LoginHistoryRecord,
  PhotoItem,
  PublicUser,
} from '../types';

interface DashboardViewProps {
  user: PublicUser;
  token: string;
  activeTab: DashboardTab;
  bookings: BookingRecord[];
  photos: PhotoItem[];
  architecture: ArchitectureSummary | null;
  loginHistory: LoginHistoryRecord[];
  historyLoading: boolean;
  switchingPortal: boolean;
  loading: boolean;
  onChangeTab: (tab: DashboardTab) => void;
  onSignOut: () => void;
  onSwitchToStudio: () => void;
  onRefreshHistory: () => void;
  onBookNew: () => void;
  onInspectConfirmation: (booking: BookingRecord) => void;
  onPhotosAdded: (newPhotos: PhotoItem[]) => void;
  onPhotoUpdated: (photoId: string, urls: { signedUrl: string; downloadUrl: string; expiresAt: string }) => void;
  onPhotoDeleted: (photoId: string) => void;
  onBookingUpdated: (booking: BookingRecord) => void;
  onBookingDeleted: (bookingId: string) => void;
  onPayBooking: (booking: BookingRecord) => void;
}

const TABS: { id: DashboardTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'bookings', label: 'My Bookings' },
  { id: 'gallery', label: 'Photo Gallery' },
  { id: 'cloud', label: 'Cloud Storage' },
  { id: 'history', label: 'Login History' },
];

export function DashboardView({
  user,
  token,
  activeTab,
  bookings,
  photos,
  architecture,
  loginHistory,
  historyLoading,
  switchingPortal,
  loading,
  onChangeTab,
  onSignOut,
  onSwitchToStudio,
  onRefreshHistory,
  onBookNew,
  onInspectConfirmation,
  onPhotosAdded,
  onPhotoUpdated,
  onPhotoDeleted,
  onBookingUpdated,
  onBookingDeleted,
  onPayBooking,
}: DashboardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [eventFilter, setEventFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title'>('newest');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [actionMessage, setActionMessage] = useState<string>('');
  const [actionError, setActionError] = useState<string>('');

  const totalBytes = useMemo(
    () => photos.reduce((sum, p) => sum + p.sizeBytes, 0),
    [photos]
  );

  const upcomingBooking = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return bookings
      .filter((b) => b.status !== 'Cancelled' && b.eventDate >= today)
      .sort((a, b) => a.eventDate.localeCompare(b.eventDate))[0];
  }, [bookings]);

  const uniqueCategories = useMemo(
    () => ['All', ...Array.from(new Set(photos.map((p) => p.category))).sort()],
    [photos]
  );

  const uniqueEvents = useMemo(
    () => ['All', ...Array.from(new Set(photos.map((p) => p.eventTitle))).sort()],
    [photos]
  );

  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = photos.filter((photo) => {
      if (categoryFilter !== 'All' && photo.category !== categoryFilter) return false;
      if (eventFilter !== 'All' && photo.eventTitle !== eventFilter) return false;
      if (
        q &&
        !photo.title.toLowerCase().includes(q) &&
        !photo.eventTitle.toLowerCase().includes(q) &&
        !photo.category.toLowerCase().includes(q) &&
        !photo.captureDate.includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return a.captureDate.localeCompare(b.captureDate);
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      return b.uploadedAt.localeCompare(a.uploadedAt);
    });
  }, [photos, searchQuery, categoryFilter, eventFilter, sortBy]);

  const slides: LightboxSlide[] = filteredPhotos.map((p) => ({
    id: p.id,
    title: p.title,
    subtitle: `${p.eventTitle} · ${p.category} · ${formatReadableDate(p.captureDate)}`,
    src: p.signedUrl,
    metaLine: [formatBytes(p.sizeBytes), p.contentType, p.cameraNote].filter(Boolean).join(' · '),
    s3Key: `${p.s3Bucket}/${p.s3Key}`,
    downloadUrl: p.downloadUrl,
    expiresAt: p.expiresAt,
    canManage: true,
  }));

  const handleRefreshLink = async (photoId: string) => {
    setActionError('');
    try {
      const res = await api.refreshSignedUrl(token, photoId);
      onPhotoUpdated(photoId, {
        signedUrl: res.signedUrl,
        downloadUrl: res.downloadUrl,
        expiresAt: res.expiresAt,
      });
      setActionMessage('Generated a fresh expiring signed access link.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to renew link.');
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    setActionError('');
    try {
      await api.deletePhoto(token, photoId);
      onPhotoDeleted(photoId);
      setLightboxIndex(null);
      setActionMessage('Photo removed from S3 storage and DynamoDB index.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete photo.');
    }
  };

  const handleBookingStatus = async (
    bookingId: string,
    status: BookingRecord['status']
  ) => {
    setActionError('');
    try {
      const res = await api.updateBookingStatus(token, bookingId, status);
      onBookingUpdated(res.booking);
      setActionMessage(`Booking updated to ${status}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update booking.');
    }
  };

  const handleDeleteBooking = async (bookingId: string) => {
    setActionError('');
    try {
      await api.deleteBooking(token, bookingId);
      onBookingDeleted(bookingId);
      setActionMessage('Booking removed.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete booking.');
    }
  };

  return (
    <div className="animate-view-enter max-w-[1280px] mx-auto px-6 py-12 space-y-8">
      {/* Header row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-[#E4E4E7] dark:border-[#27272A]">
        <div className="space-y-1.5">
          <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">
            Client Dashboard · {user.email}
          </p>
          <h1 className="font-editorial text-4xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tracking-tight">
            {user.fullName}
          </h1>
          <p className="font-mono text-xs text-[#71717A] dark:text-[#8B8B96]">Prefix: {user.s3Prefix}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBookNew}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
            Book Session
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('gallery')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md hover:bg-[#F7F7F8] dark:hover:bg-[#23232A] dark:bg-[#1C1C21] transition-colors whitespace-nowrap cursor-pointer"
          >
            <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
            Upload Photos
          </button>
          <button
            type="button"
            disabled={switchingPortal}
            onClick={onSwitchToStudio}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] border border-[#BFDBFE] dark:border-[#1E40AF]/70 bg-[#EFF6FF] dark:bg-[#172554]/40 rounded-md hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/50 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
            {switchingPortal ? 'Switching...' : 'Studio Portal'}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Tabbed workspace selector */}
      <div className="flex items-center gap-1 p-1 bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-lg w-fit max-w-full overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActionMessage('');
              setActionError('');
              onChangeTab(tab.id);
            }}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === tab.id
                ? 'bg-white dark:bg-[#2E2E35] text-[#0D0D0F] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white dark:text-[#F4F4F5]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {actionMessage && (
        <p role="status" className="text-xs text-[#1E40AF] dark:text-[#93C5FD] bg-[#EFF6FF] dark:bg-[#172554]/50 border border-[#BFDBFE] dark:border-[#1E40AF]/60 rounded-md px-3.5 py-2">
          {actionMessage}
        </p>
      )}
      {actionError && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-md px-3.5 py-2">
          {actionError}
        </p>
      )}

      {loading ? (
        <div className="py-16 text-center text-sm text-[#71717A] dark:text-[#8B8B96]">Loading your cloud workspace...</div>
      ) : (
        <>
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-10">
              {/* Flat metrics row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#E4E4E7] dark:border-[#27272A] py-6 gap-6">
                <div>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Total Bookings</p>
                  <p className="font-mono text-3xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1 tabular-nums">
                    {bookings.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Stored Photos</p>
                  <p className="font-mono text-3xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1 tabular-nums">
                    {photos.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">S3 Storage Used</p>
                  <p className="font-mono text-3xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1 tabular-nums">
                    {formatBytes(totalBytes)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Albums Organized</p>
                  <p className="font-mono text-3xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1 tabular-nums">
                    {Math.max(0, uniqueEvents.length - 1)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Upcoming session */}
                <div className="lg:col-span-5 border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">Next Session</h2>
                    {bookings.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onChangeTab('bookings')}
                        className="text-xs text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
                      >
                        All bookings
                      </button>
                    )}
                  </div>

                  {upcomingBooking ? (
                    <div className="space-y-3 text-sm">
                      <p className="font-editorial text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
                        {upcomingBooking.eventTitle}
                      </p>
                      <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                        {upcomingBooking.packageName} · {upcomingBooking.status}
                      </p>
                      <p className="text-sm text-[#0D0D0F] dark:text-[#F4F4F5]">
                        {formatReadableDate(upcomingBooking.eventDate)} at {upcomingBooking.eventTime}
                        {upcomingBooking.durationHours
                          ? ` · ${formatDurationLabel(upcomingBooking.durationHours)}`
                          : ''}
                      </p>
                      <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">{upcomingBooking.location}</p>
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => onInspectConfirmation(upcomingBooking)}
                          className="text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5] underline underline-offset-4 cursor-pointer"
                        >
                          View confirmation sheet
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
                        You have no upcoming sessions reserved yet.
                      </p>
                      <button
                        type="button"
                        onClick={onBookNew}
                        className="px-4 py-2 text-xs font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white transition-colors cursor-pointer"
                      >
                        Reserve a Session
                      </button>
                    </div>
                  )}
                </div>

                {/* Recent photos */}
                <div className="lg:col-span-7 border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">Recent Uploads</h2>
                    <button
                      type="button"
                      onClick={() => onChangeTab('gallery')}
                      className="text-xs text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
                    >
                      Open gallery
                    </button>
                  </div>

                  {photos.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {photos.slice(0, 6).map((photo, idx) => (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() => {
                            setCategoryFilter('All');
                            setEventFilter('All');
                            setSearchQuery('');
                            setLightboxIndex(idx);
                          }}
                          className="group aspect-[4/3] rounded-lg overflow-hidden bg-[#F4F4F5] dark:bg-[#1C1C21] cursor-pointer"
                        >
                          <SmartImage
                            src={photo.signedUrl}
                            alt={photo.title}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="py-6 space-y-3">
                      <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
                        Upload photographs to organize them by event, date, and category in your private S3 gallery.
                      </p>
                      <button
                        type="button"
                        onClick={() => onChangeTab('gallery')}
                        className="px-4 py-2 text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md hover:bg-[#F7F7F8] dark:hover:bg-[#23232A] dark:bg-[#1C1C21] transition-colors cursor-pointer"
                      >
                        Upload First Photos
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* BOOKINGS TAB */}
          {activeTab === 'bookings' && (
            <div className="space-y-4">
              {bookings.length === 0 ? (
                <div className="border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-12 text-center space-y-3">
                  <p className="font-editorial text-2xl text-[#0D0D0F] dark:text-[#F4F4F5]">No bookings yet</p>
                  <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
                    Reserve your first photography session to generate a confirmation sheet and S3 folder prefix.
                  </p>
                  <button
                    type="button"
                    onClick={onBookNew}
                    className="mt-2 px-5 py-2.5 text-sm font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white transition-colors cursor-pointer"
                  >
                    Book a Session
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {bookings.map((booking) => (
                    <article
                      key={booking.id}
                      className="border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
                    >
                      <div className="space-y-2 min-w-0">
                        <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">
                          <span className="font-mono text-[#0D0D0F] dark:text-[#F4F4F5]">{booking.referenceCode}</span>
                          {' · '}
                          {booking.serviceCategory}
                          {' · '}
                          <span className={booking.status === 'Cancelled' ? 'text-red-700 dark:text-red-300' : 'text-[#1D4ED8] dark:text-[#60A5FA]'}>
                            {booking.status}
                          </span>
                          {' · '}
                          <span
                            className={
                              booking.paymentStatus === 'Paid'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : booking.status === 'Cancelled'
                                  ? 'text-[#71717A] dark:text-[#8B8B96]'
                                  : 'text-amber-700 dark:text-amber-400'
                            }
                          >
                            {booking.paymentStatus === 'Paid'
                              ? `Paid (${booking.payment?.methodLabel || 'Online'})`
                              : booking.status === 'Cancelled'
                                ? 'Unpaid'
                                : 'Payment pending'}
                          </span>
                        </p>
                        <h3 className="font-editorial text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
                          {booking.eventTitle}
                        </h3>
                        <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
                          {booking.packageName} · {formatReadableDate(booking.eventDate)} at {booking.eventTime}
                          {booking.durationHours
                            ? ` (${formatDurationLabel(booking.durationHours)}${booking.isCustomDuration ? ', custom' : ''})`
                            : ''}{' '}
                          · {booking.location}
                          {booking.photographerName ? ` · Photographer: ${booking.photographerName}` : ''}
                        </p>
                        <p className="font-mono text-[11px] text-[#71717A] dark:text-[#8B8B96] break-all">
                          s3://{booking.s3Prefix}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <span className="font-mono text-base font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums pr-2">
                          {formatCurrency(booking.priceUsd)}
                        </span>
                        {booking.paymentStatus !== 'Paid' && booking.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => onPayBooking(booking)}
                            className="px-3.5 py-2 text-xs font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white transition-colors cursor-pointer"
                          >
                            Pay Now
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onInspectConfirmation(booking)}
                          className="px-3.5 py-2 text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md hover:bg-[#F7F7F8] dark:hover:bg-[#23232A] dark:bg-[#1C1C21] transition-colors cursor-pointer"
                        >
                          {booking.paymentStatus === 'Paid' ? 'Receipt' : 'Confirmation'}
                        </button>
                        {booking.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => handleBookingStatus(booking.id, 'Cancelled')}
                            className="px-3.5 py-2 text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] border border-[#E4E4E7] dark:border-[#27272A] rounded-md hover:text-red-700 dark:hover:text-red-300 dark:text-red-300 hover:border-red-200 dark:border-red-900/70 transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteBooking(booking.id)}
                          aria-label={`Delete booking ${booking.referenceCode}`}
                          className="p-2 text-[#71717A] dark:text-[#8B8B96] hover:text-red-700 dark:hover:text-red-300 dark:text-red-300 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PHOTO GALLERY TAB */}
          {activeTab === 'gallery' && (
            <div className="space-y-8">
              <MultiPhotoUploader
                token={token}
                bookings={bookings}
                onUploaded={onPhotosAdded}
              />

              {/* Filter & search toolbar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2">
                <div className="relative flex-1 max-w-sm">
                  <Search
                    className="w-4 h-4 text-[#71717A] dark:text-[#8B8B96] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search events, titles, or dates..."
                    className="w-full pl-9 pr-3 py-2 text-sm border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <select
                    aria-label="Filter by category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="px-3 py-2 text-xs font-medium border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417]"
                  >
                    {uniqueCategories.map((c) => (
                      <option key={c} value={c}>
                        {c === 'All' ? 'All Categories' : c}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by event"
                    value={eventFilter}
                    onChange={(e) => setEventFilter(e.target.value)}
                    className="px-3 py-2 text-xs font-medium border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417]"
                  >
                    {uniqueEvents.map((ev) => (
                      <option key={ev} value={ev}>
                        {ev === 'All' ? 'All Events' : ev}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Sort photos"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'title')}
                    className="px-3 py-2 text-xs font-medium border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417]"
                  >
                    <option value="newest">Newest Uploaded</option>
                    <option value="oldest">Oldest Date</option>
                    <option value="title">Alphabetical</option>
                  </select>
                </div>
              </div>

              {/* Photo grid */}
              {filteredPhotos.length === 0 ? (
                <div className="border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-12 text-center space-y-2">
                  <p className="font-editorial text-2xl text-[#0D0D0F] dark:text-[#F4F4F5]">
                    {photos.length === 0 ? 'Your personal gallery is ready' : 'No matching photos'}
                  </p>
                  <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
                    {photos.length === 0
                      ? 'Use the uploader above to store multiple images securely in your private S3 folder.'
                      : 'Try clearing your search or category filter.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredPhotos.map((photo, idx) => (
                    <article
                      key={photo.id}
                      className="group border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] rounded-xl overflow-hidden flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxIndex(idx)}
                        className="aspect-[4/3] w-full overflow-hidden bg-[#F4F4F5] dark:bg-[#1C1C21] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D4ED8]"
                      >
                        <SmartImage
                          src={photo.signedUrl}
                          alt={photo.title}
                          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                        />
                      </button>

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <h3 className="text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] truncate capitalize">
                            {photo.title}
                          </h3>
                          <p className="text-xs text-[#71717A] dark:text-[#8B8B96] truncate">
                            {photo.eventTitle} · {photo.category} · {formatReadableDate(photo.captureDate)}
                          </p>
                          <p className="font-mono text-[11px] text-[#A1A1AA] dark:text-[#71717A] truncate">
                            {formatBytes(photo.sizeBytes)}
                            {photo.cameraNote ? ` · ${photo.cameraNote}` : ''}
                            {photo.deliveredBy ? ` · Delivered by ${photo.deliveredBy}` : ''}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-2">
                          <a
                            href={photo.downloadUrl}
                            download={photo.originalFilename}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] dark:text-[#60A5FA] transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            Download
                          </a>
                          <button
                            type="button"
                            onClick={() => handleDeletePhoto(photo.id)}
                            aria-label={`Delete ${photo.title}`}
                            className="inline-flex items-center gap-1 text-xs text-[#71717A] dark:text-[#8B8B96] hover:text-red-700 dark:hover:text-red-300 dark:text-red-300 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Delete
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* CLOUD STORAGE INSPECTOR TAB */}
          {activeTab === 'cloud' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-6 space-y-2">
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Storage Runtime</p>
                  <p className="font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
                    {architecture?.mode === 'aws-live'
                      ? 'Live Amazon S3 & DynamoDB'
                      : 'Local Cloud Adapter'}
                  </p>
                  <p className="font-mono text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    Region: {architecture?.region || 'local-emulated'}
                  </p>
                </div>
                <div className="border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-6 space-y-2">
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">S3 Bucket</p>
                  <p className="font-mono text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] break-all">
                    {architecture?.s3Bucket || 'capturing-moments-media'}
                  </p>
                  <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    Signed URL TTL: {Math.round((architecture?.presignedTtlSeconds || 900) / 60)} minutes
                  </p>
                </div>
                <div className="border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-6 space-y-2">
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">DynamoDB Tables</p>
                  <p className="font-mono text-xs text-[#0D0D0F] dark:text-[#F4F4F5] break-all">
                    {architecture?.tables.users || 'CapturingMoments_Users'}
                  </p>
                  <p className="font-mono text-xs text-[#0D0D0F] dark:text-[#F4F4F5] break-all">
                    {architecture?.tables.bookings || 'CapturingMoments_Bookings'}
                  </p>
                  <p className="font-mono text-xs text-[#0D0D0F] dark:text-[#F4F4F5] break-all">
                    {architecture?.tables.photos || 'CapturingMoments_Photos'}
                  </p>
                  <p className="font-mono text-xs text-[#0D0D0F] dark:text-[#F4F4F5] break-all">
                    {architecture?.tables.loginHistory || 'CapturingMoments_LoginHistory'}
                  </p>
                </div>
              </div>

              <div className="border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">
                  Your Amazon S3 Folder Prefixes
                </h2>
                {architecture && architecture.prefixes.length > 0 ? (
                  <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                    {architecture.prefixes.map((entry) => (
                      <div
                        key={entry.prefix}
                        className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 font-mono text-[#0D0D0F] dark:text-[#F4F4F5] break-all">
                          <FolderOpen className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
                          <span>{entry.prefix}</span>
                        </div>
                        <span className="font-mono text-[#52525B] dark:text-[#A1A1AA] tabular-nums shrink-0">
                          {entry.count} file{entry.count === 1 ? '' : 's'} · {formatBytes(entry.totalBytes)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
                    Book a session or upload photos to populate your S3 folder prefix tree.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* LOGIN HISTORY TAB */}
          {activeTab === 'history' && (
            <LoginHistoryPanel
              records={loginHistory}
              loading={historyLoading}
              onRefresh={onRefreshHistory}
              currentUserId={user.id}
              heading="Your Login History"
              description="Every sign-in, portal switch, social login, and logout for your account across both the Client and Photographer portals."
            />
          )}
        </>
      )}

      {lightboxIndex !== null && (
        <LightboxModal
          slides={slides}
          activeIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onNavigate={setLightboxIndex}
          onRefreshLink={handleRefreshLink}
          onDelete={handleDeletePhoto}
        />
      )}
    </div>
  );
}
