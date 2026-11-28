import { Body, Controller, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { PresignUploadResponseDto } from './dto/presign-upload-response.dto.js';
import { PresignUploadDto } from './dto/presign-upload.dto.js';
import { UploadsService } from './uploads.service.js';

@ApiTags('Admin Uploads')
@Controller('admin/uploads')
export class AdminUploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Post('presign')
  @RequirePermission('content:update')
  @ApiOperation({
    operationId: 'presignUpload',
    summary: 'Get a 5-minute link to upload one destination, trip, hotel or vehicle photo',
  })
  @ApiCreatedResponse({
    description: 'The upload link and the public address of the photo',
    type: PresignUploadResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Unknown purpose, a type other than JPEG, PNG or WebP, or a size over 5 MB',
  })
  @ApiUnauthorizedResponse({ description: 'Not signed in' })
  @ApiForbiddenResponse({ description: 'Only operations and the super admin upload photos' })
  @ApiServiceUnavailableResponse({ description: 'File storage is not set up on this server' })
  presign(
    @Body() dto: PresignUploadDto,
    @CurrentUser() user: SessionUser,
  ): Promise<PresignUploadResponseDto> {
    return this.uploadsService.presign(dto, user);
  }
}
