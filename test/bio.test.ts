import { describe, it, expect } from 'vitest';
import { harness } from './harness';

const draft = (over: Record<string, unknown> = {}) => ({
  v: 1, name: 'Dilnoza Shop', bio: 'Смартфоны', dark: false, color: 2, serif: false, slug: 'dilnoza', seo: '', foot: false, savedAt: 0,
  blocks: [
    { id: 'a', k: 'link', label: 'Каталог', url: 'https://qr2.uz/catalog', vis: true, ig: '', tg: '', yt: '' },
    { id: 'b', k: 'link', label: 'Скрытая', url: 'https://example.uz', vis: false, ig: '', tg: '', yt: '' },
    { id: 'c', k: 'link', label: 'Опасная', url: 'javascript:alert(1)', vis: true, ig: '', tg: '', yt: '' },
    { id: 'd', k: 'head', label: 'Акции', url: '', vis: true, ig: '', tg: '', yt: '' },
    { id: 'e', k: 'social', label: '', url: '', vis: true, ig: '@dilnoza', tg: 'https://t.me/dilnoza_shop', yt: '' },
  ],
  ...over,
});

describe('link-in-bio', () => {
  it('черновик не виден публично, после публикации — только видимые блоки и безопасные адреса', async () => {
    const h = harness();
    await h.register();
    expect((await h.json('GET', '/api/me/bio')).body.page).toBeNull();
    const saved = await h.json('PUT', '/api/me/bio', { draft: draft() });
    expect(saved.status).toBe(200);
    expect(saved.body.page.dirty).toBe(true);
    expect((await h.json('GET', '/api/bio/dilnoza')).status).toBe(404);

    const pub = await h.json('POST', '/api/me/bio/publish', { draft: draft() });
    expect(pub.status).toBe(200);
    expect(pub.body.page.dirty).toBe(false);
    h.logout();
    const page = await h.json('GET', '/api/bio/DILNOZA');
    expect(page.status).toBe(200);
    expect(page.body.title).toBe('Dilnoza Shop');
    expect(page.body.blocks).toEqual([{ kind: 'link', label: 'Каталог', url: 'https://qr2.uz/catalog' }, { kind: 'head', label: 'Акции' }]);
    expect(page.body.socials).toEqual([{ kind: 'instagram', url: 'https://instagram.com/dilnoza' }, { kind: 'telegram', url: 'https://t.me/dilnoza_shop' }]);
    expect(page.body.button).toEqual({ bg: '#166534', fg: '#ffffff' });
    // бесплатный тариф: подпись видна, даже если автор её выключил
    expect(page.body.branding).toBe(true);
  });

  it('адрес: зарезервированный и чужой отклоняются, правка после публикации — снова черновик', async () => {
    const h = harness();
    await h.register();
    expect((await h.json('POST', '/api/me/bio/publish', { draft: draft({ slug: 'admin' }) })).body.error).toBe('slug_reserved');
    expect((await h.json('POST', '/api/me/bio/publish', { draft: draft({ slug: '' }) })).body.error).toBe('slug_empty');
    expect((await h.json('POST', '/api/me/bio/publish', { draft: draft() })).status).toBe(200);
    expect((await h.json('PUT', '/api/me/bio', { draft: draft({ name: 'Новое имя' }) })).body.page.dirty).toBe(true);
    // опубликованная версия не меняется до новой публикации
    expect((await h.json('GET', '/api/bio/dilnoza')).body.title).toBe('Dilnoza Shop');

    h.logout();
    await h.register('+998 90 765-43-21');
    expect((await h.json('GET', '/api/me/bio/slug?slug=Dilnoza')).body).toEqual({ ok: false, reason: 'slug_taken' });
    expect((await h.json('GET', '/api/me/bio/slug?slug=other-shop')).body).toEqual({ ok: true });
    const taken = await h.json('POST', '/api/me/bio/publish', { draft: draft() });
    expect(taken.status).toBe(409);
    expect(taken.body.error).toBe('slug_taken');
  });

  it('требует вход для черновика и отклоняет мусор', async () => {
    const h = harness();
    expect((await h.json('GET', '/api/me/bio')).status).toBe(401);
    await h.register();
    expect((await h.json('PUT', '/api/me/bio', { draft: { v: 2 } })).body.error).toBe('bio_invalid');
    expect((await h.json('PUT', '/api/me/bio', { draft: draft({ bio: 'x'.repeat(40_000) }) })).status).toBe(413);
  });
});
