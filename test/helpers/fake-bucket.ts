import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { PrivateStorageSettings } from '../../src/config/app-config.service.js';

/** How the fake Cloudflare answers. */
export type BucketMode = 'file' | 'missing' | 'refused' | 'silent' | 'stalled';

/**
 * M9-11: a stand-in for the private Cloudflare bucket on this computer, so the
 * real S3 client is tested without a real request leaving it.
 */
export class FakeBucket {
  mode: BucketMode = 'file';
  body: Buffer = Buffer.alloc(0);
  /** `GET /turaco-private/<file>`, one entry a request. */
  readonly requests: string[] = [];
  private base = '';
  private readonly server: Server = createServer((req, res) => {
    this.requests.push(`${req.method} ${(req.url ?? '').split('?')[0]}`);
    if (this.mode === 'silent') return;
    if (this.mode === 'missing' || this.mode === 'refused') {
      const [status, code] = this.mode === 'missing' ? [404, 'NoSuchKey'] : [403, 'AccessDenied'];
      const xml = `<?xml version="1.0"?><Error><Code>${code}</Code></Error>`;
      res.writeHead(status, { 'content-type': 'application/xml' });
      res.end(req.method === 'HEAD' ? undefined : xml);
      return;
    }
    res.writeHead(200, {
      'content-type': 'image/svg+xml',
      'content-length': this.mode === 'stalled' ? this.body.length + 1 : this.body.length,
    });
    if (this.mode === 'stalled') res.write(this.body);
    else res.end(req.method === 'HEAD' ? undefined : this.body);
  });

  async start(): Promise<void> {
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    this.base = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  async stop(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise((resolve) => this.server.close(resolve));
  }

  get settings(): PrivateStorageSettings {
    return {
      endpoint: this.base,
      region: 'auto',
      bucket: 'turaco-private',
      accessKeyId: 'test-private-key-id',
      secretAccessKey: 'test-private-secret-key',
    };
  }
}

/** A made-up signed stamp; the owner's own is never used in a test (AC-9). */
export const MADE_UP_STAMP = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="40mm" height="40mm" viewBox="0 0 400 400">' +
    '<circle cx="200" cy="200" r="190" fill="none" stroke="#053c50" stroke-width="8"/>' +
    '<path d="M100 200q50-60 100 0t100 0" fill="none" stroke="#053c50" stroke-width="6"/></svg>',
);
