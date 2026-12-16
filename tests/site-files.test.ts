import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';

const SITE = 'https://agentic.stable.xyz/';
const read = (path: string) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

it('robots.txt allows crawlers and names the sitemap', async () => {
  const robots = await read('web/public/robots.txt');
  expect(robots).toMatch(/^User-agent: \*$/m);
  expect(robots).toMatch(/^Allow: \/$/m);
  expect(robots).toMatch(new RegExp(`^Sitemap: ${SITE}sitemap\\.xml$`, 'm'));
});

// The app's own copy, as written in App.tsx. index.html repeats it for readers
// without JavaScript, so a wording change in one place must reach the other.
const APP_TEXT = [
  'Agent payments',
  'Connect MetaMask, give an AI agent a USDT0 allowance, fund its gas, and let it send a test payment.',
  'Your USDT0 stays in your wallet until the agent pays, and it can spend only up to the allowance.',
  'You need MetaMask, test USDT0 and an agent with Node.js 22+.',
  'Connect wallet',
  'Configure signer',
  'Approve allowance',
  'Fund gas',
  'Send payment',
  'Test USDT0 only. Testnet demo.',
];

it('index.html carries the app text for readers without JavaScript', async () => {
  const collapse = (text: string) => text.replace(/\s+/g, ' ');
  const app = collapse(await read('web/src/App.tsx'));
  const html = collapse(await read('web/index.html'));
  for (const text of APP_TEXT) {
    expect(app, 'App.tsx no longer says this; update index.html and this list').toContain(text);
    expect(html).toContain(text);
  }
  expect(html).toContain('<a href="/llms.txt">');
  // The app hides the text once JavaScript runs, without waiting for its CSS bundle.
  expect(html).toContain('document.documentElement.classList.add("js")');
  expect(html).toContain('<style>.js .prerendered{display:none}</style>');
});

it('index.html links the skill and docs at the current release tag', async () => {
  const revision = (await read('web/src/release.ts')).match(/SKILL_REVISION = '([^']+)'/)?.[1];
  const tags = [...(await read('web/index.html')).matchAll(/\/(cli-v[\d.]+)\//g)].map((match) => match[1]);
  expect(tags.length).toBeGreaterThan(0);
  for (const tag of tags) expect(tag).toBe(revision);
});

it('sitemap.xml lists only the demo page', async () => {
  const sitemap = await read('web/public/sitemap.xml');
  const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  expect(locations).toEqual([SITE]);
});

// Headers of the `/*` rule in _headers, which Cloudflare adds to every static
// file: the page, llms.txt and the rest. Comment lines are skipped.
async function siteHeaders() {
  const rules = (await read('web/public/_headers')).replace(/\r/g, '').split(/\n(?=\S)/);
  const rule = rules.find((block) => block.split('\n')[0] === '/*');
  expect(rule, '_headers has no /* rule').toBeDefined();
  const headers = new Map<string, string>();
  for (const line of rule!.split('\n').slice(1)) {
    const match = line.match(/^\s+([^:]+):\s*(.+)$/);
    if (match) headers.set(match[1].toLowerCase(), match[2]);
  }
  return headers;
}

const REPORT_URL = 'https://us.i.posthog.com/report/?token=phc_NpoXZtEp7eBCCrKYFxcrfyYqEad6g6x9U3fw87YNPx8&sample_rate=1';

it('_headers forbids framing the site', async () => {
  const headers = await siteHeaders();
  expect(headers.get('x-frame-options')).toBe('DENY');
  expect(headers.get('content-security-policy')).toBe("frame-ancestors 'none'");
});

it('_headers reports the full policy to PostHog without enforcing it', async () => {
  const headers = await siteHeaders();
  const policy = headers.get('content-security-policy-report-only') ?? '';
  const directives = new Map(policy.split(';').map((part) => {
    const [name, ...values] = part.trim().split(/\s+/);
    return [name, values] as const;
  }));
  expect(directives.get('frame-ancestors')).toEqual(["'none'"]);
  expect(directives.get('object-src')).toEqual(["'none'"]);
  expect(directives.get('report-uri')).toEqual([REPORT_URL]);
  expect(directives.get('report-to')).toEqual(['posthog']);
  expect(headers.get('reporting-endpoints')).toBe(`posthog="${REPORT_URL}"`);
  expect(directives.get('script-src')).not.toContain("'unsafe-inline'");
  expect(directives.get('script-src')).not.toContain("'unsafe-eval'");

  // Every inline <script> and <style> in index.html is allowed by its hash.
  const html = await read('web/index.html');
  for (const [, tag, body] of html.matchAll(/<(script|style)>([\s\S]*?)<\/\1>/g)) {
    const hash = `'sha256-${createHash('sha256').update(body).digest('base64')}'`;
    expect(directives.get(`${tag}-src`), `${tag} hash in _headers is stale`).toContain(hash);
  }
});

it('_headers keeps every line within the 2,000 characters Cloudflare reads', async () => {
  for (const line of (await read('web/public/_headers')).split(/\r?\n/)) expect(line.length).toBeLessThanOrEqual(2000);
});
