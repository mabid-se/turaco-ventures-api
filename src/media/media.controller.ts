import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { PresignUploadResponseDto } from '../uploads/dto/presign-upload-response.dto.js';
import {
  ListMediaQueryDto,
  PresignMediaDto,
  SaveMediaDto,
  UpdateMediaDto,
} from './dto/media-request.dto.js';
import { MediaFileDetailDto, MediaFileDto, MediaListDto } from './dto/media-response.dto.js';
import {
  MEDIA_NOT_FOUND_MESSAGE,
  NOT_REMOVED_MESSAGE,
  UPLOAD_FIRST_MESSAGE,
} from './media.logic.js';
import { MediaAdminService } from './media-admin.service.js';
import { MediaService } from './media.service.js';

const MediaId = () => Param('id', new ParseUUIDPipe());

/** The gallery (M9-04). */
@ApiTags('Admin Gallery')
@Controller('admin/media')
export class MediaController {
  constructor(
    private readonly media: MediaService,
    private readonly admin: MediaAdminService,
  ) {}

  @Get()
  @RequirePermission('media:read')
  @ApiOperation({ operationId: 'listMedia', summary: 'Photos and videos, newest first' })
  @ApiOkResponse({ type: MediaListDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameter' })
  list(@Query() query: ListMediaQueryDto, @CurrentUser() user: SessionUser): Promise<MediaListDto> {
    return this.media.list(query, user);
  }

  @Post('upload')
  @RequirePermission('media:create')
  @ApiOperation({
    operationId: 'presignMediaUpload',
    summary: 'Get a link to upload one photo (5 minutes) or video (30 minutes)',
  })
  @ApiCreatedResponse({ type: PresignUploadResponseDto })
  @ApiBadRequestResponse({ description: 'Another type, or over 5 MB (photo) or 50 MB (video)' })
  @ApiServiceUnavailableResponse({ description: 'File storage is not set up on this server' })
  presign(
    @Body() dto: PresignMediaDto,
    @CurrentUser() user: SessionUser,
  ): Promise<PresignUploadResponseDto> {
    return this.media.presign(dto, user);
  }

  @Post()
  @RequirePermission('media:create')
  @ApiOperation({ operationId: 'saveMedia', summary: 'List a file after its upload' })
  @ApiCreatedResponse({ type: MediaFileDto })
  @ApiBadRequestResponse({ description: UPLOAD_FIRST_MESSAGE })
  save(@Body() dto: SaveMediaDto, @CurrentUser() user: SessionUser): Promise<MediaFileDto> {
    return this.media.save(dto, user);
  }

  @Get(':id')
  @RequirePermission('media:read')
  @ApiOperation({ operationId: 'getMedia', summary: 'One file and the pages that use it' })
  @ApiOkResponse({ type: MediaFileDetailDto })
  @ApiNotFoundResponse({ description: MEDIA_NOT_FOUND_MESSAGE })
  getOne(@MediaId() id: string, @CurrentUser() user: SessionUser): Promise<MediaFileDetailDto> {
    return this.media.findOne(id, user);
  }

  @Patch(':id')
  @RequirePermission('media:create')
  @ApiOperation({ operationId: 'updateMedia', summary: 'Change the caption' })
  @ApiOkResponse({ type: MediaFileDto })
  @ApiNotFoundResponse({ description: MEDIA_NOT_FOUND_MESSAGE })
  update(
    @MediaId() id: string,
    @Body() dto: UpdateMediaDto,
    @CurrentUser() user: SessionUser,
  ): Promise<MediaFileDto> {
    return this.media.update(id, dto, user);
  }

  @Post(':id/hide')
  @HttpCode(200)
  @RequirePermission('media:hide')
  @ApiOperation({ operationId: 'hideMedia', summary: 'Hide a file in the gallery; pages keep it' })
  @ApiOkResponse({ type: MediaFileDto })
  @ApiNotFoundResponse({ description: MEDIA_NOT_FOUND_MESSAGE })
  hide(@MediaId() id: string, @CurrentUser() user: SessionUser): Promise<MediaFileDto> {
    return this.admin.setHidden(id, true, user);
  }

  @Post(':id/show')
  @HttpCode(200)
  @RequirePermission('media:hide')
  @ApiOperation({ operationId: 'showMedia', summary: 'Show a hidden file again' })
  @ApiOkResponse({ type: MediaFileDto })
  @ApiNotFoundResponse({ description: MEDIA_NOT_FOUND_MESSAGE })
  show(@MediaId() id: string, @CurrentUser() user: SessionUser): Promise<MediaFileDto> {
    return this.admin.setHidden(id, false, user);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('media:delete')
  @ApiOperation({ operationId: 'removeMedia', summary: 'Delete an unused file for good' })
  @ApiNoContentResponse({ description: 'Removed; this cannot be undone' })
  @ApiNotFoundResponse({ description: MEDIA_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: 'A page uses the file; the message names the pages' })
  @ApiServiceUnavailableResponse({ description: NOT_REMOVED_MESSAGE })
  remove(@MediaId() id: string, @CurrentUser() user: SessionUser): Promise<void> {
    return this.admin.remove(id, user);
  }
}
