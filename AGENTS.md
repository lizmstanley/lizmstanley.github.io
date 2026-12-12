# lizmstanley.github.io

Personal site and blog at `https://lizstanley.com`, built with Astro and deployed to GitHub Pages. See `README.md` for post authoring, analytics, and custom-domain DNS notes.

## Commands

| Command | Purpose / notes |
| --- | --- |
| `npm ci` | Install pinned dependencies (Node `>=22.23.4`) |
| `npm run dev` | Start local dev server at `http://localhost:4321` (shows `draft: true` posts; loads no GA tag) |
| `npx astro dev --background` | Start dev server in background; manage with `astro dev stop`, `status`, and `logs` |
| `npm run build` | Build static site into `dist/` |
| `npm run preview` | Preview built site locally |

## Layout

- `src/content/blog/`: Markdown and MDX posts; filename becomes URL (`/blog/<slug>/`).
- `src/pages/`: Astro routes (`index.astro`, `about.astro`, `resume.astro`, `blog/`, `rss.xml.ts`).
- `src/components/`, `src/layouts/`, `src/styles/`: Shared Astro components, `BlogPost.astro`, and `global.css`.
- `src/consts.ts`, `src/content.config.ts`, `src/posts.ts`: Site constants (including `GA_MEASUREMENT_ID`), content collection schema, and post helpers.
- `public/`: Static files served verbatim (favicon, `robots.txt`, blog images under `public/blog/`).
- Gitignored build and local state: `dist/`, `.astro/`, `.factory/`.

## Rules and invariants

- Do not add a page at a path served by another project repo's GitHub Pages site (for example `/cbc-circle-manager/`, `/birdspotter/`, or `/loon-graphrag/`).
- Do not add a `public/CNAME` file; the custom domain is set in repo Settings > Pages for Actions deploys, and `site` in `astro.config.mjs` must stay `https://lizstanley.com`.
- A post with `draft: true` in frontmatter appears only under `npm run dev`; remove the line or set `draft: false` to publish.
- Keep Google Analytics (`GA_MEASUREMENT_ID` in `src/consts.ts`) disabled under `npm run dev`.

## CI and deploy

`.github/workflows/deploy.yml` builds with `withastro/action` and deploys to GitHub Pages on every push to `main` and on `workflow_dispatch`.
