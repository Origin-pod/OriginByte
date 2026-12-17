# Origin Byte

A hand-kept index of the things Sheetal Singh builds, notes, and reads. Astro 5, Starlight 0.34, and React 19 islands, deployed on Netlify. The visual system is the approved Index mockup: off-white directory, hairline borders, vermilion `#ff4f12`, Public Sans, Geist Mono, and Newsreader (self-hosted, with the optical-size axis).

## Develop

```bash
npm install
npm run dev
npm run build
```

`netlify.toml` installs Playwright Chromium (without `--with-deps`; that flag needs `su`, which the Netlify image rejects) before the build so `rehype-mermaid` can render diagrams, then publishes `dist`. Node 22.

## Layout

| Path | What it is |
| --- | --- |
| `/` | Home. Card fan, letter, search. |
| `/work/` | Résumé, from `src/data/resume.ts`. |
| `/hacks/` | The Lab, from `src/data/apps.ts`. |
| `/notes/` | Notes index. Individual notes stay on Starlight at `/notes/...`. |
| `/blog/` | The eight essays. URLs are unchanged. |
| `/library/` | Reading list. Title, optional author, and a status. |
| `/enter-the-void/` | Server-side gate for the sealed notes. |
| `src/styles/site.css` | Design tokens and shared chrome. |
| `src/styles/pages.css` | Page-specific layout. |
| `src/styles/fonts.css` | Self-hosted `@font-face` rules. No Google Fonts. |
| `src/scripts/site.js` | Theme, fan, rune, lists, reader, void, keyboard. |
| `src/components/chrome/` | The one nav and footer. |

Light and dark follow the system, and a manual choice is saved as `ob-theme`. An inline script in the document head applies it before paint. Switching uses a circular View Transitions reveal, with a fade when that API is missing. `prefers-reduced-motion` turns the motion off.

Keyboard: `S` shuffles the home fan, `T` toggles the theme, `R` is surprise, `/` focuses search. The mockup’s `P` placeholder outline is not in production.

## Add a note

Put a Markdown or MDX file under `src/content/docs/notes/<shelf>/`. Starlight picks it up from the sidebar in `astro.config.mjs`. The notes index groups by the directory name and reads titles from `src/data/shelves.ts` (`shelfMeta`). Add a shelf there, and to `shelfOrder`, when you create a new directory.

Private shelves (`theoretical-physics`, `quantum-computing`, `handbooks`) are drafts. A production build does not emit their pages, titles, or search entries. Locally, `npm run dev` still serves those drafts at their usual URLs. On Netlify they are served only by the `void` edge function after a password check. Set `VOID_PASSWORD` in the Netlify environment (it is not in the repo). The form at `/enter-the-void/` posts to `/api/void`, which sets an httpOnly cookie. Without that variable the sealed routes answer 404.

The sample note `/notes/databases/b-trees-vs-lsm/` includes the write-ratio slider. The B-tree key-drop animation lives on the Lab feature, which is the figure the mockup animates.

## Add an app

Edit `src/data/lab.json`, or add the link from the sealed shelves. `group: 'here'` is the app served by this site. Other apps are external: link a live site when the project has one, otherwise its repository. `src/data/apps.ts` maps each entry's icon. The Lab is one list, without category filters. Blurbs copied from the mockup are marked `blurbPlaceholder: true`.

The DB Simulator has one canonical URL: `/dbsim/`. `public/_redirects` proxies that path to `https://origin-pod.github.io/Origin-DB-Simulator/`. The source repository stays `https://github.com/Origin-pod/Origin-DB-Simulator`.

## Add a book

The library is built from Goodreads user `166403141`. `scripts/sync-goodreads.mjs` runs before `astro build`. It tries `https://www.goodreads.com/review/list_rss/166403141?shelf=currently-reading|read` and, if that feed is empty, the public shelf widget. The to-read shelf is not synced or shown. Currently reading is pinned to one title, The Cold Start Problem; any other book on that shelf is dropped. If both fail, `src/data/goodreads.json` is left as it is, so the build still succeeds. A Netlify rebuild refreshes the list: in the Netlify UI, open Deploys and choose Trigger deploy, or call a build hook if one is configured for the site.

Optional PDFs are `fileUrl`s in `src/data/library-files.ts`, keyed by the exact Goodreads title. The page groups by status only. There is no progress and no per-book page.

### PDFs live in Cloudflare R2, not in git

Book files are not committed. `fileUrl` should be an object URL (or a signed URL minted by a Worker) on a private R2 bucket. The planned shape:

1. Create an R2 bucket, for example `originbyte-library`, with public access off.
2. Upload one PDF per book. Keep the object key stable, such as `books/database-internals.pdf`.
3. Put a Worker or Netlify function in front of the bucket if the objects must stay private, and point `fileUrl` at that URL.

The PDF that used to live at `docs/Random Explorations/UBI/Tell me with web research what.pdf` was removed with the unused Docusaurus `docs/` tree. It was not referenced by the Astro build. It remains recoverable from git history and was not uploaded anywhere.

## Résumé PDF

`PUBLIC_RESUME_PDF_URL` (a public env var, read in `src/data/site.ts`) is the download target of the PDF button on `/work/`. It is empty until set. Do not commit the résumé PDF, and do not add the phone number from it.

## The Void

`/enter-the-void/` posts the word to `/api/void`. The edge function compares it with `VOID_PASSWORD` and sets an httpOnly cookie. The private HTML is not in `dist/`. The plaintext passphrase is not in the repo.

A writing with `private: true` in its frontmatter is sealed the same way: it is left out of `/blog/`, `dist/`, and Pagefind, and it is served at `/blog/<slug>/` only when that cookie checks out. The sealed shelves list writings, each note folder, and the Lab links. **+ Add** opens a separate view with two choices: a resource link (`src/data/lab.json`) or a Markdown page in a folder you pick (Writings, with Public or Private, or one of the note shelves). Edit opens that same view. Those controls are part of the authenticated page, not a public script. Saving commits to `Origin-pod/OriginByte` through `/api/void-admin`, which reads `GITHUB_TOKEN` on the server (Contents: Read and write). Set that variable in the Netlify environment. `GITHUB_BRANCH` defaults to `master`. The editor only writes `src/content/blog/<slug>.md`, `src/data/lab.json`, and `.md` / `.mdx` files inside the allowlisted note folders.
