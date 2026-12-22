import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { api } from '../lib/api';
import type { PublicUser } from '../types';

interface AuthViewProps {
  initialMode?: 'login' | 'register';
  contextMessage?: string;
  onAuthenticated: (user: PublicUser, token: string) => void;
}

export function AuthView({
  initialMode = 'login',
  contextMessage,
  onAuthenticated,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'register') {
        const res = await api.register({ fullName, email, phone, password });
        onAuthenticated(res.user, res.token);
      } else {
        const res = await api.login({ email, password });
        onAuthenticated(res.user, res.token);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="animate-view-enter max-w-[1160px] mx-auto px-6 py-12 lg:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 border border-[#E4E4E7] rounded-2xl overflow-hidden bg-white">
        {/* Visual column */}
        <div className="hidden lg:block lg:col-span-6 relative bg-[#F4F4F5] min-h-[580px]">
          <SmartImage
            src="/src/assets/images/portfolio_portrait_studio_1797840583374.jpg"
            alt="Natural window light editorial portrait in minimalist studio"
            loading="eager"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-8 text-white space-y-2">
            <p className="font-editorial text-2xl leading-snug">
              Private collections, securely indexed in the cloud.
            </p>
            <p className="text-xs text-white/75">
              Each account receives an isolated Amazon S3 prefix and DynamoDB booking history.
            </p>
          </div>
        </div>

        {/* Form column */}
        <div className="lg:col-span-6 p-8 md:p-12 flex flex-col justify-center">
          <div className="max-w-sm w-full mx-auto space-y-7">
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#71717A]">Client Portal</p>
              <h1 className="font-editorial text-4xl font-medium text-[#0D0D0F] tracking-tight">
                {mode === 'login' ? 'Welcome back' : 'Create your account'}
              </h1>
              {contextMessage && (
                <p className="text-xs text-[#1D4ED8] leading-relaxed">{contextMessage}</p>
              )}
            </div>

            {/* Segmented mode toggle */}
            <div className="grid grid-cols-2 p-1 bg-[#F7F7F8] rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white text-[#0D0D0F] shadow-xs'
                    : 'text-[#52525B] hover:text-[#0D0D0F]'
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
                    ? 'bg-white text-[#0D0D0F] shadow-xs'
                    : 'text-[#52525B] hover:text-[#0D0D0F]'
                }`}
              >
                Register
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="auth-name" className="block text-xs font-medium text-[#0D0D0F]">
                      Full Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Claire Bennett"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D8] rounded-md bg-white text-[#0D0D0F] placeholder:text-[#A1A1AA] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="auth-phone" className="block text-xs font-medium text-[#0D0D0F]">
                      Phone Number <span className="text-[#71717A] font-normal">(optional)</span>
                    </label>
                    <input
                      id="auth-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+1 (555) 234-8910"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D8] rounded-md bg-white text-[#0D0D0F] placeholder:text-[#A1A1AA] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] focus:border-[#1D4ED8]"
                    />
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-xs font-medium text-[#0D0D0F]">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D4D4D8] rounded-md bg-white text-[#0D0D0F] placeholder:text-[#A1A1AA] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] focus:border-[#1D4ED8]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="auth-password" className="block text-xs font-medium text-[#0D0D0F]">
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
                    className="w-full px-3.5 py-2.5 pr-10 text-sm border border-[#D4D4D8] rounded-md bg-white text-[#0D0D0F] placeholder:text-[#A1A1AA] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] focus:border-[#1D4ED8]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#71717A] hover:text-[#0D0D0F]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#0D0D0F] rounded-md hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting
                  ? mode === 'login'
                    ? 'Signing in...'
                    : 'Creating account...'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
              </button>
            </form>

            <p className="text-[11px] text-[#71717A] leading-relaxed">
              Passwords are salted and hashed server-side with scrypt. Session tokens remain in memory during your visit.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
