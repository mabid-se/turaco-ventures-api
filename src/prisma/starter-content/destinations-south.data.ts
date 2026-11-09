import type { SeedDestination } from './starter-content.types.js';

/** Destinations outside the three northern route anchors; see `destinations.data.ts`. */
export const SOUTH_DESTINATION_SEEDS: readonly SeedDestination[] = [
  {
    key: 'swat-valley',
    name: 'Swat Valley',
    slug: 'swat-valley',
    region: 'khyber_pakhtunkhwa',
    summary: 'Riverside towns, Buddhist heritage and the slopes of Malam Jabba.',
    description:
      'Swat mixes green river valleys with archaeological sites and a growing ski and adventure scene. Mingora, Malam Jabba and Kalam are the main bases.',
    bestMonths: [3, 4, 5, 6, 7, 8, 9, 10],
    travelTips: [
      'Keep a day free for the drive between Mingora and Kalam.',
      'Carry cash; card machines are rare above Mingora.',
    ],
    latitude: 34.7717,
    longitude: 72.36,
    isFeatured: false,
    isPublished: true,
    sortOrder: 5,
    imageCount: 3,
    attractions: [
      {
        key: 'malam-jabba',
        name: 'Malam Jabba',
        description: 'A hill resort with a chairlift and winter ski slope.',
      },
      {
        key: 'fizagat',
        name: 'Fizagat Park',
        description: 'A riverside park just outside Mingora.',
      },
    ],
  },
  {
    key: 'neelum-valley',
    name: 'Neelum Valley',
    slug: 'neelum-valley',
    region: 'azad_kashmir',
    summary: 'A long river valley of forested slopes and quiet riverside villages.',
    description:
      'Neelum Valley follows the Neelum River from Muzaffarabad towards Kel and the high meadows beyond. It is a popular honeymoon and summer route.',
    bestMonths: [4, 5, 6, 7, 8, 9],
    travelTips: [
      'Roads are narrow after Athmuqam; plan shorter driving days.',
      'Mobile coverage is patchy, so download offline maps before you go.',
    ],
    latitude: 34.585,
    longitude: 74.18,
    isFeatured: false,
    isPublished: true,
    sortOrder: 6,
    imageCount: 3,
    attractions: [
      {
        key: 'ratti-gali',
        name: 'Ratti Gali Lake',
        description: 'A high alpine lake reached by jeep and a short hike.',
      },
      {
        key: 'sharda',
        name: 'Sharda',
        description: 'A riverside town with the remains of an old university.',
      },
    ],
  },
  {
    key: 'kumrat-valley',
    name: 'Kumrat Valley',
    slug: 'kumrat-valley',
    region: 'khyber_pakhtunkhwa',
    summary: 'Dense pine forest, river camps and the meadows above Thal.',
    description:
      'Kumrat is one of the greener valleys in Upper Dir, with camping by the river and trails towards Jahaz Banda and Katora Lake.',
    bestMonths: [5, 6, 7, 8, 9],
    travelTips: [
      'Carry a power bank: electricity is limited in the camps.',
      'Bring warm clothes; nights drop sharply even in July.',
    ],
    latitude: 35.1667,
    longitude: 72.2333,
    isFeatured: false,
    isPublished: true,
    sortOrder: 7,
    imageCount: 3,
    attractions: [
      {
        key: 'jahaz-banda',
        name: 'Jahaz Banda',
        description: 'A wide meadow used as a base for Katora Lake.',
      },
      {
        key: 'katora-lake',
        name: 'Katora Lake',
        description: 'A bowl-shaped alpine lake above Jahaz Banda.',
      },
    ],
  },
  {
    key: 'fairy-meadows',
    name: 'Fairy Meadows',
    slug: 'fairy-meadows',
    region: 'gilgit_baltistan',
    summary: 'A meadow facing Nanga Parbat, reached by jeep and a short walk.',
    description:
      'Fairy Meadows is the classic view of Nanga Parbat. The route from Raikot Bridge is rough and the season is short, so it stays hidden from the public site until the content is ready.',
    bestMonths: [6, 7, 8, 9],
    travelTips: [
      'Only experienced drivers should take the Raikot jeep track.',
      'Book the jeep and guide in Raikot before heading up.',
    ],
    latitude: 35.3872,
    longitude: 74.5767,
    isFeatured: false,
    isPublished: false,
    sortOrder: 8,
    imageCount: 3,
    attractions: [
      {
        key: 'nanga-parbat-view',
        name: 'Nanga Parbat Viewpoint',
        description: 'The meadow viewpoint facing the Raikot face of Nanga Parbat.',
      },
    ],
  },
];
