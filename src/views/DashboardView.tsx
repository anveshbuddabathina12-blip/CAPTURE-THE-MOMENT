import { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Download,
  ImagePlus,
  LogOut,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { LoginHistoryPanel } from '../components/LoginHistoryPanel';
import { MultiPhotoUploader } from '../components/MultiPhotoUploader';
import { LightboxModal, type LightboxSlide } from '../components/LightboxModal';
import { SmartImage } from '../components/SmartImage';
import { api, formatBytes, formatCurrency, formatDurationLabel, formatReadableDate } from '../lib/api';
import type {
  BookingRecord,
  DashboardTab,
  LoginHistoryRecord,
  PhotoItem,
  PortalType,
  PublicUser,
} from '../types';

interface DashboardViewProps {
  user: PublicUser;
  token: string;
  activeTab: DashboardTab;
  bookings: BookingRecord[];
  photos: PhotoItem[];
  loginHistory: LoginHistoryRecord[];
  historyLoading: boolean;
  loading: boolean;
  onChangeTab: (tab: DashboardTab) => void;
  onSignOut: () => void;
  onRefreshHistory: () => void;
  onDeleteHistoryByDate: (payload: {
    fromDate: string;
    toDate: string;
    portal?: PortalType;
  }) => Promise<{ deletedCount: number; fromDate: string; toDate: string }>;
  onBookNew: () => void;
  onInspectConfirmation: (booking: BookingRecord) => void;
  onPhotosAdded: (newPhotos: PhotoItem[]) => void;
  onPhotoUpdated: (photoId: string, urls: { signedUrl: string; downloadUrl: string; expiresAt: string }) => void;
  onPhotoDeleted: (photoId: string) => void;
  onBookingUpdated: (booking: BookingRecord) => void;
  onBookingDeleted: (bookingId: string) => void;
  onUpdateBookingStatusApi?: (
    booking: BookingRecord,
    status: BookingRecord['status']
  ) => Promise<BookingRecord>;
  onDeleteBookingApi?: (bookingId: string) => Promise<void>;
  onPayBooking: (booking: BookingRecord) => void;
  onRefreshGallery?: () => void;
  gallerySyncing?: boolean;
  lastSyncedAt?: string | null;
}

const TABS: { id: DashboardTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'bookings', label: 'My Bookings' },
  { id: 'gallery', label: 'My Photos' },
  { id: 'history', label: 'Login History' },
];

export function DashboardView({
  user,
  token,
  activeTab,
  bookings,
  photos,
  loginHistory,
  historyLoading,
  loading,
  onChangeTab,
  onSignOut,
  onRefreshHistory,
  onDeleteHistoryByDate,
  onBookNew,
  onInspectConfirmation,
  onPhotosAdded,
  onPhotoUpdated,
  onPhotoDeleted,
  onBookingUpdated,
  onBookingDeleted,
  onUpdateBookingStatusApi,
  onDeleteBookingApi,
  onPayBooking,
  onRefreshGallery,
  gallerySyncing = false,
  lastSyncedAt = null,
}: DashboardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [eventFilter, setEventFilter] = useState('All');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'photographer' | 'client'>('all');
  const [bookingFilter, setBookingFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title'>('newest');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [actionMessage, setActionMessage] = useState<string>('');
  const [actionError, setActionError] = useState<string>('');

  const canManageHistory = Boolean(user.canManageLoginHistory);
  const visibleTabs = useMemo(
    () => (canManageHistory ? TABS : TABS.filter((tab) => tab.id !== 'history')),
    [canManageHistory]
  );
  const effectiveTab: DashboardTab =
    activeTab === 'history' && !canManageHistory ? 'overview' : activeTab;

  const totalBytes = useMemo(
    () => photos.reduce((sum, p) => sum + p.sizeBytes, 0),
    [photos]
  );

  const isDeliveredPhoto = (photo: PhotoItem) =>
    photo.source === 'photographer' || Boolean(photo.deliveredBy);

  const deliveredPhotos = useMemo(
    () => photos.filter((p) => isDeliveredPhoto(p)),
    [photos]
  );

  const photoCountByBooking = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of photos) {
      if (p.bookingId) {
        counts.set(p.bookingId, (counts.get(p.bookingId) ?? 0) + 1);
      }
    }
    return counts;
  }, [photos]);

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

  const linkedBookingOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const b of bookings) {
      seen.set(b.id, `${b.referenceCode} · ${b.eventTitle}`);
    }
    for (const p of photos) {
      if (p.bookingId && !seen.has(p.bookingId)) {
        seen.set(p.bookingId, p.bookingReferenceCode || p.eventTitle);
      }
    }
    return Array.from(seen.entries()).map(([id, label]) => ({ id, label }));
  }, [bookings, photos]);

  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = photos.filter((photo) => {
      if (sourceFilter === 'photographer' && !isDeliveredPhoto(photo)) return false;
      if (sourceFilter === 'client' && isDeliveredPhoto(photo)) return false;
      if (bookingFilter !== 'All' && photo.bookingId !== bookingFilter) return false;
      if (categoryFilter !== 'All' && photo.category !== categoryFilter) return false;
      if (eventFilter !== 'All' && photo.eventTitle !== eventFilter) return false;
      if (
        q &&
        !photo.title.toLowerCase().includes(q) &&
        !photo.eventTitle.toLowerCase().includes(q) &&
        !photo.category.toLowerCase().includes(q) &&
        !photo.captureDate.includes(q) &&
        !(photo.bookingReferenceCode || '').toLowerCase().includes(q) &&
        !(photo.deliveredBy || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return a.captureDate.localeCompare(b.captureDate);
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      return (b.deliveredAt || b.uploadedAt).localeCompare(a.deliveredAt || a.uploadedAt);
    });
  }, [photos, sourceFilter, bookingFilter, searchQuery, categoryFilter, eventFilter, sortBy]);

  const slides: LightboxSlide[] = filteredPhotos.map((p) => {
    const delivered = isDeliveredPhoto(p);
    const deliveredWhen = p.deliveredAt || p.uploadedAt;
    return {
      id: p.id,
      title: p.title,
      subtitle: [
        p.eventTitle,
        p.category,
        formatReadableDate(p.captureDate),
        p.bookingReferenceCode ? `Booking ${p.bookingReferenceCode}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
      src: p.signedUrl,
      metaLine: [
        delivered
          ? `Delivered by ${p.deliveredBy || 'Photographer'} on ${new Date(deliveredWhen).toLocaleString()}`
          : `Uploaded ${new Date(p.uploadedAt).toLocaleString()}`,
        formatBytes(p.sizeBytes),
        p.contentType,
        p.cameraNote,
      ]
        .filter(Boolean)
        .join(' · '),
      downloadUrl: p.downloadUrl,
      expiresAt: p.expiresAt,
      canManage: true,
    };
  });

  const handleRefreshLink = async (photoId: string) => {
    setActionError('');
    try {
      const res = await api.refreshSignedUrl(token, photoId);
      onPhotoUpdated(photoId, {
        signedUrl: res.signedUrl,
        downloadUrl: res.downloadUrl,
        expiresAt: res.expiresAt,
      });
      setActionMessage('Generated a fresh private download link.');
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
      setActionMessage('Photo removed from your gallery.');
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
      const target = bookings.find((b) => b.id === bookingId);
      const updated =
        onUpdateBookingStatusApi && target
          ? await onUpdateBookingStatusApi(target, status)
          : (await api.updateBookingStatus(token, bookingId, status)).booking;
      onBookingUpdated(updated);
      setActionMessage(`Booking updated to ${status}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update booking.');
    }
  };

  const handleDeleteBooking = async (bookingId: string) => {
    setActionError('');
    try {
      if (onDeleteBookingApi) {
        await onDeleteBookingApi(bookingId);
      } else {
        await api.deleteBooking(token, bookingId);
      }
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
        {visibleTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActionMessage('');
              setActionError('');
              onChangeTab(tab.id);
            }}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              effectiveTab === tab.id
                ? 'bg-white dark:bg-[#2E2E35] text-[#0D0D0F] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white'
            }`}
          >
            {tab.label}
            {tab.id === 'gallery' && deliveredPhotos.length > 0 && (
              <span className="ml-1.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-mono tabular-nums rounded-full bg-[#DBEAFE] dark:bg-[#1E3A8A]/70 text-[#1E40AF] dark:text-[#93C5FD]">
                {deliveredPhotos.length}
              </span>
            )}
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
        <div className="py-16 text-center text-sm text-[#71717A] dark:text-[#8B8B96]">Loading your account...</div>
      ) : (
        <>
          {/* OVERVIEW TAB */}
          {effectiveTab === 'overview' && (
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
                  {deliveredPhotos.length > 0 && (
                    <p className="text-[11px] text-[#1D4ED8] dark:text-[#60A5FA] font-mono tabular-nums mt-0.5">
                      {deliveredPhotos.length} delivered by photographer
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Storage Used</p>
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
                    <h2 className="text-base font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">Recent Photos</h2>
                    <button
                      type="button"
                      onClick={() => onChangeTab('gallery')}
                      className="text-xs text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
                    >
                      Open My Photos
                    </button>
                  </div>

                  {photos.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {photos.slice(0, 6).map((photo, idx) => (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() => {
                            setSourceFilter('all');
                            setBookingFilter('All');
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
                        Upload photographs to organize them by event, date, and category in your private gallery.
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
          {effectiveTab === 'bookings' && (
            <div className="space-y-4">
              {bookings.length === 0 ? (
                <div className="border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-12 text-center space-y-3">
                  <p className="font-editorial text-2xl text-[#0D0D0F] dark:text-[#F4F4F5]">No bookings yet</p>
                  <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
                    Reserve your first photography session to manage your schedule and private photo gallery.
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
                          {(() => {
                            const isPaid = booking.paymentStatus === 'Paid' && Boolean(booking.payment);
                            const vState = isPaid
                              ? booking.payment?.verificationStatus || 'Pending Verification'
                              : null;
                            if (vState === 'Verified') {
                              return (
                                <span className="text-emerald-700 dark:text-emerald-400">
                                  Paid · Verified ({booking.payment?.methodLabel || 'Online'})
                                </span>
                              );
                            }
                            if (vState === 'Rejected') {
                              return (
                                <span className="text-red-700 dark:text-red-400">
                                  Payment Rejected
                                </span>
                              );
                            }
                            if (vState === 'Pending Verification') {
                              return (
                                <span className="text-amber-700 dark:text-amber-400">
                                  Paid · Pending Verification ({booking.payment?.methodLabel || 'Online'})
                                </span>
                              );
                            }
                            return (
                              <span
                                className={
                                  booking.status === 'Cancelled'
                                    ? 'text-[#71717A] dark:text-[#8B8B96]'
                                    : 'text-amber-700 dark:text-amber-400'
                                }
                              >
                                {booking.status === 'Cancelled' ? 'Unpaid' : 'Payment pending'}
                              </span>
                            );
                          })()}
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
                        {booking.payment?.verificationStatus === 'Rejected' &&
                          booking.payment.verificationNote && (
                            <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 rounded-md px-3 py-1.5">
                              Verification note: {booking.payment.verificationNote}
                            </p>
                          )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <span className="font-mono text-base font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums pr-2">
                          {formatCurrency(booking.priceUsd)}
                        </span>
                        {(booking.paymentStatus !== 'Paid' ||
                          booking.payment?.verificationStatus === 'Rejected') &&
                          booking.status !== 'Cancelled' && (
                            <button
                              type="button"
                              onClick={() => onPayBooking(booking)}
                              className="px-3.5 py-2 text-xs font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white transition-colors cursor-pointer"
                            >
                              {booking.payment?.verificationStatus === 'Rejected'
                                ? 'Retry Payment'
                                : 'Pay Now'}
                            </button>
                          )}
                        {(photoCountByBooking.get(booking.id) ?? 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSourceFilter('all');
                              setCategoryFilter('All');
                              setEventFilter('All');
                              setSearchQuery('');
                              setBookingFilter(booking.id);
                              onChangeTab('gallery');
                            }}
                            className="px-3.5 py-2 text-xs font-medium text-[#1E40AF] dark:text-[#93C5FD] bg-[#EFF6FF] dark:bg-[#172554]/50 border border-[#BFDBFE] dark:border-[#1E40AF]/60 rounded-md hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/60 transition-colors cursor-pointer"
                          >
                            View Photos ({photoCountByBooking.get(booking.id)})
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
                            className="px-3.5 py-2 text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] border border-[#E4E4E7] dark:border-[#27272A] rounded-md hover:text-red-700 dark:hover:text-red-300 hover:border-red-200 dark:hover:border-red-900/70 transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteBooking(booking.id)}
                          aria-label={`Delete booking ${booking.referenceCode}`}
                          className="p-2 text-[#71717A] dark:text-[#8B8B96] hover:text-red-700 dark:hover:text-red-300 transition-colors cursor-pointer"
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

          {/* MY PHOTOS TAB */}
          {effectiveTab === 'gallery' && (
            <div className="space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E4E4E7] dark:border-[#27272A] pb-5">
                <div className="space-y-1">
                  <h2 className="font-editorial text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
                    My Photos
                  </h2>
                  <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    Photos delivered by your photographer appear here automatically with delivery dates, booking references, previews, and downloads.
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {lastSyncedAt && (
                    <span className="text-[11px] font-mono text-[#71717A] dark:text-[#8B8B96]">
                      Synced {new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  )}
                  {onRefreshGallery && (
                    <button
                      type="button"
                      onClick={onRefreshGallery}
                      disabled={gallerySyncing}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md hover:bg-[#F7F7F8] dark:hover:bg-[#23232A] bg-white dark:bg-[#1C1C21] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${gallerySyncing ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      {gallerySyncing ? 'Syncing...' : 'Refresh'}
                    </button>
                  )}
                </div>
              </div>

              {deliveredPhotos.length > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#EFF6FF] dark:bg-[#172554]/40 border border-[#BFDBFE] dark:border-[#1E40AF]/60 rounded-xl px-4 py-3 text-xs">
                  <p className="text-[#1E3A8A] dark:text-[#BFDBFE]">
                    <span className="font-semibold">{deliveredPhotos.length}</span>{' '}
                    {deliveredPhotos.length === 1 ? 'photo delivered' : 'photos delivered'} by your photographer
                    {deliveredPhotos[0]?.deliveredAt || deliveredPhotos[0]?.uploadedAt
                      ? ` · Latest: ${new Date(deliveredPhotos[0].deliveredAt || deliveredPhotos[0].uploadedAt).toLocaleDateString()}`
                      : ''}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setBookingFilter('All');
                      setSourceFilter(sourceFilter === 'photographer' ? 'all' : 'photographer');
                    }}
                    className="font-medium text-[#1D4ED8] dark:text-[#93C5FD] underline underline-offset-2 text-left sm:text-right cursor-pointer"
                  >
                    {sourceFilter === 'photographer' ? 'Show all photos' : 'Show delivered only'}
                  </button>
                </div>
              )}

              {/* Source selector & search toolbar */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-lg w-fit max-w-full overflow-x-auto">
                  {(
                    [
                      { id: 'all', label: `All Photos (${photos.length})` },
                      { id: 'photographer', label: `Delivered by Photographer (${deliveredPhotos.length})` },
                      { id: 'client', label: `My Uploads (${photos.length - deliveredPhotos.length})` },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSourceFilter(item.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        sourceFilter === item.id
                          ? 'bg-white dark:bg-[#2E2E35] text-[#0D0D0F] dark:text-white shadow-xs'
                          : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="relative flex-1 max-w-sm">
                    <Search
                      className="w-4 h-4 text-[#71717A] dark:text-[#8B8B96] absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search events, booking ref, photographer..."
                      className="w-full pl-9 pr-3 py-2 text-sm border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {linkedBookingOptions.length > 0 && (
                      <select
                        aria-label="Filter by booking"
                        value={bookingFilter}
                        onChange={(e) => setBookingFilter(e.target.value)}
                        className="px-3 py-2 text-xs font-medium border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417]"
                      >
                        <option value="All">All Bookings</option>
                        {linkedBookingOptions.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    )}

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
                      <option value="newest">Newest Delivered</option>
                      <option value="oldest">Oldest Date</option>
                      <option value="title">Alphabetical</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Photo grid */}
              {filteredPhotos.length === 0 ? (
                <div className="border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-12 text-center space-y-2">
                  <p className="font-editorial text-2xl text-[#0D0D0F] dark:text-[#F4F4F5]">
                    {photos.length === 0 ? 'Your My Photos gallery is ready' : 'No matching photos'}
                  </p>
                  <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
                    {photos.length === 0
                      ? 'Delivered photos from your photographer will appear here automatically. You can also upload your own below.'
                      : 'Try clearing your search, booking, or source filter.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredPhotos.map((photo, idx) => {
                    const delivered = isDeliveredPhoto(photo);
                    const deliveredWhen = photo.deliveredAt || photo.uploadedAt;
                    return (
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
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span
                                className={
                                  delivered
                                    ? 'font-medium text-[#1D4ED8] dark:text-[#60A5FA] truncate'
                                    : 'text-[#71717A] dark:text-[#8B8B96] truncate'
                                }
                              >
                                {delivered
                                  ? `Delivered by ${photo.deliveredBy || 'Photographer'}`
                                  : 'My upload'}
                              </span>
                              {photo.bookingReferenceCode && (
                                <span className="font-mono text-[#52525B] dark:text-[#A1A1AA] shrink-0">
                                  {photo.bookingReferenceCode}
                                </span>
                              )}
                            </div>

                            <h3 className="text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] truncate capitalize">
                              {photo.title}
                            </h3>
                            <p className="text-xs text-[#71717A] dark:text-[#8B8B96] truncate">
                              {photo.eventTitle} · {photo.category} · {formatReadableDate(photo.captureDate)}
                            </p>
                            <p className="font-mono text-[11px] text-[#71717A] dark:text-[#8B8B96] truncate">
                              {delivered
                                ? `Delivered ${new Date(deliveredWhen).toLocaleString()}`
                                : `Uploaded ${new Date(photo.uploadedAt).toLocaleString()}`}
                            </p>
                            <p className="font-mono text-[11px] text-[#A1A1AA] dark:text-[#71717A] truncate">
                              {formatBytes(photo.sizeBytes)}
                              {photo.cameraNote ? ` · ${photo.cameraNote}` : ''}
                            </p>
                          </div>

                          <div className="pt-3 border-t border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-2">
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => setLightboxIndex(idx)}
                                className="text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white transition-colors cursor-pointer"
                              >
                                Preview
                              </button>
                              <a
                                href={photo.downloadUrl}
                                download={photo.originalFilename}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] transition-colors"
                              >
                                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                Download
                              </a>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeletePhoto(photo.id)}
                              aria-label={`Delete ${photo.title}`}
                              className="inline-flex items-center gap-1 text-xs text-[#71717A] dark:text-[#8B8B96] hover:text-red-700 dark:hover:text-red-300 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Delete
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              <MultiPhotoUploader
                token={token}
                bookings={bookings}
                onUploaded={onPhotosAdded}
              />
            </div>
          )}

          {/* LOGIN HISTORY TAB (Authorized Admin Only) */}
          {effectiveTab === 'history' && canManageHistory && (
            <LoginHistoryPanel
              records={loginHistory}
              loading={historyLoading}
              onRefresh={onRefreshHistory}
              onDeleteByDate={onDeleteHistoryByDate}
              showUserColumn
              currentUserId={user.id}
              heading="Portal Login History"
              description="Restricted admin view: audit sign-ins, failed attempts, social logins, and sign-outs across both portals, and delete entries by custom date."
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
