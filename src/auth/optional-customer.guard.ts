import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';

type RequestWithCustomer = Request & { signedInCustomerId?: string | null };

/**
 * For public routes that link what a signed-in customer sends to their account
 * (M5-06 AC-8). It never refuses: guests and staff simply get `null`.
 */
@Injectable()
export class OptionalCustomerGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithCustomer>();
    request.signedInCustomerId = await this.authService.findSignedInCustomerId(request.headers);
    return true;
  }
}

/** The customer id `OptionalCustomerGuard` found, or `null`. */
export const SignedInCustomerId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string | null =>
    context.switchToHttp().getRequest<RequestWithCustomer>().signedInCustomerId ?? null,
);
