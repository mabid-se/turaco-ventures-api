export type DestinationFieldIssue = { field: string; message: string };
export type DestinationRegionValue =
  'gilgit_baltistan' | 'khyber_pakhtunkhwa' | 'azad_kashmir' | 'punjab';
export type SeasonMonthValue = 'best' | 'possible' | 'closed';

export type DestinationWriteInput = {
  name?: string | null;
  slug?: string | null;
  region?: string | null;
  summary?: string | null;
  description?: string | null;
  seasonMonths?: string[] | null;
  travelTips?: string[] | null;
  latitude?: number | null;
  longitude?: number | null;
  isFeatured?: boolean | null;
  isPublished?: boolean | null;
  sortOrder?: number | null;
};

export type DestinationWriteData = {
  name: string;
  slug: string;
  region: DestinationRegionValue;
  summary: string;
  description: string;
  seasonMonths: SeasonMonthValue[];
  bestSeason: string | null;
  travelTips: string[];
  latitude: number | null;
  longitude: number | null;
  isFeatured: boolean;
  isPublished: boolean;
  sortOrder: number;
};
export type DestinationUpdateData = Partial<DestinationWriteData>;
export type DestinationWriteResult<T> =
  { ok: true; data: T } | { ok: false; issues: DestinationFieldIssue[] };
