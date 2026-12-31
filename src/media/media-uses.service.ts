import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  addressesIn,
  buildUseIndex,
  type FoundAddress,
  type MediaUseKind,
  type PageUse,
} from './media.logic.js';

type NamedPage = { slug: string; deletedAt: Date | null };
type Images = { images: Array<{ url: string }> };

/** Only what is on the page now; a photo taken off keeps an archived row. */
const LIVE_IMAGES = { where: { deletedAt: null }, select: { url: true } } as const;
const PAGE = { slug: true, deletedAt: true, images: LIVE_IMAGES } as const;

function found(page: PageUse, images: Images, texts: Array<string | null> = []): FoundAddress[] {
  const urls = [
    ...images.images.map(({ url }) => url),
    ...texts.flatMap((text) => (text === null ? [] : addressesIn(text))),
  ];
  return urls.map((url) => ({ url, page }));
}

function pageOf(kind: MediaUseKind, name: string, { slug, deletedAt }: NamedPage): PageUse {
  return { kind, name, path: `/admin/${kind}s/${slug}`, isArchived: deletedAt !== null };
}

/**
 * M9-04 AC-4: which pages use which file, read from the pages each time so it is
 * always right. Archived pages count, because they can still be opened.
 */
@Injectable()
export class MediaUsesService {
  constructor(private readonly prisma: PrismaService) {}

  /** File name in the bucket to the pages that use it. */
  async index(): Promise<Map<string, PageUse[]>> {
    const parts = await Promise.all([
      this.destinations(),
      this.hotels(),
      this.trips(),
      this.vehicles(),
      this.quotations(),
    ]);
    return buildUseIndex(parts.flat());
  }

  private async destinations(): Promise<FoundAddress[]> {
    const rows = await this.prisma.destination.findMany({
      select: {
        ...PAGE,
        name: true,
        description: true,
        attractions: { where: { deletedAt: null }, select: { imageUrl: true } },
      },
      orderBy: { name: 'asc' },
    });
    return rows.flatMap((row) => {
      const texts = [row.description, ...row.attractions.map(({ imageUrl }) => imageUrl)];
      return found(pageOf('destination', row.name, row), row, texts);
    });
  }

  private async hotels(): Promise<FoundAddress[]> {
    const rows = await this.prisma.hotel.findMany({
      select: { ...PAGE, name: true },
      orderBy: { name: 'asc' },
    });
    return rows.flatMap((row) => found(pageOf('hotel', row.name, row), row));
  }

  private async trips(): Promise<FoundAddress[]> {
    const rows = await this.prisma.trip.findMany({
      select: { ...PAGE, title: true, description: true, days: { select: { details: true } } },
      orderBy: { title: 'asc' },
    });
    return rows.flatMap((row) => {
      const texts = [row.description, ...row.days.map(({ details }) => details)];
      return found(pageOf('trip', row.title, row), row, texts);
    });
  }

  private async vehicles(): Promise<FoundAddress[]> {
    const rows = await this.prisma.vehicle.findMany({
      select: { ...PAGE, name: true, description: true },
      orderBy: { name: 'asc' },
    });
    return rows.flatMap((row) => found(pageOf('vehicle', row.name, row), row, [row.description]));
  }

  private async quotations(): Promise<FoundAddress[]> {
    const rows = await this.prisma.quotationDay.findMany({
      where: { details: { contains: 'https://' } },
      select: { details: true, quotation: { select: { number: true, deletedAt: true } } },
      orderBy: { quotation: { number: 'asc' } },
    });
    return rows.flatMap(({ details, quotation: { number, deletedAt } }) =>
      found(pageOf('quotation', number, { slug: number, deletedAt }), { images: [] }, [details]),
    );
  }
}
