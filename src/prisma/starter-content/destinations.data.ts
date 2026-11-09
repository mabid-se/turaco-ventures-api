import { SOUTH_DESTINATION_SEEDS } from './destinations-south.data.js';
import type { SeedDestination } from './starter-content.types.js';

/**
 * Real demo destinations for the public website. `fairy-meadows` stays
 * unpublished on purpose so the public endpoints can be checked for leaks.
 */
export const DESTINATION_SEEDS: readonly SeedDestination[] = [
  {
    key: 'hunza-valley',
    name: 'Hunza Valley',
    slug: 'hunza-valley',
    region: 'gilgit_baltistan',
    summary: 'Terraced orchards, glacier views and old forts along the Karakoram Highway.',
    description:
      'Hunza is the classic northern Pakistan escape: apricot orchards, the Baltit and Altit forts, and easy access to Attabad Lake and the Passu Cones. Spring blossoms and autumn colours are the two most popular seasons.',
    bestMonths: [4, 5, 6, 7, 8, 9, 10],
    travelTips: [
      'Carry cash for small shops and allow extra time for Karakoram Highway delays.',
      'Nights are cool even in summer; pack a warm layer for the viewpoints.',
    ],
    latitude: 36.3167,
    longitude: 74.65,
    isFeatured: true,
    isPublished: true,
    sortOrder: 1,
    imageCount: 3,
    attractions: [
      {
        key: 'baltit-fort',
        name: 'Baltit Fort',
        description: 'A restored fort above Karimabad with wide valley views.',
      },
      {
        key: 'attabad-lake',
        name: 'Attabad Lake',
        description: 'Turquoise lake formed by a landslide, popular for boating.',
      },
      {
        key: 'passu-cones',
        name: 'Passu Cones',
        description: 'Jagged peaks best seen from the Passu suspension bridge.',
      },
    ],
  },
  {
    key: 'skardu',
    name: 'Skardu',
    slug: 'skardu',
    region: 'gilgit_baltistan',
    summary: 'Gateway to Deosai, cold deserts and the high peaks of Baltistan.',
    description:
      'Skardu pairs wide river valleys with the cold desert of Sarfaranga and the green plains of Deosai. It is the usual base for expeditions towards K2 and the Baltoro glacier.',
    bestMonths: [5, 6, 7, 8, 9],
    travelTips: [
      'Nights are cold even in summer; pack a warm layer for Deosai.',
      'Flights to Skardu are weather dependent, so keep a road option in mind.',
    ],
    latitude: 35.2971,
    longitude: 75.6333,
    isFeatured: true,
    isPublished: true,
    sortOrder: 2,
    imageCount: 3,
    attractions: [
      {
        key: 'shangrila-lake',
        name: 'Shangrila Lake',
        description: 'A calm lake with red-roofed huts and paddle boats.',
      },
      {
        key: 'deosai-plains',
        name: 'Deosai National Park',
        description: 'High-altitude plains known for brown bears and wildflowers.',
      },
      {
        key: 'shigar-fort',
        name: 'Shigar Fort',
        description: 'A restored Balti fort and heritage hotel in Shigar.',
      },
    ],
  },
  {
    key: 'naran-kaghan',
    name: 'Naran & Kaghan Valley',
    slug: 'naran-kaghan',
    region: 'khyber_pakhtunkhwa',
    summary: 'Alpine lakes, pine forests and the road to Babusar Top.',
    description:
      'The Kaghan Valley is a short escape from Islamabad, with Naran as its busy base. Saif-ul-Malook, Lulusar Lake and Babusar Top are the headline stops.',
    bestMonths: [6, 7, 8, 9],
    travelTips: [
      'The Babusar road usually opens in July; check conditions before travelling.',
      'Start early from Islamabad to reach Naran before dark.',
    ],
    latitude: 34.9056,
    longitude: 73.6517,
    isFeatured: true,
    isPublished: true,
    sortOrder: 3,
    imageCount: 3,
    attractions: [
      {
        key: 'saif-ul-malook',
        name: 'Saif-ul-Malook',
        description: 'A glacial lake below Malika Parbat, reached by jeep.',
      },
      {
        key: 'lulusar-lake',
        name: 'Lulusar Lake',
        description: 'A roadside lake on the way to Babusar Top.',
      },
      {
        key: 'babusar-top',
        name: 'Babusar Top',
        description: 'A high pass linking Kaghan with Gilgit-Baltistan.',
      },
    ],
  },
  {
    key: 'murree-galiyat',
    name: 'Murree & Galiyat',
    slug: 'murree-galiyat',
    region: 'punjab',
    summary: 'Pine-covered hills, colonial streets and easy weekend escapes.',
    description:
      'Murree and the Galiyat hills sit close to Islamabad and work well for short family breaks. Mall Road, Patriata and the Nathia Gali trails are the usual stops.',
    bestMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    travelTips: [
      'Book ahead for summer weekends and check snow advisories in winter.',
      'Weekdays are quieter and the Mall Road parking is easier.',
    ],
    latitude: 33.907,
    longitude: 73.3943,
    isFeatured: true,
    isPublished: true,
    sortOrder: 4,
    imageCount: 3,
    attractions: [
      {
        key: 'mall-road',
        name: 'Mall Road',
        description: 'The main walking street with cafes and local shops.',
      },
      {
        key: 'patriata',
        name: 'Patriata',
        description: 'Chairlift rides and views over the Murree hills.',
      },
      {
        key: 'nathia-gali',
        name: 'Nathia Gali',
        description: 'Forest trails and old guest houses in the Galiyat.',
      },
    ],
  },
  ...SOUTH_DESTINATION_SEEDS,
];
