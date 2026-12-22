import { Cloud, Database, Layers, ShieldCheck } from 'lucide-react';
import { formatBytes } from '../lib/api';
import type { AppRoute, ArchitectureSummary, PublicUser } from '../types';

interface ArchitectureViewProps {
  user: PublicUser | null;
  architecture: ArchitectureSummary | null;
  onNavigate: (route: AppRoute) => void;
}

const LAMBDA_CATALOG = [
  { name: 'capturing-moments-auth-register', route: 'POST /api/auth/register', services: 'DynamoDB Users' },
  { name: 'capturing-moments-auth-login', route: 'POST /api/auth/login', services: 'DynamoDB Users + LoginHistory' },
  { name: 'capturing-moments-portal-switch', route: 'POST /api/auth/switch-portal', services: 'DynamoDB Sessions + LoginHistory' },
  { name: 'capturing-moments-login-history', route: 'GET /api/auth/login-history', services: 'DynamoDB LoginHistory' },
  { name: 'capturing-moments-booking-create', route: 'POST /api/bookings', services: 'DynamoDB Bookings' },
  { name: 'capturing-moments-booking-list', route: 'GET /api/bookings', services: 'DynamoDB Bookings' },
  { name: 'capturing-moments-booking-update', route: 'PATCH /api/bookings/:id', services: 'DynamoDB Bookings' },
  { name: 'capturing-moments-photo-upload', route: 'POST /api/photos/upload', services: 'Amazon S3 + DynamoDB' },
  { name: 'capturing-moments-photo-list', route: 'GET /api/photos', services: 'Amazon S3 Presigner + DynamoDB' },
  { name: 'capturing-moments-sign-url', route: 'GET /api/photos/:id/sign', services: 'Amazon S3 Presigner' },
  { name: 'capturing-moments-photo-delete', route: 'DELETE /api/photos/:id', services: 'Amazon S3 + DynamoDB' },
];

export function ArchitectureView({
  user,
  architecture,
  onNavigate,
}: ArchitectureViewProps) {
  return (
    <div className="animate-view-enter max-w-[1280px] mx-auto px-6 py-16 space-y-16">
      <div className="max-w-2xl space-y-4">
        <p className="text-xs font-medium text-[#71717A] dark:text-[#8B8B96]">Cloud Integration</p>
        <h1 className="font-editorial text-5xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tracking-tight leading-tight">
          AWS S3, DynamoDB, and Lambda working in concert.
        </h1>
        <p className="text-base text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
          Capturing Moments routes every booking, upload, and gallery query through isolated Lambda-style handlers backed by Amazon S3 object prefixes and Amazon DynamoDB tables.
        </p>
      </div>

      {/* Three service pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <article className="border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] rounded-xl p-7 space-y-4">
          <Cloud className="w-6 h-6 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
          <h2 className="font-editorial text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
            Amazon S3 Storage
          </h2>
          <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
            Stores uploaded photographs under structured prefixes isolated per account, category, event, and date. Every frame is served exclusively through expiring signed access URLs.
          </p>
          <p className="font-mono text-xs text-[#0D0D0F] dark:text-[#F4F4F5] bg-[#F7F7F8] dark:bg-[#1C1C21] border border-[#E4E4E7] dark:border-[#27272A] rounded-md px-3 py-2 break-all">
            users/{'{userId}'}/{'{category}'}/{'{event}'}/{'{file}'}
          </p>
        </article>

        <article className="border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] rounded-xl p-7 space-y-4">
          <Database className="w-6 h-6 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
          <h2 className="font-editorial text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
            Amazon DynamoDB
          </h2>
          <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
            Maintains structured user accounts (scrypt-hashed credentials), session booking reservations with status history, and searchable photo metadata indexed by event and date.
          </p>
          <p className="font-mono text-xs text-[#52525B] dark:text-[#A1A1AA]">
            Users · Bookings · Photos · LoginHistory
          </p>
        </article>

        <article className="border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] rounded-xl p-7 space-y-4">
          <Layers className="w-6 h-6 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
          <h2 className="font-editorial text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
            AWS Lambda Processing
          </h2>
          <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
            Serverless handler modules verify Bearer sessions, validate uploaded image magic bytes, store objects in S3, persist records in DynamoDB, and issue fresh presigned links.
          </p>
          <p className="font-mono text-xs text-[#52525B] dark:text-[#A1A1AA]">
            9 discrete handlers · Live SDK v3 ready
          </p>
        </article>
      </div>

      {/* Live status banner for signed-in users or prompt */}
      <div className="border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-xl p-7 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
            <ShieldCheck className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
            <span>
              {architecture
                ? architecture.mode === 'aws-live'
                  ? `Connected to live AWS (${architecture.region})`
                  : 'Running on durable local S3 & DynamoDB cloud adapter'
                : 'Live AWS SDK v3 ready with local cloud adapter'}
            </span>
          </div>
          <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
            {architecture
              ? `${architecture.counts.bookingCount} booking(s) · ${architecture.counts.photoCount} photo(s) · ${formatBytes(architecture.counts.totalBytes)} stored under ${architecture.userPrefix}`
              : 'Configure AWS_REGION, AWS_S3_BUCKET, credentials, and DynamoDB table names in environment variables to switch directly to live AWS infrastructure.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate(user ? 'dashboard' : 'auth')}
          className="px-5 py-2.5 text-xs font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {user ? 'Open Dashboard' : 'Sign In to Inspect Account'}
        </button>
      </div>

      {/* Lambda Handler Route Table */}
      <div className="space-y-4">
        <h2 className="font-editorial text-3xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
          Lambda Function Endpoints
        </h2>
        <div className="overflow-x-auto border border-[#E4E4E7] dark:border-[#27272A] rounded-xl">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F8] dark:bg-[#1C1C21] text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                <th className="py-3 px-4">Function Name</th>
                <th className="py-3 px-4">API Gateway Route</th>
                <th className="py-3 px-4">Connected Services</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
              {(architecture?.lambdaFunctions || LAMBDA_CATALOG).map((fn) => (
                <tr key={fn.name} className="bg-white dark:bg-[#141417]">
                  <td className="py-3 px-4 font-mono text-xs text-[#0D0D0F] dark:text-[#F4F4F5]">{fn.name}</td>
                  <td className="py-3 px-4 font-mono text-xs text-[#52525B] dark:text-[#A1A1AA]">{fn.route}</td>
                  <td className="py-3 px-4 text-xs text-[#52525B] dark:text-[#A1A1AA]">{fn.services}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
