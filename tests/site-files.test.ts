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
