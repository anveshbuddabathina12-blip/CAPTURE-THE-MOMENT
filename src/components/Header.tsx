import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AppRoute, PublicUser } from '../types';

interface HeaderProps {
  currentRoute: AppRoute;
  user: PublicUser | null;
  onNavigate: (route: AppRoute) => void;
}

export function Header({ currentRoute, user, onNavigate }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const go = (route: AppRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  const accountRoute: AppRoute = user?.role === 'photographer' ? 'studio' : 'dashboard';
  const accountLabel = user
    ? user.role === 'photographer'
      ? 'Studio Portal'
      : 'My Account'
    : 'Sign In';

  const navItems: { label: string; route: AppRoute }[] = [
    { label: 'Portfolio', route: 'home' },
    { label: 'Photographers', route: 'photographers' },
    { label: 'Packages', route: 'packages' },
    { label: 'Book', route: 'book' },
    { label: 'Architecture', route: 'architecture' },
    {
      label: user?.role === 'photographer' ? 'Studio' : 'Dashboard',
      route: accountRoute,
    },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#FAF7F2]/85 dark:bg-[#0B0A0E]/85 backdrop-blur-md border-b border-[#E4DDD1] dark:border-[#27242E] transition-colors">
      <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => go('home')}
          className="font-editorial text-2xl font-semibold tracking-tight text-[#0D0D0F] dark:text-[#F4F4F5] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded-sm"
        >
          Capturing Moments
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#52525B] dark:text-[#A1A1AA]"
        >
          {navItems.map((item) => {
            const active =
              currentRoute === item.route ||
              (item.route === 'book' && currentRoute === 'confirmation');
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => go(item.route)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded-sm ${
                  active
                    ? 'text-[#0D0D0F] dark:text-white'
                    : 'hover:text-[#0D0D0F] dark:hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-[#0D0D0F] dark:bg-white" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="hidden md:flex items-center shrink-0">
          <button
            type="button"
            onClick={() => go(user ? accountRoute : 'auth')}
            className="px-4 py-2 text-xs font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0D0D0F]"
          >
            {accountLabel}
          </button>
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          className="md:hidden inline-flex items-center justify-center w-11 h-11 text-[#0D0D0F] dark:text-[#F4F4F5] rounded-md hover:bg-[#F7F7F8] dark:hover:bg-[#1C1C21] transition-colors"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="md:hidden bg-white dark:bg-[#0D0D0F] border-t border-[#E4E4E7] dark:border-[#27272A] px-6 py-4 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.route}
              type="button"
              onClick={() => go(item.route)}
              className={`block w-full text-left py-2.5 text-sm font-medium rounded-md transition-colors ${
                currentRoute === item.route
                  ? 'text-[#1D4ED8] dark:text-[#60A5FA]'
                  : 'text-[#0D0D0F] dark:text-[#E4E4E7]'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-3 mt-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
            <button
              type="button"
              onClick={() => go(user ? accountRoute : 'auth')}
              className="w-full py-2.5 px-4 text-sm font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white transition-colors"
            >
              {accountLabel}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
