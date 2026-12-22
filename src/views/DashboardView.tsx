import { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Download,
  FolderOpen,
  ImagePlus,
  LogOut,
  Search,
  Trash2,
} from 'lucide-react';
import { MultiPhotoUploader } from '../components/MultiPhotoUploader';
import { LightboxModal, type LightboxSlide } from '../components/LightboxModal';
import { SmartImage } from '../components/SmartImage';
import { api, formatBytes, formatCurrency, formatReadableDate } from '../lib/api';
import type {
  ArchitectureSummary,
  BookingRecord,
  DashboardTab,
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
  loading: boolean;
  onChangeTab: (tab: DashboardTab) => void;
  onSignOut: () => void;
  onBookNew: () => void;
  onInspectConfirmation: (booking: BookingRecord) => void;
  onPhotosAdded: (newPhotos: PhotoItem[]) => void;
  onPhotoUpdated: (photoId: string, urls: { signedUrl: string; downloadUrl: string; expiresAt: string }) => void;
  onPhotoDeleted: (photoId: string) => void;
  onBookingUpdated: (booking: BookingRecord) => void;
  onBookingDeleted: (bookingId: string) => void;
}

const TABS: { id: DashboardTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'bookings', label: 'My Bookings' },
  { id: 'gallery', label: 'Photo Gallery' },
  { id: 'cloud', label: 'Cloud Storage' },
];

export function DashboardView({
  user,
  token,
  activeTab,
  bookings,
  photos,
  architecture,
  loading,
  onChangeTab,
  onSignOut,
  onBookNew,
  onInspectConfirmation,
  onPhotosAdded,
  onPhotoUpdated,
  onPhotoDeleted,
  onBookingUpdated,
  onBookingDeleted,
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
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-[#E4E4E7]">
        <div className="space-y-1.5">
          <p className="text-xs text-[#71717A]">
            Client Dashboard · {user.email}
          </p>
          <h1 className="font-editorial text-4xl font-medium text-[#0D0D0F] tracking-tight">
            {user.fullName}
          </h1>
          <p className="font-mono text-xs text-[#71717A]">Prefix: {user.s3Prefix}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBookNew}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0D0D0F] rounded-md hover:bg-[#1D4ED8] transition-colors whitespace-nowrap cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
            Book Session
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('gallery')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0D0D0F] border border-[#D4D4D8] rounded-md hover:bg-[#F7F7F8] transition-colors whitespace-nowrap cursor-pointer"
          >
            <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
            Upload Photos
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#52525B] hover:text-[#0D0D0F] transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Tabbed workspace selector */}
      <div className="flex items-center gap-1 p-1 bg-[#F7F7F8] rounded-lg w-fit max-w-full overflow-x-auto">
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
                ? 'bg-white text-[#0D0D0F] shadow-xs'
                : 'text-[#52525B] hover:text-[#0D0D0F]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {actionMessage && (
        <p role="status" className="text-xs text-[#1E40AF] bg-[#EFF6FF] border border-[#BFDBFE] rounded-md px-3.5 py-2">
          {actionMessage}
        </p>
      )}
      {actionError && (
        <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3.5 py-2">
          {actionError}
        </p>
      )}

      {loading ? (
        <div className="py-16 text-center text-sm text-[#71717A]">Loading your cloud workspace...</div>
      ) : (
        <>
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-10">
              {/* Flat metrics row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#E4E4E7] py-6 gap-6">
                <div>
                  <p className="text-xs text-[#71717A]">Total Bookings</p>
                  <p className="font-mono text-3xl font-medium text-[#0D0D0F] mt-1 tabular-nums">
                    {bookings.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#71717A]">Stored Photos</p>
                  <p className="font-mono text-3xl font-medium text-[#0D0D0F] mt-1 tabular-nums">
                    {photos.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#71717A]">S3 Storage Used</p>
                  <p className="font-mono text-3xl font-medium text-[#0D0D0F] mt-1 tabular-nums">
                    {formatBytes(totalBytes)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#71717A]">Albums Organized</p>
                  <p className="font-mono text-3xl font-medium text-[#0D0D0F] mt-1 tabular-nums">
                    {Math.max(0, uniqueEvents.length - 1)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Upcoming session */}
                <div className="lg:col-span-5 border border-[#E4E4E7] rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-[#0D0D0F]">Next Session</h2>
                    {bookings.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onChangeTab('bookings')}
                        className="text-xs text-[#1D4ED8] hover:underline cursor-pointer"
                      >
                        All bookings
                      </button>
                    )}
                  </div>

                  {upcomingBooking ? (
                    <div className="space-y-3 text-sm">
                      <p className="font-editorial text-2xl font-medium text-[#0D0D0F]">
                        {upcomingBooking.eventTitle}
                      </p>
                      <p className="text-xs text-[#52525B]">
                        {upcomingBooking.packageName} · {upcomingBooking.status}
                      </p>
                      <p className="text-sm text-[#0D0D0F]">
                        {formatReadableDate(upcomingBooking.eventDate)} at {upcomingBooking.eventTime}
                      </p>
                      <p className="text-xs text-[#71717A]">{upcomingBooking.location}</p>
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => onInspectConfirmation(upcomingBooking)}
                          className="text-xs font-medium text-[#0D0D0F] underline underline-offset-4 cursor-pointer"
                        >
                          View confirmation sheet
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-sm text-[#52525B]">
                        You have no upcoming sessions reserved yet.
                      </p>
                      <button
                        type="button"
                        onClick={onBookNew}
                        className="px-4 py-2 text-xs font-medium text-white bg-[#0D0D0F] rounded-md hover:bg-[#1D4ED8] transition-colors cursor-pointer"
                      >
                        Reserve a Session
                      </button>
                    </div>
                  )}
                </div>

                {/* Recent photos */}
                <div className="lg:col-span-7 border border-[#E4E4E7] rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-[#0D0D0F]">Recent Uploads</h2>
                    <button
                      type="button"
                      onClick={() => onChangeTab('gallery')}
                      className="text-xs text-[#1D4ED8] hover:underline cursor-pointer"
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
                          className="group aspect-[4/3] rounded-lg overflow-hidden bg-[#F4F4F5] cursor-pointer"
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
                      <p className="text-sm text-[#52525B]">
                        Upload photographs to organize them by event, date, and category in your private S3 gallery.
                      </p>
                      <button
                        type="button"
                        onClick={() => onChangeTab('gallery')}
                        className="px-4 py-2 text-xs font-medium text-[#0D0D0F] border border-[#D4D4D8] rounded-md hover:bg-[#F7F7F8] transition-colors cursor-pointer"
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
                <div className="border border-[#E4E4E7] rounded-xl p-12 text-center space-y-3">
                  <p className="font-editorial text-2xl text-[#0D0D0F]">No bookings yet</p>
                  <p className="text-sm text-[#52525B]">
                    Reserve your first photography session to generate a confirmation sheet and S3 folder prefix.
                  </p>
                  <button
                    type="button"
                    onClick={onBookNew}
                    className="mt-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0D0D0F] rounded-md hover:bg-[#1D4ED8] transition-colors cursor-pointer"
                  >
                    Book a Session
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {bookings.map((booking) => (
                    <article
                      key={booking.id}
                      className="border border-[#E4E4E7] bg-white rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
                    >
                      <div className="space-y-2 min-w-0">
                        <p className="text-xs text-[#71717A]">
                          <span className="font-mono text-[#0D0D0F]">{booking.referenceCode}</span>
                          {' · '}
                          {booking.serviceCategory}
                          {' · '}
                          <span className={booking.status === 'Cancelled' ? 'text-red-700' : 'text-[#1D4ED8]'}>
                            {booking.status}
                          </span>
                        </p>
                        <h3 className="font-editorial text-2xl font-medium text-[#0D0D0F]">
                          {booking.eventTitle}
                        </h3>
                        <p className="text-sm text-[#52525B]">
                          {booking.packageName} · {formatReadableDate(booking.eventDate)} at {booking.eventTime} · {booking.location}
                        </p>
                        <p className="font-mono text-[11px] text-[#71717A] break-all">
                          s3://{booking.s3Prefix}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <span className="font-mono text-base font-medium text-[#0D0D0F] tabular-nums pr-2">
                          {formatCurrency(booking.priceUsd)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onInspectConfirmation(booking)}
                          className="px-3.5 py-2 text-xs font-medium text-[#0D0D0F] border border-[#D4D4D8] rounded-md hover:bg-[#F7F7F8] transition-colors cursor-pointer"
                        >
                          Confirmation
                        </button>
                        {booking.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => handleBookingStatus(booking.id, 'Cancelled')}
                            className="px-3.5 py-2 text-xs font-medium text-[#52525B] border border-[#E4E4E7] rounded-md hover:text-red-700 hover:border-red-200 transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteBooking(booking.id)}
                          aria-label={`Delete booking ${booking.referenceCode}`}
                          className="p-2 text-[#71717A] hover:text-red-700 transition-colors cursor-pointer"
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
                    className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search events, titles, or dates..."
                    className="w-full pl-9 pr-3 py-2 text-sm border border-[#D4D4D8] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <select
                    aria-label="Filter by category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="px-3 py-2 text-xs font-medium border border-[#D4D4D8] rounded-md bg-white"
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
                    className="px-3 py-2 text-xs font-medium border border-[#D4D4D8] rounded-md bg-white"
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
                    className="px-3 py-2 text-xs font-medium border border-[#D4D4D8] rounded-md bg-white"
                  >
                    <option value="newest">Newest Uploaded</option>
                    <option value="oldest">Oldest Date</option>
                    <option value="title">Alphabetical</option>
                  </select>
                </div>
              </div>

              {/* Photo grid */}
              {filteredPhotos.length === 0 ? (
                <div className="border border-[#E4E4E7] rounded-xl p-12 text-center space-y-2">
                  <p className="font-editorial text-2xl text-[#0D0D0F]">
                    {photos.length === 0 ? 'Your personal gallery is ready' : 'No matching photos'}
                  </p>
                  <p className="text-sm text-[#52525B]">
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
                      className="group border border-[#E4E4E7] bg-white rounded-xl overflow-hidden flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxIndex(idx)}
                        className="aspect-[4/3] w-full overflow-hidden bg-[#F4F4F5] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D4ED8]"
                      >
                        <SmartImage
                          src={photo.signedUrl}
                          alt={photo.title}
                          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                        />
                      </button>

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <h3 className="text-sm font-medium text-[#0D0D0F] truncate capitalize">
                            {photo.title}
                          </h3>
                          <p className="text-xs text-[#71717A] truncate">
                            {photo.eventTitle} · {photo.category} · {formatReadableDate(photo.captureDate)}
                          </p>
                          <p className="font-mono text-[11px] text-[#A1A1AA] truncate">
                            {formatBytes(photo.sizeBytes)}
                            {photo.cameraNote ? ` · ${photo.cameraNote}` : ''}
                            {photo.deliveredBy ? ` · Delivered by ${photo.deliveredBy}` : ''}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-[#E4E4E7] flex items-center justify-between gap-2">
                          <a
                            href={photo.downloadUrl}
                            download={photo.originalFilename}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D0D0F] hover:text-[#1D4ED8] transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            Download
                          </a>
                          <button
                            type="button"
                            onClick={() => handleDeletePhoto(photo.id)}
                            aria-label={`Delete ${photo.title}`}
                            className="inline-flex items-center gap-1 text-xs text-[#71717A] hover:text-red-700 transition-colors cursor-pointer"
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
                <div className="border border-[#E4E4E7] rounded-xl p-6 space-y-2">
                  <p className="text-xs text-[#71717A]">Storage Runtime</p>
                  <p className="font-medium text-[#0D0D0F]">
                    {architecture?.mode === 'aws-live'
                      ? 'Live Amazon S3 & DynamoDB'
                      : 'Local Cloud Adapter'}
                  </p>
                  <p className="font-mono text-xs text-[#52525B]">
                    Region: {architecture?.region || 'local-emulated'}
                  </p>
                </div>
                <div className="border border-[#E4E4E7] rounded-xl p-6 space-y-2">
                  <p className="text-xs text-[#71717A]">S3 Bucket</p>
                  <p className="font-mono text-sm font-medium text-[#0D0D0F] break-all">
                    {architecture?.s3Bucket || 'capturing-moments-media'}
                  </p>
                  <p className="text-xs text-[#52525B]">
                    Signed URL TTL: {Math.round((architecture?.presignedTtlSeconds || 900) / 60)} minutes
                  </p>
                </div>
                <div className="border border-[#E4E4E7] rounded-xl p-6 space-y-2">
                  <p className="text-xs text-[#71717A]">DynamoDB Tables</p>
                  <p className="font-mono text-xs text-[#0D0D0F] break-all">
                    {architecture?.tables.users || 'CapturingMoments_Users'}
                  </p>
                  <p className="font-mono text-xs text-[#0D0D0F] break-all">
                    {architecture?.tables.bookings || 'CapturingMoments_Bookings'}
                  </p>
                  <p className="font-mono text-xs text-[#0D0D0F] break-all">
                    {architecture?.tables.photos || 'CapturingMoments_Photos'}
                  </p>
                </div>
              </div>

              <div className="border border-[#E4E4E7] rounded-xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-[#0D0D0F]">
                  Your Amazon S3 Folder Prefixes
                </h2>
                {architecture && architecture.prefixes.length > 0 ? (
                  <div className="divide-y divide-[#E4E4E7]">
                    {architecture.prefixes.map((entry) => (
                      <div
                        key={entry.prefix}
                        className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 font-mono text-[#0D0D0F] break-all">
                          <FolderOpen className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                          <span>{entry.prefix}</span>
                        </div>
                        <span className="font-mono text-[#52525B] tabular-nums shrink-0">
                          {entry.count} file{entry.count === 1 ? '' : 's'} · {formatBytes(entry.totalBytes)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-[#52525B]">
                    Book a session or upload photos to populate your S3 folder prefix tree.
                  </p>
                )}
              </div>
            </div>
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
