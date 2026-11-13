import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MeController } from './me.controller.js';
import { ProfileService } from './profile.service.js';

/** `/me`: two routes about the signed-in user. `AuthModule` exports the guard. */
@Module({
  imports: [AuthModule],
  controllers: [MeController],
  providers: [ProfileService],
})
export class ProfileModule {}
