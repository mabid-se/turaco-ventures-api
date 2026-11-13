import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { SIGN_IN_REQUIRED_MESSAGE } from '../auth/permissions.guard.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { MeResponseDto } from './dto/me-response.dto.js';
import type { UpdateMeDto } from './dto/update-me.dto.js';
import { buildProfileUpdate, changedProfileFields, type ProfileUpdate } from './profile.logic.js';
import { ME_SELECT, toMeResponse, type MeUserRow } from './profile.mapper.js';

/**
 * Reads and writes the signed-in user's own row. The user id always comes from
 * the Better Auth session (`@CurrentUser()`), never from the request body.
 */
@Injectable()
export class ProfileService {
  private readonly logger = new Logger(ProfileService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getMe(user: SessionUser): Promise<MeResponseDto> {
    const row = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: ME_SELECT,
    });
    if (row === null) {
      throw new UnauthorizedException(SIGN_IN_REQUIRED_MESSAGE);
    }
    return toMeResponse(row);
  }

  async updateMe(dto: UpdateMeDto, user: SessionUser, requestId: string): Promise<MeResponseDto> {
    const result = buildProfileUpdate(dto);
    if (!result.ok) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: [result.problem],
      });
    }

    const row = await this.updateRow(user.id, result.update);

    // Field names only: never the name, phone or email values.
    this.logger.log(
      `Profile updated userId=${user.id} fields=${changedProfileFields(dto).join(',')} requestId=${requestId}`,
    );

    return toMeResponse(row);
  }

  private async updateRow(id: string, data: ProfileUpdate): Promise<MeUserRow> {
    try {
      return await this.prisma.user.update({ where: { id }, data, select: ME_SELECT });
    } catch (error) {
      // The guard just read this user, so a missing row means the account went
      // away between the guard and the write: treat it as signed out.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new UnauthorizedException(SIGN_IN_REQUIRED_MESSAGE);
      }
      throw error;
    }
  }
}
