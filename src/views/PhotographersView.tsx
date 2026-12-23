import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Camera, Globe, MapPin, Sparkles, X } from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import type { PhotographerDirectoryItem } from '../types';

interface PhotographersViewProps {
  photographers: PhotographerDirectoryItem[];
  onBookWithPhotographer: (photographerId: string) => void;
}

const SPECIALTY_FILTERS = ['All', 'Weddings', 'Portraits', 'Events', 'Family', 'Birthdays'] as const;

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function PhotographersView({
  photographers,
  onBookWithPhotographer,
}: PhotographersViewProps) {
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>('All');
  const [selectedCity, setSelectedCity] = useState<string>('All');
  const [activeProfile, setActiveProfile] = useState<PhotographerDirectoryItem | null>(null);

  useEffect(() => {
    if (!activeProfile) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveProfile(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeProfile]);

  const cities = useMemo(() => {
    const unique = Array.from(new Set(photographers.map((p) => p.studioCity).filter(Boolean)));
    return ['All', ...unique];
  }, [photographers]);

  const filteredPhotographers = useMemo(() => {
    return photographers.filter((pg) => {
      const matchesCity = selectedCity === 'All' || pg.studioCity === selectedCity;
      if (!matchesCity) return false;
      if (selectedSpecialty === 'All') return true;
      const specLower = selectedSpecialty.toLowerCase();
      if (pg.studioSpecialty.toLowerCase().includes(specLower)) return true;
      return Boolean(pg.styleTags?.some((tag) => tag.toLowerCase() === specLower));
    });
  }, [photographers, selectedSpecialty, selectedCity]);

  return (
    <div className="animate-view-enter max-w-[1280px] mx-auto px-6 py-14 space-y-12">
      {/* Header & Copy */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-medium tracking-[0.14em] text-[#71717A] dark:text-[#8B8B96]">
            Studio Roster
          </p>
          <h1 className="font-editorial text-5xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tracking-tight leading-[1.06]">
            Meet our photographers
          </h1>
          <p className="text-sm md:text-base text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
            Choose the storyteller whose eye matches your occasion — from candid heritage weddings in Rajasthan to natural-light family portraits in Kochi and home celebrations in Hyderabad.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 border-t lg:border-t-0 lg:border-l border-[#E4E4E7] dark:border-[#27272A] pt-5 lg:pt-0 lg:pl-8 shrink-0">
          <div>
            <p className="font-mono text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums">
              {photographers.length}
            </p>
            <p className="text-xs text-[#71717A] dark:text-[#8B8B96] mt-0.5">Active photographers</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums">
              {Math.max(1, cities.length - 1)}
            </p>
            <p className="text-xs text-[#71717A] dark:text-[#8B8B96] mt-0.5">Indian cities</p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[#E4E4E7] dark:border-[#27272A]">
        <div className="flex items-center gap-1 p-1 bg-[#F7F7F8] dark:bg-[#1C1C21] rounded-lg overflow-x-auto max-w-full">
          {SPECIALTY_FILTERS.map((specialty) => {
            const active = selectedSpecialty === specialty;
            return (
              <button
                key={specialty}
                type="button"
                onClick={() => setSelectedSpecialty(specialty)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#2E2E35] text-[#0D0D0F] dark:text-white shadow-xs'
                    : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white'
                }`}
              >
                {specialty}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="pg-city-filter" className="text-xs text-[#71717A] dark:text-[#8B8B96] whitespace-nowrap">
            City
          </label>
          <select
            id="pg-city-filter"
            value={selectedCity}
            onChange={(e) => setSelectedCity(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md bg-white dark:bg-[#141417] text-[#0D0D0F] dark:text-[#F4F4F5] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] cursor-pointer"
          >
            {cities.map((city) => (
              <option key={city} value={city}>
                {city === 'All' ? 'All Cities' : city}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Photographer Cards Grid */}
      {filteredPhotographers.length === 0 ? (
        <div className="border border-dashed border-[#D4D4D8] dark:border-[#3F3F46] rounded-xl p-12 text-center space-y-3">
          <p className="text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5]">
            No photographers match that filter yet.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedSpecialty('All');
              setSelectedCity('All');
            }}
            className="text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
          >
            Show all photographers
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 items-stretch">
          {filteredPhotographers.map((pg) => {
            const firstName = pg.fullName.split(' ')[0] || pg.fullName;
            return (
              <article
                key={pg.id}
                className="group border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141417] rounded-2xl overflow-hidden flex flex-col justify-between transition-colors hover:border-[#A1A1AA] dark:hover:border-[#52525B]"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => setActiveProfile(pg)}
                    className="block w-full aspect-[3/4] overflow-hidden bg-[#F4F4F5] dark:bg-[#1C1C21] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D4ED8]"
                  >
                    {pg.avatarUrl ? (
                      <SmartImage
                        src={pg.avatarUrl}
                        alt={`Portrait of ${pg.fullName}, ${pg.studioSpecialty} photographer in ${pg.studioCity}`}
                        className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-[#F4F4F5] dark:bg-[#1C1C21]">
                        <span className="w-20 h-20 rounded-full bg-[#0D0D0F] dark:bg-white text-white dark:text-[#0D0D0F] font-editorial text-3xl flex items-center justify-center">
                          {getInitials(pg.fullName)}
                        </span>
                        <span className="text-xs text-[#71717A] dark:text-[#8B8B96]">
                          Studio Photographer
                        </span>
                      </div>
                    )}
                  </button>

                  <div className="p-6 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="font-editorial text-2xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5] truncate">
                          {pg.fullName}
                        </h2>
                        <p className="text-xs text-[#1D4ED8] dark:text-[#60A5FA] mt-0.5 truncate">
                          {pg.title || `${pg.studioSpecialty} Photographer`}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs text-[#52525B] dark:text-[#A1A1AA] shrink-0 pt-1">
                        <MapPin className="w-3.5 h-3.5 text-[#71717A] dark:text-[#8B8B96]" aria-hidden="true" />
                        {pg.studioCity}
                      </span>
                    </div>

                    <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed line-clamp-3">
                      {pg.studioBio}
                    </p>

                    <div className="pt-2 border-t border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-2 text-xs text-[#71717A] dark:text-[#8B8B96]">
                      <span className="font-mono tabular-nums">
                        {pg.experienceYears} yrs exp · {pg.completedShoots} shoots
                      </span>
                      <span className="text-[#52525B] dark:text-[#A1A1AA]">{pg.studioSpecialty}</span>
                    </div>
                  </div>
                </div>

                <div className="px-6 pb-6 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onBookWithPhotographer(pg.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-xs font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Book {firstName}
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveProfile(pg)}
                    className="py-2.5 px-3.5 text-xs font-medium text-[#0D0D0F] dark:text-[#F4F4F5] border border-[#D4D4D8] dark:border-[#3F3F46] rounded-md hover:bg-[#F7F7F8] dark:hover:bg-[#1C1C21] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Profile
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Photographer Profile Detail Modal */}
      {activeProfile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pg-profile-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
          onClick={() => setActiveProfile(null)}
        >
          <div
            className="relative w-full max-w-3xl bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveProfile(null)}
              aria-label="Close photographer profile"
              className="absolute top-3.5 right-3.5 z-10 w-9 h-9 rounded-full bg-white/90 dark:bg-[#1C1C21]/90 text-[#0D0D0F] dark:text-white border border-[#E4E4E7] dark:border-[#3F3F46] flex items-center justify-center hover:bg-[#F4F4F5] dark:hover:bg-[#27272A] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="md:col-span-5 bg-[#F4F4F5] dark:bg-[#1C1C21] min-h-[260px]">
              {activeProfile.avatarUrl ? (
                <SmartImage
                  src={activeProfile.avatarUrl}
                  alt={activeProfile.fullName}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-8">
                  <span className="w-24 h-24 rounded-full bg-[#0D0D0F] dark:bg-white text-white dark:text-[#0D0D0F] font-editorial text-4xl flex items-center justify-center">
                    {getInitials(activeProfile.fullName)}
                  </span>
                </div>
              )}
            </div>

            <div className="md:col-span-7 p-7 md:p-8 flex flex-col justify-between gap-6 overflow-y-auto">
              <div className="space-y-4">
                <div className="space-y-1 pr-8">
                  <p className="text-xs font-medium text-[#1D4ED8] dark:text-[#60A5FA]">
                    {activeProfile.title || `${activeProfile.studioSpecialty} Photographer`}
                  </p>
                  <h2
                    id="pg-profile-title"
                    className="font-editorial text-3xl font-medium text-[#0D0D0F] dark:text-[#F4F4F5]"
                  >
                    {activeProfile.fullName}
                  </h2>
                  <p className="text-xs text-[#71717A] dark:text-[#8B8B96] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    {activeProfile.studioCity} · {activeProfile.availability || 'Open for bookings'}
                  </p>
                </div>

                <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                  {activeProfile.studioBio}
                </p>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="p-3 rounded-lg bg-[#F7F7F8] dark:bg-[#1C1C21]">
                    <p className="text-[11px] text-[#71717A] dark:text-[#8B8B96]">Experience</p>
                    <p className="font-mono text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums mt-0.5">
                      {activeProfile.experienceYears} years
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F7F7F8] dark:bg-[#1C1C21]">
                    <p className="text-[11px] text-[#71717A] dark:text-[#8B8B96]">Completed Shoots</p>
                    <p className="font-mono text-sm font-medium text-[#0D0D0F] dark:text-[#F4F4F5] tabular-nums mt-0.5">
                      {activeProfile.completedShoots}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 pt-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                  {activeProfile.cameraGear && (
                    <div className="flex items-start gap-2">
                      <Camera className="w-3.5 h-3.5 text-[#71717A] dark:text-[#8B8B96] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{activeProfile.cameraGear}</span>
                    </div>
                  )}
                  {activeProfile.languages && (
                    <div className="flex items-start gap-2">
                      <Globe className="w-3.5 h-3.5 text-[#71717A] dark:text-[#8B8B96] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>Languages: {activeProfile.languages}</span>
                    </div>
                  )}
                  {activeProfile.featuredWork && (
                    <div className="flex items-start gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-[#71717A] dark:text-[#8B8B96] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>Featured work: {activeProfile.featuredWork}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const id = activeProfile.id;
                    setActiveProfile(null);
                    onBookWithPhotographer(id);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 text-sm font-medium text-white dark:text-[#0D0D0F] bg-[#0D0D0F] dark:bg-white rounded-md hover:bg-[#1D4ED8] dark:hover:bg-[#3B82F6] dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  Book with {activeProfile.fullName.split(' ')[0]}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveProfile(null)}
                  className="py-2.5 px-4 text-sm font-medium text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
