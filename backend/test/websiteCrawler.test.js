/**
 * Unit tests — websiteCrawler.js (COMP-02: website crawler ingestion utilities)
 * Run: node --test test/websiteCrawler.test.js
 *
 * Pure-function tests — no HTTP server, no Fastify app, no real network calls.
 * Every test that needs a page/sitemap fetch mocks global.fetch directly (the
 * module calls the native fetch global, never an injected client), and restores
 * the original global.fetch afterward so other test files in the same process
 * are never affected.
 */

const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../src/db/sqlServer');
db.isConfigured = false;

const {
  MAX_PAGES_PER_CRAWL,
  fetchSitemapUrls,
  crawlWebsite,
  extractPageText,
  extractPageTitle,
  isPathAllowed,
  extractLinks,
  assertSafeToFetch,
} = require('../src/utils/websiteCrawler');

// ─── assertSafeToFetch — SSRF guard ────────────────────────────────────────────
// No mocking needed: every case here is rejected before any network call is
// made (protocol check or IP-literal check both run synchronously against the
// parsed URL, before the DNS-lookup branch that only runs for hostnames).

describe('assertSafeToFetch', () => {
  test('protocolo no-http(s) (file://) → rechaza', async () => {
    await assert.rejects(() => assertSafeToFetch('file:///etc/passwd'));
  });

  test('localhost → rechaza', async () => {
    await assert.rejects(() => assertSafeToFetch('http://localhost:6379'));
  });

  test('IP literal 169.254.169.254 (cloud metadata endpoint) → rechaza', async () => {
    await assert.rejects(() => assertSafeToFetch('http://169.254.169.254/latest/meta-data/'));
  });

  test('IP literal 127.0.0.1 (loopback) → rechaza', async () => {
    await assert.rejects(() => assertSafeToFetch('http://127.0.0.1:8080'));
  });

  test('IP literal 10.x (rango privado RFC1918) → rechaza', async () => {
    await assert.rejects(() => assertSafeToFetch('http://10.0.0.5/internal'));
  });

  test('IP literal 192.168.x (rango privado RFC1918) → rechaza', async () => {
    await assert.rejects(() => assertSafeToFetch('http://192.168.1.1/'));
  });

  test('IP literal 172.16.x (rango privado RFC1918) → rechaza', async () => {
    await assert.rejects(() => assertSafeToFetch('http://172.16.0.1/'));
  });

  test('IP literal pública (8.8.8.8) → no rechaza por ser privada', async () => {
    await assert.doesNotReject(() => assertSafeToFetch('http://8.8.8.8/'));
  });

  test('IPv6 loopback (::1) → rechaza', async () => {
    await assert.rejects(() => assertSafeToFetch('http://[::1]:8080/'));
  });

  test('URL malformada → rechaza (new URL lanza)', async () => {
    await assert.rejects(() => assertSafeToFetch('no-es-una-url'));
  });
});

// ─── isPathAllowed — glob matcher (SEC-KB-01 scope control) ───────────────────

describe('isPathAllowed', () => {
  test('sin includeGlobs ni excludeGlobs → permite cualquier ruta', () => {
    assert.equal(isPathAllowed('/cualquier/ruta'), true);
  });

  test('excludeGlobs coincide → rechaza la ruta', () => {
    assert.equal(isPathAllowed('/blog/tag/oferta', [], ['/blog/tag/*']), false);
  });

  test('excludeGlobs no coincide → permite la ruta', () => {
    assert.equal(isPathAllowed('/blog/post-1', [], ['/blog/tag/*']), true);
  });

  test('includeGlobs definido y la ruta no coincide con ninguno → rechaza', () => {
    assert.equal(isPathAllowed('/about', ['/blog/*', '/docs/*']), false);
  });

  test('includeGlobs definido y la ruta coincide → permite', () => {
    assert.equal(isPathAllowed('/docs/getting-started', ['/blog/*', '/docs/*']), true);
  });

  test('excludeGlobs tiene prioridad sobre includeGlobs cuando ambos coinciden', () => {
    const allowed = isPathAllowed('/blog/tag/promo', ['/blog/*'], ['/blog/tag/*']);
    assert.equal(allowed, false, 'exclude debe ganar aunque include también matchee');
  });

  test('glob exacto sin comodín solo matchea la ruta idéntica', () => {
    assert.equal(isPathAllowed('/pricing', ['/pricing']), true);
    assert.equal(isPathAllowed('/pricing/enterprise', ['/pricing']), false);
  });
});

// ─── extractPageText ────────────────────────────────────────────────────────

describe('extractPageText', () => {
  test('elimina <script> y <style> y colapsa espacios', () => {
    const html = `
      <html>
        <head><style>body { color: red; }</style></head>
        <body>
          <script>console.log('no debe aparecer');</script>
          <h1>Título</h1>
          <p>Contenido   con    espacios</p>
        </body>
      </html>
    `;
    const text = extractPageText(html);
    assert.ok(!text.includes('console.log'), 'no debe incluir contenido de <script>');
    assert.ok(!text.includes('color: red'), 'no debe incluir contenido de <style>');
    assert.ok(text.includes('Título'));
    assert.ok(text.includes('Contenido con espacios'), 'debe colapsar espacios múltiples a uno solo');
  });

  test('HTML vacío → string vacío, sin lanzar error', () => {
    assert.equal(extractPageText(''), '');
  });

  test('HTML sin tags → retorna el texto tal cual (trim)', () => {
    assert.equal(extractPageText('  texto plano  '), 'texto plano');
  });
});

// ─── extractPageTitle ───────────────────────────────────────────────────────

describe('extractPageTitle', () => {
  test('extrae el contenido de <title>', () => {
    const html = '<html><head><title>Mi Página de Prueba</title></head><body></body></html>';
    assert.equal(extractPageTitle(html), 'Mi Página de Prueba');
  });

  test('sin <title> → retorna null', () => {
    assert.equal(extractPageTitle('<html><body>Sin título</body></html>'), null);
  });

  test('title con espacios/saltos de línea internos → colapsa a un solo espacio', () => {
    const html = '<title>\n  Línea uno\n  Línea dos  \n</title>';
    assert.equal(extractPageTitle(html), 'Línea uno Línea dos');
  });
});

// ─── extractLinks ───────────────────────────────────────────────────────────

describe('extractLinks', () => {
  test('extrae solo links del mismo dominio, resueltos a absolutos', () => {
    const html = `
      <a href="/pagina-interna">Interna</a>
      <a href="https://otro-dominio.com/externa">Externa</a>
      <a href="https://ejemplo.com/otra-pagina">Absoluta mismo dominio</a>
    `;
    const links = extractLinks(html, 'https://ejemplo.com/inicio');
    assert.ok(links.includes('https://ejemplo.com/pagina-interna'));
    assert.ok(links.includes('https://ejemplo.com/otra-pagina'));
    assert.ok(!links.some((l) => l.includes('otro-dominio.com')), 'no debe incluir links de otro dominio');
  });

  test('hrefs malformados se saltan individualmente sin abortar la extracción', () => {
    const html = `
      <a href="://no-es-una-url-valida">Malformado</a>
      <a href="/pagina-valida">Válida</a>
    `;
    const links = extractLinks(html, 'https://ejemplo.com/inicio');
    assert.deepEqual(links, ['https://ejemplo.com/pagina-valida']);
  });

  test('sin links en el HTML → retorna array vacío', () => {
    assert.deepEqual(extractLinks('<p>Sin enlaces</p>', 'https://ejemplo.com'), []);
  });
});

// ─── fetchSitemapUrls — mock global.fetch, sin red real ──────────────────────

describe('fetchSitemapUrls', () => {
  let originalFetch;

  beforeEach(() => { originalFetch = global.fetch; });
  afterEach(() => { global.fetch = originalFetch; });

  test('parsea las URLs dentro de <loc> de un sitemap.xml válido', async () => {
    const xml = `<?xml version="1.0"?>
      <urlset>
        <url><loc>https://ejemplo.com/pagina-1</loc></url>
        <url><loc>https://ejemplo.com/pagina-2</loc></url>
      </urlset>`;
    global.fetch = async () => ({ ok: true, text: async () => xml });

    const urls = await fetchSitemapUrls('https://ejemplo.com/sitemap.xml');
    assert.deepEqual(urls, ['https://ejemplo.com/pagina-1', 'https://ejemplo.com/pagina-2']);
  });

  test('respuesta no-ok (404/500) → retorna [] sin lanzar error', async () => {
    global.fetch = async () => ({ ok: false, text: async () => '' });
    const urls = await fetchSitemapUrls('https://ejemplo.com/sitemap.xml');
    assert.deepEqual(urls, []);
  });

  test('fetch lanza (timeout/red caída) → retorna [] sin propagar el error', async () => {
    global.fetch = async () => { throw new Error('network unreachable'); };
    const urls = await fetchSitemapUrls('https://ejemplo.com/sitemap.xml');
    assert.deepEqual(urls, []);
  });

  test('trunca a MAX_PAGES_PER_CRAWL aunque el sitemap declare más URLs', async () => {
    const totalDeclared = MAX_PAGES_PER_CRAWL + 5;
    const locEntries = Array.from({ length: totalDeclared }, (_, i) => `<url><loc>https://ejemplo.com/p${i}</loc></url>`).join('');
    global.fetch = async () => ({ ok: true, text: async () => `<urlset>${locEntries}</urlset>` });

    const urls = await fetchSitemapUrls('https://ejemplo.com/sitemap.xml');
    assert.equal(urls.length, MAX_PAGES_PER_CRAWL, 'no debe exceder el máximo de páginas por crawl');
  });
});

// ─── crawlWebsite — delega en fetchSitemapUrls cuando sourceUrl es un sitemap ──

describe('crawlWebsite', () => {
  let originalFetch;

  beforeEach(() => { originalFetch = global.fetch; });
  afterEach(() => { global.fetch = originalFetch; });

  test('sourceUrl que matchea el patrón de sitemap → usa fetchSitemapUrls, no BFS', async () => {
    const xml = '<urlset><url><loc>https://ejemplo.com/desde-sitemap</loc></url></urlset>';
    let fetchCallCount = 0;
    global.fetch = async (url) => {
      fetchCallCount += 1;
      assert.match(url, /sitemap\.xml/, 'debe pedir el sitemap.xml directamente, no la home');
      return { ok: true, text: async () => xml };
    };

    const urls = await crawlWebsite({ sourceUrl: 'https://ejemplo.com/sitemap.xml' });
    assert.deepEqual(urls, ['https://ejemplo.com/desde-sitemap']);
    assert.equal(fetchCallCount, 1, 'un sitemap no debe disparar un crawl BFS adicional');
  });

  test('sourceUrl normal (no sitemap) → hace BFS y respeta maxDepth=0 (solo la página inicial)', async () => {
    global.fetch = async () => ({
      ok: true,
      text: async () => '<a href="/otra-pagina">Otra</a>',
    });

    const urls = await crawlWebsite({ sourceUrl: 'https://ejemplo.com/inicio', maxDepth: 0 });
    assert.deepEqual(urls, ['https://ejemplo.com/inicio'], 'maxDepth=0 no debe descubrir páginas enlazadas');
  });

  test('una página que falla al hacer fetch se salta sin abortar el resto del crawl', async () => {
    global.fetch = async (url) => {
      if (url === 'https://ejemplo.com/rota') throw new Error('fetch failed');
      return { ok: true, text: async () => '' };
    };

    const urls = await crawlWebsite({ sourceUrl: 'https://ejemplo.com/rota', maxDepth: 1 });
    assert.deepEqual(urls, [], 'la página raíz falló, no debe aparecer en el resultado, pero tampoco debe lanzar');
  });
});
