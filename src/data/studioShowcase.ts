import type { ShowcaseItem } from '../types';

export const HERO_IMAGE_PATH = '/src/assets/images/real_indian_wedding_1798035157295.jpg';

export const SHOWCASE_GALLERY: ShowcaseItem[] = [
  {
    id: 'show-1',
    title: 'Heritage Courtyard Vows',
    category: 'Weddings',
    location: 'Jaipur',
    dateLabel: 'September 2026',
    src: '/src/assets/images/real_indian_wedding_1798035157295.jpg',
    aspectClass: 'aspect-[3/4]',
    exif: '50mm · f/2.0 · 1/400s · ISO 400',
    caption: 'Unposed laughter right after the pheras in a sunlit sandstone courtyard scattered with marigold petals.',
  },
  {
    id: 'show-2',
    title: 'Garden Reception Dinner',
    category: 'Weddings',
    location: 'Udaipur',
    dateLabel: 'August 2026',
    src: '/src/assets/images/real_indian_reception_1798035158268.jpg',
    aspectClass: 'aspect-[4/3]',
    exif: '35mm · f/1.8 · 1/125s · ISO 1600',
    caption: 'Friends and family laughing over dinner beneath warm bulb string lights and a fading dusk sky.',
  },
  {
    id: 'show-3',
    title: 'Kanjeevaram Window Portrait',
    category: 'Portraits',
    location: 'Chennai',
    dateLabel: 'October 2026',
    src: '/src/assets/images/real_indian_portrait_1798035160846.jpg',
    aspectClass: 'aspect-[3/4]',
    exif: '85mm · f/2.0 · 1/250s · ISO 200',
    caption: 'Handwoven ivory-and-gold silk and fresh jasmine photographed in honest natural daylight.',
  },
  {
    id: 'show-4',
    title: '70th Birthday at Home',
    category: 'Birthdays',
    location: 'Hyderabad',
    dateLabel: 'November 2026',
    src: '/src/assets/images/real_indian_birthday_1798035159072.jpg',
    aspectClass: 'aspect-[4/3]',
    exif: '35mm · f/2.0 · 1/80s · ISO 2000',
    caption: 'Granddaughter sharing homemade ladoo with her grandfather around the family dining table.',
  },
  {
    id: 'show-5',
    title: 'Courtyard Classical Baithak',
    category: 'Events',
    location: 'Lucknow',
    dateLabel: 'October 2026',
    src: '/src/assets/images/real_indian_sangeet_1798035161338.jpg',
    aspectClass: 'aspect-[16/9]',
    exif: '28mm · f/2.8 · 1/100s · ISO 2500',
    caption: 'An intimate evening of sitar and tabla on cotton gaddis inside an older sandstone courtyard.',
  },
  {
    id: 'show-6',
    title: 'Veranda Morning Walk',
    category: 'Family',
    location: 'Kochi',
    dateLabel: 'July 2026',
    src: '/src/assets/images/real_indian_family_1798035159942.jpg',
    aspectClass: 'aspect-[4/3]',
    exif: '50mm · f/2.8 · 1/500s · ISO 400',
    caption: 'Three generations walking and chatting along the red-oxide veranda of an ancestral family home.',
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
