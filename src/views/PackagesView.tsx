import { useMemo, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { getPackageCoverImage } from '../data/studioShowcase';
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
        <p className="text-xs font-medium text-[#71717A] dark:text-[#8B8B96]">Services &amp; Rates</p>
        <h1 className="font-editorial text-5xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tracking-tight leading-tight">
          Photography packages designed for every milestone.
        </h1>
        <p className="text-base text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
          Every collection includes professional color grading, organized online albums, and a private gallery so your high-resolution files remain safe and ready to download.
        </p>
      </div>

      {/* Category filter buttons */}
      <div className="flex items-center gap-1 p-1 bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-lg w-fit max-w-full overflow-x-auto mb-10">
        {CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setFilter(category)}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === category
                ? 'bg-white dark:bg-[#2E2E35] text-[#0D0D0F] dark:text-white shadow-xs'
                : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white'
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((pkg) => {
          const coverSrc = getPackageCoverImage(pkg);
          const isPortraitCover =
            coverSrc.includes('cover_portrait_') || coverSrc.includes('cover_wedding_');
          return (
            <article
              key={pkg.id}
              className="group bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] rounded-xl overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="aspect-[16/10] w-full overflow-hidden bg-[#F4F4F5] dark:bg-[#1C1C21]">
                  <SmartImage
                    src={coverSrc}
                    alt={`${pkg.name} photography coverage preview`}
                    className={`w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] ${
                      isPortraitCover ? 'object-[50%_20%]' : 'object-center'
                    }`}
                  />
                </div>
                <div className="p-7 pb-0 space-y-4">
                  <div className="flex items-center justify-between gap-3 text-xs text-[#71717A] dark:text-[#8B8B96]">
                    <span>{pkg.category} · {pkg.duration}</span>
                    <span>{pkg.turnaround} turnaround</span>
                  </div>

                  <h2 className="font-editorial text-3xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] leading-snug">
                    {pkg.name}
                  </h2>

                  <p className="font-mono text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums">
                    {formatCurrency(pkg.priceUsd)}
                  </p>

                  <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">{pkg.deliverables}</p>

                  <ul className="pt-3 border-t border-[#E4E4E7] dark:border-[#27272A] space-y-2 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
                      Private online event gallery
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
                      Multi-photo client gallery uploads
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
                      High-resolution print &amp; web downloads
                    </li>
                  </ul>
                </div>
              </div>

              <div className="p-7 pt-6">
                <button
                  type="button"
                  onClick={() => onSelectPackage(pkg.id)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white transition-colors cursor-pointer"
                >
                  Book This Package
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
