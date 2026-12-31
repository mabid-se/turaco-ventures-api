import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { BucketSettings, StorageSettings } from '../../src/config/app-config.service.js';

type StoredFile = { body: Buffer; uploadedAt: Date };

/** The public address the tests use for photos; nothing is ever loaded from it. */
export const FAKE_PUBLIC_URL = 'https://images.example.com';

/**
 * M9-04, M9-09: a stand-in for Cloudflare on this computer that keeps files by
 * bucket, so the real S3 client lists, copies and deletes for real.
 */
export class FakeObjectStore {
  /** Keys are `<bucket>/<key>`. */
  readonly files = new Map<string, StoredFile>();
  /** `<method> <bucket>/<key>`, one entry a request. */
  readonly requests: string[] = [];
  /** A request that starts with one of these is refused. */
  readonly refuse = new Set<string>();
  private base = '';
  private readonly server: Server = createServer((req, res) => {
    void this.answer(req, res);
  });

  async start(): Promise<void> {
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    this.base = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  async stop(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise((resolve) => this.server.close(resolve));
  }

  bucket(name: string): BucketSettings {
    return {
      endpoint: this.base,
      region: 'auto',
      bucket: name,
      accessKeyId: 'test-key-id',
      secretAccessKey: 'test-secret-key',
    };
  }

  /** The public photo bucket. */
  get images(): StorageSettings {
    return { ...this.bucket('images'), publicUrl: FAKE_PUBLIC_URL };
  }

  put(bucket: string, key: string, body: Buffer | string, uploadedAt = new Date()): void {
    this.files.set(`${bucket}/${key}`, { body: Buffer.from(body), uploadedAt });
  }

  has(bucket: string, key: string): boolean {
    return this.files.has(`${bucket}/${key}`);
  }

  private async answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = decodeURIComponent(url.pathname.slice(1));
    const line = `${req.method} ${path}`;
    this.requests.push(line);
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);

    if ([...this.refuse].some((start) => line.startsWith(start))) {
      this.fail(req, res, 403, 'AccessDenied');
    } else if (req.method === 'GET' && url.searchParams.get('list-type') === '2') {
      this.list(path.replace(/\/$/, ''), url.searchParams, res);
    } else if (req.method === 'PUT') {
      this.files.set(path, { body: Buffer.concat(chunks), uploadedAt: new Date() });
      res.writeHead(200).end();
    } else if (req.method === 'DELETE') {
      this.files.delete(path);
      res.writeHead(204).end();
    } else {
      this.read(path, req, res);
    }
  }

  private read(path: string, req: IncomingMessage, res: ServerResponse): void {
    const file = this.files.get(path);
    if (file === undefined) {
      this.fail(req, res, 404, 'NoSuchKey');
      return;
    }
    res.writeHead(200, {
      'content-length': file.body.length,
      'last-modified': file.uploadedAt.toUTCString(),
    });
    res.end(req.method === 'HEAD' ? undefined : file.body);
  }

  /** Two files a page, so every test with three files also checks the paging. */
  private list(bucket: string, query: URLSearchParams, res: ServerResponse): void {
    const start = `${bucket}/${query.get('prefix') ?? ''}`;
    const all = [...this.files].filter(([path]) => path.startsWith(start)).sort();
    const from = Number(query.get('continuation-token') ?? 0);
    const rows = all.slice(from, from + 2).map(([path, file]) => {
      const key = path.slice(bucket.length + 1);
      const date = file.uploadedAt.toISOString();
      return `<Contents><Key>${key}</Key><LastModified>${date}</LastModified><Size>${file.body.length}</Size></Contents>`;
    });
    const more = from + 2 < all.length;
    const next = more ? `<NextContinuationToken>${from + 2}</NextContinuationToken>` : '';
    res.writeHead(200, { 'content-type': 'application/xml' });
    res.end(
      `<?xml version="1.0"?><ListBucketResult><IsTruncated>${more}</IsTruncated>${next}${rows.join('')}</ListBucketResult>`,
    );
  }

  private fail(req: IncomingMessage, res: ServerResponse, status: number, code: string): void {
    res.writeHead(status, { 'content-type': 'application/xml' });
    const xml = `<?xml version="1.0"?><Error><Code>${code}</Code></Error>`;
    res.end(req.method === 'HEAD' ? undefined : xml);
  }
}
