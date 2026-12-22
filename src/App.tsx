/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import type { ThemeMode } from './components/ThemeToggle';
import { api } from './lib/api';
import { ArchitectureView } from './views/ArchitectureView';
import { AuthView } from './views/AuthView';
import { BookingView } from './views/BookingView';
import { ConfirmationView } from './views/ConfirmationView';
import { DashboardView } from './views/DashboardView';
import { HomeView } from './views/HomeView';
import { PackagesView } from './views/PackagesView';
import { PaymentView } from './views/PaymentView';
import { PhotographerDashboardView } from './views/PhotographerDashboardView';
import type {
  AppRoute,
  ArchitectureSummary,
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

export default function App() {
  const [route, setRoute] = useState<AppRoute>('home');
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

  // Auth session stored strictly in React memory (never localStorage/sessionStorage)
  const [user, setUser] = useState<PublicUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [requestedPortal, setRequestedPortal] = useState<PortalType | null>(null);
  const [authContextMessage, setAuthContextMessage] = useState<string>('');
  const [postAuthRoute, setPostAuthRoute] = useState<AppRoute | null>(null);

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [architecture, setArchitecture] = useState<ArchitectureSummary | null>(null);
  const [studio, setStudio] = useState<StudioOverview | null>(null);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryRecord[]>([]);
  const [studioLoginHistory, setStudioLoginHistory] = useState<LoginHistoryRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [switchingPortal, setSwitchingPortal] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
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
    api
      .getPhotographers()
      .then((res) => setPhotographers(res.photographers))
      .catch(() => setPhotographers([]));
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

  const loadClientHistory = useCallback(async (activeToken: string) => {
    setHistoryLoading(true);
    try {
      const res = await api.getLoginHistory(activeToken, { limit: 100 });
      setLoginHistory(res.history);
    } catch {
      // Keep existing list on transient error
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const loadStudioHistory = useCallback(async (activeToken: string) => {
    setHistoryLoading(true);
    try {
      const res = await api.getStudioLoginHistory(activeToken, { limit: 200 });
      setStudioLoginHistory(res.history);
    } catch {
      // Keep existing list on transient error
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const loadClientWorkspace = useCallback(async (activeToken: string) => {
    setWorkspaceLoading(true);
    try {
      const [bkgRes, phoRes, archRes, histRes] = await Promise.all([
        api.listBookings(activeToken),
        api.listPhotos(activeToken),
        api.getArchitecture(activeToken),
        api.getLoginHistory(activeToken, { limit: 100 }).catch(() => ({ history: [] })),
      ]);
      setBookings(bkgRes.bookings);
      setPhotos(phoRes.photos);
      setArchitecture(archRes);
      setLoginHistory(histRes.history);
    } catch {
      // Errors surfaced inline within dashboard actions
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  const loadStudioWorkspace = useCallback(async (activeToken: string) => {
    setWorkspaceLoading(true);
    try {
      const [studioRes, archRes, histRes] = await Promise.all([
        api.getStudioOverview(activeToken),
        api.getArchitecture(activeToken),
        api.getStudioLoginHistory(activeToken, { limit: 200 }).catch(() => ({ history: [] })),
      ]);
      setStudio(studioRes);
      setArchitecture(archRes);
      setStudioLoginHistory(histRes.history);
    } catch {
      // Errors surfaced inline within studio actions
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  const handleSwitchPortal = useCallback(
    async (targetPortal: PortalType) => {
      if (!token || switchingPortal) return;
      setSwitchingPortal(true);
      try {
        const res = await api.switchPortal(token, targetPortal);
        setUser(res.user);
        setToken(res.token);
        if (targetPortal === 'photographer') {
          await loadStudioWorkspace(res.token);
          loadPhotographers();
          setRoute('studio');
        } else {
          await loadClientWorkspace(res.token);
          setRoute('dashboard');
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch {
        setRequestedPortal(targetPortal);
        setPostAuthRoute(targetPortal === 'photographer' ? 'studio' : 'dashboard');
        setRoute('auth');
      } finally {
        setSwitchingPortal(false);
      }
    },
    [token, switchingPortal, loadClientWorkspace, loadStudioWorkspace, loadPhotographers]
  );

  const openPortal = (portal: PortalType) => {
    setAuthContextMessage('');
    if (user && token) {
      if (user.role === portal) {
        setRoute(portal === 'photographer' ? 'studio' : 'dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      void handleSwitchPortal(portal);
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
        void handleSwitchPortal('client');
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
        void handleSwitchPortal('photographer');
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

  const handleAuthenticated = async (nextUser: PublicUser, nextToken: string) => {
    setUser(nextUser);
    setToken(nextToken);
    setAuthContextMessage('');
    setRequestedPortal(null);

    if (nextUser.role === 'photographer') {
      await loadStudioWorkspace(nextToken);
      loadPhotographers();
      setRoute('studio');
    } else {
      await loadClientWorkspace(nextToken);
      setRoute(postAuthRoute === 'book' ? 'book' : 'dashboard');
    }
    setPostAuthRoute(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignOut = async () => {
    await api.logout(token);
    setUser(null);
    setToken(null);
    setRequestedPortal(null);
    setBookings([]);
    setPhotos([]);
    setStudio(null);
    setLoginHistory([]);
    setStudioLoginHistory([]);
    setArchitecture(null);
    setConfirmedBooking(null);
    setRoute('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBooked = (booking: BookingRecord) => {
    setBookings((prev) => [booking, ...prev]);
    setConfirmedBooking(booking);
    setRoute('payment');
    if (token) {
      api.getArchitecture(token).then(setArchitecture).catch(() => {});
    }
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
    if (token) {
      api.getArchitecture(token).then(setArchitecture).catch(() => {});
    }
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
    if (token) {
      api.getArchitecture(token).then(setArchitecture).catch(() => {});
    }
  };

  const handleBookingUpdated = (updated: BookingRecord) => {
    setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
  };

  const handleBookingDeleted = (bookingId: string) => {
    setBookings((prev) => prev.filter((b) => b.id !== bookingId));
    if (token) {
      api.getArchitecture(token).then(setArchitecture).catch(() => {});
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#0D0D0F] text-[#0D0D0F] dark:text-[#F4F4F5] transition-colors duration-200">
      <Header currentRoute={route} user={user} onNavigate={navigate} />

      <main className="flex-1">
        {route === 'home' && (
          <HomeView
            packages={packages}
            theme={theme}
            onChangeTheme={setTheme}
            onNavigate={navigate}
            onSelectPackageForBooking={handleSelectPackageForBooking}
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
            user={user}
            token={token}
            onRequireAuth={(msg) => {
              setRequestedPortal('client');
              setPostAuthRoute('book');
              setAuthContextMessage(msg);
              setRoute('auth');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBooked={handleBooked}
          />
        )}

        {route === 'payment' && confirmedBooking && token && (
          <PaymentView
            booking={confirmedBooking}
            token={token}
            merchantUpiId={merchantUpiId}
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
            initialMode={authContextMessage.includes('register') ? 'register' : 'login'}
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
            architecture={architecture}
            loginHistory={loginHistory}
            historyLoading={historyLoading}
            switchingPortal={switchingPortal}
            loading={workspaceLoading}
            onChangeTab={setDashboardTab}
            onSignOut={handleSignOut}
            onSwitchToStudio={() => void handleSwitchPortal('photographer')}
            onRefreshHistory={() => void loadClientHistory(token)}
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
            onPayBooking={handleOpenPayment}
          />
        )}

        {route === 'studio' && user && token && user.role === 'photographer' && (
          <PhotographerDashboardView
            user={user}
            token={token}
            studio={studio}
            loginHistory={studioLoginHistory}
            historyLoading={historyLoading}
            switchingPortal={switchingPortal}
            loading={workspaceLoading}
            onRefresh={() => loadStudioWorkspace(token)}
            onRefreshHistory={() => void loadStudioHistory(token)}
            onSwitchToClient={() => void handleSwitchPortal('client')}
            onProfileUpdated={(updatedUser) => {
              setUser(updatedUser);
              loadPhotographers();
            }}
            onSignOut={handleSignOut}
          />
        )}

        {route === 'architecture' && (
          <ArchitectureView
            user={user}
            architecture={architecture}
            onNavigate={navigate}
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
