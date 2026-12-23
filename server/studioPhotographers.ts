export interface StudioPhotographerSeed {
  id: string;
  fullName: string;
  title: string;
  studioSpecialty: string;
  studioCity: string;
  studioBio: string;
  experienceYears: number;
  baseCompletedShoots: number;
  avatarUrl: string;
  cameraGear: string;
  languages: string;
  styleTags: string[];
  featuredWork: string;
  availability: string;
}

export const STUDIO_PHOTOGRAPHERS: StudioPhotographerSeed[] = [
  {
    id: 'pg-arjun-mehta',
    fullName: 'Arjun Mehta',
    title: 'Lead Wedding Photojournalist',
    studioSpecialty: 'Weddings',
    studioCity: 'Jaipur',
    studioBio:
      'Known for unposed, natural-light wedding storytelling across North India. Arjun blends quietly into family gatherings to capture raw laughter, rituals, and fleeting expressions during pheras and receptions.',
    experienceYears: 9,
    baseCompletedShoots: 184,
    avatarUrl: '/src/assets/images/pg_arjun_mehta_1798036295059.jpg',
    cameraGear: 'Canon EOS R5 · 35mm & 85mm f/1.4L',
    languages: 'English, Hindi, Rajasthani',
    styleTags: ['Weddings', 'Events'],
    featuredWork: 'Heritage Courtyard Vows · Jaipur',
    availability: 'Open for bookings',
  },
  {
    id: 'pg-kavya-nair',
    fullName: 'Kavya Nair',
    title: 'Documentary Family & Elopement Photographer',
    studioSpecialty: 'Family',
    studioCity: 'Kochi',
    studioBio:
      'Focuses on warm, honest photographs of multi-generational families and intimate South Indian ceremonies. Kavya favors overcast veranda light, handloom textures, and genuine everyday moments.',
    experienceYears: 7,
    baseCompletedShoots: 142,
    avatarUrl: '/src/assets/images/pg_kavya_nair_1798036296812.jpg',
    cameraGear: 'Leica M11 & Sony A7 IV · 35mm / 50mm',
    languages: 'English, Malayalam, Tamil',
    styleTags: ['Family', 'Weddings', 'Portraits'],
    featuredWork: 'Veranda Morning Walk · Kochi',
    availability: 'Open for bookings',
  },
  {
    id: 'pg-rohan-deshmukh',
    fullName: 'Rohan Deshmukh',
    title: 'Editorial Portrait Photographer',
    studioSpecialty: 'Portraits',
    studioCity: 'Mumbai',
    studioBio:
      'Creates calm, unretouched portraits using natural window light and simple lived-in backdrops. Rohan works with couples, artists, founders, and families looking for honest timeless frames.',
    experienceYears: 8,
    baseCompletedShoots: 215,
    avatarUrl: '/src/assets/images/pg_rohan_deshmukh_1798036296778.jpg',
    cameraGear: 'Fujifilm GFX 100S II · 55mm & 80mm',
    languages: 'English, Hindi, Marathi',
    styleTags: ['Portraits', 'Events'],
    featuredWork: 'Natural Light Portrait Study · Mumbai',
    availability: 'Open for bookings',
  },
  {
    id: 'pg-meera-iyer',
    fullName: 'Meera Iyer',
    title: 'Cultural Events & Classical Arts Specialist',
    studioSpecialty: 'Events',
    studioCity: 'Chennai',
    studioBio:
      'Documents classical music baithaks, Bharatanatyam recitals, temple celebrations, and heritage portraits with deep respect for tradition, subtle stage lighting, and quiet emotional detail.',
    experienceYears: 10,
    baseCompletedShoots: 196,
    avatarUrl: '/src/assets/images/pg_meera_iyer_1798036298903.jpg',
    cameraGear: 'Fujifilm X-T5 · 23mm / 56mm f/1.2',
    languages: 'English, Tamil, Telugu',
    styleTags: ['Events', 'Portraits', 'Weddings'],
    featuredWork: 'Kanjeevaram Window Portrait · Chennai',
    availability: 'Open for bookings',
  },
  {
    id: 'pg-vikram-singh',
    fullName: 'Vikram Singh',
    title: 'Senior Heritage Wedding Photographer',
    studioSpecialty: 'Weddings',
    studioCity: 'Udaipur',
    studioBio:
      'Over a decade capturing multi-day destination weddings, sangeet nights, and evening garden receptions across Rajasthan. Calm on complex timelines with an eye for architectural scale and human warmth.',
    experienceYears: 13,
    baseCompletedShoots: 268,
    avatarUrl: '/src/assets/images/pg_vikram_singh_1798036298384.jpg',
    cameraGear: 'Nikon Z8 Dual Body · 28mm & 70–200mm',
    languages: 'English, Hindi, Punjabi',
    styleTags: ['Weddings', 'Events', 'Family'],
    featuredWork: 'Garden Reception Dinner · Udaipur',
    availability: 'Limited dates',
  },
  {
    id: 'pg-ananya-reddy',
    fullName: 'Ananya Reddy',
    title: 'Milestones & Home Celebrations Photographer',
    studioSpecialty: 'Birthdays',
    studioCity: 'Hyderabad',
    studioBio:
      'Brings an easy, joyful energy to milestone birthdays, naming ceremonies, anniversaries, and home dinners. Specializes in candid multi-generational storytelling in real home lighting.',
    experienceYears: 6,
    baseCompletedShoots: 128,
    avatarUrl: '/src/assets/images/pg_ananya_reddy_1798036298995.jpg',
    cameraGear: 'Fujifilm X-H2 · 23mm & 50mm f/1.4',
    languages: 'English, Telugu, Hindi',
    styleTags: ['Birthdays', 'Family', 'Portraits'],
    featuredWork: '70th Birthday at Home · Hyderabad',
    availability: 'Open for bookings',
  },
];
