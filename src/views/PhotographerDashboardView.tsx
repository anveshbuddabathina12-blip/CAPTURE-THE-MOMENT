import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  CreditCard,
  Download,
  LogOut,
  Search,
  ShieldCheck,
  UploadCloud,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { LoginHistoryPanel } from '../components/LoginHistoryPanel';
import { SERVICE_CATEGORIES } from '../data/studioShowcase';
import {
  api,
  formatBytes,
  formatCurrency,
  formatDurationLabel,
  formatInr,
  formatReadableDate,
  toInrAmount,
} from '../lib/api';
import { SmartImage } from '../components/SmartImage';
import { LightboxModal, type LightboxSlide } from '../components/LightboxModal';
import type {
  BookingRecord,
  LoginHistoryRecord,
  PaymentVerificationStatus,
  PortalType,
  PublicUser,
  StudioOverview,
  StudioTab,
} from '../types';

interface PhotographerDashboardViewProps {
  user: PublicUser;
  token: string;
  studio: StudioOverview | null;
  loginHistory: LoginHistoryRecord[];
  historyLoading: boolean;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onRefreshHistory: () => void;
  onDeleteHistoryByDate: (payload: {
    fromDate: string;
    toDate: string;
    portal?: PortalType;
  }) => Promise<{ deletedCount: number; fromDate: string; toDate: string }>;
  onProfileUpdated: (user: PublicUser) => void;
  onSaveStudioProfile?: (payload: {
    studioSpecialty: string;
    studioCity: string;
    studioBio: string;
    experienceYears: number;
  }) => Promise<PublicUser>;
  onUpdateStudioBookingStatus?: (
    bookingId: string,
    nextStatus: BookingRecord['status']
  ) => Promise<void>;
  onVerifyStudioPayment?: (
    booking: BookingRecord,
    decision: 'verify' | 'reject',
    note: string
  ) => Promise<void>;
  onSignOut: () => void;
}

const STUDIO_TABS: { id: StudioTab; label: string }[] = [
  { id: 'overview', label: 'Studio Overview' },
  { id: 'bookings', label: 'Client Bookings' },
  { id: 'payments', label: 'Payments' },
  { id: 'deliver', label: 'Deliver Photos' },
  { id: 'clients', label: 'Clients' },
  { id: 'history', label: 'Login History' },
];

type PaymentFilter = 'All' | PaymentVerificationStatus | 'Unpaid';

const PAYMENT_FILTERS: PaymentFilter[] = [
  'All',
  'Pending Verification',
  'Verified',
  'Rejected',
  'Unpaid',
];

function getBookingVerificationStatus(booking: BookingRecord): PaymentVerificationStatus | 'Unpaid' {
  if (booking.paymentStatus !== 'Paid' || !booking.payment) return 'Unpaid';
  return booking.payment.verificationStatus || 'Pending Verification';
}

const STATUS_OPTIONS: BookingRecord['status'][] = [
  'Confirmed',
  'Pending',
  'Completed',
  'Cancelled',
];

export function PhotographerDashboardView({
  user,
  token,
  studio,
  loginHistory,
  historyLoading,
  loading,
  onRefresh,
  onRefreshHistory,
  onDeleteHistoryByDate,
  onProfileUpdated,
  onSaveStudioProfile,
  onUpdateStudioBookingStatus,
  onVerifyStudioPayment,
  onSignOut,
}: PhotographerDashboardViewProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>('overview');
  const canManageHistory = Boolean(user.canManageLoginHistory);
  const visibleTabs = useMemo(
    () => (canManageHistory ? STUDIO_TABS : STUDIO_TABS.filter((tab) => tab.id !== 'history')),
    [canManageHistory]
  );
  const effectiveTab: StudioTab =
    activeTab === 'history' && !canManageHistory ? 'overview' : activeTab;

  useEffect(() => {
    if (!canManageHistory && activeTab === 'history') {
      setActiveTab('overview');
    }
  }, [canManageHistory, activeTab]);
  const [bookingFilter, setBookingFilter] = useState<string>('All');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('All');
  const [verifyNotes, setVerifyNotes] = useState<Record<string, string>>({});
  const [verifyingBookingId, setVerifyingBookingId] = useState<string | null>(null);
  const [onlyMine, setOnlyMine] = useState(false);
  const [bookingSearch, setBookingSearch] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [statusError, setStatusError] = useState('');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Public booking profile state
  const [studioSpecialty, setStudioSpecialty] = useState(user.studioSpecialty || 'Weddings & Events');
  const [studioCity, setStudioCity] = useState(user.studioCity || 'Available Nationwide');
  const [experienceYears, setExperienceYears] = useState(user.experienceYears ?? 4);
  const [studioBio, setStudioBio] = useState(user.studioBio || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Delivery upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [eventTitle, setEventTitle] = useState('');
  const [category, setCategory] = useState<string>('Weddings');
  const [captureDate, setCaptureDate] = useState(new Date().toISOString().slice(0, 10));
  const [cameraNote, setCameraNote] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [delivering, setDelivering] = useState(false);

  const clients = studio?.clients ?? [];
  const bookings = studio?.bookings ?? [];
  const photos = studio?.photos ?? [];

  useEffect(() => {
    if (!selectedClientId && clients[0]?.id) {
      setSelectedClientId(clients[0].id);
    }
  }, [clients, selectedClientId]);

  useEffect(() => {
    if (!selectedBookingId) return;
    const match = bookings.find((b) => b.id === selectedBookingId);
    if (!match || match.userId !== selectedClientId) {
      setSelectedBookingId('');
    }
  }, [bookings, selectedBookingId, selectedClientId]);

  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [files]);

  const filteredBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    return bookings.filter((b) => {
      if (onlyMine && b.photographerId !== user.id) return false;
      if (bookingFilter !== 'All' && b.status !== bookingFilter) return false;
      if (
        q &&
        !b.eventTitle.toLowerCase().includes(q) &&
        !b.userName.toLowerCase().includes(q) &&
        !b.userEmail.toLowerCase().includes(q) &&
        !b.referenceCode.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [bookings, bookingFilter, bookingSearch, onlyMine, user.id]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setStatusMessage('');
    setStatusError('');
    setSavingProfile(true);
    try {
      const payload = {
        studioSpecialty,
        studioCity,
        studioBio,
        experienceYears,
      };
      const updatedUser = onSaveStudioProfile
        ? await onSaveStudioProfile(payload)
        : (await api.updateStudioProfile(token, payload)).user;
      onProfileUpdated(updatedUser);
      setStatusMessage('Public photographer profile updated. Clients now see these details when booking.');
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to save studio profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const clientBookings = useMemo(
    () => bookings.filter((b) => b.userId === selectedClientId),
    [bookings, selectedClientId]
  );

  const deliveredPhotos = useMemo(
    () => photos.filter((p) => p.source === 'photographer' || Boolean(p.deliveredBy)),
    [photos]
  );

  const clientNameById = useMemo(() => {
    const map = new Map<string, string>();
    clients.forEach((c) => map.set(c.id, c.fullName));
    return map;
  }, [clients]);

  const slides: LightboxSlide[] = photos.map((p) => ({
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
      formatBytes(p.sizeBytes),
      p.contentType,
      p.deliveredBy
        ? `Delivered by ${p.deliveredBy}${p.deliveredAt ? ` on ${new Date(p.deliveredAt).toLocaleString()}` : ''}`
        : 'Client upload',
      p.cameraNote || '',
    ]
      .filter(Boolean)
      .join(' · '),
    downloadUrl: p.downloadUrl,
    expiresAt: p.expiresAt,
  }));

  const handleStatusChange = async (bookingId: string, nextStatus: BookingRecord['status']) => {
    setStatusMessage('');
    setStatusError('');
    try {
      if (onUpdateStudioBookingStatus) {
        await onUpdateStudioBookingStatus(bookingId, nextStatus);
      } else {
        await api.studioUpdateBookingStatus(token, bookingId, nextStatus);
      }
      await onRefresh();
      setStatusMessage(`Updated booking status to ${nextStatus}.`);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to update booking status.');
    }
  };

  const handleVerifyPayment = async (bookingId: string, decision: 'verify' | 'reject') => {
    setStatusMessage('');
    setStatusError('');
    setVerifyingBookingId(bookingId);
    try {
      const note = (verifyNotes[bookingId] || '').trim();
      const target = bookings.find((b) => b.id === bookingId);
      if (onVerifyStudioPayment && target) {
        await onVerifyStudioPayment(target, decision, note);
      } else {
        await api.studioVerifyPayment(token, bookingId, { decision, note });
      }
      setVerifyNotes((prev) => {
        const next = { ...prev };
        delete next[bookingId];
        return next;
      });
      await onRefresh();
      setStatusMessage(
        decision === 'verify'
          ? 'Payment verified. Selected amount matched and booking confirmed.'
          : 'Payment rejected. The client can now resubmit payment details.'
      );
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Unable to update payment verification status.'
      );
    } finally {
      setVerifyingBookingId(null);
    }
  };

  const paymentSummary = useMemo(() => {
    let submitted = 0;
    let pending = 0;
    let verified = 0;
    let verifiedRevenueInr = 0;
    for (const b of bookings) {
      const state = getBookingVerificationStatus(b);
      if (state !== 'Unpaid') submitted += 1;
      if (state === 'Pending Verification') pending += 1;
      if (state === 'Verified' && b.payment) {
        verified += 1;
        verifiedRevenueInr += b.payment.amountInr;
      }
    }
    return { submitted, pending, verified, verifiedRevenueInr };
  }, [bookings]);

  const filteredPaymentBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (onlyMine && b.photographerId !== user.id) return false;
      const state = getBookingVerificationStatus(b);
      if (paymentFilter !== 'All' && state !== paymentFilter) return false;
      return true;
    });
  }, [bookings, onlyMine, paymentFilter, user.id]);

  const appendFiles = (incoming: FileList | File[]) => {
    setStatusError('');
    const allowed = ['image/jpeg', 'image/jpg', 'image/pjpeg', 'image/png', 'image/webp', 'image/gif'];
    const valid = Array.from(incoming).filter((file) => allowed.includes(file.type.toLowerCase()));
    if (valid.length < incoming.length) {
      setStatusError('Some files were skipped. Only JPEG, PNG, WebP, and GIF images are supported.');
    }
    setFiles((prev) => [...prev, ...valid].slice(0, 10));
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) {
      appendFiles(e.dataTransfer.files);
    }
  };

  const handleDeliver = async (e: FormEvent) => {
    e.preventDefault();
    setStatusMessage('');
    setStatusError('');
    if (!selectedClientId) {
      setStatusError('Please select a client account to deliver photos to.');
      return;
    }
    if (files.length === 0) {
      setStatusError('Please select at least one edited image to upload.');
      return;
    }

    setDelivering(true);
    try {
      const formData = new FormData();
      files.forEach((f) => formData.append('photos', f));
      formData.append('eventTitle', eventTitle.trim() || 'Studio Delivery');
      formData.append('category', category);
      formData.append('captureDate', captureDate);
      formData.append('cameraNote', cameraNote.trim());
      if (selectedBookingId) {
        formData.append('bookingId', selectedBookingId);
      }

      const res = await api.studioDeliverPhotos(token, selectedClientId, formData);
      setFiles([]);
      setCameraNote('');
      await onRefresh();
      const linkedRef = res.photos[0]?.bookingReferenceCode;
      setStatusMessage(
        `Delivered ${res.photos.length} photo(s) to ${res.client.fullName}'s My Photos gallery${linkedRef ? ` (linked to ${linkedRef})` : ''}.`
      );
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Delivery upload failed.');
    } finally {
      setDelivering(false);
    }
  };

  return (
    <div className="animate-view-enter max-w-[1280px] mx-auto px-6 py-12 space-y-8">
      {/* Studio Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-[#E4E4E7] dark:border-[#27272A]">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-[#1D4ED8] dark:text-[#60A5FA] font-medium">
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Photographer Studio Portal · {user.email}</span>
          </div>
          <h1 className="font-editorial text-4xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tracking-tight">
            {user.fullName}
          </h1>
          <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">
            Manage bookings, client galleries, and studio deliveries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('deliver')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <UploadCloud className="w-3.5 h-3.5" aria-hidden="true" />
            Deliver Photos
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

      {/* Studio navigation tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-lg w-fit max-w-full overflow-x-auto">
        {visibleTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setStatusMessage('');
              setStatusError('');
              setActiveTab(tab.id);
            }}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              effectiveTab === tab.id
                ? 'bg-white dark:bg-[#2E2E35] text-[#0D0D0F] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white'
            }`}
          >
            {tab.label}
            {tab.id === 'payments' && paymentSummary.pending > 0 && (
              <span className="ml-1.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-mono tabular-nums rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300">
                {paymentSummary.pending}
              </span>
            )}
          </button>
        ))}
      </div>

      {statusMessage && (
        <p role="status" className="text-xs text-[#1E40AF] dark:text-[#93C5FD] bg-[#EFF6FF] dark:bg-[#172554]/50 border border-[#BFDBFE] dark:border-[#1E40AF]/60 rounded-md px-3.5 py-2">
          {statusMessage}
        </p>
      )}
      {statusError && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-md px-3.5 py-2">
          {statusError}
        </p>
      )}

      {loading && !studio ? (
        <div className="py-16 text-center text-sm text-[#71717A] dark:text-[#8B8B96]">Loading studio workspace...</div>
      ) : (
        <>
          {/* STUDIO OVERVIEW */}
          {effectiveTab === 'overview' && (
            <div className="space-y-10">
              <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#E4E4E7] dark:border-[#27272A] py-6 gap-6">
                <div>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Registered Clients</p>
                  <p className="font-mono text-3xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1 tabular-nums">
                    {studio?.stats.clientCount ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Active Bookings</p>
                  <p className="font-mono text-3xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1 tabular-nums">
                    {studio?.stats.upcomingCount ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Projected Revenue</p>
                  <p className="font-mono text-3xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1 tabular-nums">
                    {formatCurrency(studio?.stats.totalRevenueUsd ?? 0)}
                  </p>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
                    {formatCurrency(studio?.stats.verifiedRevenueUsd ?? 0)} verified
                  </p>
                  {(studio?.stats.pendingVerificationCount ?? 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentFilter('Pending Verification');
                        setActiveTab('payments');
                      }}
                      className="text-[11px] text-amber-700 dark:text-amber-400 hover:underline mt-0.5 cursor-pointer"
                    >
                      {studio?.stats.pendingVerificationCount} awaiting verification
                    </button>
                  )}
                </div>
                <div>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Archive Stored</p>
                  <p className="font-mono text-3xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1 tabular-nums">
                    {formatBytes(studio?.stats.totalBytes ?? 0)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-6 border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">Recent Client Bookings</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('bookings')}
                      className="text-xs text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
                    >
                      Manage all
                    </button>
                  </div>

                  {bookings.length === 0 ? (
                    <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] py-4">
                      No client bookings yet. Reservations created in the Client Portal appear here automatically.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                      {bookings.slice(0, 5).map((b) => (
                        <div key={b.id} className="py-3 flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] truncate">{b.eventTitle}</p>
                            <p className="text-xs text-[#71717A] dark:text-[#8B8B96] truncate">
                              {b.userName} · {formatReadableDate(b.eventDate)} · {b.status}
                            </p>
                          </div>
                          <span className="font-mono text-xs text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums shrink-0">
                            {formatCurrency(b.priceUsd)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-6 border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">Latest Gallery Assets</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('deliver')}
                      className="text-xs text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
                    >
                      Deliver more
                    </button>
                  </div>

                  {photos.length === 0 ? (
                    <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] py-4">
                      No photographs have been uploaded yet. Use Deliver Photos to publish edited frames to a client&apos;s private gallery.
                    </p>
                  ) : (
                    <div className="grid grid-cols-3 gap-2.5">
                      {photos.slice(0, 6).map((p, idx) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setLightboxIndex(idx)}
                          className="aspect-[4/3] rounded-lg overflow-hidden bg-[#F4F4F5] dark:bg-[#1C1C21] cursor-pointer"
                        >
                          <SmartImage
                            src={p.signedUrl}
                            alt={p.title}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Public Booking Profile Editor */}
              <form
                onSubmit={handleSaveProfile}
                className="border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-xl p-6 space-y-4"
              >
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">
                    Your Public Booking Profile
                  </h2>
                  <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    These details are shown to clients when they choose their preferred photographer during booking.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label htmlFor="prof-specialty" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                      Specialty
                    </label>
                    <input
                      id="prof-specialty"
                      type="text"
                      value={studioSpecialty}
                      onChange={(e) => setStudioSpecialty(e.target.value)}
                      placeholder="Weddings & Portraits"
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-[#141417] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="prof-city" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                      City / Region
                    </label>
                    <input
                      id="prof-city"
                      type="text"
                      value={studioCity}
                      onChange={(e) => setStudioCity(e.target.value)}
                      placeholder="Hyderabad"
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-[#141417] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="prof-exp" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                      Years of Experience
                    </label>
                    <input
                      id="prof-exp"
                      type="number"
                      min={0}
                      max={60}
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#141417] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="prof-bio" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                    Short Bio <span className="font-normal text-[#71717A] dark:text-[#8B8B96]">(optional)</span>
                  </label>
                  <input
                    id="prof-bio"
                    type="text"
                    maxLength={240}
                    value={studioBio}
                    onChange={(e) => setStudioBio(e.target.value)}
                    placeholder="Editorial wedding & portrait photographer focused on natural light."
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#141417] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-4 py-2 text-xs font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {savingProfile ? 'Saving Profile...' : 'Save Public Profile'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* ALL CLIENT BOOKINGS */}
          {effectiveTab === 'bookings' && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-sm">
                  <Search
                    className="w-4 h-4 text-[#71717A] dark:text-[#8B8B96] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={bookingSearch}
                    onChange={(e) => setBookingSearch(e.target.value)}
                    placeholder="Search client, event, or reference..."
                    className="w-full pl-9 pr-3 py-2 text-sm border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setOnlyMine((prev) => !prev)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                      onlyMine
                        ? 'bg-[#0D0D0F] dark:bg-white text-white dark:text-[#0D0D0F] border-[#0D0D0F] dark:border-white'
                        : 'bg-white dark:bg-[#141417] text-[#52525B] dark:text-[#A1A1AA] border-[#D4D4D8] dark:border-[#3F3F46] hover:border-[#0D0D0F] dark:hover:border-white'
                    }`}
                  >
                    Requested for me
                  </button>

                  <div className="flex items-center gap-1 p-1 bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-lg overflow-x-auto max-w-full">
                    {(['All', ...STATUS_OPTIONS] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setBookingFilter(status)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          bookingFilter === status
                            ? 'bg-white dark:bg-[#2E2E35] text-[#0D0D0F] dark:text-white shadow-xs'
                            : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredBookings.length === 0 ? (
                <div className="border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-12 text-center text-sm text-[#52525B] dark:text-[#A1A1AA]">
                  No bookings match the current filter.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredBookings.map((b) => (
                    <article
                      key={b.id}
                      className="border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">
                          <span className="font-mono text-[#0D0D0F] dark:text-[#F4F4F5]">{b.referenceCode}</span>
                          {' · '}
                          {b.userName} ({b.userEmail})
                          {' · '}
                          {(() => {
                            const vState = getBookingVerificationStatus(b);
                            if (vState === 'Verified') {
                              return (
                                <span className="text-emerald-700 dark:text-emerald-400">
                                  Paid · Verified ({b.payment?.methodLabel || 'Online'})
                                </span>
                              );
                            }
                            if (vState === 'Pending Verification') {
                              return (
                                <span className="text-amber-700 dark:text-amber-400">
                                  Paid · Pending Verification ({b.payment?.methodLabel || 'Online'})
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
                            return (
                              <span className="text-amber-700 dark:text-amber-400">Unpaid</span>
                            );
                          })()}
                        </p>
                        <h3 className="font-editorial text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
                          {b.eventTitle}
                        </h3>
                        <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
                          {b.packageName} · {formatReadableDate(b.eventDate)} at {b.eventTime}
                          {b.durationHours
                            ? ` (${formatDurationLabel(b.durationHours)}${b.isCustomDuration ? ', custom' : ''})`
                            : ''}{' '}
                          · {b.location}
                          {b.photographerName ? ` · Assigned: ${b.photographerName}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <span className="font-mono text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums pr-2">
                          {formatCurrency(b.priceUsd)}
                        </span>
                        <select
                          aria-label={`Status for ${b.referenceCode}`}
                          value={b.status}
                          onChange={(e) =>
                            handleStatusChange(b.id, e.target.value as BookingRecord['status'])
                          }
                          className="px-3 py-2 text-xs font-medium border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417]"
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                        {b.paymentStatus === 'Paid' &&
                          getBookingVerificationStatus(b) === 'Pending Verification' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentFilter('Pending Verification');
                                setActiveTab('payments');
                              }}
                              className="px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 rounded-md hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors cursor-pointer"
                            >
                              Verify Payment
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedClientId(b.userId);
                            setSelectedBookingId(b.id);
                            setEventTitle(b.eventTitle);
                            setCategory(b.serviceCategory);
                            setCaptureDate(b.eventDate);
                            setActiveTab('deliver');
                          }}
                          className="px-3.5 py-2 text-xs font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white transition-colors cursor-pointer"
                        >
                          Deliver Gallery
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PAYMENT VERIFICATION */}
          {effectiveTab === 'payments' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#E4E4E7] dark:border-[#27272A] py-5 gap-6">
                <div>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Submitted Payments</p>
                  <p className="font-mono text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1 tabular-nums">
                    {paymentSummary.submitted}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Pending Verification</p>
                  <p className="font-mono text-2xl font-medium text-amber-700 dark:text-amber-400 mt-1 tabular-nums">
                    {paymentSummary.pending}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Verified Payments</p>
                  <p className="font-mono text-2xl font-medium text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                    {paymentSummary.verified}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">Verified Revenue</p>
                  <p className="font-mono text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-1 tabular-nums">
                    {formatInr(paymentSummary.verifiedRevenueInr)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-1 p-1 bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-lg overflow-x-auto max-w-full">
                  {PAYMENT_FILTERS.map((filter) => (
                    <button
                      key={filter}
                      type="button"
                      onClick={() => setPaymentFilter(filter)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        paymentFilter === filter
                          ? 'bg-white dark:bg-[#2E2E35] text-[#0D0D0F] dark:text-white shadow-xs'
                          : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white'
                      }`}
                    >
                      {filter}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setOnlyMine((prev) => !prev)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                    onlyMine
                      ? 'bg-[#0D0D0F] dark:bg-white text-white dark:text-[#0D0D0F] border-[#0D0D0F] dark:border-white'
                      : 'bg-white dark:bg-[#141417] text-[#52525B] dark:text-[#A1A1AA] border-[#D4D4D8] dark:border-[#3F3F46] hover:border-[#0D0D0F] dark:hover:border-white'
                  }`}
                >
                  Requested for me
                </button>
              </div>

              {filteredPaymentBookings.length === 0 ? (
                <div className="border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-12 text-center space-y-2">
                  <CreditCard className="w-6 h-6 mx-auto text-[#71717A] dark:text-[#8B8B96]" aria-hidden="true" />
                  <p className="font-editorial text-2xl text-[#0D0D0F] dark:text-[#F4F4F5]">
                    No payments in this view
                  </p>
                  <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
                    Submitted client payments appear here for amount verification and confirmation.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredPaymentBookings.map((b) => {
                    const vState = getBookingVerificationStatus(b);
                    const selectedInr = toInrAmount(b.priceUsd);
                    const paidInr = b.payment?.amountInr ?? null;
                    const amountsMatch = paidInr !== null && paidInr === selectedInr;
                    const isBusy = verifyingBookingId === b.id;

                    return (
                      <article
                        key={b.id}
                        className="border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] rounded-xl p-6 space-y-5"
                      >
                        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono text-[#0D0D0F] dark:text-[#F4F4F5]">
                                {b.referenceCode}
                              </span>
                              <span className="text-[#71717A] dark:text-[#8B8B96]">·</span>
                              <span className="text-[#52525B] dark:text-[#A1A1AA]">
                                {b.userName} ({b.userEmail})
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                  vState === 'Verified'
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70'
                                    : vState === 'Rejected'
                                      ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/70'
                                      : vState === 'Pending Verification'
                                        ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70'
                                        : 'bg-[#F4F4F5] dark:bg-[#27272A] text-[#52525B] dark:text-[#A1A1AA]'
                                }`}
                              >
                                {vState}
                              </span>
                            </div>
                            <h3 className="font-editorial text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
                              {b.eventTitle}
                            </h3>
                            <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">
                              {b.packageName} · {formatReadableDate(b.eventDate)} at {b.eventTime} · Booking Status: {b.status}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-3 shrink-0 bg-[#F7F7F8] dark:bg-[#1C1C21] border border-[#E4E4E7] dark:border-[#27272A] rounded-lg px-4 py-3 text-xs">
                            <div>
                              <p className="text-[#71717A] dark:text-[#8B8B96]">Selected Booking Amount</p>
                              <p className="font-mono text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums mt-0.5">
                                {formatInr(selectedInr)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[#71717A] dark:text-[#8B8B96]">Payment Method Amount</p>
                              <p className="font-mono text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums mt-0.5">
                                {paidInr !== null ? formatInr(paidInr) : '—'}
                              </p>
                            </div>
                            {paidInr !== null && (
                              <div className="col-span-2 pt-1.5 border-t border-[#E4E4E7] dark:border-[#27272A] flex items-center gap-1.5">
                                {amountsMatch ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                                    <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                      Amounts match exactly
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
                                    <span className="text-red-700 dark:text-red-400 font-medium">
                                      Amount mismatch — cannot verify
                                    </span>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {b.payment ? (
                          <div className="space-y-4 pt-4 border-t border-[#E4E4E7] dark:border-[#27272A]">
                            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                              <div>
                                <dt className="text-[#71717A] dark:text-[#8B8B96]">Payment Method</dt>
                                <dd className="font-medium text-[#0D0D0F] dark:text-[#F4F4F5] mt-0.5">
                                  {b.payment.methodLabel} · {b.payment.summary}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-[#71717A] dark:text-[#8B8B96]">Transaction / UTR Reference</dt>
                                <dd className="font-mono text-[#0D0D0F] dark:text-[#F4F4F5] mt-0.5 break-all">
                                  {b.payment.transactionRef}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-[#71717A] dark:text-[#8B8B96]">Submitted At</dt>
                                <dd className="text-[#0D0D0F] dark:text-[#F4F4F5] mt-0.5">
                                  {new Date(b.payment.paidAt).toLocaleString()}
                                </dd>
                              </div>
                            </dl>

                            {(b.payment.verifiedBy || b.payment.verificationNote) && (
                              <div className="text-xs bg-[#F7F7F8] dark:bg-[#1C1C21] border border-[#E4E4E7] dark:border-[#27272A] rounded-lg px-3.5 py-2.5 text-[#52525B] dark:text-[#A1A1AA] space-y-0.5">
                                {b.payment.verifiedBy && (
                                  <p>
                                    {vState === 'Verified' ? 'Verified' : 'Reviewed'} by{' '}
                                    <span className="font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
                                      {b.payment.verifiedBy}
                                    </span>
                                    {b.payment.verifiedAt
                                      ? ` · ${new Date(b.payment.verifiedAt).toLocaleString()}`
                                      : ''}
                                  </p>
                                )}
                                {b.payment.verificationNote && (
                                  <p>Note: {b.payment.verificationNote}</p>
                                )}
                              </div>
                            )}

                            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                              <input
                                type="text"
                                maxLength={240}
                                value={verifyNotes[b.id] ?? ''}
                                onChange={(e) =>
                                  setVerifyNotes((prev) => ({
                                    ...prev,
                                    [b.id]: e.target.value,
                                  }))
                                }
                                placeholder="Optional verification note or rejection reason..."
                                className="flex-1 px-3 py-2 text-xs bg-white dark:bg-[#141417] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md"
                              />
                              <div className="flex items-center gap-2 shrink-0">
                                {vState !== 'Verified' && (
                                  <button
                                    type="button"
                                    disabled={isBusy || !amountsMatch}
                                    onClick={() => handleVerifyPayment(b.id, 'verify')}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-md transition-colors cursor-pointer"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                    {isBusy ? 'Saving...' : 'Verify Payment'}
                                  </button>
                                )}
                                {vState !== 'Rejected' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleVerifyPayment(b.id, 'reject')}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/70 bg-white dark:bg-[#141417] hover:bg-red-50 dark:hover:bg-red-950/50 disabled:opacity-50 rounded-md transition-colors cursor-pointer"
                                  >
                                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                    Reject
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-[#71717A] dark:text-[#8B8B96] pt-3 border-t border-[#E4E4E7] dark:border-[#27272A]">
                            Client has not submitted payment yet. Once paid, the exact selected amount and transaction reference will appear here for verification.
                          </p>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* DELIVER PHOTOS TO CLIENT GALLERY */}
          {effectiveTab === 'deliver' && (
            <div className="space-y-8">
              <form
                onSubmit={handleDeliver}
                className="border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-xl p-6 md:p-8 space-y-6"
              >
                <div className="space-y-1">
                  <h2 className="text-lg font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">
                    Deliver Edited Photos to Client Gallery
                  </h2>
                  <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    Link a customer booking so uploaded photos sync straight into that customer&apos;s My Photos gallery with delivery dates and download links.
                  </p>
                </div>

                {clients.length === 0 ? (
                  <div className="bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] rounded-lg p-6 text-sm text-[#52525B] dark:text-[#A1A1AA]">
                    No client accounts have registered yet. Once a client signs up through the Client Portal, you can select them here to deliver final galleries.
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label htmlFor="dlv-client" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                          Recipient Client
                        </label>
                        <select
                          id="dlv-client"
                          value={selectedClientId}
                          onChange={(e) => {
                            setSelectedClientId(e.target.value);
                            setSelectedBookingId('');
                          }}
                          className="w-full px-3 py-2 text-sm bg-white dark:bg-[#141417] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md"
                        >
                          {clients.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.fullName} ({c.email})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="dlv-booking" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                          Linked Booking
                        </label>
                        <select
                          id="dlv-booking"
                          value={selectedBookingId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setSelectedBookingId(nextId);
                            const match = clientBookings.find((b) => b.id === nextId);
                            if (match) {
                              setEventTitle(match.eventTitle);
                              setCategory(match.serviceCategory);
                              setCaptureDate(match.eventDate);
                            }
                          }}
                          className="w-full px-3 py-2 text-sm bg-white dark:bg-[#141417] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md"
                        >
                          <option value="">None (general album)</option>
                          {clientBookings.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.referenceCode} · {b.eventTitle} · {formatReadableDate(b.eventDate)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-1">
                        <label htmlFor="dlv-event" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                          Event / Album Name
                        </label>
                        <input
                          id="dlv-event"
                          type="text"
                          list="studio-client-events"
                          required
                          value={eventTitle}
                          onChange={(e) => setEventTitle(e.target.value)}
                          placeholder="Final Edited Collection"
                          className="w-full px-3 py-2 text-sm bg-white dark:bg-[#141417] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md"
                        />
                        <datalist id="studio-client-events">
                          {clientBookings.map((b) => (
                            <option key={b.id} value={b.eventTitle} />
                          ))}
                        </datalist>
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="dlv-category" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                          Category
                        </label>
                        <select
                          id="dlv-category"
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white dark:bg-[#141417] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md"
                        >
                          {SERVICE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="dlv-date" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                          Session Date
                        </label>
                        <input
                          id="dlv-date"
                          type="date"
                          value={captureDate}
                          onChange={(e) => setCaptureDate(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white dark:bg-[#141417] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="dlv-note" className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                        Delivery Note / Camera Info <span className="font-normal text-[#71717A] dark:text-[#8B8B96]">(optional)</span>
                      </label>
                      <input
                        id="dlv-note"
                        type="text"
                        value={cameraNote}
                        onChange={(e) => setCameraNote(e.target.value)}
                        placeholder="Color-graded print masters · 50mm f/1.4"
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-[#141417] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md"
                      />
                    </div>

                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragging(true);
                      }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={handleDrop}
                      className={`border border-dashed rounded-xl p-6 text-center transition-colors ${
                        dragging
                          ? 'border-[#1D4ED8] bg-[#1D4ED8]/5'
                          : 'border-[#D4D4D8] dark:border-[#3F3F46] bg-white dark:bg-[#141417] hover:border-[#71717A] dark:hover:border-[#52525B]'
                      }`}
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={(e) => {
                          if (e.target.files?.length) {
                            appendFiles(e.target.files);
                            e.target.value = '';
                          }
                        }}
                        className="hidden"
                      />
                      <UploadCloud className="w-7 h-7 mx-auto text-[#52525B] dark:text-[#A1A1AA] mb-2" aria-hidden="true" />
                      <p className="text-sm text-[#0D0D0F] dark:text-[#F4F4F5] font-medium">
                        Drop edited gallery files here, or{' '}
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="text-[#1D4ED8] dark:text-[#60A5FA] underline underline-offset-2 cursor-pointer"
                        >
                          browse files
                        </button>
                      </p>
                      <p className="text-xs text-[#71717A] dark:text-[#8B8B96] mt-1">
                        Up to 10 images per batch · JPEG, PNG, WebP, or GIF · Max 10 MB each
                      </p>
                    </div>

                    {files.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                        {files.map((file, idx) => (
                          <div
                            key={`${file.name}-${idx}`}
                            className="relative bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] rounded-lg overflow-hidden"
                          >
                            <img src={previews[idx]} alt={file.name} className="w-full h-24 object-cover" />
                            <button
                              type="button"
                              onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                              aria-label={`Remove ${file.name}`}
                              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <div className="px-2 py-1.5 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                              <p className="truncate font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">{file.name}</p>
                              <p className="font-mono tabular-nums">{formatBytes(file.size)}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={delivering || files.length === 0}
                        className="px-6 py-2.5 text-sm font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        {delivering
                          ? 'Delivering Photos...'
                          : `Deliver ${files.length || ''} Photo${files.length === 1 ? '' : 's'}`}
                      </button>
                    </div>
                  </>
                )}
              </form>

              <section className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">
                      Delivered Photos
                    </h3>
                    <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">
                      Synced frames delivered to customer My Photos galleries.
                    </p>
                  </div>
                  <span className="font-mono text-xs text-[#52525B] dark:text-[#A1A1AA] tabular-nums">
                    {deliveredPhotos.length} delivered
                  </span>
                </div>

                {deliveredPhotos.length === 0 ? (
                  <div className="border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-8 text-center text-sm text-[#52525B] dark:text-[#A1A1AA]">
                    No studio deliveries yet. Photos uploaded above will appear here immediately after delivery.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {deliveredPhotos.map((p) => {
                      const fullIdx = photos.findIndex((item) => item.id === p.id);
                      const clientLabel = clientNameById.get(p.userId) || 'Customer';
                      const deliveredWhen = p.deliveredAt || p.uploadedAt;
                      return (
                        <article
                          key={p.id}
                          className="group border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] rounded-xl overflow-hidden flex flex-col"
                        >
                          <button
                            type="button"
                            onClick={() => setLightboxIndex(fullIdx >= 0 ? fullIdx : 0)}
                            className="aspect-[4/3] w-full overflow-hidden bg-[#F4F4F5] dark:bg-[#1C1C21] cursor-pointer"
                          >
                            <SmartImage
                              src={p.signedUrl}
                              alt={p.title}
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          </button>
                          <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                            <div className="space-y-1 min-w-0">
                              <p className="text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] truncate capitalize">
                                {p.title}
                              </p>
                              <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] truncate">
                                To: {clientLabel}
                                {p.bookingReferenceCode ? ` · ${p.bookingReferenceCode}` : ''}
                              </p>
                              <p className="text-xs text-[#71717A] dark:text-[#8B8B96] truncate">
                                {p.eventTitle} · {p.category} · {formatReadableDate(p.captureDate)}
                              </p>
                              <p className="font-mono text-[11px] text-[#71717A] dark:text-[#8B8B96] truncate">
                                Delivered {new Date(deliveredWhen).toLocaleString()} · {formatBytes(p.sizeBytes)}
                              </p>
                            </div>
                            <div className="pt-2.5 border-t border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between text-xs">
                              <span className="text-[#1D4ED8] dark:text-[#60A5FA] font-medium truncate">
                                Synced to My Photos
                              </span>
                              <a
                                href={p.downloadUrl}
                                download={p.originalFilename}
                                className="inline-flex items-center gap-1 font-medium text-[#0D0D0F] dark:text-[#F4F4F5] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] shrink-0"
                              >
                                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                Download
                              </a>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* CLIENT ROSTER */}
          {effectiveTab === 'clients' && (
            <div className="space-y-4">
              {clients.length === 0 ? (
                <div className="border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-12 text-center space-y-2">
                  <Users className="w-6 h-6 mx-auto text-[#71717A] dark:text-[#8B8B96]" aria-hidden="true" />
                  <p className="font-editorial text-2xl text-[#0D0D0F] dark:text-[#F4F4F5]">No clients registered yet</p>
                  <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
                    Client accounts created via the Client Portal appear here with their booking and gallery summary.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-[#E4E4E7] dark:border-[#27272A] rounded-xl">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#1C1C21] text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                        <th className="py-3 px-4">Client</th>
                        <th className="py-3 px-4">Bookings</th>
                        <th className="py-3 px-4">Photos</th>
                        <th className="py-3 px-4">Storage</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                      {clients.map((c) => (
                        <tr key={c.id} className="bg-white dark:bg-[#141417]">
                          <td className="py-3.5 px-4">
                            <p className="font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">{c.fullName}</p>
                            <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">{c.email}</p>
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#0D0D0F] dark:text-[#F4F4F5]">
                            {c.bookingCount}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#0D0D0F] dark:text-[#F4F4F5]">
                            {c.photoCount}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#52525B] dark:text-[#A1A1AA]">
                            {formatBytes(c.totalBytes)}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedClientId(c.id);
                                setSelectedBookingId('');
                                setActiveTab('deliver');
                              }}
                              className="text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline whitespace-nowrap cursor-pointer"
                            >
                              Deliver photos
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* LOGIN HISTORY AUDIT (Authorized Admin Only) */}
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
        />
      )}
    </div>
  );
}
