import type { ShowcaseItem } from '../types';

export const HERO_IMAGE_PATH = '/src/assets/images/hero_wedding_editorial_1797840584059.jpg';

export const SHOWCASE_GALLERY: ShowcaseItem[] = [
  {
    id: 'show-1',
    title: 'Stone Courtyard Vows',
    category: 'Weddings',
    location: 'San Gimignano',
    dateLabel: 'September 2026',
    src: '/src/assets/images/hero_wedding_editorial_1797840584059.jpg',
    aspectClass: 'aspect-[3/4]',
    exif: 'Medium Format · 80mm · f/2.8 · ISO 400',
    caption: 'Late-afternoon light crossing the limestone cloister right after the private ceremony.',
  },
  {
    id: 'show-2',
    title: 'Evening Table Toast',
    category: 'Weddings',
    location: 'Napa Valley',
    dateLabel: 'August 2026',
    src: '/src/assets/images/portfolio_wedding_reception_1797840581808.jpg',
    aspectClass: 'aspect-[4/3]',
    exif: '35mm · f/2.0 · 1/125s · ISO 1600',
    caption: 'Candlelight and unscripted laughter during the open-air reception dinner.',
  },
  {
    id: 'show-3',
    title: 'North Window Portrait',
    category: 'Portraits',
    location: 'Brooklyn Studio',
    dateLabel: 'October 2026',
    src: '/src/assets/images/portfolio_portrait_studio_1797840583374.jpg',
    aspectClass: 'aspect-[3/4]',
    exif: '85mm · f/2.2 · 1/250s · ISO 200',
    caption: 'Soft overcast loft daylight against hand-troweled lime plaster.',
  },
  {
    id: 'show-4',
    title: 'Thirtieth Candlelight Dinner',
    category: 'Birthdays',
    location: 'West Village',
    dateLabel: 'November 2026',
    src: '/src/assets/images/portfolio_birthday_celebration_1797840585652.jpg',
    aspectClass: 'aspect-[4/3]',
    exif: '50mm · f/1.8 · 1/80s · ISO 3200',
    caption: 'Beeswax candles and champagne toasts with close friends in a private dining room.',
  },
  {
    id: 'show-5',
    title: 'Autumn Pavilion Opening',
    category: 'Events',
    location: 'Chicago',
    dateLabel: 'October 2026',
    src: '/src/assets/images/portfolio_event_gala_1797840585507.jpg',
    aspectClass: 'aspect-[16/9]',
    exif: '28mm · f/2.8 · 1/100s · ISO 2500',
    caption: 'Architectural coverage beneath coffered concrete ceilings during the exhibition preview.',
  },
  {
    id: 'show-6',
    title: 'Boardwalk Morning',
    category: 'Family',
    location: 'Carmel Coast',
    dateLabel: 'July 2026',
    src: '/src/assets/images/portfolio_family_editorial_1797840586932.jpg',
    aspectClass: 'aspect-[4/3]',
    exif: '50mm · f/2.8 · 1/500s · ISO 400',
    caption: 'Unposed coastal walk captured in quiet morning fog and ocean air.',
  },
];

export const SERVICE_CATEGORIES = [
  'Weddings',
  'Portraits',
  'Birthdays',
  'Events',
  'Family',
  'Other',
] as const;

export const AVAILABLE_TIME_SLOTS = [
  '08:00 AM',
  '09:30 AM',
  '11:00 AM',
  '01:30 PM',
  '03:30 PM',
  '05:00 PM',
  '06:30 PM',
  '08:00 PM',
] as const;
