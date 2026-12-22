import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Camera, Eye, EyeOff, Users } from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { api } from '../lib/api';
import type { PortalStatus, PortalType, PublicUser } from '../types';

interface AuthViewProps {
  initialPortal?: PortalType | null;
  initialMode?: 'login' | 'register';
  contextMessage?: string;
  onAuthenticated: (user: PublicUser, token: string) => void;
}

export function AuthView({
  initialPortal = null,
  initialMode = 'login',
  contextMessage,
  onAuthenticated,
}: AuthViewProps) {
  const [selectedPortal, setSelectedPortal] = useState<PortalType | null>(initialPortal);
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [portalStatus, setPortalStatus] = useState<PortalStatus | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setSelectedPortal(initialPortal);
  }, [initialPortal]);

  useEffect(() => {
    api
      .getPortalStatus()
      .then(setPortalStatus)
      .catch(() => setPortalStatus(null));
  }, []);

  const choosePortal = (portal: PortalType) => {
    setSelectedPortal(portal);
    setError('');
    setPassword('');
    setAccessCode('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPortal) return;
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'register') {
        const res = await api.register({
          fullName,
          email,
          phone,
          password,
          role: selectedPortal,
          accessCode: selectedPortal === 'photographer' ? accessCode : undefined,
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
            Clients and studio photographers have separate, role-protected portals with dedicated Amazon S3 and DynamoDB workflows.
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
                src="/src/assets/images/portfolio_wedding_reception_1797840581808.jpg"
                alt="Editorial wedding reception dinner under string lights"
                loading="eager"
                className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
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
                  Book photography sessions, track confirmation status, upload your own event memories, and download full-resolution galleries with expiring signed links.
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
                src="/src/assets/images/portfolio_portrait_studio_1797840583374.jpg"
                alt="Editorial portrait studio with tall loft windows"
                loading="eager"
                className="w-full h-full object-cover object-top opacity-90 transition-transform duration-500 ease-out group-hover:scale-[1.03]"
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
                  Review all client bookings, confirm or complete upcoming shoots, manage the client roster, and deliver edited high-resolution frames directly to client S3 folders.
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

  // Step 2: Dedicated Portal Sign-In / Register Form
  const isPhotographer = selectedPortal === 'photographer';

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
        <div className="hidden lg:block lg:col-span-6 relative bg-[#18181B] min-h-[600px]">
          <SmartImage
            src={
              isPhotographer
                ? '/src/assets/images/portfolio_event_gala_1797840585507.jpg'
                : '/src/assets/images/portfolio_portrait_studio_1797840583374.jpg'
            }
            alt={
              isPhotographer
                ? 'Evening art gallery gala captured from wide architectural angle'
                : 'Natural window light editorial portrait in minimalist studio'
            }
            loading="eager"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-8 text-white space-y-2">
            <p className="text-xs text-white/70">
              {isPhotographer ? 'Photographer Studio Portal' : 'Client Portal'}
            </p>
            <p className="font-editorial text-2xl leading-snug">
              {isPhotographer
                ? 'Manage schedules, review bookings, and deliver final galleries straight to S3.'
                : 'Private collections, securely indexed in Amazon DynamoDB and S3.'}
            </p>
          </div>
        </div>

        {/* Form column */}
        <div className="lg:col-span-6 p-8 md:p-12 flex flex-col justify-center">
          <div className="max-w-sm w-full mx-auto space-y-6">
            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => {
                  setSelectedPortal(null);
                  setError('');
                }}
                className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  isPhotographer
                    ? 'text-white/70 hover:text-white'
                    : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white'
                }`}
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Switch portal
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
                {mode === 'login'
                  ? isPhotographer
                    ? 'Studio sign in'
                    : 'Client sign in'
                  : isPhotographer
                    ? 'Studio registration'
                    : 'Create client account'}
              </h1>
              {contextMessage && !isPhotographer && (
                <p className="text-xs text-[#1D4ED8] dark:text-[#60A5FA] leading-relaxed">{contextMessage}</p>
              )}
              {isPhotographer && mode === 'register' && portalStatus?.firstRunOpen && (
                <p className="text-xs text-[#93C5FD] leading-relaxed">
                  First-run studio setup: the first photographer account claims the Studio Portal.
                </p>
              )}
            </div>

            {/* Segmented mode toggle */}
            <div
              className={`grid grid-cols-2 p-1 rounded-lg ${
                isPhotographer ? 'bg-white/10' : 'bg-[#F7F7F8] dark:bg-[#1C1C21]'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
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
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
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

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-name"
                      className={`block text-xs font-medium ${isPhotographer ? 'text-white/85' : 'text-[#0D0D0F] dark:text-[#F4F4F5]'}`}
                    >
                      Full Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={isPhotographer ? 'Julian Mercer' : 'Claire Bennett'}
                      className={`w-full px-3.5 py-2.5 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] ${
                        isPhotographer
                          ? 'bg-[#18181B] border-[#3F3F46] text-white placeholder:text-white/35'
                          : 'bg-white dark:bg-[#1C1C21] border-[#D4D4D8] dark:border-[#3F3F46] text-[#0D0D0F] dark:text-[#F4F4F5] placeholder:text-[#A1A1AA] dark:placeholder:text-[#71717A]'
                      }`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-phone"
                      className={`block text-xs font-medium ${isPhotographer ? 'text-white/85' : 'text-[#0D0D0F] dark:text-[#F4F4F5]'}`}
                    >
                      Phone Number{' '}
                      <span className={isPhotographer ? 'text-white/45 font-normal' : 'text-[#71717A] dark:text-[#8B8B96] font-normal'}>
                        (optional)
                      </span>
                    </label>
                    <input
                      id="auth-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+1 (555) 234-8910"
                      className={`w-full px-3.5 py-2.5 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] ${
                        isPhotographer
                          ? 'bg-[#18181B] border-[#3F3F46] text-white placeholder:text-white/35'
                          : 'bg-white dark:bg-[#1C1C21] border-[#D4D4D8] dark:border-[#3F3F46] text-[#0D0D0F] dark:text-[#F4F4F5] placeholder:text-[#A1A1AA] dark:placeholder:text-[#71717A]'
                      }`}
                    />
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-email"
                  className={`block text-xs font-medium ${isPhotographer ? 'text-white/85' : 'text-[#0D0D0F] dark:text-[#F4F4F5]'}`}
                >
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
                  className={`w-full px-3.5 py-2.5 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] ${
                    isPhotographer
                      ? 'bg-[#18181B] border-[#3F3F46] text-white placeholder:text-white/35'
                      : 'bg-white dark:bg-[#1C1C21] border-[#D4D4D8] dark:border-[#3F3F46] text-[#0D0D0F] dark:text-[#F4F4F5] placeholder:text-[#A1A1AA] dark:placeholder:text-[#71717A]'
                  }`}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-password"
                  className={`block text-xs font-medium ${isPhotographer ? 'text-white/85' : 'text-[#0D0D0F] dark:text-[#F4F4F5]'}`}
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter your password'}
                    className={`w-full px-3.5 py-2.5 pr-10 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] ${
                      isPhotographer
                        ? 'bg-[#18181B] border-[#3F3F46] text-white placeholder:text-white/35'
                        : 'bg-white dark:bg-[#1C1C21] border-[#D4D4D8] dark:border-[#3F3F46] text-[#0D0D0F] dark:text-[#F4F4F5] placeholder:text-[#A1A1AA] dark:placeholder:text-[#71717A]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 ${
                      isPhotographer ? 'text-white/55 hover:text-white' : 'text-[#71717A] dark:text-[#8B8B96] hover:text-[#0D0D0F] dark:hover:text-white'
                    }`}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isPhotographer && mode === 'register' && portalStatus?.requiresAccessCode && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-code" className="block text-xs font-medium text-white/85">
                    Studio Access Code
                  </label>
                  <input
                    id="auth-code"
                    type="password"
                    required
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value)}
                    placeholder="Enter server-configured studio code"
                    className="w-full px-3.5 py-2.5 text-sm border rounded-md bg-[#18181B] border-[#3F3F46] text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                </div>
              )}

              {error && (
                <p
                  role="alert"
                  className={`text-xs rounded-md px-3 py-2 border ${
                    isPhotographer
                      ? 'text-red-200 bg-red-950/60 border-red-800/70'
                      : 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900/70'
                  }`}
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className={`w-full py-2.5 px-4 text-sm font-medium rounded-md disabled:opacity-60 transition-colors cursor-pointer ${
                  isPhotographer
                    ? 'text-[#0D0D0F] bg-white hover:bg-[#1D4ED8] hover:text-white'
                    : 'text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white'
                }`}
              >
                {submitting
                  ? mode === 'login'
                    ? 'Signing in...'
                    : 'Creating account...'
                  : mode === 'login'
                    ? isPhotographer
                      ? 'Sign In to Studio'
                      : 'Sign In as Client'
                    : isPhotographer
                      ? 'Register Photographer Account'
                      : 'Create Client Account'}
              </button>
            </form>

            <p className={`text-[11px] leading-relaxed ${isPhotographer ? 'text-white/50' : 'text-[#71717A] dark:text-[#8B8B96]'}`}>
              Passwords are salted and hashed server-side with scrypt. Session tokens remain strictly in memory during your visit.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
