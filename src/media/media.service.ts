import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { hasPermission } from '../auth/permissions.js';
import { resolvePage } from '../common/http/page-query.dto.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { PresignUploadResponseDto } from '../uploads/dto/presign-upload-response.dto.js';
import { maxBytesFor } from '../uploads/uploads.logic.js';
import { UploadsService } from '../uploads/uploads.service.js';
import type {
  ListMediaQueryDto,
  PresignMediaDto,
  SaveMediaDto,
  UpdateMediaDto,
} from './dto/media-request.dto.js';
import type { MediaFileDetailDto, MediaFileDto, MediaListDto } from './dto/media-response.dto.js';
import { LIVE_MEDIA, MEDIA_SELECT, MediaFilesService } from './media-files.service.js';
import { MediaSyncService } from './media-sync.service.js';
import {
  HIDDEN_NOT_ALLOWED_MESSAGE,
  mediaTypeOf,
  type PageUse,
  UPLOAD_FIRST_MESSAGE,
} from './media.logic.js';

function validationFailed(field: string, message: string): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: [{ field, message }] });
}

function keysWhere(
  index: Map<string, PageUse[]>,
  { search, used }: ListMediaQueryDto,
): Prisma.MediaFileWhereInput {
  const where: Prisma.MediaFileWhereInput[] = [];
  if (used !== undefined) {
    const keys = [...index.keys()];
    where.push({ key: used ? { in: keys } : { notIn: keys } });
  }
  const text = search?.trim().toLowerCase() ?? '';
  if (text !== '') {
    const named = [...index].filter(([, uses]) =>
      uses.some(({ name }) => name.toLowerCase().includes(text)),
    );
    where.push({
      OR: [
        { caption: { contains: escapeLike(text), mode: 'insensitive' } },
        { key: { in: named.map(([key]) => key) } },
      ],
    });
  }
  return { AND: where };
}

/** `%` and `_` typed in the search mean themselves. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

/** M9-04: every photo and video of the website's storage, in one place. */
@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly files: MediaFilesService,
    private readonly syncing: MediaSyncService,
    private readonly uploads: UploadsService,
  ) {}

  async list(query: ListMediaQueryDto, actor: SessionUser): Promise<MediaListDto> {
    const isHidden = query.hidden === true;
    if (isHidden && !hasPermission(actor.role, 'media:hide')) {
      throw new ForbiddenException(HIDDEN_NOT_ALLOWED_MESSAGE);
    }
    await this.syncing.refresh();
    const index = await this.files.index();
    const { page, pageSize, skip, take } = resolvePage(query);
    const where: Prisma.MediaFileWhereInput = {
      ...LIVE_MEDIA,
      type: query.type,
      hiddenAt: isHidden ? { not: null } : null,
      ...keysWhere(index, query),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.mediaFile.count({ where }),
      this.prisma.mediaFile.findMany({
        where,
        select: MEDIA_SELECT,
        orderBy: [{ uploadedAt: 'desc' }, { key: 'desc' }],
        skip,
        take,
      }),
    ]);
    const data = rows.map((row) => this.files.toFile(row, index));
    return { data, meta: { page, pageSize, total } };
  }

  async findOne(id: string, actor: SessionUser): Promise<MediaFileDetailDto> {
    const row = await this.files.load(id, actor);
    const index = await this.files.index();
    return { ...this.files.toFile(row, index), uses: index.get(row.key) ?? [] };
  }

  presign(dto: PresignMediaDto, actor: SessionUser): Promise<PresignUploadResponseDto> {
    if (dto.sizeBytes > maxBytesFor(dto.contentType)) {
      throw validationFailed('sizeBytes', 'A photo may be up to 5 MB, a video up to 50 MB');
    }
    return this.uploads.presign({ purpose: 'gallery', ...dto }, actor);
  }

  /** AC-3: lists an upload at once. Sending it twice adds nothing. */
  async save(dto: SaveMediaDto, actor: SessionUser): Promise<MediaFileDto> {
    const file = await this.files.findUpload(dto.url);
    if (file === undefined) throw validationFailed('url', UPLOAD_FIRST_MESSAGE);
    await this.prisma.mediaFile.createMany({
      data: [{ ...file, type: mediaTypeOf(file.key) ?? 'photo', uploadedById: actor.id }],
      skipDuplicates: true,
    });
    const { id, uploadedById } = await this.prisma.mediaFile.findUniqueOrThrow({
      where: { key: file.key },
      select: { id: true, uploadedById: true },
    });
    // Hidden or removed meanwhile: answered like a missing file.
    await this.files.load(id, actor);
    const row = await this.prisma.mediaFile.update({
      where: { id },
      // A refresh may have listed the file a moment before, without a name.
      data: { caption: dto.caption ?? undefined, uploadedById: uploadedById ?? actor.id },
      select: MEDIA_SELECT,
    });
    this.logger.log(`Gallery file saved id=${id} type=${row.type} by=${actor.id}`);
    return this.files.toFile(row, await this.files.index());
  }

  async update(id: string, dto: UpdateMediaDto, actor: SessionUser): Promise<MediaFileDto> {
    await this.files.load(id, actor);
    const row = await this.prisma.mediaFile.update({
      where: { id },
      data: { caption: dto.caption },
      select: MEDIA_SELECT,
    });
    this.logger.log(`Gallery caption changed id=${id} by=${actor.id}`);
    return this.files.toFile(row, await this.files.index());
  }
}
