import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { RequestId } from '../common/http/request-id.decorator.js';
import { CreateLeadNoteDto, LeadNoteResponseDto } from './dto/create-lead-note.dto.js';
import { CreateLeadDto } from './dto/create-lead.dto.js';
import { LeadDetailResponseDto } from './dto/lead-detail-response.dto.js';
import { LeadListResponseDto } from './dto/lead-response.dto.js';
import { ListLeadsQueryDto } from './dto/list-leads-query.dto.js';
import { UpdateLeadDto } from './dto/update-lead.dto.js';
import { LeadUpdatesService } from './lead-updates.service.js';
import { ASSIGN_NOT_ALLOWED_MESSAGE, LEAD_NOT_FOUND_MESSAGE } from './leads.logic.js';
import { LeadsService } from './leads.service.js';
import { ManualLeadsService } from './manual-leads.service.js';

@ApiTags('Admin Leads')
@Controller('admin/leads')
export class AdminLeadsController {
  constructor(
    private readonly leadsService: LeadsService,
    private readonly manualLeads: ManualLeadsService,
    private readonly leadUpdates: LeadUpdatesService,
  ) {}

  @Post()
  @RequirePermission('leads:create')
  @ApiOperation({
    operationId: 'createLead',
    summary: 'Add a lead by hand (call, WhatsApp, walk-in, Facebook, Instagram)',
  })
  @ApiCreatedResponse({
    description: 'The new lead, or the first one for a repeated submissionKey',
    type: LeadDetailResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Missing or wrong field, or an ineligible assignee' })
  @ApiForbiddenResponse({
    description: `A sales user sending \`assignedToId\`: ${ASSIGN_NOT_ALLOWED_MESSAGE}`,
  })
  create(
    @Body() dto: CreateLeadDto,
    @CurrentUser() user: SessionUser,
    @RequestId() requestId: string,
  ): Promise<LeadDetailResponseDto> {
    return this.manualLeads.create(dto, user, requestId);
  }

  @Get()
  @RequirePermission('leads:read')
  @ApiOperation({
    operationId: 'listLeads',
    summary: 'List leads with filters, search and pagination',
  })
  @ApiOkResponse({ description: 'Leads, newest first', type: LeadListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameter (standard error shape)' })
  list(
    @Query() query: ListLeadsQueryDto,
    @CurrentUser() user: SessionUser,
  ): Promise<LeadListResponseDto> {
    return this.leadsService.findAll(query, user);
  }

  @Get(':id')
  @RequirePermission('leads:read')
  @ApiOperation({ operationId: 'getLead', summary: 'One lead with items, account and notes' })
  @ApiOkResponse({ description: 'The lead', type: LeadDetailResponseDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: LEAD_NOT_FOUND_MESSAGE })
  getOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<LeadDetailResponseDto> {
    return this.leadsService.findOne(id, user);
  }

  @Patch(':id')
  @RequirePermission('leads:update')
  @ApiOperation({
    operationId: 'updateLead',
    summary: 'Change a lead status, assignee and/or details (history notes for each change)',
  })
  @ApiOkResponse({ description: 'The updated lead', type: LeadDetailResponseDto })
  @ApiBadRequestResponse({
    description: 'Empty body, a wrong field, an ineligible assignee or a non-UUID id',
  })
  @ApiForbiddenResponse({
    description: `A sales user sending \`assignedToId\`: ${ASSIGN_NOT_ALLOWED_MESSAGE}`,
  })
  @ApiNotFoundResponse({ description: LEAD_NOT_FOUND_MESSAGE })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateLeadDto,
    @CurrentUser() user: SessionUser,
    @RequestId() requestId: string,
  ): Promise<LeadDetailResponseDto> {
    return this.leadUpdates.update(id, dto, user, requestId);
  }

  @Delete(':id')
  @RequirePermission('leads:delete')
  @ApiOperation({ operationId: 'archiveLead', summary: 'Archive a lead (it keeps its number)' })
  @ApiOkResponse({ description: 'The archived lead', type: LeadDetailResponseDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: LEAD_NOT_FOUND_MESSAGE })
  archive(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<LeadDetailResponseDto> {
    return this.leadUpdates.archive(id, user);
  }

  @Post(':id/notes')
  @RequirePermission('leads:update')
  @ApiOperation({ operationId: 'createLeadNote', summary: 'Add a staff note to a lead' })
  @ApiCreatedResponse({ description: 'The new note', type: LeadNoteResponseDto })
  @ApiBadRequestResponse({ description: 'Empty or too long text, or a non-UUID id' })
  @ApiNotFoundResponse({ description: LEAD_NOT_FOUND_MESSAGE })
  addNote(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateLeadNoteDto,
    @CurrentUser() user: SessionUser,
  ): Promise<LeadNoteResponseDto> {
    return this.leadsService.addNote(id, dto, user);
  }
}
