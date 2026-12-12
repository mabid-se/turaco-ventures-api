import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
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
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import {
  CreateIpBlockDto,
  IpBlockDto,
  IpBlockListDto,
  ListIpBlocksQueryDto,
} from './dto/ip-block.dto.js';
import { IpBlocksService } from './ip-blocks.service.js';

/** M7-09: see, add and end IP blocks (super admin and admin). */
@ApiTags('Admin IP Blocks')
@Controller('admin/ip-blocks')
export class AdminIpBlocksController {
  constructor(private readonly blocks: IpBlocksService) {}

  @Get()
  @RequirePermission('ip-blocks:read')
  @ApiOperation({
    operationId: 'listIpBlocks',
    summary: 'Automatic and manual IP blocks, newest first; filters combine.',
  })
  @ApiOkResponse({ type: IpBlockListDto })
  @ApiBadRequestResponse({ description: 'Unknown status or kind, a bad IP, or bad paging' })
  list(@Query() query: ListIpBlocksQueryDto): Promise<IpBlockListDto> {
    return this.blocks.list(query);
  }

  @Post()
  @RequirePermission('ip-blocks:update')
  @ApiOperation({
    operationId: 'createIpBlock',
    summary:
      'Block one address: every request from it gets 403. Without `endsAt` it lasts until ' +
      'someone unblocks it. Many mobile users can share one address.',
  })
  @ApiCreatedResponse({ type: IpBlockDto })
  @ApiBadRequestResponse({ description: 'Not an IP, a reason under 3 characters, or a past end' })
  @ApiConflictResponse({ description: 'A private address, or one already blocked' })
  create(@Body() dto: CreateIpBlockDto, @CurrentUser() user: SessionUser): Promise<IpBlockDto> {
    return this.blocks.create(dto, user);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('ip-blocks:update')
  @ApiOperation({
    operationId: 'endIpBlock',
    summary: 'Unblock now. The block stays in the list as ended.',
  })
  @ApiNoContentResponse({ description: 'Ended' })
  @ApiNotFoundResponse({ description: 'Block not found' })
  @ApiConflictResponse({ description: 'This block has already ended' })
  end(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<void> {
    return this.blocks.end(id, user);
  }
}
