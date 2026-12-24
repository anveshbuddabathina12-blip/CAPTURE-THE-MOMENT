/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import type { ThemeMode } from './components/ThemeToggle';
import { useFirebase } from './context/FirebaseProvider';
import { api } from './lib/api';
import { auth } from './lib/firebase';
import {
  buildFirestoreStudioOverview,
  createFirestoreBooking,
  deleteFirestoreBooking,
  deleteFirestoreLoginHistoryByDate,
  isFirebaseAdminUser,
  listFirestoreClientBookings,
  listFirestoreLoginHistory,
  listFirestorePhotographers,
  listFirestorePhotos,
  payFirestoreBooking,
  recordFirestoreLoginEvent,
  updateFirestoreBookingCoupon,
  updateFirestoreBookingStatus,
  updateFirestorePhotographerProfile,
  verifyFirestoreBookingPayment,
} from './lib/firestoreStore';
import { AuthView } from './views/AuthView';
import { BookingView } from './views/BookingView';
import { ConfirmationView } from './views/ConfirmationView';
import { DashboardView } from './views/DashboardView';
import { HomeView } from './views/HomeView';
import { PackagesView } from './views/PackagesView';
import { PaymentView } from './views/PaymentView';
import { PhotographerDashboardView } from './views/PhotographerDashboardView';
import { PhotographersView } from './views/PhotographersView';
import type {
  AppRoute,
  BookingRecord,
  DashboardTab,
  LoginHistoryRecord,
  PhotoItem,
  PhotographyPackage,
  PhotographerDirectoryItem,
  PortalType,
  PublicUser,
  StudioOverview,
} from './types';

function getInitialNavigationState(): {
  route: AppRoute;
  authMode: 'login' | 'register';
} {
  try {
    const pathname = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
    if (pathname === '/register' || pathname === '/signup') {
      return { route: 'auth', authMode: 'register' };
    }
    if (pathname === '/login' || pathname === '/signin' || pathname === '/auth') {
      return { route: 'auth', authMode: 'login' };
    }
    if (pathname === '/packages') return { route: 'packages', authMode: 'login' };
    if (pathname === '/photographers') return { route: 'photographers', authMode: 'login' };
    if (pathname === '/book') return { route: 'book', authMode: 'login' };
  } catch {
    // Ignore location access errors
  }
  return { route: 'home', authMode: 'login' };
}

export default function App() {
  const initialNav = getInitialNavigationState();
  const [route, setRoute] = useState<AppRoute>(initialNav.route);
  const [initialAuthMode, setInitialAuthMode] = useState<'login' | 'register'>(initialNav.authMode);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('cm_theme');
      if (saved === 'dark' || saved === 'light') return saved;
      if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    } catch {
      // Ignore storage access errors
    }
    return 'light';
  });
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>('overview');
  const [packages, setPackages] = useState<PhotographyPackage[]>([]);
  const [photographers, setPhotographers] = useState<PhotographerDirectoryItem[]>([]);
  const [merchantUpiId, setMerchantUpiId] = useState<string>('capturingmoments@okaxis');
  const [selectedPackageId, setSelectedPackageId] = useState<string>('wedding-signature');
  const [selectedPhotographerId, setSelectedPhotographerId] = useState<string>('auto');

  // Auth session stored strictly in React memory (never localStorage/sessionStorage)
  const { signOutFirebase } = useFirebase();
  const [user, setUser] = useState<PublicUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authSource, setAuthSource] = useState<'express' | 'firebase'>('express');
  const [requestedPortal, setRequestedPortal] = useState<PortalType | null>(null);
  const [authContextMessage, setAuthContextMessage] = useState<string>('');
  const [postAuthRoute, setPostAuthRoute] = useState<AppRoute | null>(null);

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [studio, setStudio] = useState<StudioOverview | null>(null);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryRecord[]>([]);
  const [studioLoginHistory, setStudioLoginHistory] = useState<LoginHistoryRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [gallerySyncing, setGallerySyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('cm_theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const loadPhotographers = useCallback(() => {
    Promise.all([
      api.getPhotographers().then((res) => res.photographers).catch(() => []),
      listFirestorePhotographers().catch(() => []),
    ]).then(([roster, cloudPhotographers]) => {
      const seen = new Set(roster.map((p) => p.id));
      const merged = [
        ...roster,
        ...cloudPhotographers.filter((p) => !seen.has(p.id)),
      ];
      setPhotographers(merged);
    });
  }, []);

  useEffect(() => {
    api
      .getPackages()
      .then((res) => {
        setPackages(res.packages);
        if (res.merchantUpiId) setMerchantUpiId(res.merchantUpiId);
        if (res.packages[0]?.id) {
          setSelectedPackageId((prev) => prev || res.packages[0].id);
        }
      })
      .catch(() => {
        setPackages([]);
      });
    loadPhotographers();
  }, [loadPhotographers]);

  const loadClientHistory = useCallback(async (activeToken: string, source: 'express' | 'firebase' = authSource) => {
    setHistoryLoading(true);
    try {
      if (source === 'firebase') {
        const hist = await listFirestoreLoginHistory();
        setLoginHistory(hist);
      } else {
        const res = await api.getLoginHistory(activeToken, { limit: 500 });
        setLoginHistory(res.history);
      }
    } catch {
      // Keep existing list on transient error
    } finally {
      setHistoryLoading(false);
    }
  }, [authSource]);

  const loadStudioHistory = useCallback(async (activeToken: string, source: 'express' | 'firebase' = authSource) => {
    setHistoryLoading(true);
    try {
      if (source === 'firebase') {
        const hist = await listFirestoreLoginHistory();
        setStudioLoginHistory(hist);
      } else {
        const res = await api.getStudioLoginHistory(activeToken, { limit: 500 });
        setStudioLoginHistory(res.history);
      }
    } catch {
      // Keep existing list on transient error
    } finally {
      setHistoryLoading(false);
    }
  }, [authSource]);

  const loadClientWorkspace = useCallback(
    async (
      activeToken: string,
      canAccessHistory = false,
      source: 'express' | 'firebase' = authSource
    ) => {
      setWorkspaceLoading(true);
      try {
        if (source === 'firebase' && auth.currentUser) {
          const uid = auth.currentUser.uid;
          const [bkgList, phoList, histList] = await Promise.all([
            listFirestoreClientBookings(uid),
            listFirestorePhotos(uid).catch(() => []),
            canAccessHistory && isFirebaseAdminUser(auth.currentUser)
              ? listFirestoreLoginHistory().catch(() => [])
              : Promise.resolve([]),
          ]);
          setBookings(bkgList);
          setPhotos(phoList);
          setLoginHistory(histList);
          setLastSyncedAt(new Date().toISOString());
        } else {
          const [bkgRes, phoRes, histRes] = await Promise.all([
            api.listBookings(activeToken),
            api.listPhotos(activeToken),
            canAccessHistory
              ? api.getLoginHistory(activeToken, { limit: 500 }).catch(() => ({ history: [] }))
              : Promise.resolve({ history: [] }),
          ]);
          setBookings(bkgRes.bookings);
          setPhotos(phoRes.photos);
          setLoginHistory(histRes.history);
          setLastSyncedAt(new Date().toISOString());
        }
      } catch {
        // Errors surfaced inline within dashboard actions
      } finally {
        setWorkspaceLoading(false);
      }
    },
    [authSource]
  );

  const syncClientGallery = useCallback(
    async (activeToken: string, source: 'express' | 'firebase' = authSource) => {
      setGallerySyncing(true);
      try {
        if (source === 'firebase' && auth.currentUser) {
          const uid = auth.currentUser.uid;
          const [bkgList, phoList] = await Promise.all([
            listFirestoreClientBookings(uid),
            listFirestorePhotos(uid).catch(() => []),
          ]);
          setBookings(bkgList);
          setPhotos(phoList);
        } else {
          const [bkgRes, phoRes] = await Promise.all([
            api.listBookings(activeToken),
            api.listPhotos(activeToken),
          ]);
          setBookings(bkgRes.bookings);
          setPhotos(phoRes.photos);
        }
        setLastSyncedAt(new Date().toISOString());
      } catch {
        // Keep current gallery items visible on transient refresh errors
      } finally {
        setGallerySyncing(false);
      }
    },
    [authSource]
  );

  useEffect(() => {
    if (route !== 'dashboard' || user?.role !== 'client' || !token) return;
    if (authSource !== 'express') return;

    if (dashboardTab === 'gallery' || dashboardTab === 'overview') {
      void syncClientGallery(token, 'express');
    }

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void syncClientGallery(token, 'express');
      }
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncClientGallery(token, 'express');
      }
    }, 15000);

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [route, user?.role, token, authSource, dashboardTab, syncClientGallery]);

  const loadStudioWorkspace = useCallback(
    async (
      activeToken: string,
      canAccessHistory = false,
      source: 'express' | 'firebase' = authSource
    ) => {
      setWorkspaceLoading(true);
      try {
        if (source === 'firebase' && auth.currentUser) {
          const [studioRes, histList] = await Promise.all([
            buildFirestoreStudioOverview(auth.currentUser),
            canAccessHistory && isFirebaseAdminUser(auth.currentUser)
              ? listFirestoreLoginHistory().catch(() => [])
              : Promise.resolve([]),
          ]);
          setStudio(studioRes);
          setStudioLoginHistory(histList);
        } else {
          const [studioRes, histRes] = await Promise.all([
            api.getStudioOverview(activeToken),
            canAccessHistory
              ? api.getStudioLoginHistory(activeToken, { limit: 500 }).catch(() => ({ history: [] }))
              : Promise.resolve({ history: [] }),
          ]);
          setStudio(studioRes);
          setStudioLoginHistory(histRes.history);
        }
      } catch {
        // Errors surfaced inline within studio actions
      } finally {
        setWorkspaceLoading(false);
      }
    },
    [authSource]
  );

  const handleDeleteClientHistory = useCallback(
    async (payload: { fromDate: string; toDate: string; portal?: PortalType }) => {
      if (!token) {
        throw new Error('Authentication required.');
      }
      if (authSource === 'firebase') {
        const res = await deleteFirestoreLoginHistoryByDate(payload);
        await loadClientHistory(token, 'firebase');
        return res;
      }
      const res = await api.deleteLoginHistory(token, payload);
      await loadClientHistory(token, 'express');
      return res;
    },
    [token, authSource, loadClientHistory]
  );

  const handleDeleteStudioHistory = useCallback(
    async (payload: { fromDate: string; toDate: string; portal?: PortalType }) => {
      if (!token) {
        throw new Error('Authentication required.');
      }
      if (authSource === 'firebase') {
        const res = await deleteFirestoreLoginHistoryByDate(payload);
        await loadStudioHistory(token, 'firebase');
        return res;
      }
      const res = await api.deleteStudioLoginHistory(token, payload);
      await loadStudioHistory(token, 'express');
      return res;
    },
    [token, authSource, loadStudioHistory]
  );

  const openPortal = (portal: PortalType) => {
    setAuthContextMessage('');
    if (user && token && user.role === portal) {
      setRoute(portal === 'photographer' ? 'studio' : 'dashboard');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setRequestedPortal(portal);
    setPostAuthRoute(portal === 'photographer' ? 'studio' : 'dashboard');
    setRoute('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigate = (nextRoute: AppRoute) => {
    setAuthContextMessage('');
    if (nextRoute === 'auth') {
      setRequestedPortal(null);
      setPostAuthRoute(null);
      setInitialAuthMode('login');
    }
    if (nextRoute === 'dashboard') {
      if (!user) {
        setRequestedPortal('client');
        setPostAuthRoute('dashboard');
        setAuthContextMessage('Sign in or register to view your bookings and private photo gallery.');
        setRoute('auth');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (user.role === 'photographer') {
        setRoute('studio');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    if (nextRoute === 'studio') {
      if (!user) {
        setRequestedPortal('photographer');
        setPostAuthRoute('studio');
        setRoute('auth');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (user.role !== 'photographer') {
        setRequestedPortal('photographer');
        setPostAuthRoute('studio');
        setAuthContextMessage('Sign in to the Photographer Studio Portal with your email and password.');
        setRoute('auth');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectPackageForBooking = (packageId: string) => {
    setSelectedPackageId(packageId);
    navigate('book');
  };

  const handleSelectPhotographerForBooking = (photographerId: string) => {
    setSelectedPhotographerId(photographerId);
    navigate('book');
  };

  const handleAuthenticated = async (
    nextUser: PublicUser,
    nextToken: string,
    source: 'express' | 'firebase' = 'express'
  ) => {
    const canAccessHistory = Boolean(nextUser.canManageLoginHistory);
    const nextRoute: AppRoute =
      nextUser.role === 'photographer'
        ? 'studio'
        : postAuthRoute === 'book'
          ? 'book'
          : 'dashboard';

    setAuthSource(source);
    setUser(nextUser);
    setToken(nextToken);
    setAuthContextMessage('');
    setRequestedPortal(null);
    setPostAuthRoute(null);
    setInitialAuthMode('login');
    if (!canAccessHistory) {
      setDashboardTab('overview');
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (nextUser.role === 'photographer') {
      void loadStudioWorkspace(nextToken, canAccessHistory, source);
      loadPhotographers();
    } else {
      void loadClientWorkspace(nextToken, canAccessHistory, source);
    }
  };

  const handleSignOut = async () => {
    if (authSource === 'firebase') {
      if (auth.currentUser && user) {
        void recordFirestoreLoginEvent(auth.currentUser, user.role, 'logout');
      }
      await signOutFirebase().catch(() => {});
    } else {
      await api.logout(token);
    }
    setAuthSource('express');
    setUser(null);
    setToken(null);
    setRequestedPortal(null);
    setDashboardTab('overview');
    setBookings([]);
    setPhotos([]);
    setStudio(null);
    setLoginHistory([]);
    setStudioLoginHistory([]);
    setLastSyncedAt(null);
    setConfirmedBooking(null);
    setRoute('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBooked = (booking: BookingRecord) => {
    setBookings((prev) => [booking, ...prev]);
    setConfirmedBooking(booking);
    setRoute('payment');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBookingPaid = (updated: BookingRecord) => {
    setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    setConfirmedBooking(updated);
    setRoute('confirmation');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPayment = (booking: BookingRecord) => {
    setConfirmedBooking(booking);
    setRoute('payment');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePhotosAdded = (newPhotos: PhotoItem[]) => {
    setPhotos((prev) => [...newPhotos, ...prev]);
  };

  const handlePhotoUpdated = (
    photoId: string,
    urls: { signedUrl: string; downloadUrl: string; expiresAt: string }
  ) => {
    setPhotos((prev) =>
      prev.map((p) => (p.id === photoId ? { ...p, ...urls } : p))
    );
  };

  const handlePhotoDeleted = (photoId: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
  };

  const handleBookingUpdated = (updated: BookingRecord) => {
    setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
  };

  const handleBookingDeleted = (bookingId: string) => {
    setBookings((prev) => prev.filter((b) => b.id !== bookingId));
  };

  return (
    <div className="min-h-screen flex flex-col bg-transparent text-[#0D0D0F] dark:text-[#F4F4F5] transition-colors duration-200">
      <Header currentRoute={route} user={user} onNavigate={navigate} />

      <main className="flex-1">
        {route === 'home' && (
          <HomeView
            packages={packages}
            photographers={photographers}
            theme={theme}
            onChangeTheme={setTheme}
            onNavigate={navigate}
            onSelectPackageForBooking={handleSelectPackageForBooking}
            onBookWithPhotographer={handleSelectPhotographerForBooking}
          />
        )}

        {route === 'photographers' && (
          <PhotographersView
            photographers={photographers}
            onBookWithPhotographer={handleSelectPhotographerForBooking}
          />
        )}

        {route === 'packages' && (
          <PackagesView
            packages={packages}
            onSelectPackage={handleSelectPackageForBooking}
          />
        )}

        {route === 'book' && (
          <BookingView
            packages={packages}
            photographers={photographers}
            initialPackageId={selectedPackageId}
            initialPhotographerId={selectedPhotographerId}
            user={user}
            token={token}
            onRequireAuth={(msg) => {
              setRequestedPortal('client');
              setPostAuthRoute('book');
              setAuthContextMessage(msg);
              setRoute('auth');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onCreateBooking={
              authSource === 'firebase'
                ? async (pkg, payload) => {
                    if (!auth.currentUser) {
                      throw new Error('Please sign in again to save your booking.');
                    }
                    return createFirestoreBooking(auth.currentUser, pkg, payload);
                  }
                : undefined
            }
            onBooked={handleBooked}
          />
        )}

        {route === 'payment' && confirmedBooking && token && (
          <PaymentView
            booking={confirmedBooking}
            token={token}
            merchantUpiId={merchantUpiId}
            onApplyCoupon={
              authSource === 'firebase'
                ? async (booking, code) => {
                    if (!code) {
                      return updateFirestoreBookingCoupon(booking, null);
                    }
                    const validated = await api.validateCoupon({
                      code,
                      packageId: booking.packageId,
                      durationHours: booking.durationHours,
                    });
                    return updateFirestoreBookingCoupon(booking, validated.coupon);
                  }
                : undefined
            }
            onPayBooking={
              authSource === 'firebase'
                ? async (booking, payload) => payFirestoreBooking(booking, payload)
                : undefined
            }
            onBookingUpdated={(updated) => {
              setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
              setConfirmedBooking(updated);
            }}
            onPaid={handleBookingPaid}
            onPayLater={() => {
              setRoute('confirmation');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {route === 'confirmation' && confirmedBooking && (
          <ConfirmationView
            booking={confirmedBooking}
            onGoToDashboard={(tab) => {
              setDashboardTab(tab);
              navigate('dashboard');
            }}
            onBookAnother={() => navigate('book')}
            onPayNow={() => handleOpenPayment(confirmedBooking)}
          />
        )}

        {route === 'auth' && (
          <AuthView
            initialPortal={requestedPortal}
            initialMode={authContextMessage.includes('register') ? 'register' : initialAuthMode}
            contextMessage={authContextMessage}
            onAuthenticated={handleAuthenticated}
          />
        )}

        {route === 'dashboard' && user && token && user.role === 'client' && (
          <DashboardView
            user={user}
            token={token}
            activeTab={dashboardTab}
            bookings={bookings}
            photos={photos}
            loginHistory={loginHistory}
            historyLoading={historyLoading}
            loading={workspaceLoading}
            onChangeTab={setDashboardTab}
            onSignOut={handleSignOut}
            onRefreshHistory={() => void loadClientHistory(token)}
            onDeleteHistoryByDate={handleDeleteClientHistory}
            onBookNew={() => navigate('book')}
            onInspectConfirmation={(booking) => {
              setConfirmedBooking(booking);
              setRoute('confirmation');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onPhotosAdded={handlePhotosAdded}
            onPhotoUpdated={handlePhotoUpdated}
            onPhotoDeleted={handlePhotoDeleted}
            onBookingUpdated={handleBookingUpdated}
            onBookingDeleted={handleBookingDeleted}
            onUpdateBookingStatusApi={
              authSource === 'firebase'
                ? async (booking, status) => {
                    await updateFirestoreBookingStatus(booking.id, status);
                    return { ...booking, status, updatedAt: new Date().toISOString() };
                  }
                : undefined
            }
            onDeleteBookingApi={
              authSource === 'firebase'
                ? async (bookingId) => deleteFirestoreBooking(bookingId)
                : undefined
            }
            onPayBooking={handleOpenPayment}
            onRefreshGallery={() => void syncClientGallery(token, authSource)}
            gallerySyncing={gallerySyncing}
            lastSyncedAt={lastSyncedAt}
          />
        )}

        {route === 'studio' && user && token && user.role === 'photographer' && (
          <PhotographerDashboardView
            user={user}
            token={token}
            studio={studio}
            loginHistory={studioLoginHistory}
            historyLoading={historyLoading}
            loading={workspaceLoading}
            onRefresh={() => loadStudioWorkspace(token, Boolean(user.canManageLoginHistory), authSource)}
            onRefreshHistory={() => void loadStudioHistory(token, authSource)}
            onDeleteHistoryByDate={handleDeleteStudioHistory}
            onProfileUpdated={(updatedUser) => {
              setUser(updatedUser);
              loadPhotographers();
            }}
            onSaveStudioProfile={
              authSource === 'firebase'
                ? async (payload) => {
                    if (!auth.currentUser) {
                      throw new Error('Please sign in again to save your profile.');
                    }
                    await updateFirestorePhotographerProfile(auth.currentUser, payload);
                    return { ...user, ...payload };
                  }
                : undefined
            }
            onUpdateStudioBookingStatus={
              authSource === 'firebase'
                ? async (bookingId, nextStatus) => updateFirestoreBookingStatus(bookingId, nextStatus)
                : undefined
            }
            onVerifyStudioPayment={
              authSource === 'firebase'
                ? async (booking, decision, note) => {
                    if (!auth.currentUser) {
                      throw new Error('Please sign in again to verify payments.');
                    }
                    await verifyFirestoreBookingPayment(auth.currentUser, booking, decision, note);
                  }
                : undefined
            }
            onSignOut={handleSignOut}
          />
        )}
      </main>

      <Footer
        onNavigate={navigate}
        onOpenPortal={openPortal}
        theme={theme}
        onChangeTheme={setTheme}
      />
    </div>
  );
}
