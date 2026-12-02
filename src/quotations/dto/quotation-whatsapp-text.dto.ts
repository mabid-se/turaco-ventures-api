import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { WHATSAPP_LANGS, type WhatsappLang } from '../whatsapp-text.logic.js';

/** M4-07: `?lang=en` (default) or `?lang=ur`. */
export class QuotationWhatsappTextQueryDto {
  @ApiPropertyOptional({ enum: WHATSAPP_LANGS, default: 'en' })
  @IsOptional()
  @IsIn(WHATSAPP_LANGS, { message: 'lang must be one of: en, ur' })
  lang?: WhatsappLang;
}

/** M4-07: the ready-to-paste message; the web copies `text` as is. */
export class QuotationWhatsappTextDto {
  @ApiProperty({ enum: WHATSAPP_LANGS, example: 'en' })
  lang!: WhatsappLang;

  @ApiProperty({
    description: 'Plain text with \\n line breaks and WhatsApp *bold* marks',
    example: 'Assalam o Alaikum Ayesha Khan,\n\nThank you for choosing Turaco Ventures. ...',
  })
  text!: string;
}
