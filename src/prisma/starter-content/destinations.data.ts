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
    bestSeason: 'April to October',
    travelTips: 'Carry cash for small shops and allow extra time for Karakoram Highway delays.',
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
    bestSeason: 'May to September',
    travelTips: 'Nights are cold even in summer; pack a warm layer for Deosai.',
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
    bestSeason: 'June to September',
    travelTips: 'The Babusar road usually opens in July; check conditions before travelling.',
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
    bestSeason: 'All year',
    travelTips: 'Book ahead for summer weekends and check snow advisories in winter.',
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
  {
    key: 'swat-valley',
    name: 'Swat Valley',
    slug: 'swat-valley',
    region: 'khyber_pakhtunkhwa',
    summary: 'Riverside towns, Buddhist heritage and the slopes of Malam Jabba.',
    description:
      'Swat mixes green river valleys with archaeological sites and a growing ski and adventure scene. Mingora, Malam Jabba and Kalam are the main bases.',
    bestSeason: 'March to October',
    travelTips: 'Keep a day free for the drive between Mingora and Kalam.',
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
    bestSeason: 'April to September',
    travelTips: 'Roads are narrow after Athmuqam; plan shorter driving days.',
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
    bestSeason: 'May to September',
    travelTips: 'Carry a power bank: electricity is limited in the camps.',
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
    bestSeason: 'June to September',
    travelTips: 'Only experienced drivers should take the Raikot jeep track.',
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
