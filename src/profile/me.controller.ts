import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { RequestId } from '../common/http/request-id.decorator.js';
import { MeResponseDto } from './dto/me-response.dto.js';
import { UpdateMeDto } from './dto/update-me.dto.js';
import { ProfileService } from './profile.service.js';

/** The signed-in user's own profile; the web uses `GET /me` as its session. */
@ApiTags('Me')
@Controller('me')
export class MeController {
  constructor(private readonly profileService: ProfileService) {}

  @Get()
  @RequirePermission('profile:read:own')
  @ApiOperation({ operationId: 'getMe', summary: "Read the signed-in user's own profile" })
  @ApiOkResponse({ description: 'The session user', type: MeResponseDto })
  getMe(@CurrentUser() user: SessionUser): Promise<MeResponseDto> {
    return this.profileService.getMe(user);
  }

  @Patch()
  @RequirePermission('profile:update:own')
  @ApiOperation({
    operationId: 'updateMe',
    summary: "Change the signed-in user's own profile (name, phones, city, contact, birth date)",
  })
  @ApiOkResponse({ description: 'The updated session user', type: MeResponseDto })
  @ApiBadRequestResponse({
    description:
      'Empty body, bad name or city, half a phone pair, a refused phone, half an emergency contact or a bad date of birth',
  })
  updateMe(
    @Body() dto: UpdateMeDto,
    @CurrentUser() user: SessionUser,
    @RequestId() requestId: string,
  ): Promise<MeResponseDto> {
    return this.profileService.updateMe(dto, user, requestId);
  }
}
