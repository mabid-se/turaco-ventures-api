/**
 * Pure helpers for the public destinations endpoints. No Nest, no Prisma and
 * no I/O, so the rules are fast to test.
 */

export interface ImageLike {
  url: string;
  sortOrder: number;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
}

/** The card image is the image with the lowest sort order; ties keep the first. */
export function pickCoverImageUrl(images: readonly ImageLike[]): string | null {
  if (images.length === 0) {
    return null;
  }

  let cover = images[0];

  for (const image of images) {
    if (image.sortOrder < cover.sortOrder) {
      cover = image;
    }
  }

  return cover.url;
}

export function buildPaginationMeta(input: PaginationMeta): PaginationMeta {
  return { page: input.page, pageSize: input.pageSize, total: input.total };
}
