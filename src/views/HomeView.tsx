import { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { getPackageCoverImage, HERO_IMAGE_PATH, SHOWCASE_GALLERY } from '../data/studioShowcase';
import { formatCurrency } from '../lib/api';
import { SmartImage } from '../components/SmartImage';
import { LightboxModal, type LightboxSlide } from '../components/LightboxModal';
import { ThemeToggle, type ThemeMode } from '../components/ThemeToggle';
import type { AppRoute, PhotographyPackage, PhotographerDirectoryItem } from '../types';

interface HomeViewProps {
  packages: PhotographyPackage[];
  photographers: PhotographerDirectoryItem[];
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
  onNavigate: (route: AppRoute) => void;
  onSelectPackageForBooking: (packageId: string) => void;
  onBookWithPhotographer: (photographerId: string) => void;
}

const PORTFOLIO_FILTERS = ['All', 'Weddings', 'Portraits', 'Birthdays', 'Events', 'Family'] as const;

export function HomeView({
  packages,
  photographers,
  theme,
  onChangeTheme,
  onNavigate,
  onSelectPackageForBooking,
  onBookWithPhotographer,
}: HomeViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const filteredPortfolio = useMemo(() => {
    if (selectedCategory === 'All') return SHOWCASE_GALLERY;
    return SHOWCASE_GALLERY.filter((item) => item.category === selectedCategory);
  }, [selectedCategory]);

  const featuredPackages = useMemo(
    () => packages.filter((p) => p.featured).slice(0, 3),
    [packages]
  );

  const slides: LightboxSlide[] = filteredPortfolio.map((item) => ({
    id: item.id,
    title: item.title,
    subtitle: `${item.category} · ${item.location} · ${item.dateLabel}`,
    src: item.src,
    metaLine: item.exif,
    caption: item.caption,
  }));

  return (
    <div className="animate-view-enter">
      {/* Split-Screen Editorial Hero */}
      <section className="max-w-[1280px] mx-auto px-6 pt-10 pb-14 lg:pt-14 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2 lg:py-6">
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="text-xs font-medium tracking-[0.14em] text-[#52525B] dark:text-[#A1A1AA]">
                  Weddings · Portraits · Events · Private Galleries
                </p>
                <ThemeToggle theme={theme} onChange={onChangeTheme} compact />
              </div>
              <h1
                className="font-editorial font-medium text-[#0D0D0F] dark:text-[#F4F4F5] leading-[1.04] tracking-[-0.02em]"
                style={{ fontSize: 'clamp(2.75rem, 5vw, 4.5rem)', textWrap: 'balance' }}
              >
                Photographs made to stay as vivid as the day.
              </h1>
              <p className="text-base text-[#52525B] dark:text-[#A1A1AA] leading-relaxed max-w-lg">
                Reserve editorial coverage for weddings, milestones, and portraits, then organize and download every high-resolution frame from your private online gallery.
              </p>
            </div>

            <div className="pt-8 flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => onNavigate('book')}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                Book a Session
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('packages')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] underline underline-offset-4 decoration-[#D4D4D8] dark:decoration-[#3F3F46] hover:decoration-[#0D0D0F] dark:hover:decoration-white transition-colors whitespace-nowrap cursor-pointer"
              >
                Explore Packages
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setLightboxIndex(0);
              }}
              aria-label="Inspect Heritage Courtyard Vows in fullscreen"
              className="group relative block w-full h-[460px] lg:h-[600px] overflow-hidden rounded-xl bg-[#F4F4F5] dark:bg-[#1C1C21] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
            >
              <SmartImage
                src={HERO_IMAGE_PATH}
                alt="Editorial photograph of a radiant Indian bride in a crimson Banarasi silk saree and groom in an ivory sherwani laughing beneath a marigold and rose floral mandap in a golden-hour Jaipur palace courtyard"
                loading="eager"
                className="w-full h-full object-cover object-[50%_22%] transition-transform duration-500 ease-out group-hover:scale-[1.02]"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-6 text-white">
                <p className="text-xs text-white/85">Heritage Courtyard Vows · Jaipur</p>
              </div>
            </button>
          </div>
        </div>

        {/* Full-Width 4-Column Studio Facts Strip */}
        <div className="mt-14 pt-8 border-t border-[#E4E4E7] dark:border-[#27272A] grid grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <p className="font-mono text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums">1,400+</p>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-1">Sessions photographed since 2019</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums">5 Days</p>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-1">Portrait &amp; event preview delivery</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums">HD Files</p>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-1">Print-ready &amp; web downloads included</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums">Private</p>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-1">Organized by event, date, and category</p>
          </div>
        </div>
      </section>

      {/* Editorial Divider Ribbon */}
      <div className="border-y border-[#E4DDD1] dark:border-[#27242E] bg-[#F2ECE2]/65 dark:bg-[#141219]/65 backdrop-blur-xs transition-colors">
        <div className="max-w-[1280px] mx-auto px-6 py-3.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-[#52525B] dark:text-[#A1A1AA]">
          <span>Weddings · Portraits · Birthdays · Cultural Events · Family Milestones</span>
          <span className="font-mono">Same-Week Previews · Print-Ready Files</span>
        </div>
      </div>

      {/* Selected Portfolio Showcase */}
      <section id="portfolio" className="max-w-[1280px] mx-auto px-6 py-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#71717A] dark:text-[#8B8B96]">Selected Work</p>
            <h2 className="font-editorial text-4xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tracking-tight">
              Recent Commissions
            </h2>
          </div>

          {/* Interactive category filter control */}
          <div className="flex items-center gap-1 p-1 bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-lg overflow-x-auto max-w-full">
            {PORTFOLIO_FILTERS.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#2E2E35] text-[#0D0D0F] dark:text-white shadow-xs'
                      : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPortfolio.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLightboxIndex(idx)}
              className={`group text-left flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded-xl ${
                selectedCategory === 'All' && idx === 4 ? 'lg:col-span-2' : ''
              }`}
            >
              <div
                className={`w-full overflow-hidden rounded-xl bg-[#F4F4F5] dark:bg-[#1C1C21] ${
                  selectedCategory === 'All' && idx === 4
                    ? 'aspect-[16/9] lg:aspect-[2/1]'
                    : 'aspect-[4/3]'
                }`}
              >
                <SmartImage
                  src={item.src}
                  alt={item.title}
                  className={`w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] ${
                    item.aspectClass === 'aspect-[3/4]' ? 'object-[50%_18%]' : 'object-center'
                  }`}
                />
              </div>
              <div className="pt-3.5 flex items-baseline justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="text-base font-medium text-[#0D0D0F] dark:text-[#F4F4F5] truncate group-hover:text-[#1D4ED8] dark:group-hover:text-[#60A5FA] transition-colors">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96] mt-0.5 truncate">
                    {item.category} · {item.location} · {item.dateLabel}
                  </p>
                </div>
                <ArrowUpRight
                  className="w-4 h-4 text-[#71717A] dark:text-[#8B8B96] shrink-0 group-hover:text-[#1D4ED8] dark:group-hover:text-[#60A5FA] transition-colors"
                  aria-hidden="true"
                />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Featured Photography Packages */}
      <section className="border-t border-[#E4DDD1] dark:border-[#27242E] bg-[#F2ECE2]/55 dark:bg-[#141219]/60 backdrop-blur-xs transition-colors">
        <div className="max-w-[1280px] mx-auto px-6 py-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div className="space-y-2 max-w-xl">
              <p className="text-xs font-medium text-[#71717A] dark:text-[#8B8B96]">Photography Packages</p>
              <h2 className="font-editorial text-4xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tracking-tight">
                Transparent session tiers with online delivery included
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('packages')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] transition-colors whitespace-nowrap cursor-pointer"
            >
              View all packages
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {featuredPackages.map((pkg) => {
              const coverSrc = getPackageCoverImage(pkg);
              const isPortraitCover =
                coverSrc.includes('cover_portrait_') || coverSrc.includes('cover_wedding_');
              return (
                <article
                  key={pkg.id}
                  className="group bg-white dark:bg-[#18181C] border border-[#E4E4E7] dark:border-[#27272A] rounded-xl overflow-hidden flex flex-col justify-between"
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
                      <p className="text-xs text-[#71717A] dark:text-[#8B8B96]">
                        {pkg.category} · {pkg.duration} · {pkg.turnaround} delivery
                      </p>
                      <h3 className="font-editorial text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
                        {pkg.name}
                      </h3>
                      <p className="font-mono text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums">
                        {formatCurrency(pkg.priceUsd)}
                      </p>
                      <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                        {pkg.deliverables}
                      </p>
                    </div>
                  </div>

                  <div className="p-7 pt-6">
                    <button
                      type="button"
                      onClick={() => onSelectPackageForBooking(pkg.id)}
                      className="w-full py-2.5 px-4 text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md hover:bg-[#0D0D0F] hover:text-white hover:border-[#0D0D0F] dark:hover:bg-white dark:hover:text-[#0D0D0F] dark:hover:border-white transition-colors cursor-pointer"
                    >
                      Select Package
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Meet Our Photographers Roster Preview */}
      {photographers.length > 0 && (
        <section className="max-w-[1280px] mx-auto px-6 pt-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div className="space-y-2 max-w-xl">
              <p className="text-xs font-medium text-[#71717A] dark:text-[#8B8B96]">Studio Team</p>
              <h2 className="font-editorial text-4xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tracking-tight">
                Meet our photographers
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('photographers')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] transition-colors whitespace-nowrap cursor-pointer"
            >
              View all profiles
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {photographers.slice(0, 6).map((pg) => {
              const initials = pg.fullName
                .split(' ')
                .filter(Boolean)
                .map((n) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase();
              return (
                <article
                  key={pg.id}
                  className="group border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] rounded-xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => onNavigate('photographers')}
                      className="block w-full aspect-[4/3] overflow-hidden bg-[#F4F4F5] dark:bg-[#1C1C21] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D4ED8]"
                    >
                      {pg.avatarUrl ? (
                        <SmartImage
                          src={pg.avatarUrl}
                          alt={`Portrait of ${pg.fullName}, ${pg.studioSpecialty} photographer in ${pg.studioCity}`}
                          className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <span className="w-16 h-16 rounded-full bg-[#0D0D0F] dark:bg-white text-white dark:text-[#0D0D0F] font-editorial text-2xl flex items-center justify-center">
                            {initials}
                          </span>
                        </div>
                      )}
                    </button>
                    <div className="p-5 space-y-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-editorial text-xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] truncate">
                          {pg.fullName}
                        </h3>
                        <span className="text-[11px] font-mono text-[#71717A] dark:text-[#8B8B96] shrink-0 tabular-nums">
                          {pg.experienceYears} yrs
                        </span>
                      </div>
                      <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                        {pg.studioSpecialty} · {pg.studioCity}
                      </p>
                      <p className="text-xs text-[#71717A] dark:text-[#8B8B96] leading-relaxed line-clamp-2">
                        {pg.studioBio}
                      </p>
                    </div>
                  </div>
                  <div className="px-5 pb-5">
                    <button
                      type="button"
                      onClick={() => onBookWithPhotographer(pg.id)}
                      className="w-full py-2 px-3 text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md hover:bg-[#0D0D0F] hover:text-white hover:border-[#0D0D0F] dark:hover:bg-white dark:hover:text-[#0D0D0F] dark:hover:border-white transition-colors cursor-pointer"
                    >
                      Book with {pg.fullName.split(' ')[0]}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Client Endorsement & Gallery CTA */}
      <section className="max-w-[1280px] mx-auto px-6 pt-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-7 space-y-5">
            <blockquote className="font-editorial text-2xl md:text-3xl leading-snug text-[#0D0D0F] dark:text-[#F4F4F5]">
              “Booking our autumn reception took three minutes, and our entire family was able to browse and download full-resolution frames from our private gallery the week after.”
            </blockquote>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
              Hannah &amp; David Kowalski · Signature Wedding Collection · September 2026
            </p>
          </div>

          <div className="lg:col-span-5 lg:border-l lg:border-[#E4E4E7] dark:lg:border-[#27272A] lg:pl-10 space-y-4">
            <h3 className="font-editorial text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
              Your memories, organized by event and date
            </h3>
            <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
              Every registered client receives a private online gallery with easy album organization and multi-photo uploads accessible anytime.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('auth')}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] rounded-md hover:bg-[#1E40AF] dark:hover:bg-[#3B82F6] transition-colors whitespace-nowrap cursor-pointer"
              >
                Open Sign-In Portals
              </button>
              <button
                type="button"
                onClick={() => onNavigate('photographers')}
                className="px-5 py-2.5 text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md hover:bg-[#F7F7F8] dark:hover:bg-[#1C1C21] transition-colors whitespace-nowrap cursor-pointer"
              >
                Meet Photographers
              </button>
            </div>
          </div>
        </div>
      </section>

      {lightboxIndex !== null && (
        <LightboxModal
          slides={slides}
          activeIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onNavigate={setLightboxIndex}
        />
      )}
    </div>
  );
}
