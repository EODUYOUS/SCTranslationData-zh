import { describe, expect, it } from 'vitest';
import {
  buildFallbackUrls,
  createEmptyOverrideStore,
  isLikelyInvalidAssetPayload,
  isValidBearerToken,
  mergeCatalogResponses,
  parseByteRange,
  sanitizeAssetPath,
  upsertOverrideEntry,
} from '../src/core';
import {
  handleGatewayRequest,
  type ExecutionContextLike,
  type GatewayEnv,
  type R2BucketLike,
  type R2ObjectBodyLike,
  type R2ObjectLike,
} from '../src/index';

class MemoryR2Bucket implements R2BucketLike {
  store = new Map<
    string,
    { bytes: Uint8Array; httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string> }
  >();

  async head(key: string): Promise<R2ObjectLike | null> {
    const item = this.store.get(key);
    if (!item) return null;
    return {
      size: item.bytes.byteLength,
      httpMetadata: item.httpMetadata,
      customMetadata: item.customMetadata,
    };
  }

  async get(
    key: string,
    options?: { range?: { offset: number; length: number } },
  ): Promise<R2ObjectBodyLike | null> {
    const item = this.store.get(key);
    if (!item) return null;
    const slice = options?.range
      ? item.bytes.subarray(options.range.offset, options.range.offset + options.range.length)
      : item.bytes;
    return {
      size: item.bytes.byteLength,
      httpMetadata: item.httpMetadata,
      customMetadata: item.customMetadata,
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(slice);
          controller.close();
        },
      }),
      async text() {
        return new TextDecoder().decode(slice);
      },
      async arrayBuffer() {
        return slice.slice().buffer;
      },
    };
  }

  async put(
    key: string,
    value: ArrayBuffer | Uint8Array | string | ReadableStream<Uint8Array>,
    options?: { httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string> },
  ): Promise<R2ObjectLike | null> {
    let bytes: Uint8Array;
    if (typeof value === 'string') {
      bytes = new TextEncoder().encode(value);
    } else if (value instanceof Uint8Array) {
      bytes = value.slice();
    } else if (value instanceof ArrayBuffer) {
      bytes = new Uint8Array(value.slice(0));
    } else {
      throw new Error('ReadableStream put not used in tests');
    }
    this.store.set(key, {
      bytes,
      httpMetadata: options?.httpMetadata,
      customMetadata: options?.customMetadata,
    });
    return { size: bytes.byteLength, httpMetadata: options?.httpMetadata };
  }
}

function makeCtx(): { ctx: ExecutionContextLike; tasks: Promise<unknown>[] } {
  const tasks: Promise<unknown>[] = [];
  return {
    tasks,
    ctx: {
      waitUntil(p) {
        tasks.push(p);
      },
    },
  };
}

describe('asset-gateway core helpers', () => {
  it('sanitizes valid paths and blocks traversal/device names', () => {
    expect(sanitizeAssetPath('/images//content/idols/card/1040010010.jpg')).toBe(
      'images/content/idols/card/1040010010.jpg',
    );
    expect(sanitizeAssetPath('../secret.txt')).toBeNull();
    expect(sanitizeAssetPath('images/../../etc/passwd')).toBeNull();
    expect(sanitizeAssetPath('images\\foo.png')).toBeNull();
    expect(sanitizeAssetPath('images/con.png')).toBeNull();
    expect(sanitizeAssetPath('images/a:b.png')).toBeNull();
  });

  it('parses standard HTTP byte ranges cleanly', () => {
    expect(parseByteRange('bytes=0-99', 1000)).toEqual({ start: 0, end: 99 });
    expect(parseByteRange('bytes=500-', 1000)).toEqual({ start: 500, end: 999 });
    expect(parseByteRange('bytes=-100', 1000)).toEqual({ start: 900, end: 999 });
    expect(parseByteRange('bytes=1200-1500', 1000)).toBeNull();
    expect(parseByteRange('invalid', 1000)).toBeNull();
  });

  it('validates Bearer tokens and detects corrupt HTML/empty payloads', () => {
    expect(isValidBearerToken('Bearer super-secret', 'super-secret')).toBe(true);
    expect(isValidBearerToken('Bearer wrong-secret', 'super-secret')).toBe(false);
    expect(isValidBearerToken(null, 'super-secret')).toBe(false);

    const html = new TextEncoder().encode('<!doctype html><html>404</html>');
    const jsonArr = new TextEncoder().encode('[{"id":"1","text":"hi"}]');
    const jpegHead = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

    expect(isLikelyInvalidAssetPayload('images/card.jpg', 'text/html', html)).toBe(true);
    expect(isLikelyInvalidAssetPayload('images/card.jpg', 'image/jpeg', html)).toBe(true);
    expect(isLikelyInvalidAssetPayload('images/card.jpg', 'image/jpeg', jpegHead)).toBe(false);
    expect(isLikelyInvalidAssetPayload('json/produce_events/1.json', 'application/json', jsonArr)).toBe(false);
    expect(isLikelyInvalidAssetPayload('json/produce_events/1.json', 'application/json', html)).toBe(true);
  });

  it('orders fallback origins appropriately for JSON/card art vs Spine/audio', () => {
    expect(
      buildFallbackUrls(
        'images/content/idols/card/1040010010.jpg',
        'https://example.com/custom',
        'https://example.com/cache',
      )[0],
    ).toBe('https://example.com/cache/images/content/idols/card/1040010010.jpg');

    expect(
      buildFallbackUrls(
        'spine/idols/stand/1040010010/data.json',
        'https://example.com/custom',
        'https://example.com/cache',
      )[0],
    ).toBe('https://example.com/custom/spine/idols/stand/1040010010/data.json');
  });

  it('merges catalog overrides without losing existing episodes', () => {
    let store = createEmptyOverrideStore();
    store = upsertOverrideEntry(store, 'produceIdolEvents', {
      thumb: 'images/content/idols/icon/1040010990.png',
      characterId: '1',
      name: '【新卡测试】櫻木真乃',
      openAt: 1797000000,
      communications: [{ name: '第1話', title: 'はじまり', jsonPath: 'produce_events/200109901.json' }],
    });

    const merged = mergeCatalogResponses(
      {
        produceIdolEvents: [
          {
            thumb: 'images/content/idols/icon/1040010990.png',
            characterId: '1',
            name: '旧名',
            communications: [{ name: '第0話', title: '序', jsonPath: 'produce_events/200109900.json' }],
          },
        ],
      },
      store,
    );

    expect(merged.produceIdolEvents).toHaveLength(1);
    expect(merged.produceIdolEvents![0].name).toBe('【新卡测试】櫻木真乃');
    expect(merged.produceIdolEvents![0].communications).toHaveLength(2);
  });
});

describe('asset-gateway HTTP handler', () => {
  it('enforces Bearer auth on uploads, serves R2 hits + byte ranges, and upserts catalog', async () => {
    const bucket = new MemoryR2Bucket();
    const env: GatewayEnv = {
      ASSETS_BUCKET: bucket,
      ADMIN_TOKEN: 'test-token-123',
      ALLOW_FALLBACK_ARCHIVE: 'false',
    };
    const { ctx } = makeCtx();

    // 1. Health check
    const health = await handleGatewayRequest(
      new Request('https://assets.283-studio.org/health'),
      env,
      ctx,
    );
    expect(health.status).toBe(200);
    expect((await health.json()) as { ok: boolean }).toMatchObject({ ok: true });

    // 2. Reject unauthenticated upload
    const payload = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6]);
    const unauth = await handleGatewayRequest(
      new Request('https://assets.283-studio.org/api/upload/images/content/idols/card/1040010990.jpg', {
        method: 'PUT',
        body: payload,
      }),
      env,
      ctx,
    );
    expect(unauth.status).toBe(401);

    // 3. Authenticated upload succeeds
    const upload = await handleGatewayRequest(
      new Request('https://assets.283-studio.org/api/upload/images/content/idols/card/1040010990.jpg', {
        method: 'PUT',
        headers: { Authorization: 'Bearer test-token-123', 'Content-Type': 'image/jpeg' },
        body: payload,
      }),
      env,
      ctx,
    );
    expect(upload.status).toBe(200);

    // 4. Read full asset & Range request
    const fullResp = await handleGatewayRequest(
      new Request('https://assets.283-studio.org/assets/images/content/idols/card/1040010990.jpg'),
      env,
      ctx,
    );
    expect(fullResp.status).toBe(200);
    expect(fullResp.headers.get('X-Asset-Source')).toBe('r2-hit');
    expect((await fullResp.arrayBuffer()).byteLength).toBe(10);

    const rangeResp = await handleGatewayRequest(
      new Request('https://assets.283-studio.org/assets/images/content/idols/card/1040010990.jpg', {
        headers: { Range: 'bytes=2-5' },
      }),
      env,
      ctx,
    );
    expect(rangeResp.status).toBe(206);
    expect(rangeResp.headers.get('Content-Range')).toBe('bytes 2-5/10');
    expect((await rangeResp.arrayBuffer()).byteLength).toBe(4);

    // 5. Upsert catalog and verify GET /catalog
    const upsert = await handleGatewayRequest(
      new Request('https://assets.283-studio.org/api/catalog/upsert', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer test-token-123',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          group: 'produceIdolEvents',
          entry: {
            thumb: 'images/content/idols/icon/1040010990.png',
            characterId: '1',
            name: '【自采新卡】櫻木真乃',
            openAt: 1797000000,
            communications: [{ name: '第1話', title: 'テスト', jsonPath: 'produce_events/200109901.json' }],
          },
        }),
      }),
      env,
      ctx,
    );
    expect(upsert.status).toBe(200);

    const catResp = await handleGatewayRequest(
      new Request('https://assets.283-studio.org/catalog'),
      env,
      ctx,
    );
    expect(catResp.status).toBe(200);
    const catJson = (await catResp.json()) as { produceIdolEvents: Array<{ name: string }> };
    expect(catJson.produceIdolEvents).toHaveLength(1);
    expect(catJson.produceIdolEvents[0].name).toBe('【自采新卡】櫻木真乃');
  });
});
