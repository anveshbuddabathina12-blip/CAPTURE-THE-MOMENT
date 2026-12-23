import { ThemeToggle, type ThemeMode } from './ThemeToggle';
import type { AppRoute, PortalType } from '../types';

interface FooterProps {
  onNavigate: (route: AppRoute) => void;
  onOpenPortal: (portal: PortalType) => void;
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
}

export function Footer({ onNavigate, onOpenPortal, theme, onChangeTheme }: FooterProps) {
  return (
    <footer className="border-t border-[#E4DDD1] dark:border-[#27242E] bg-[#F2ECE2]/85 dark:bg-[#111015]/90 backdrop-blur-sm mt-24 transition-colors">
      <div className="max-w-[1280px] mx-auto px-6 py-14 grid grid-cols-1 md:grid-cols-3 gap-10">
        <div className="space-y-4">
          <p className="font-editorial text-2xl font-semibold text-[#0D0D0F] dark:text-[#F4F4F5]">
            Capturing Moments
          </p>
          <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] max-w-xs leading-relaxed">
            Editorial photography bookings, structured Amazon S3 archiving, and expiring signed galleries built for lifelong access.
          </p>
          <div className="pt-1">
            <ThemeToggle theme={theme} onChange={onChangeTheme} compact />
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-medium text-[#71717A] dark:text-[#8B8B96]">Studio</p>
          <ul className="space-y-2 text-sm text-[#52525B] dark:text-[#A1A1AA]">
            <li>
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="hover:text-[#0D0D0F] dark:hover:text-white transition-colors cursor-pointer"
              >
                Selected Portfolio
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('photographers')}
                className="hover:text-[#0D0D0F] dark:hover:text-white transition-colors cursor-pointer"
              >
                Our Photographers
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('packages')}
                className="hover:text-[#0D0D0F] dark:hover:text-white transition-colors cursor-pointer"
              >
                Packages &amp; Pricing
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('book')}
                className="hover:text-[#0D0D0F] dark:hover:text-white transition-colors cursor-pointer"
              >
                Book a Session
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('architecture')}
                className="hover:text-[#0D0D0F] dark:hover:text-white transition-colors cursor-pointer"
              >
                Cloud Architecture
              </button>
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-medium text-[#71717A] dark:text-[#8B8B96]">Portals</p>
          <ul className="space-y-2 text-sm text-[#52525B] dark:text-[#A1A1AA]">
            <li>
              <button
                type="button"
                onClick={() => onOpenPortal('client')}
                className="hover:text-[#0D0D0F] dark:hover:text-white transition-colors cursor-pointer"
              >
                Client Portal Login
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onOpenPortal('photographer')}
                className="hover:text-[#0D0D0F] dark:hover:text-white transition-colors cursor-pointer"
              >
                Photographer Studio Portal
              </button>
            </li>
            <li className="text-[#71717A] dark:text-[#8B8B96] pt-1">
              bookings@capturingmoments.studio
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#E4E4E7] dark:border-[#27272A]">
        <div className="max-w-[1280px] mx-auto px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#71717A] dark:text-[#8B8B96]">
          <span>© 2026 Capturing Moments Studio</span>
          <span>Amazon S3 · DynamoDB · AWS Lambda Architecture</span>
        </div>
      </div>
    </footer>
  );
}
