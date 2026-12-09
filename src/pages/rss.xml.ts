import type { APIRoute } from 'astro';
import { SITE_DESCRIPTION, SITE_TITLE } from '../consts';
import { getPosts } from '../posts';

function escapeXml(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&apos;');
}

export const GET: APIRoute = async ({ site }) => {
	const origin = site ?? new URL('https://lizstanley.com');
	const feedUrl = new URL('/rss.xml', origin).toString();
	const posts = await getPosts();

	const items = posts
		.map((post) => {
			const link = new URL(`/blog/${post.id}/`, origin).toString();
			return [
				'\t\t<item>',
				`\t\t\t<title>${escapeXml(post.data.title)}</title>`,
				`\t\t\t<link>${escapeXml(link)}</link>`,
				`\t\t\t<guid isPermaLink="true">${escapeXml(link)}</guid>`,
				`\t\t\t<description>${escapeXml(post.data.description)}</description>`,
				`\t\t\t<pubDate>${post.data.pubDate.toUTCString()}</pubDate>`,
				'\t\t</item>',
			].join('\n');
		})
		.join('\n');

	const xml = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
		'\t<channel>',
		`\t\t<title>${escapeXml(SITE_TITLE)}</title>`,
		`\t\t<description>${escapeXml(SITE_DESCRIPTION)}</description>`,
		`\t\t<link>${escapeXml(origin.toString())}</link>`,
		`\t\t<atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />`,
		items,
		'\t</channel>',
		'</rss>',
		'',
	].join('\n');

	return new Response(xml, {
		headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
	});
};
