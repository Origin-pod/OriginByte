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
| `/hacks/` | The Lab — own projects from `src/data/lab.json` (`lab: true`). |
| `/links/` | The Links shelf — every public link, with a category filter. |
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

Keyboard: `T` toggles the theme, `/` focuses search. The mockup’s `S` shuffle and `P` placeholder outline are not in production.

## Add a note

Put a Markdown or MDX file under `src/content/docs/notes/<shelf>/`. Starlight picks it up from the sidebar in `astro.config.mjs`. The notes index groups by the directory name and reads titles from `src/data/shelves.ts` (`shelfMeta`). Add a shelf there, and to `shelfOrder`, when you create a new directory.

Private shelves (`theoretical-physics`, `quantum-computing`, `handbooks`) default to private. A production build does not emit their pages, titles, or search entries unless a file sets `private: false` or the folder is switched to public in `src/data/folder-visibility.json`. Other note folders and Writings default to public. A file with `private: true` is always sealed, even in a public folder. A file with `private: false` is always public, even in a private folder. When `private` is omitted, the file inherits its folder. Locally, `npm run dev` still serves drafts at their usual URLs. On Netlify, sealed pages are served only by the `void` edge function after a password check. Set `VOID_PASSWORD` in the Netlify environment (it is not in the repo). The form at `/enter-the-void/` posts to `/api/void`, which sets an httpOnly cookie for 60 minutes (`Path=/`, `SameSite=Lax`, `Secure` on HTTPS). Without that variable the sealed routes answer 404.

The sample note `/notes/databases/b-trees-vs-lsm/` includes the write-ratio slider. The B-tree key-drop animation lives on the Lab feature, which is the figure the mockup animates.

## Add a link or app

Edit `src/data/lab.json`, or add the link from the sealed shelves. One file feeds both the Links shelf (`/links/`) and the Lab (`/hacks/`).

- `category` is a freeform label (pick an existing one or type a new one). Own builds use **Projects**; bookmarks and similar use **Resources**. The Links page filters by the categories in use.
- `visibility` is `public` or `private`. Private links never appear in the public build — not in page HTML, search, sitemap, or client data. They stay inside Sealed Shelves. Existing links default to public.
- `lab: true` also lists the link on the Lab page of own projects. New resource links default to category **Resources**, Lab off (`lab: false`).
- Site paths (like `/dbsim/`) are on-site; `https://` URLs open externally. `src/data/apps.ts` maps icons and strips private entries before any public page reads them. Blurbs copied from the mockup are marked `blurbPlaceholder: true`.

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

A private writing or note, opened while the cookie is valid, shows the calm read view with Edit in the top bar. Edit switches that same page into a single writing column. Public notes and writings stay on the static page, so the CDN cache does not vary by visitor. On those pages a quiet Edit control appears only after `/api/void?check=1` confirms the cookie (`credentials: 'same-origin'`). It opens the same column at `/api/void/edit?path=<file>`. Save commits straight to `master` on `Origin-pod/OriginByte` through `PUT /api/void-admin/file`. That route reads `GITHUB_TOKEN` on the server (Contents: Read and write) and answers 404 until the cookie checks out. Edit never sends you to GitHub. Set `GITHUB_TOKEN` in the Netlify environment. `GITHUB_BRANCH` defaults to `master`. After unlocking, `GET /api/void-admin/health` checks that the token can read `Origin-pod/OriginByte`. If Save fails, the editor shows GitHub's sanitized status and message. **+ Add** still chooses a resource link (`src/data/lab.json`) or a new Markdown page. Each folder on the shelves has a Public / Private control, stored in `src/data/folder-visibility.json`. Each file has the same control in its editor, stored as `private` in frontmatter. Back returns to `/api/void` when the editor was opened from the sealed shelves, and returns to the note or writing when it was opened from that page. On a private page, the browser Back button steps through Edit, Read, and the shelves. The editor script is not part of the public site. The admin API only writes allowlisted blog and note paths, `src/data/lab.json`, and `src/data/folder-visibility.json`.
