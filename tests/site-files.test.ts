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

it('sitemap.xml lists only the demo page', async () => {
  const sitemap = await read('web/public/sitemap.xml');
  const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  expect(locations).toEqual([SITE]);
});
