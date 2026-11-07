import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service.js';
import {
  buildTurnstileRequestBody,
  parseTurnstileResponse,
  shouldSkipTurnstile,
  TURNSTILE_VERIFY_URL,
  type TurnstileResult,
} from './turnstile.logic.js';

const TURNSTILE_TIMEOUT_MS = 5_000;

/**
 * Cloudflare Turnstile check for the public forms. The HTTP tests replace this
 * provider with a fake; the real implementation never logs the token or secret.
 */
@Injectable()
export class TurnstileVerifier {
  private readonly logger = new Logger(TurnstileVerifier.name);

  constructor(private readonly config: AppConfigService) {}

  async verify(token: string, remoteIp?: string): Promise<TurnstileResult> {
    const secret = this.config.turnstileSecretKey;

    if (shouldSkipTurnstile({ secret, isProduction: this.config.isProduction })) {
      this.logger.warn(
        'TURNSTILE_SECRET_KEY is not set; skipping verification outside production.',
      );
      return { success: true, errorCodes: [] };
    }

    if (secret === undefined || secret.length === 0) {
      return { success: false, errorCodes: ['missing-secret'] };
    }

    try {
      const response = await fetch(TURNSTILE_VERIFY_URL, {
        method: 'POST',
        body: buildTurnstileRequestBody({ secret, token, remoteIp }),
        signal: AbortSignal.timeout(TURNSTILE_TIMEOUT_MS),
      });

      if (!response.ok) {
        return { success: false, errorCodes: [`http-${response.status}`] };
      }

      return parseTurnstileResponse(await response.json());
    } catch (error) {
      const reason = error instanceof Error ? error.name : 'unknown';
      this.logger.warn(`Turnstile verification failed: ${reason}`);
      return { success: false, errorCodes: ['network-error'] };
    }
  }
}
