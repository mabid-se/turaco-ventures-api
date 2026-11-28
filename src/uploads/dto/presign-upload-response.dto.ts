import { ApiProperty } from '@nestjs/swagger';

export class PresignUploadResponseDto {
  @ApiProperty({
    description:
      'Send the file here with PUT, the same Content-Type and the file as the body. Works once, for 5 minutes.',
    example:
      'https://account-id.r2.cloudflarestorage.com/turaco-images/trip/2026/7b0c1c3e-3f7a-4d8e-9a51-2f4b6c8d0e12.jpg?X-Amz-Expires=300',
  })
  uploadUrl!: string;

  @ApiProperty({
    description: 'The public address of the photo; save it in the image list after the upload',
    example: 'https://images.example.com/trip/2026/7b0c1c3e-3f7a-4d8e-9a51-2f4b6c8d0e12.jpg',
  })
  fileUrl!: string;

  @ApiProperty({
    description: 'When uploadUrl stops working (UTC)',
    format: 'date-time',
    example: '2026-11-29T10:05:00.000Z',
  })
  expiresAt!: string;
}
