import { ServiceUnavailableException } from '@nestjs/common';

/**
 * A `503` whose message was written for the user (M9-03). The error filter hides
 * the message of every other 5xx, so never pass a caught error's text to it.
 */
export class ShownUnavailableException extends ServiceUnavailableException {}
