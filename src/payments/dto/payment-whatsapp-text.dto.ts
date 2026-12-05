import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { WHATSAPP_LANGS, type WhatsappLang } from '../../quotations/whatsapp-text.logic.js';

/** M6-04: `?lang=en` (default) or `?lang=ur`, as the quotation text (M4-07). */
export class PaymentWhatsappTextQueryDto {
  @ApiPropertyOptional({ enum: WHATSAPP_LANGS, default: 'en' })
  @IsOptional()
  @IsIn(WHATSAPP_LANGS, { message: 'lang must be one of: en, ur' })
  lang?: WhatsappLang;
}

/** M6-04: the ready-to-paste receipt message; the web copies `text` as is. */
export class PaymentWhatsappTextDto {
  @ApiProperty({ enum: WHATSAPP_LANGS, example: 'en' })
  lang!: WhatsappLang;

  @ApiProperty({
    description: 'Plain text with \n line breaks and WhatsApp *bold* marks',
    example: 'Assalam o Alaikum Ayesha Khan,\n\nThank you, we have received your payment. ...',
  })
  text!: string;
}
