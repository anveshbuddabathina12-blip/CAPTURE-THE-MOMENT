import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Camera, Eye, EyeOff, KeyRound, Users } from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { useFirebase } from '../context/FirebaseProvider';
import { api } from '../lib/api';
import { recordFirestoreLoginEvent, syncFirebaseUserProfile } from '../lib/firestoreStore';
import { isTrustedOAuthOrigin } from '../lib/oauthOrigin';
import type {
  OAuthProvider,
  OAuthProviderAvailability,
  PortalType,
  PublicUser,
} from '../types';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

interface AuthViewProps {
  initialPortal?: PortalType | null;
  initialMode?: 'login' | 'register';
  contextMessage?: string;
  onAuthenticated: (user: PublicUser, token: string, source?: 'express' | 'firebase') => void;
}

const SOCIAL_PROVIDERS: {
  id: OAuthProvider;
  label: string;
}[] = [
  { id: 'google', label: 'Google' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'github', label: 'GitHub' },
];

function ProviderLogo({ provider }: { provider: OAuthProvider }) {
  if (provider === 'google') {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z"
        />
        <path
          fill="#34A853"
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
        />
        <path
          fill="#FBBC05"
          d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84Z"
        />
        <path
          fill="#EA4335"
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
        />
      </svg>
    );
  }
  if (provider === 'facebook') {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
        <path
          fill="#1877F2"
          d="M24 12a12 12 0 1 0-13.88 11.86v-8.39H7.08V12h3.04V9.36c0-3 1.79-4.66 4.53-4.66 1.31 0 2.68.23 2.68.23v2.95h-1.51c-1.49 0-1.95.92-1.95 1.87V12h3.32l-.53 3.47h-2.79v8.39A12 12 0 0 0 24 12Z"
        />
        <path
          fill="#FFFFFF"
          d="m16.67 15.47.53-3.47h-3.32V9.75c0-.95.46-1.87 1.95-1.87h1.51V4.93s-1.37-.23-2.68-.23c-2.74 0-4.53 1.66-4.53 4.66V12H7.08v3.47h3.04v8.39a12.1 12.1 0 0 0 3.76 0v-8.39h2.79Z"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 fill-current" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48l-.01-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.15-1.11-1.46-1.11-1.46-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03a9.58 9.58 0 0 1 5 0c1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.85-2.34 4.7-4.57 4.94.36.31.68.92.68 1.85l-.01 2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" />
    </svg>
  );
}

export function AuthView({
  initialPortal = null,
  initialMode = 'login',
  contextMessage,
  onAuthenticated,
}: AuthViewProps) {
  const { signInWithGoogle } = useFirebase();
  const [selectedPortal, setSelectedPortal] = useState<PortalType | null>(initialPortal);
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [oauthProviders, setOAuthProviders] = useState<OAuthProviderAvailability | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [oauthLoading, setOAuthLoading] = useState<OAuthProvider | null>(null);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const clearPopupWatcher = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    popupRef.current = null;
  }, []);

  useEffect(() => {
    setSelectedPortal(initialPortal);
  }, [initialPortal]);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    api
      .getOAuthProviders()
      .then((res) => setOAuthProviders(res.providers))
      .catch(() => setOAuthProviders(null));
  }, []);

  // Listen for exact same-origin postMessage from OAuth popup
  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      const data = event.data as { type?: string; error?: string } | null;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'OAUTH_AUTH_SUCCESS') {
        clearPopupWatcher();
        setError('');
        try {
          const res = await api.completeOAuthLogin();
          onAuthenticated(res.user, res.token);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to finish sign-in.');
        } finally {
          setOAuthLoading(null);
        }
      } else if (data.type === 'OAUTH_AUTH_ERROR') {
        clearPopupWatcher();
        setOAuthLoading(null);
        setError(data.error || 'Social sign-in could not be completed.');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      clearPopupWatcher();
    };
  }, [clearPopupWatcher, onAuthenticated]);

  const choosePortal = (portal: PortalType) => {
    setSelectedPortal(portal);
    setMode(initialMode);
    setError('');
    setStatusMessage('');
    setPassword('');
    setResetToken('');
    setNewPassword('');
    setConfirmNewPassword('');
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError('');
    setStatusMessage('');
    setShowPassword(false);
  };

  const handleSocialSignIn = async (provider: OAuthProvider) => {
    if (!selectedPortal || oauthLoading || submitting) return;
    setError('');
    setStatusMessage('');
    setOAuthLoading(provider);

    if (provider === 'google') {
      try {
        const fbUser = await signInWithGoogle();
        const syncedUser = await syncFirebaseUserProfile(fbUser, selectedPortal);
        void recordFirestoreLoginEvent(fbUser, selectedPortal, 'oauth');
        onAuthenticated(syncedUser, 'firebase-session', 'firebase');
      } catch (err) {
        const message =
          err instanceof Error && err.message.includes('popup-closed-by-user')
            ? 'Google sign-in popup was closed before completing.'
            : err instanceof Error
              ? err.message
              : 'Google sign-in could not be completed.';
        setError(message);
      } finally {
        setOAuthLoading(null);
      }
      return;
    }

    try {
      const { url } = await api.getOAuthUrl(provider, selectedPortal);
      const width = 520;
      const height = 660;
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
      const popup = window.open(
        url,
        'cm_oauth_popup',
        `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
      );

      if (!popup) {
        setOAuthLoading(null);
        setError('Your browser blocked the sign-in popup. Please allow popups and try again.');
        return;
      }

      clearPopupWatcher();
      popupRef.current = popup;
      pollTimerRef.current = window.setInterval(() => {
        if (!popupRef.current || popupRef.current.closed) {
          clearPopupWatcher();
          setOAuthLoading((current) => (current === provider ? null : current));
        }
      }, 500);
    } catch (err) {
      setOAuthLoading(null);
      setError(err instanceof Error ? err.message : 'Social sign-in is not available right now.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPortal) return;
    setError('');
    setStatusMessage('');
    setSubmitting(true);

    try {
      if (mode === 'forgot') {
        const res = await api.forgotPassword({ email, portal: selectedPortal });
        setStatusMessage(res.message);
      } else if (mode === 'reset') {
        if (newPassword !== confirmNewPassword) {
          setError('Passwords do not match.');
          return;
        }
        const res = await api.resetPassword({ token: resetToken, newPassword });
        setResetToken('');
        setNewPassword('');
        setConfirmNewPassword('');
        setPassword('');
        setMode('login');
        setStatusMessage(res.message);
      } else if (mode === 'register') {
        const res = await api.register({
          fullName,
          email,
          phone,
          password,
          role: selectedPortal,
        });
        onAuthenticated(res.user, res.token);
      } else {
        const res = await api.login({
          email,
          password,
          portal: selectedPortal,
        });
        onAuthenticated(res.user, res.token);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  // Step 1: Dual Portal Selector View
  if (!selectedPortal) {
    return (
      <div className="animate-view-enter max-w-[1160px] mx-auto px-6 py-14 lg:py-20 space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-medium text-[#71717A] dark:text-[#8B8B96]">Access Capturing Moments</p>
          <h1 className="font-editorial text-5xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tracking-tight leading-tight">
            Choose your sign-in portal
          </h1>
          <p className="text-base text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
            Anyone can register or sign in to either the Client Portal or the Photographer Studio Portal using the same email and password. Sign-ins are logged securely for studio audit history.
          </p>
          {contextMessage && (
            <p className="text-xs text-[#1D4ED8] dark:text-[#60A5FA] pt-1">{contextMessage}</p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Client Portal Card */}
          <button
            type="button"
            onClick={() => choosePortal('client')}
            className="group text-left border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] rounded-2xl overflow-hidden flex flex-col cursor-pointer hover:border-[#0D0D0F] dark:hover:border-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <div className="aspect-[16/10] w-full overflow-hidden bg-[#F4F4F5] dark:bg-[#1C1C21]">
              <SmartImage
                src="/src/assets/images/cover_reception_udaipur_1798057969678.jpg"
                alt="Twilight lakeside Indian wedding reception beneath chandeliers and warm fairy lights overlooking Lake Pichola in Udaipur"
                loading="eager"
                className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
            </div>
            <div className="p-8 flex-1 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs text-[#71717A] dark:text-[#8B8B96]">
                  <Users className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
                  <span>Client Portal</span>
                </div>
                <h2 className="font-editorial text-3xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
                  Clients &amp; Families
                </h2>
                <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                  Book photography sessions, track confirmation status, upload your own event memories, and download full-resolution galleries anytime.
                </p>
              </div>
              <span className="inline-flex items-center justify-center w-full py-2.5 px-4 text-sm font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md group-hover:bg-[#1D4ED8] dark:group-hover:bg-[#3B82F6] dark:group-hover:text-white transition-colors">
                Continue to Client Portal
              </span>
            </div>
          </button>

          {/* Photographer Studio Portal Card */}
          <button
            type="button"
            onClick={() => choosePortal('photographer')}
            className="group text-left border border-[#27272A] bg-[#0D0D0F] text-white rounded-2xl overflow-hidden flex flex-col cursor-pointer hover:border-[#1D4ED8] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <div className="aspect-[16/10] w-full overflow-hidden bg-[#18181B]">
              <SmartImage
                src="/src/assets/images/cover_portrait_kanjeevaram_1798057970685.jpg"
                alt="Editorial portrait of a South Indian woman in an heirloom ivory and gold Kanjeevaram silk saree beside carved rosewood pillars"
                loading="eager"
                className="w-full h-full object-cover object-[50%_18%] opacity-95 transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
            </div>
            <div className="p-8 flex-1 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs text-white/65">
                  <Camera className="w-4 h-4 text-[#60A5FA]" aria-hidden="true" />
                  <span>Studio Portal</span>
                </div>
                <h2 className="font-editorial text-3xl font-medium text-white">
                  Photographers &amp; Team
                </h2>
                <p className="text-sm text-white/75 leading-relaxed">
                  Review all client bookings, confirm or complete upcoming shoots, manage the client roster, and deliver edited high-resolution frames directly to client galleries.
                </p>
              </div>
              <span className="inline-flex items-center justify-center w-full py-2.5 px-4 text-sm font-medium text-[#0D0D0F] bg-white rounded-md group-hover:bg-[#1D4ED8] group-hover:text-white transition-colors">
                Continue to Photographer Portal
              </span>
            </div>
          </button>
        </div>
      </div>
    );
  }

  // Step 2: Dedicated Portal Sign-In / Register / Recovery Form
  const isPhotographer = selectedPortal === 'photographer';
  const showTabs = mode === 'login' || mode === 'register';
  const showSocialButtons = mode === 'login' || mode === 'register';

  const heading =
    mode === 'forgot'
      ? 'Reset password'
      : mode === 'reset'
        ? 'Set new password'
        : mode === 'register'
          ? isPhotographer
            ? 'Studio registration'
            : 'Create client account'
          : isPhotographer
            ? 'Studio sign in'
            : 'Client sign in';

  const inputClass = isPhotographer
    ? 'bg-[#18181B] border-[#3F3F46] text-white placeholder:text-white/35'
    : 'bg-white dark:bg-[#1C1C21] border-[#D4D4D8] dark:border-[#3F3F46] text-[#0D0D0F] dark:text-[#F4F4F5] placeholder:text-[#A1A1AA] dark:placeholder:text-[#71717A]';

  const labelClass = isPhotographer
    ? 'text-white/85'
    : 'text-[#0D0D0F] dark:text-[#F4F4F5]';

  const subtleTextClass = isPhotographer
    ? 'text-white/60'
    : 'text-[#71717A] dark:text-[#8B8B96]';

  const anySocialConfigured = true;

  return (
    <div className="animate-view-enter max-w-[1160px] mx-auto px-6 py-12 lg:py-16">
      <div
        className={`grid grid-cols-1 lg:grid-cols-12 border rounded-2xl overflow-hidden ${
          isPhotographer
            ? 'border-[#27272A] bg-[#0D0D0F] text-white'
            : 'border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] text-[#0D0D0F] dark:text-[#F4F4F5]'
        }`}
      >
        {/* Visual column */}
        <div className="hidden lg:block lg:col-span-6 relative bg-[#18181B] min-h-[640px]">
          <SmartImage
            src={
              isPhotographer
                ? '/src/assets/images/cover_sangeet_royal_1798057972665.jpg'
                : '/src/assets/images/cover_wedding_jaipur_1798057969046.jpg'
            }
            alt={
              isPhotographer
                ? 'Illuminated Rajasthani sandstone haveli sangeet night with live sitar, tabla, marigold garlands, and joyful guests'
                : 'Editorial wedding photograph of a radiant Indian bride and groom laughing beneath a marigold floral mandap in Jaipur'
            }
            loading="eager"
            className={`w-full h-full object-cover ${isPhotographer ? 'object-center' : 'object-[50%_20%]'}`}
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-8 text-white space-y-2">
            <p className="text-xs text-white/70">
              {isPhotographer ? 'Photographer Studio Portal' : 'Client Portal'}
            </p>
            <p className="font-editorial text-2xl leading-snug">
              {isPhotographer
                ? 'Manage schedules, review bookings, and deliver final galleries directly to clients.'
                : 'Private collections, neatly organized and ready whenever you want to revisit them.'}
            </p>
          </div>
        </div>

        {/* Form column */}
        <div className="lg:col-span-6 p-8 md:p-12 flex flex-col justify-center">
          <div className="max-w-sm w-full mx-auto space-y-5">
            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => {
                  if (mode === 'forgot' || mode === 'reset') {
                    switchMode('login');
                  } else {
                    setSelectedPortal(null);
                    setError('');
                    setStatusMessage('');
                  }
                }}
                className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  isPhotographer
                    ? 'text-white/70 hover:text-white'
                    : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white'
                }`}
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                {mode === 'forgot' || mode === 'reset' ? 'Back to sign in' : 'All portals'}
              </button>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  isPhotographer ? 'text-[#60A5FA]' : 'text-[#1D4ED8] dark:text-[#60A5FA]'
                }`}
              >
                {isPhotographer ? (
                  <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Users className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {isPhotographer ? 'Photographer Portal' : 'Client Portal'}
              </span>
            </div>

            <div className="space-y-1.5">
              <h1
                className={`font-editorial text-4xl font-medium tracking-tight ${
                  isPhotographer ? 'text-white' : 'text-[#0D0D0F] dark:text-[#F4F4F5]'
                }`}
              >
                {heading}
              </h1>
              {contextMessage && !isPhotographer && showTabs && (
                <p className="text-xs text-[#1D4ED8] dark:text-[#60A5FA] leading-relaxed">
                  {contextMessage}
                </p>
              )}
              {mode === 'forgot' && (
                <p className={`text-xs leading-relaxed ${subtleTextClass}`}>
                  Enter the email address for your {isPhotographer ? 'studio' : 'client'} account to request a single-use password reset code.
                </p>
              )}
              {mode === 'reset' && (
                <p className={`text-xs leading-relaxed ${subtleTextClass}`}>
                  Paste your single-use reset code and choose a new password (8 or more characters).
                </p>
              )}
              {showTabs && (
                <p className={`text-xs leading-relaxed ${subtleTextClass}`}>
                  Open to all users — register with any email to sign in to both Client and Photographer portals.
                </p>
              )}
            </div>

            {/* Segmented Sign In / Register toggle */}
            {showTabs && (
              <div
                className={`grid grid-cols-2 p-1 rounded-lg ${
                  isPhotographer ? 'bg-white/10' : 'bg-[#F7F7F8] dark:bg-[#1C1C21]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    mode === 'login'
                      ? isPhotographer
                        ? 'bg-white text-[#0D0D0F]'
                        : 'bg-white dark:bg-[#2E2E35] text-[#0D0D0F] dark:text-white shadow-xs'
                      : isPhotographer
                        ? 'text-white/70 hover:text-white'
                        : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    mode === 'register'
                      ? isPhotographer
                        ? 'bg-white text-[#0D0D0F]'
                        : 'bg-white dark:bg-[#2E2E35] text-[#0D0D0F] dark:text-white shadow-xs'
                      : isPhotographer
                        ? 'text-white/70 hover:text-white'
                        : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white'
                  }`}
                >
                  Register
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="auth-name" className={`block text-xs font-medium ${labelClass}`}>
                      Full Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={isPhotographer ? 'Julian Mercer' : 'Claire Bennett'}
                      className={`w-full px-3.5 py-2.5 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] ${inputClass}`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="auth-phone" className={`block text-xs font-medium ${labelClass}`}>
                      Phone Number{' '}
                      <span className={`${subtleTextClass} font-normal`}>(optional)</span>
                    </label>
                    <input
                      id="auth-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className={`w-full px-3.5 py-2.5 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] ${inputClass}`}
                    />
                  </div>
                </>
              )}

              {mode !== 'reset' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className={`block text-xs font-medium ${labelClass}`}>
                    {isPhotographer ? 'Studio Email Address' : 'Email Address'}
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={isPhotographer ? 'photographer@studio.com' : 'you@example.com'}
                    className={`w-full px-3.5 py-2.5 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] ${inputClass}`}
                  />
                </div>
              )}

              {showTabs && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="auth-password" className={`block text-xs font-medium ${labelClass}`}>
                      Password
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className={`text-xs font-medium transition-colors cursor-pointer ${
                          isPhotographer
                            ? 'text-[#60A5FA] hover:text-[#93C5FD]'
                            : 'text-[#1D4ED8] dark:text-[#60A5FA] hover:underline'
                        }`}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={mode === 'register' ? 8 : 1}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === 'register' ? 'At least 8 characters' : 'Enter your password'
                      }
                      className={`w-full px-3.5 py-2.5 pr-10 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] ${inputClass}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer ${
                        isPhotographer
                          ? 'text-white/55 hover:text-white'
                          : 'text-[#71717A] dark:text-[#8B8B96] hover:text-[#0D0D0F] dark:hover:text-white'
                      }`}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {mode === 'reset' && (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="reset-token" className={`block text-xs font-medium ${labelClass}`}>
                      Reset Code
                    </label>
                    <input
                      id="reset-token"
                      type="text"
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      placeholder="Paste your single-use reset code"
                      className={`w-full px-3.5 py-2.5 text-sm border rounded-md font-mono focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] ${inputClass}`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="reset-new-password" className={`block text-xs font-medium ${labelClass}`}>
                      New Password
                    </label>
                    <div className="relative">
                      <input
                        id="reset-new-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="At least 8 characters"
                        className={`w-full px-3.5 py-2.5 pr-10 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] ${inputClass}`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer ${
                          isPhotographer
                            ? 'text-white/55 hover:text-white'
                            : 'text-[#71717A] dark:text-[#8B8B96] hover:text-[#0D0D0F] dark:hover:text-white'
                        }`}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="reset-confirm-password"
                      className={`block text-xs font-medium ${labelClass}`}
                    >
                      Confirm New Password
                    </label>
                    <input
                      id="reset-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      className={`w-full px-3.5 py-2.5 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] ${inputClass}`}
                    />
                  </div>
                </>
              )}

              {statusMessage && (
                <p
                  role="status"
                  className={`text-xs rounded-md px-3 py-2 border leading-relaxed ${
                    isPhotographer
                      ? 'text-emerald-200 bg-emerald-950/50 border-emerald-800/70'
                      : 'text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900/70'
                  }`}
                >
                  {statusMessage}
                </p>
              )}

              {error && (
                <div
                  role="alert"
                  className={`text-xs rounded-md px-3 py-2 border leading-relaxed space-y-1.5 ${
                    isPhotographer
                      ? 'text-red-200 bg-red-950/60 border-red-800/70'
                      : 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900/70'
                  }`}
                >
                  <p>{error}</p>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className={`font-medium underline underline-offset-2 cursor-pointer ${
                        isPhotographer ? 'text-white hover:text-white/80' : 'text-[#1D4ED8] dark:text-[#60A5FA]'
                      }`}
                    >
                      New here? Register a new account with this email
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || oauthLoading !== null}
                className={`w-full py-2.5 px-4 text-sm font-medium rounded-md disabled:opacity-60 transition-colors cursor-pointer ${
                  isPhotographer
                    ? 'text-[#0D0D0F] bg-white hover:bg-[#1D4ED8] hover:text-white'
                    : 'text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white'
                }`}
              >
                {submitting
                  ? mode === 'forgot'
                    ? 'Requesting code...'
                    : mode === 'reset'
                      ? 'Updating password...'
                      : mode === 'login'
                        ? 'Signing in...'
                        : 'Creating account...'
                  : mode === 'forgot'
                    ? 'Send Reset Code'
                    : mode === 'reset'
                      ? 'Update Password'
                      : mode === 'login'
                        ? isPhotographer
                          ? 'Sign In to Studio'
                          : 'Sign In as Client'
                        : isPhotographer
                          ? 'Register Photographer Account'
                          : 'Create Client Account'}
              </button>
            </form>

            {mode === 'forgot' && (
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    isPhotographer
                      ? 'text-[#60A5FA] hover:text-[#93C5FD]'
                      : 'text-[#1D4ED8] dark:text-[#60A5FA] hover:underline'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                  Already have a reset code?
                </button>
              </div>
            )}

            {/* Social Sign-In Options (Google, Facebook, GitHub) */}
            {showSocialButtons && (
              <div className="space-y-3 pt-1">
                <div className="flex items-center gap-3">
                  <span
                    className={`h-px flex-1 ${
                      isPhotographer ? 'bg-[#27272A]' : 'bg-[#E4E4E7] dark:bg-[#27272A]'
                    }`}
                  />
                  <span className={`text-[11px] font-medium ${subtleTextClass}`}>
                    Or continue with
                  </span>
                  <span
                    className={`h-px flex-1 ${
                      isPhotographer ? 'bg-[#27272A]' : 'bg-[#E4E4E7] dark:bg-[#27272A]'
                    }`}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {SOCIAL_PROVIDERS.map((provider) => {
                    const isLoading = oauthLoading === provider.id;
                    return (
                      <button
                        key={provider.id}
                        type="button"
                        disabled={submitting || oauthLoading !== null}
                        onClick={() => handleSocialSignIn(provider.id)}
                        className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium border rounded-md transition-colors disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                          isPhotographer
                            ? 'bg-[#18181B] border-[#3F3F46] text-white hover:bg-[#27272A] hover:border-[#52525B]'
                            : 'bg-white dark:bg-[#1C1C21] border-[#D4D4D8] dark:border-[#3F3F46] text-[#0D0D0F] dark:text-[#F4F4F5] hover:bg-[#F7F7F8] dark:hover:bg-[#27272A]'
                        }`}
                      >
                        <ProviderLogo provider={provider.id} />
                        <span>{isLoading ? '...' : provider.label}</span>
                      </button>
                    );
                  })}
                </div>

                {!anySocialConfigured && (
                  <p className={`text-[11px] leading-relaxed ${subtleTextClass}`}>
                    Add OAuth client keys in Settings &gt; Secrets to enable Google, Facebook, or GitHub sign-in.
                  </p>
                )}
              </div>
            )}

            <p className={`text-[11px] leading-relaxed ${isPhotographer ? 'text-white/50' : 'text-[#71717A] dark:text-[#8B8B96]'}`}>
              Passwords are salted and hashed server-side with scrypt. Session tokens remain strictly in memory, and sign-in events are logged with portal, device, and timestamp.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
