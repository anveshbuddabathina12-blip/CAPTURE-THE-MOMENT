import { useMemo, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { formatCurrency } from '../lib/api';
import type { PhotographyPackage } from '../types';

interface PackagesViewProps {
  packages: PhotographyPackage[];
  onSelectPackage: (packageId: string) => void;
}

const CATEGORIES = ['All', 'Weddings', 'Portraits', 'Birthdays', 'Events', 'Family'] as const;

export function PackagesView({ packages, onSelectPackage }: PackagesViewProps) {
  const [filter, setFilter] = useState<string>('All');

  const filtered = useMemo(() => {
    if (filter === 'All') return packages;
    return packages.filter((p) => p.category === filter);
  }, [packages, filter]);

  return (
    <div className="animate-view-enter max-w-[1280px] mx-auto px-6 py-16">
      <div className="max-w-2xl space-y-4 mb-12">
        <p className="text-xs font-medium text-[#71717A]">Services &amp; Rates</p>
        <h1 className="font-editorial text-5xl font-medium text-[#0D0D0F] tracking-tight leading-tight">
          Photography packages designed for every milestone.
        </h1>
        <p className="text-base text-[#52525B] leading-relaxed">
          Every collection includes professional color grading, structured Amazon S3 cloud archiving, and expiring signed links so your high-resolution files remain private and ready to download.
        </p>
        <p className="font-mono text-xs text-[#71717A]">
          All pricing converted to INR (1 USDT = ₹92.50 reference rate)
        </p>
      </div>

      {/* Category filter buttons */}
      <div className="flex items-center gap-1 p-1 bg-[#F7F7F8] rounded-lg w-fit max-w-full overflow-x-auto mb-10">
        {CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setFilter(category)}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === category
                ? 'bg-white text-[#0D0D0F] shadow-xs'
                : 'text-[#52525B] hover:text-[#0D0D0F]'
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((pkg) => (
          <article
            key={pkg.id}
            className="bg-white border border-[#E4E4E7] rounded-xl p-7 flex flex-col justify-between gap-8"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 text-xs text-[#71717A]">
                <span>{pkg.category} · {pkg.duration}</span>
                <span>{pkg.turnaround} turnaround</span>
              </div>

              <h2 className="font-editorial text-3xl font-medium text-[#0D0D0F] leading-snug">
                {pkg.name}
              </h2>

              <p className="font-mono text-2xl font-medium text-[#0D0D0F] tabular-nums">
                {formatCurrency(pkg.priceUsd)}
              </p>

              <p className="text-sm text-[#52525B] leading-relaxed">{pkg.deliverables}</p>

              <ul className="pt-3 border-t border-[#E4E4E7] space-y-2 text-xs text-[#52525B]">
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                  Dedicated Amazon S3 event prefix
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                  Multi-photo client gallery uploads
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                  High-resolution print &amp; web downloads
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => onSelectPackage(pkg.id)}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-[#0D0D0F] rounded-md hover:bg-[#1D4ED8] transition-colors cursor-pointer"
            >
              Book This Package
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}
