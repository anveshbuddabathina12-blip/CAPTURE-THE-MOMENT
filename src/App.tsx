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

  const loadClientWorkspace = useCallback(async (activeToken: string) => {
    setWorkspaceLoading(true);
    try {
      const [bkgRes, phoRes, archRes] = await Promise.all([
        api.listBookings(activeToken),
        api.listPhotos(activeToken),
        api.getArchitecture(activeToken),
      ]);
      setBookings(bkgRes.bookings);
      setPhotos(phoRes.photos);
      setArchitecture(archRes);
    } catch {
      // Errors surfaced inline within dashboard actions
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  const loadStudioWorkspace = useCallback(async (activeToken: string) => {
    setWorkspaceLoading(true);
    try {
      const [studioRes, archRes] = await Promise.all([
        api.getStudioOverview(activeToken),
        api.getArchitecture(activeToken),
      ]);
      setStudio(studioRes);
      setArchitecture(archRes);
    } catch {
      // Errors surfaced inline within studio actions
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  const openPortal = (portal: PortalType) => {
    setAuthContextMessage('');
    if (user) {
      if (user.role === 'photographer' && portal === 'photographer') {
        setRoute('studio');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (user.role === 'client' && portal === 'client') {
        setRoute('dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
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
        setAuthContextMessage('Sign in with a Photographer Studio account to access studio tools.');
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
            loading={workspaceLoading}
            onChangeTab={setDashboardTab}
            onSignOut={handleSignOut}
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
            loading={workspaceLoading}
            onRefresh={() => loadStudioWorkspace(token)}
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
