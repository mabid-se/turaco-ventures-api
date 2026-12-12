import { isBotUserAgent, toVisitLocation, trimUserAgent, visitData } from './visits.logic.js';

/** The shape DB-IP City Lite returns for one address (same layout as MaxMind's City file). */
const islamabad = {
  continent: { code: 'AS', names: { en: 'Asia' } },
  country: { iso_code: 'PK', names: { en: 'Pakistan', de: 'Pakistan' } },
  subdivisions: [{ names: { en: 'Islamabad' } }],
  city: { names: { en: 'Islamabad (F 6/1)' } },
  location: { latitude: 33.7294, longitude: 73.0931 },
};

describe('toVisitLocation (M7-08 AC-3)', () => {
  it('maps a DB-IP record to our location shape', () => {
    expect(toVisitLocation(islamabad)).toEqual({
      countryCode: 'PK',
      country: 'Pakistan',
      province: 'Islamabad',
      city: 'Islamabad (F 6/1)',
      latitude: 33.7294,
      longitude: 73.0931,
    });
  });

  it('keeps what is known when the record has no province, city or position', () => {
    expect(
      toVisitLocation({ country: { iso_code: 'AE', names: { en: 'United Arab Emirates' } } }),
    ).toEqual({
      countryCode: 'AE',
      country: 'United Arab Emirates',
      province: null,
      city: null,
      latitude: null,
      longitude: null,
    });
  });

  it('gives no location for an unknown or private address', () => {
    expect(toVisitLocation(null)).toBeNull();
    expect(toVisitLocation(undefined)).toBeNull();
    expect(toVisitLocation({ continent: { code: 'AS' } })).toBeNull();
  });
});

describe('isBotUserAgent (M7-08 AC-5, Q3 A)', () => {
  it.each([
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0 Safari/537.36',
    'Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)',
    'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)',
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) Chrome/120.0 Mobile Safari/537.36 (compatible; Google-InspectionTool/1.0)',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0 Safari/537.36',
    'Mozilla/5.0 (compatible; Baiduspider/2.0; +http://www.baidu.com/search/spider.html)',
    'Mozilla/5.0 (compatible; Yahoo! Slurp; http://help.yahoo.com/help/us/ysearch/slurp)',
  ])('marks a crawler as a bot: %s', (userAgent) => {
    expect(isBotUserAgent(userAgent)).toBe(true);
  });

  it.each([
    'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0',
  ])('treats a browser as a person: %s', (userAgent) => {
    expect(isBotUserAgent(userAgent)).toBe(false);
  });

  it('treats a missing user agent as a person', () => {
    expect(isBotUserAgent(undefined)).toBe(false);
    expect(isBotUserAgent('')).toBe(false);
  });
});

describe('trimUserAgent', () => {
  it('stores up to 500 characters, and nothing when there is none', () => {
    expect(trimUserAgent('a'.repeat(600))).toHaveLength(500);
    expect(trimUserAgent('Mozilla/5.0')).toBe('Mozilla/5.0');
    expect(trimUserAgent(undefined)).toBeNull();
    expect(trimUserAgent('')).toBeNull();
  });
});

describe('visitData (M7-08 AC-1 to AC-5)', () => {
  const lahore = {
    countryCode: 'PK',
    country: 'Pakistan',
    province: 'Punjab',
    city: 'Lahore',
    latitude: 31.5497,
    longitude: 74.3436,
  };

  it('joins what the site sent with what the API read itself', () => {
    expect(
      visitData(
        {
          visitId: '6d1f2f8e-4c39-4f6b-9a39-0d5f3c1d9a11',
          path: '/trips/hunza-valley',
          referrer: 'https://www.facebook.com',
          utmSource: 'facebook',
          utmMedium: 'paid',
          utmCampaign: 'winter-hunza',
        },
        { ip: '203.0.113.50', userAgent: 'Googlebot/2.1', location: lahore, userId: 'user-1' },
      ),
    ).toEqual({
      visitId: '6d1f2f8e-4c39-4f6b-9a39-0d5f3c1d9a11',
      path: '/trips/hunza-valley',
      referrer: 'https://www.facebook.com',
      utmSource: 'facebook',
      utmMedium: 'paid',
      utmCampaign: 'winter-hunza',
      ip: '203.0.113.50',
      ...lahore,
      userAgent: 'Googlebot/2.1',
      isBot: true,
      userId: 'user-1',
    });
  });

  it('fills every missing part with null', () => {
    expect(
      visitData(
        { visitId: 'v-1', path: '/' },
        { ip: undefined, userAgent: undefined, location: null, userId: null },
      ),
    ).toEqual({
      visitId: 'v-1',
      path: '/',
      referrer: null,
      utmSource: null,
      utmMedium: null,
      utmCampaign: null,
      ip: null,
      countryCode: null,
      country: null,
      province: null,
      city: null,
      latitude: null,
      longitude: null,
      userAgent: null,
      isBot: false,
      userId: null,
    });
  });
});
