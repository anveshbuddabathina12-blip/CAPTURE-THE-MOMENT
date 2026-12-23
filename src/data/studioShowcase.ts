import type { ShowcaseItem } from '../types';

export const HERO_IMAGE_PATH = '/src/assets/images/cover_wedding_jaipur_1798057969046.jpg';

export const SHOWCASE_GALLERY: ShowcaseItem[] = [
  {
    id: 'show-1',
    title: 'Heritage Courtyard Vows',
    category: 'Weddings',
    location: 'Jaipur',
    dateLabel: 'September 2026',
    src: '/src/assets/images/cover_wedding_jaipur_1798057969046.jpg',
    aspectClass: 'aspect-[3/4]',
    exif: '85mm · f/1.4 · 1/640s · ISO 200',
    caption: 'Joyful laughter beneath a marigold and rose floral mandap inside a golden-hour Jaipur sandstone courtyard.',
  },
  {
    id: 'show-2',
    title: 'Lakeside Reception Dinner',
    category: 'Weddings',
    location: 'Udaipur',
    dateLabel: 'August 2026',
    src: '/src/assets/images/cover_reception_udaipur_1798057969678.jpg',
    aspectClass: 'aspect-[4/3]',
    exif: '35mm · f/1.4 · 1/125s · ISO 1250',
    caption: 'Chandeliers, warm fairy lights, and illuminated palace reflections framing an unforgettable twilight celebration over Lake Pichola.',
  },
  {
    id: 'show-3',
    title: 'Chettinad Silk Portrait',
    category: 'Portraits',
    location: 'Chennai',
    dateLabel: 'October 2026',
    src: '/src/assets/images/cover_portrait_kanjeevaram_1798057970685.jpg',
    aspectClass: 'aspect-[3/4]',
    exif: '85mm · f/1.4 · 1/400s · ISO 160',
    caption: 'Heirloom ivory-and-gold Kanjeevaram silk and fresh jasmine photographed in warm late-afternoon light beside carved rosewood pillars.',
  },
  {
    id: 'show-4',
    title: '70th Birthday Courtyard Dinner',
    category: 'Birthdays',
    location: 'Hyderabad',
    dateLabel: 'November 2026',
    src: '/src/assets/images/cover_birthday_celebration_1798057972877.jpg',
    aspectClass: 'aspect-[4/3]',
    exif: '50mm · f/1.2 · 1/125s · ISO 1600',
    caption: 'Sparklers, lanterns, and heartfelt family laughter as a granddaughter shares ladoo with her grandfather beneath Edison lights.',
  },
  {
    id: 'show-5',
    title: 'Haveli Sangeet & Baithak',
    category: 'Events',
    location: 'Lucknow',
    dateLabel: 'October 2026',
    src: '/src/assets/images/cover_sangeet_royal_1798057972665.jpg',
    aspectClass: 'aspect-[16/9]',
    exif: '24mm · f/1.4 · 1/160s · ISO 2000',
    caption: 'An enchanting evening of live sitar, tabla, and dancing framed by carved sandstone arches draped in marigold garlands.',
  },
  {
    id: 'show-6',
    title: 'Estate Garden Walk',
    category: 'Family',
    location: 'Kochi',
    dateLabel: 'July 2026',
    src: '/src/assets/images/cover_family_goldenhour_1798057970903.jpg',
    aspectClass: 'aspect-[4/3]',
    exif: '50mm · f/2.0 · 1/500s · ISO 250',
    caption: 'Three generations walking hand in hand along a palm-lined heritage estate path bathed in warm golden-hour sunlight.',
  },
];

const PACKAGE_COVER_BY_CATEGORY: Record<string, string> = {
  Weddings: '/src/assets/images/cover_wedding_jaipur_1798057969046.jpg',
  Portraits: '/src/assets/images/cover_portrait_kanjeevaram_1798057970685.jpg',
  Birthdays: '/src/assets/images/cover_birthday_celebration_1798057972877.jpg',
  Events: '/src/assets/images/cover_sangeet_royal_1798057972665.jpg',
  Family: '/src/assets/images/cover_family_goldenhour_1798057970903.jpg',
};

export function getPackageCoverImage(pkg: { category: string; name?: string }): string {
  const lowerName = (pkg.name || '').toLowerCase();
  if (lowerName.includes('reception') || lowerName.includes('elopement') || lowerName.includes('full')) {
    return '/src/assets/images/cover_reception_udaipur_1798057969678.jpg';
  }
  return PACKAGE_COVER_BY_CATEGORY[pkg.category] || HERO_IMAGE_PATH;
}

export const SERVICE_CATEGORIES = [
  'Weddings',
  'Portraits',
  'Birthdays',
  'Events',
  'Family',
  'Other',
] as const;

export const DAYPART_TIME_SLOTS = [
  {
    id: 'night',
    label: 'Night',
    range: '12 AM – 4 AM',
    slots: ['12:00 AM', '01:00 AM', '02:00 AM', '03:00 AM', '04:00 AM'],
  },
  {
    id: 'morning',
    label: 'Morning',
    range: '5 AM – 11 AM',
    slots: ['05:00 AM', '06:00 AM', '07:00 AM', '08:00 AM', '09:00 AM', '10:00 AM', '11:00 AM'],
  },
  {
    id: 'afternoon',
    label: 'Afternoon',
    range: '12 PM – 4 PM',
    slots: ['12:00 PM', '01:00 PM', '02:00 PM', '03:00 PM', '04:00 PM'],
  },
  {
    id: 'evening',
    label: 'Evening',
    range: '5 PM – 11 PM',
    slots: ['05:00 PM', '06:00 PM', '07:00 PM', '08:00 PM', '09:00 PM', '10:00 PM', '11:00 PM'],
  },
] as const;

export const AVAILABLE_TIME_SLOTS = DAYPART_TIME_SLOTS.flatMap((group) => group.slots);

