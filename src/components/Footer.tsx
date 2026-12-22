import type { AppRoute } from '../types';

interface FooterProps {
  onNavigate: (route: AppRoute) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="border-t border-[#E4E4E7] bg-[#F7F7F8] mt-24">
      <div className="max-w-[1280px] mx-auto px-6 py-14 grid grid-cols-1 md:grid-cols-3 gap-10">
        <div className="space-y-3">
          <p className="font-editorial text-2xl font-semibold text-[#0D0D0F]">
            Capturing Moments
          </p>
          <p className="text-sm text-[#52525B] max-w-xs leading-relaxed">
            Editorial photography bookings, structured Amazon S3 archiving, and expiring signed galleries built for lifelong access.
          </p>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-medium text-[#71717A]">Studio</p>
          <ul className="space-y-2 text-sm text-[#52525B]">
            <li>
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="hover:text-[#0D0D0F] transition-colors cursor-pointer"
              >
                Selected Portfolio
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('packages')}
                className="hover:text-[#0D0D0F] transition-colors cursor-pointer"
              >
                Packages &amp; Pricing
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('book')}
                className="hover:text-[#0D0D0F] transition-colors cursor-pointer"
              >
                Book a Session
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('architecture')}
                className="hover:text-[#0D0D0F] transition-colors cursor-pointer"
              >
                Cloud Architecture
              </button>
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-medium text-[#71717A]">Client Access</p>
          <ul className="space-y-2 text-sm text-[#52525B]">
            <li>
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="hover:text-[#0D0D0F] transition-colors cursor-pointer"
              >
                Client Dashboard &amp; Gallery
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('auth')}
                className="hover:text-[#0D0D0F] transition-colors cursor-pointer"
              >
                Sign In or Register
              </button>
            </li>
            <li className="text-[#71717A] pt-1">bookings@capturingmoments.studio</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#E4E4E7]">
        <div className="max-w-[1280px] mx-auto px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#71717A]">
          <span>© 2026 Capturing Moments Studio</span>
          <span>Amazon S3 · DynamoDB · AWS Lambda Architecture</span>
        </div>
      </div>
    </footer>
  );
}
