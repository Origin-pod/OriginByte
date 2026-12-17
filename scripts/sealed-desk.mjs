import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { WRITINGS_FOLDER } from '../netlify/edge-shared/admin-files.js';

const CLIENT = fileURLToPath(new URL('./sealed-desk-client.js', import.meta.url));

function escape(value) {
  return String(value ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
}

function safeJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

const CSS = `
  :root { color-scheme: light dark; }
  body { margin: 0; font: 15px/1.55 ui-sans-serif, system-ui, sans-serif; background: #fbfbfa; color: #5f5e5a; }
  main { max-width: 720px; margin: 0 auto; padding: 64px 24px 96px; }
  a { color: #0d0d0d; text-decoration: none; }
  a:hover { color: #d63c00; }
  h1 { margin: 0; font: 400 44px/1.05 Georgia, "Iowan Old Style", serif; letter-spacing: -0.025em; color: #0d0d0d; }
  h2 { margin: 0; font: 500 14px/1.4 ui-sans-serif, system-ui, sans-serif; color: #0d0d0d; }
  button, select { font: inherit; color: inherit; }
  button { background: none; border: 0; padding: 0; cursor: pointer; }
  [hidden] { display: none !important; }
  .nav { margin: 0 0 28px; font-size: 13px; }
  .nav a { color: #6b6b69; }
  .kicker { margin: 0 0 10px; font: 11px/1 ui-monospace, monospace; letter-spacing: .08em; text-transform: uppercase; color: #8a8a86; }
  .lede { margin: 14px 0 0; max-width: 46ch; font-size: 15.5px; color: #6b6b69; }
  .topbar { display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; }
  .add { flex: none; height: 36px; padding: 0 16px; border-radius: 99px; background: #0d0d0d; color: #f7f6f3; font-size: 14px; }
  .add:hover { background: #d63c00; }
  .sh { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; margin: 40px 0 0; }
  .sh .count, .meta, .hint, .when { color: #8a8a86; }
  .sh .count, .meta, .when { font: 12px/1.4 ui-monospace, monospace; }
  .hint { margin: 8px 0 0; font-size: 13px; }
  .textbtn { font-size: 13px; color: #6b6b69; }
  .textbtn:hover { color: #d63c00; }
  ul.entries { list-style: none; margin: 8px 0 0; padding: 0; }
  ul.entries > li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto auto; gap: 8px 16px; align-items: baseline; border-top: 1px solid rgba(0,0,0,.075); padding: 11px 0; }
  ul.entries > li:last-child { border-bottom: 1px solid rgba(0,0,0,.075); }
  ul.entries.notes > li { grid-template-columns: minmax(0, 1fr) auto; }
  ul.entries.lab > li { grid-template-columns: minmax(0, 1fr) auto auto auto; }
  ul.entries a { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lab-main { display: grid; gap: 2px; min-width: 0; }
  .lab-main a { white-space: normal; }
  .lab-main .d { color: #8a8a86; font-size: 13px; }
  .badge { font: 11px/1 ui-monospace, monospace; letter-spacing: .04em; color: #8a8a86; }
  .badge.private { color: #3f3f3c; border: 1px solid rgba(0,0,0,.18); border-radius: 99px; padding: 3px 7px; }
  h2 .badge { margin-left: 8px; font-weight: 400; vertical-align: 1px; }
  .choices { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 22px; }
  .choices button { text-align: left; border: 1px solid rgba(0,0,0,.12); padding: 16px; }
  .choices button b { display: block; color: #0d0d0d; font-weight: 500; font-size: 15px; }
  .choices button span { display: block; margin-top: 6px; color: #8a8a86; font-size: 13px; font-weight: 400; line-height: 1.45; }
  .choices button[aria-pressed="true"] { border-color: #0d0d0d; background: rgba(0,0,0,.025); }
  label, .label { display: block; margin: 16px 0 4px; font-size: 12px; color: #8a8a86; }
  input[type="text"], input[type="url"], select { width: 100%; box-sizing: border-box; border: 0; border-bottom: 1px solid rgba(0,0,0,.16); background: transparent; color: #0d0d0d; font: inherit; padding: 8px 0; border-radius: 0; outline: none; }
  select { cursor: pointer; }
  input::placeholder { color: #b0afa9; }
  input:focus, textarea:focus, select:focus { border-color: #0d0d0d; }
  input[readonly], select:disabled { color: #8a8a86; }
  .fields { max-width: 520px; }
  .compose { margin-top: 28px; }
  .rowline { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; }
  .vis, .toolbar, .pane-toggle { display: flex; flex-wrap: wrap; gap: 6px; }
  .vis { margin-top: 8px; }
  .toolbar { margin-top: 16px; }
  .pane-toggle { display: none; margin: 12px 0; }
  .vis button, .toolbar button, .pane-toggle button { border: 1px solid rgba(0,0,0,.14); border-radius: 99px; padding: 4px 10px; font-size: 12px; color: #3c3c3a; }
  .vis button[aria-pressed="true"], .pane-toggle button[aria-pressed="true"] { border-color: #0d0d0d; color: #0d0d0d; }
  .panes { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; align-items: start; margin-top: 8px; }
  textarea { width: 100%; box-sizing: border-box; min-height: 340px; resize: vertical; border: 1px solid rgba(0,0,0,.12); background: transparent; color: #1c1c1a; font: 13.5px/1.55 ui-monospace, monospace; padding: 12px 14px; border-radius: 0; outline: none; }
  .preview-wrap { min-height: 340px; border-left: 1px solid rgba(0,0,0,.08); padding-left: 18px; }
  .preview { min-height: 280px; }
  .preview h1, .preview h2, .preview h3, .prose h1 { font-family: Georgia, "Iowan Old Style", serif; font-weight: 400; color: #0d0d0d; letter-spacing: -0.02em; }
  .preview h1, .prose h1 { font-size: 32px; line-height: 1.1; margin: 0 0 12px; }
  .preview h2, .prose h2 { font-size: 26px; margin: 1.2em 0 .4em; }
  .preview h3, .prose h3 { font-size: 18px; margin: 1.1em 0 .35em; }
  .preview p, .prose p { margin: 0 0 1em; }
  .preview ul, .prose ul { margin: 0 0 1em; padding-left: 1.2em; }
  .preview blockquote, .prose blockquote { margin: 0 0 1em; padding-left: 14px; border-left: 2px solid rgba(0,0,0,.16); }
  pre { overflow: auto; padding: 12px 14px; background: #151515; color: #eee; }
  code { font-family: ui-monospace, monospace; font-size: 0.9em; }
  .save { margin-top: 16px; background: #0d0d0d; color: #f7f6f3; border-radius: 99px; padding: 8px 16px; font-size: 14px; }
  .save:disabled { opacity: .45; cursor: default; }
  .form-actions { display: flex; align-items: center; gap: 14px; margin-top: 16px; }
  .form-actions .save { margin-top: 0; }
  .status { min-height: 1.4em; margin: 12px 0 0; font-size: 14px; }
  .status.err { color: #9a3412; }
  .status.ok { color: #3f4a38; }
  .status a { text-decoration: underline; text-underline-offset: 2px; }
  @media (max-width: 800px) {
    main { padding: 40px 20px 72px; }
    h1 { font-size: 36px; }
    .topbar { align-items: flex-start; }
    .choices { grid-template-columns: 1fr; }
    .pane-toggle { display: flex; }
    .panes { grid-template-columns: 1fr; }
    .preview-wrap { border-left: 0; padding-left: 0; border-top: 1px solid rgba(0,0,0,.08); padding-top: 12px; }
    .panes[data-show="write"] .preview-wrap { display: none; }
    .panes[data-show="preview"] .write { display: none; }
    ul.entries > li, ul.entries.lab > li { grid-template-columns: minmax(0, 1fr) auto; }
    .when, .meta, .badge:not(.private) { display: none; }
    h2 .badge.private { display: inline; }
  }
  @media (prefers-color-scheme: dark) {
    body { background: #0f0f0e; color: #9b9a95; }
    h1, h2, a, input[type="text"], input[type="url"], select, textarea, .preview h1, .preview h2, .preview h3, .prose h1, .choices button b { color: #f3f2ee; }
    input::placeholder { color: #6f6e69; }
    .nav a, .textbtn, .hint, .lede, .when, .lab-main .d, .badge, .sh .count, .meta, label, .label, .choices button span { color: #8d8c86; }
    .badge.private { color: #f3f2ee; border-color: rgba(255,255,255,.22); }
    ul.entries > li, .choices button, input[type="text"], input[type="url"], select, textarea, .vis button, .toolbar button, .pane-toggle button { border-color: rgba(255,255,255,.14); }
    .preview-wrap { border-color: rgba(255,255,255,.08); }
    .choices button[aria-pressed="true"] { border-color: #f3f2ee; background: rgba(255,255,255,.04); }
    .vis button, .toolbar button, .pane-toggle button { color: #d9d8d2; }
    .vis button[aria-pressed="true"], .pane-toggle button[aria-pressed="true"] { color: #f3f2ee; border-color: #f3f2ee; }
    .add, .save { background: #f3f2ee; color: #141413; }
    .add:hover { background: #ff6b3d; color: #140803; }
    .status.err { color: #e7a394; }
    .status.ok { color: #c5cbb8; }
  }
`;

function shell(title, inner) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${escape(title)}</title>
<style>${CSS}</style>
</head>
<body>
<main>
${inner}
</main>
</body>
</html>`;
}

export function renderArticle(title, inner) {
  return shell(title, `<div class="prose">${inner}</div>`);
}

export function headingTexts(html) {
  return [...String(html).matchAll(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map((match) =>
    match[2]
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

const GROUP_LABEL = { here: 'here', ou: 'origin', sq: 'elsewhere' };

function writingRows(pages) {
  return pages
    .map((post) => {
      const badge = post.private ? '<span class="badge private">Private</span>' : '<span class="badge">Public</span>';
      const when = post.date ? `<span class="when">${escape(post.date)}</span>` : '<span class="when"></span>';
      return `<li><a href="${escape(post.href)}">${escape(post.title)}</a>${when}${badge}<button type="button" class="textbtn" data-edit-page="${escape(WRITINGS_FOLDER)}" data-slug="${escape(post.slug)}" data-ext="md">Edit</button></li>`;
    })
    .join('');
}

function noteRows(folder) {
  return folder.pages
    .map(
      (page) =>
        `<li><a href="${escape(page.href)}">${escape(page.title)}</a><button type="button" class="textbtn" data-edit-page="${escape(folder.id)}" data-slug="${escape(page.slug)}" data-ext="${escape(page.ext || 'md')}">Edit</button></li>`,
    )
    .join('');
}

function labRows(lab) {
  return lab
    .map((entry, index) => {
      const external = /^https?:\/\//i.test(entry.href);
      const attrs = external ? ' target="_blank" rel="noreferrer"' : '';
      const group = GROUP_LABEL[entry.group] ? `<span class="meta">${escape(GROUP_LABEL[entry.group])}</span>` : '<span class="meta"></span>';
      return `<li><div class="lab-main"><a href="${escape(entry.href)}"${attrs}>${escape(entry.title)}</a><span class="d">${escape(entry.blurb || entry.href)}</span></div>${group}<button type="button" class="textbtn" data-lab-edit="${index}">Edit</button><button type="button" class="textbtn" data-lab-del="${index}">Delete</button></li>`;
    })
    .join('');
}

function folderOptions(folders) {
  const notes = folders.filter((folder) => folder.id !== WRITINGS_FOLDER);
  const option = (folder) => `<option value="${escape(folder.id)}">${escape(folder.label)}</option>`;
  const privateFolders = notes.filter((folder) => folder.private);
  const publicFolders = notes.filter((folder) => !folder.private);
  return [
    `<option value="${WRITINGS_FOLDER}">Writings</option>`,
    `<optgroup label="Private shelves">${privateFolders.map(option).join('')}</optgroup>`,
    `<optgroup label="Note folders">${publicFolders.map(option).join('')}</optgroup>`,
  ].join('');
}

function section(folder) {
  if (folder.id === WRITINGS_FOLDER) {
    return `<section>
  <div class="sh"><h2>Writings</h2><span class="count">${folder.pages.length}</span></div>
  <ul class="entries" data-folder-list="${escape(folder.id)}">${writingRows(folder.pages)}</ul>
</section>`;
  }
  if (!folder.pages.length) return '';
  const mark = folder.private ? ' <span class="badge private">Private</span>' : '';
  return `<section>
  <div class="sh"><h2>${escape(folder.label)}${mark}</h2><span class="count">${folder.pages.length}</span></div>
  <ul class="entries notes" data-folder-list="${escape(folder.id)}">${noteRows(folder)}</ul>
</section>`;
}

export async function renderSealedIndex({ folders, lab }) {
  const client = await readFile(CLIENT, 'utf8');
  if (client.includes('</script>')) throw new Error('sealed desk client cannot contain a closing script tag');
  const desk = {
    folders: folders.map((folder) => ({
      id: folder.id,
      label: folder.label,
      private: folder.private === true,
    })),
    pages: folders.flatMap((folder) =>
      folder.pages.map((page) => ({
        folder: folder.id,
        slug: page.slug,
        ext: page.ext || 'md',
        title: page.title,
        href: page.href,
        date: page.date || '',
        description: page.description || '',
        private: page.private === true,
        body: page.body || '',
        extra: Array.isArray(page.extra) ? page.extra : [],
      })),
    ),
    lab,
  };
  const writings = folders.find((folder) => folder.id === WRITINGS_FOLDER);
  const shelves = folders.filter((folder) => folder.id !== WRITINGS_FOLDER);
  const inner = `<p class="nav"><a href="/">← index</a></p>
<header class="topbar">
  <div>
    <p class="kicker">Private index</p>
    <h1>Sealed shelves</h1>
  </div>
  <button type="button" class="add" id="add-open">+ Add</button>
</header>
<p class="lede">Writings, note shelves, and lab links.</p>
<div id="view-index">
${writings ? section(writings) : ''}
${shelves.map(section).join('\n')}
<section>
  <div class="sh"><h2>Resource links</h2><span class="count">${lab.length}</span></div>
  <p class="hint">Projects and links on the Lab.</p>
  <ul class="entries lab" id="lab-list">${labRows(lab)}</ul>
  <p class="status" id="lab-index-status" role="status"></p>
</section>
</div>
<div id="view-compose" class="compose" hidden>
  <div class="rowline"><h2 id="compose-heading">Add</h2><button type="button" class="textbtn" id="compose-close">Close</button></div>
  <div class="choices" id="mode-choice" role="group" aria-label="What to add">
    <button type="button" id="mode-link" aria-pressed="false"><b>Add a resource link</b><span>Title, URL, and description, committed to the Lab list.</span></button>
    <button type="button" id="mode-page" aria-pressed="false"><b>Add a page in a folder</b><span>A Markdown page in Writings, or in a note shelf you pick.</span></button>
  </div>
  <p class="hint" id="mode-hint">Choose a resource link, or a page in a folder. The shelves stay as they are until you do.</p>
  <form id="link-form" class="fields" autocomplete="off" hidden>
    <label for="lab-title">Title</label>
    <input id="lab-title" name="title" type="text" maxlength="120">
    <label for="lab-href">URL</label>
    <input id="lab-href" name="href" type="text" maxlength="400" spellcheck="false" placeholder="https://">
    <label for="lab-blurb">Description</label>
    <input id="lab-blurb" name="blurb" type="text" maxlength="400">
    <label for="lab-group">Category</label>
    <select id="lab-group" name="group">
      <option value="">No category</option>
      <option value="here">On this site</option>
      <option value="ou">Origin</option>
      <option value="sq">Elsewhere</option>
    </select>
    <div class="form-actions"><button class="save" id="lab-submit" type="submit">Save link</button></div>
    <p class="status" id="lab-status" role="status"></p>
  </form>
  <form id="page-form" autocomplete="off" hidden>
    <div class="fields">
      <label for="folder">Folder</label>
      <select id="folder" name="folder">${folderOptions(folders)}</select>
      <p class="hint" id="folder-hint">Writings can be public or private. A note page stays in the shelf you choose.</p>
      <label for="title">Title</label>
      <input id="title" name="title" type="text" maxlength="180">
      <label for="slug">Slug</label>
      <input id="slug" name="slug" type="text" maxlength="80" spellcheck="false">
      <p class="hint" id="slug-file"></p>
      <div id="date-wrap">
        <label for="date">Date</label>
        <input id="date" name="date" type="text" inputmode="numeric" spellcheck="false" maxlength="10" placeholder="YYYY-MM-DD">
      </div>
      <label for="description">Description</label>
      <input id="description" name="description" type="text" maxlength="400">
      <div id="vis-wrap">
        <span class="label">Visibility</span>
        <div class="vis" role="group" aria-label="Visibility">
          <button type="button" id="vis-public" aria-pressed="true">Public</button>
          <button type="button" id="vis-private" aria-pressed="false">Private</button>
        </div>
        <p class="hint">Public writings stay on /blog/. Private writings are served only from these shelves.</p>
      </div>
    </div>
    <div class="toolbar" id="toolbar" role="toolbar" aria-label="Formatting">
      <button type="button" data-fmt="bold">Bold</button>
      <button type="button" data-fmt="italic">Italic</button>
      <button type="button" data-fmt="h2">H2</button>
      <button type="button" data-fmt="h3">H3</button>
      <button type="button" data-fmt="link">Link</button>
      <button type="button" data-fmt="code">Inline code</button>
      <button type="button" data-fmt="fence">Code block</button>
      <button type="button" data-fmt="quote">Quote</button>
      <button type="button" data-fmt="list">List</button>
    </div>
    <div class="pane-toggle" role="group" aria-label="Editor pane">
      <button type="button" id="show-write" aria-pressed="true">Write</button>
      <button type="button" id="show-preview" aria-pressed="false">Preview</button>
    </div>
    <div class="panes" id="panes" data-show="write">
      <div class="write">
        <label for="body">Markdown</label>
        <textarea id="body" name="body" spellcheck="true"></textarea>
      </div>
      <div class="preview-wrap">
        <span class="label">Preview</span>
        <div class="preview" id="preview"></div>
      </div>
    </div>
    <div class="form-actions"><button class="save" id="save" type="submit">Save</button></div>
    <p class="status" id="save-status" role="status"></p>
  </form>
</div>
<script type="application/json" id="desk-data">${safeJson(desk)}</script>
<script>${client}</script>`;
  return shell('Sealed shelves', inner);
}
