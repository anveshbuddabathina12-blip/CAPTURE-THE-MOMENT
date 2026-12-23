import type { ShowcaseItem } from '../types';

export const HERO_IMAGE_PATH = '/src/assets/images/indian_wedding_hero_1798004997309.jpg';

export const SHOWCASE_GALLERY: ShowcaseItem[] = [
  {
    id: 'show-1',
    title: 'Heritage Courtyard Vows',
    category: 'Weddings',
    location: 'Udaipur',
    dateLabel: 'September 2026',
    src: '/src/assets/images/indian_wedding_hero_1798004997309.jpg',
    aspectClass: 'aspect-[3/4]',
    exif: 'Medium Format · 80mm · f/2.8 · ISO 400',
    caption: 'Golden-hour light crossing carved sandstone arches framed with marigold and mogra garlands.',
  },
  {
    id: 'show-2',
    title: 'Royal Haveli Reception',
    category: 'Weddings',
    location: 'Jaipur',
    dateLabel: 'August 2026',
    src: '/src/assets/images/indian_reception_evening_1798004997362.jpg',
    aspectClass: 'aspect-[4/3]',
    exif: '35mm · f/2.0 · 1/125s · ISO 1600',
    caption: 'Glowing brass diyas, jasmine torans, and unscripted laughter during the twilight banquet toast.',
  },
  {
    id: 'show-3',
    title: 'Kanjeevaram Window Portrait',
    category: 'Portraits',
    location: 'Chennai Studio',
    dateLabel: 'October 2026',
    src: '/src/assets/images/indian_portrait_classical_1798004997431.jpg',
    aspectClass: 'aspect-[3/4]',
    exif: '85mm · f/2.2 · 1/250s · ISO 200',
    caption: 'Ivory and antique-gold silk paired with fresh jasmine gajra in soft veranda daylight.',
  },
  {
    id: 'show-4',
    title: 'Festive Milestone Feast',
    category: 'Birthdays',
    location: 'Hyderabad',
    dateLabel: 'November 2026',
    src: '/src/assets/images/indian_milestone_festive_1798004998331.jpg',
    aspectClass: 'aspect-[4/3]',
    exif: '50mm · f/1.8 · 1/80s · ISO 3200',
    caption: 'Multi-generational family gathering over brass lamps, marigold florals, and traditional sweets.',
  },
  {
    id: 'show-5',
    title: 'Classical Sangeet & Baithak',
    category: 'Events',
    location: 'Lucknow',
    dateLabel: 'October 2026',
    src: '/src/assets/images/indian_cultural_gala_1798004999704.jpg',
    aspectClass: 'aspect-[16/9]',
    exif: '28mm · f/2.8 · 1/100s · ISO 2500',
    caption: 'An evening of classical sitar and tabla beneath lantern-lit carved sandstone galleries.',
  },
  {
    id: 'show-6',
    title: 'Veranda Morning Walk',
    category: 'Family',
    location: 'Mysuru',
    dateLabel: 'July 2026',
    src: '/src/assets/images/indian_family_heritage_1798004998300.jpg',
    aspectClass: 'aspect-[4/3]',
    exif: '50mm · f/2.8 · 1/500s · ISO 400',
    caption: 'Grandparents, parents, and children dressed in handloom cotton and silk during morning light.',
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
