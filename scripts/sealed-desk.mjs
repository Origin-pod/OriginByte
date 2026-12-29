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
  :root { color-scheme: light dark; --bg: #fbfbfa; --ink: #141413; --txt: #5c5b57; --faint: #8a8680; --hair: rgba(0,0,0,.08); --line: rgba(0,0,0,.14); --sans: "Public Sans", ui-sans-serif, system-ui, sans-serif; --serif: "Newsreader", "Iowan Old Style", Georgia, serif; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--txt); font: 15px/1.55 var(--sans); }
  main { max-width: 720px; margin: 0 auto; padding: 72px 28px 120px; }
  main.doc { max-width: 680px; }
  a { color: var(--ink); text-decoration: none; }
  a:hover { color: #d63c00; }
  button, select, input, textarea { font: inherit; color: inherit; }
  button { background: none; border: 0; padding: 0; cursor: pointer; }
  [hidden] { display: none !important; }
  h1, .title { margin: 0; width: 100%; border: 0; outline: none; background: transparent; padding: 0; font: 400 46px/1.08 var(--serif); letter-spacing: -0.03em; color: var(--ink); }
  h2 { margin: 0; font: 500 14px/1.3 var(--sans); color: var(--ink); }
  .kicker { margin: 0 0 10px; font: 11px/1 ui-monospace, monospace; letter-spacing: .08em; text-transform: uppercase; color: var(--faint); }
  .lede { margin: 18px 0 0; max-width: 42em; color: var(--faint); }
  .top { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; }
  .add { flex: none; font-size: 14px; color: var(--ink); border-bottom: 1px solid var(--ink); padding-bottom: 2px; background: none; }
  .add:hover { color: #d63c00; border-color: #d63c00; }
  .sh { display: flex; align-items: center; gap: 18px; margin: 48px 0 0; }
  .sh h2 { margin-right: auto; }
  .count, .when, .path { color: var(--faint); font: 12px/1.4 ui-monospace, monospace; }
  .path { margin: 10px 0 0; }
  ul.entries { list-style: none; margin: 10px 0 0; padding: 0; }
  ul.entries > li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto auto auto; gap: 8px 14px; align-items: baseline; border-top: 1px solid var(--hair); padding: 12px 0; }
  ul.entries > li:last-child { border-bottom: 1px solid var(--hair); }
  ul.entries.notes > li { grid-template-columns: minmax(0, 1fr) auto auto; }
  ul.entries a.title-link { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  ul.entries > li[hidden] { display: none !important; }
  .textbtn { font-size: 13px; color: var(--faint); }
  .textbtn:hover { color: #d63c00; }
  .badge, .pill { font: 11px/1 var(--sans); letter-spacing: .03em; color: var(--faint); border: 1px solid var(--line); border-radius: 99px; padding: 4px 8px; }
  .badge.private, .pill.private { color: var(--ink); }
  .seg { display: inline-flex; gap: 14px; align-items: baseline; }
  .seg button { font-size: 13px; color: #b0aea8; padding: 0 0 2px; border-bottom: 1px solid transparent; }
  .seg button[aria-pressed="true"] { color: var(--ink); border-bottom-color: var(--ink); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 14px 0 0; }
  .chips button { font-size: 12px; color: var(--faint); border: 1px solid var(--line); border-radius: 99px; padding: 4px 10px; }
  .chips button[aria-pressed="true"] { color: var(--ink); border-color: var(--ink); }
  .check { display: flex; align-items: center; gap: 10px; margin: 22px 0 0; font-size: 13px; color: var(--ink); }
  .check input { width: auto; accent-color: var(--ink); }
  .choices { display: grid; gap: 0; margin-top: 36px; border-top: 1px solid var(--hair); }
  .choices button { text-align: left; padding: 18px 0; border-bottom: 1px solid var(--hair); }
  .choices button b { display: block; color: var(--ink); font-weight: 500; }
  .choices button span { display: block; margin-top: 4px; color: var(--faint); font-size: 13px; }
  .bar { display: flex; align-items: center; gap: 16px; margin: 0 0 48px; font-size: 13px; color: var(--faint); }
  .bar .grow { flex: 1; }
  .bar .save { color: var(--ink); border-bottom: 1px solid var(--ink); padding-bottom: 1px; }
  .mode { display: inline-flex; gap: 12px; }
  .mode button[aria-pressed="true"] { color: var(--ink); }
  .meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px 22px; margin-top: 26px; padding-top: 14px; border-top: 1px solid var(--hair); font-size: 13px; color: var(--faint); }
  .meta .k { margin-right: 6px; }
  .meta input, .meta select { border: 0; outline: none; background: transparent; color: var(--ink); padding: 0; }
  .meta select { cursor: pointer; }
  .meta input#slug { width: 16ch; }
  .meta input#date, .meta input#read-date { width: 11ch; font-family: ui-monospace, monospace; font-size: 12px; }
  .fmt { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; margin-top: 32px; padding: 8px 0; border-top: 1px solid var(--hair); border-bottom: 1px solid var(--hair); }
  .fmt button { font-size: 13px; color: var(--faint); }
  .fmt button:hover { color: var(--ink); }
  .fmt button[data-fmt="bold"] { font-weight: 650; }
  .fmt button[data-fmt="italic"] { font-family: var(--serif); font-style: italic; }
  textarea.body { display: block; width: 100%; margin: 0; padding: 28px 0 64px; border: 0; outline: none; resize: none; overflow: hidden; background: transparent; color: #2c2b28; font: 400 18px/1.7 var(--serif); min-height: 55vh; }
  .prose { font: 400 18px/1.7 var(--serif); color: #3a3936; }
  .prose h1 { font: 400 46px/1.08 var(--serif); letter-spacing: -0.03em; color: var(--ink); margin: 0 0 28px; }
  .prose h2 { font: 500 22px/1.3 var(--sans); color: var(--ink); margin: 1.5em 0 .45em; }
  .prose h3 { font: 500 16px/1.35 var(--sans); color: var(--ink); margin: 1.3em 0 .35em; }
  .prose p { margin: 0 0 1em; }
  .prose a { background: linear-gradient(currentColor, currentColor) 0 100% / 100% 1px no-repeat; }
  .prose ul, .prose ol { margin: 0 0 1em; padding-left: 1.15em; }
  .prose blockquote { margin: 0 0 1em; padding-left: 16px; border-left: 1px solid var(--line); color: #6d6c68; }
  .prose code { font-family: ui-monospace, monospace; font-size: .86em; }
  .prose pre { overflow: auto; margin: 0 0 1em; padding: 16px 18px; background: #161615; color: #f4f3ef; font: 13px/1.55 ui-monospace, monospace; }
  .prose pre code { font-size: inherit; }
  .status { min-height: 1.4em; margin: 18px 0 0; font-size: 14px; color: var(--faint); }
  .status.err { color: #9a3412; }
  .status.ok { color: #3f4a38; }
  .status a, .status button { color: inherit; border-bottom: 1px solid currentColor; }
  .lab-main { display: grid; gap: 2px; min-width: 0; }
  .lab-main .d, .hint { color: var(--faint); font-size: 13px; }
  .link-fields { max-width: 36em; margin-top: 8px; }
  .link-fields label { display: block; margin: 18px 0 4px; font-size: 12px; color: var(--faint); }
  .link-fields input, .link-fields select { width: 100%; border: 0; border-bottom: 1px solid var(--hair); background: transparent; color: var(--ink); padding: 8px 0; outline: none; border-radius: 0; }
  .link-fields input:focus, .link-fields select:focus { border-bottom-color: var(--ink); }
  @media (max-width: 700px) {
    main, main.doc { padding: 40px 20px 88px; }
    h1, .title, .prose h1 { font-size: 36px; }
    ul.entries > li { grid-template-columns: minmax(0, 1fr) auto auto; }
    ul.entries > li .when { display: none; }
    .bar { flex-wrap: wrap; }
  }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #0f0f0e; --ink: #f3f2ee; --txt: #b1b0aa; --faint: #8d8c86; --hair: rgba(255,255,255,.08); --line: rgba(255,255,255,.16); }
    textarea.body, .prose { color: #c8c7c1; }
    .prose pre { background: #0a0a09; }
    .status.err { color: #e7a394; }
    .status.ok { color: #c5cbb8; }
    a:hover, .textbtn:hover, .add:hover { color: #ff8a63; }
  }
`;

function shell(title, inner, doc) {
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
<main${doc ? ' class="doc"' : ''}>
${inner}
</main>
<!--OB_EDITOR-->
</body>
</html>`;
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

function badge(isPrivate) {
  return isPrivate
    ? '<span class="badge private">Private</span>'
    : '<span class="badge">Public</span>';
}

function shownPrivate(folder, page) {
  if (page.private === true || page.private === false) return page.private;
  return folder.private === true;
}

const FMT = `<div class="fmt" id="toolbar" role="toolbar" aria-label="Formatting">
  <button type="button" data-fmt="bold">Bold</button>
  <button type="button" data-fmt="italic">Italic</button>
  <button type="button" data-fmt="h2">H2</button>
  <button type="button" data-fmt="h3">H3</button>
  <button type="button" data-fmt="link">Link</button>
  <button type="button" data-fmt="code">Code</button>
  <button type="button" data-fmt="quote">Quote</button>
  <button type="button" data-fmt="list">List</button>
</div>`;

function categoryKey(category) {
  return String(category ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function fileRows(folder) {
  const writings = folder.id === WRITINGS_FOLDER;
  return folder.pages
    .map((page) => {
      const priv = shownPrivate(folder, page);
      const href = escape(page.href);
      const edit = page.path
        ? `/api/void/edit?path=${encodeURIComponent(page.path)}&from=${encodeURIComponent('/api/void')}`
        : '';
      const editLink = edit ? `<a class="textbtn" href="${escape(edit)}">Edit</a>` : '';
      const when = writings ? `<span class="when">${escape(page.date || '')}</span>` : '';
      return `<li><a class="title-link" href="${href}">${escape(page.title)}</a>${when}${badge(priv)}${editLink}</li>`;
    })
    .join('');
}

function labCategoryOptions(lab) {
  const seen = new Set();
  for (const entry of lab) {
    const label = String(entry.category || '').trim();
    if (label) seen.add(label);
  }
  return [...seen].sort((a, b) => a.localeCompare(b));
}

function labFilterChips(lab) {
  const cats = labCategoryOptions(lab);
  if (!cats.length) return '';
  const buttons = [
    '<button type="button" data-lab-filter="all" aria-pressed="true">All</button>',
    ...cats.map(
      (label) =>
        `<button type="button" data-lab-filter="${escape(categoryKey(label))}" aria-pressed="false">${escape(label)}</button>`,
    ),
  ];
  return `<div class="chips" id="lab-filter" role="group" aria-label="Filter links by category">${buttons.join('')}</div>`;
}

function labRows(lab) {
  return lab
    .map((entry, index) => {
      const external = /^https?:\/\//i.test(entry.href);
      const attrs = external ? ' target="_blank" rel="noreferrer"' : '';
      const category = String(entry.category || '').trim();
      const cat = category
        ? `<span class="when">${escape(category)}</span>`
        : '<span class="when"></span>';
      const key = categoryKey(category) || '_';
      const priv = entry.visibility === 'private';
      return `<li data-cat="${escape(key)}"><div class="lab-main"><a href="${escape(entry.href)}"${attrs}>${escape(entry.title)}</a><span class="d">${escape(entry.blurb || entry.href)}</span></div>${cat}${badge(priv)}<button type="button" class="textbtn" data-lab-edit="${index}">Edit</button><button type="button" class="textbtn" data-lab-del="${index}">Delete</button></li>`;
    })
    .join('');
}

function folderToggle(folder) {
  const priv = folder.private === true;
  const id = escape(folder.id);
  return `<div class="seg" role="group" aria-label="${escape(folder.label)} visibility">
    <button type="button" data-folder="${id}" data-folder-private="false" aria-pressed="${priv ? 'false' : 'true'}">Public</button>
    <button type="button" data-folder="${id}" data-folder-private="true" aria-pressed="${priv ? 'true' : 'false'}">Private</button>
  </div>`;
}

function folderOptions(folders) {
  const option = (folder) =>
    `<option value="${escape(folder.id)}" data-private="${folder.private ? 'true' : 'false'}">${escape(folder.label)}</option>`;
  return folders.map(option).join('');
}

function section(folder) {
  if (!folder.pages.length && folder.id !== WRITINGS_FOLDER) return '';
  const kind = folder.id === WRITINGS_FOLDER ? '' : ' notes';
  return `<section>
  <div class="sh"><h2>${escape(folder.label)}</h2>${folderToggle(folder)}<span class="count">${folder.pages.length}</span></div>
  <ul class="entries${kind}">${fileRows(folder)}</ul>
</section>`;
}

export function renderReadPage(page) {
  const priv = page.private === true;
  const payload = { ...page };
  delete payload.html;
  const pill = priv ? 'Private' : 'Public';
  const date = page.folder === WRITINGS_FOLDER
    ? `<label id="date-wrap"><span class="k">Date</span><input id="read-date" type="text" inputmode="numeric" maxlength="10" spellcheck="false" value="${escape(page.date || '')}"></label>`
    : '';
  const inner = `<header class="bar" id="read-bar">
  <a href="/api/void" id="back-shelves">← Shelves</a>
  <button type="button" id="back-read" hidden>← Read</button>
  <span class="pill${priv ? ' private' : ''}" id="vis-pill">${pill}</span>
  <span class="grow"></span>
  <button type="button" id="show-edit">Edit</button>
  <button type="submit" class="save" id="save" form="edit-view" hidden>Save</button>
</header>
<article id="read-view" class="prose"><h1>${escape(page.title || 'Untitled')}</h1>${page.html || ''}</article>
<form id="edit-view" autocomplete="off" hidden>
  <input id="title" class="title" type="text" maxlength="180" value="${escape(page.title || '')}" aria-label="Title">
  <div class="meta">
    <span><span class="k">Folder</span>${escape(page.folderLabel || page.folder || '')}</span>
    ${date}
    <div class="seg" role="group" aria-label="Visibility">
      <button type="button" id="vis-public" aria-pressed="${priv ? 'false' : 'true'}">Public</button>
      <button type="button" id="vis-private" aria-pressed="${priv ? 'true' : 'false'}">Private</button>
    </div>
  </div>
  ${FMT}
  <textarea id="body" class="body" spellcheck="true" aria-label="Writing">${escape(page.body || '')}</textarea>
  <p class="status" id="save-status" role="status"></p>
</form>
<script type="application/json" id="desk-data">${safeJson({ mode: 'read', page: payload })}</script>`;
  return shell(page.title || 'Note', inner, true);
}

export async function renderSealedIndex({ folders, lab }) {
  const client = await readFile(CLIENT, 'utf8');
  if (client.includes('</script>')) throw new Error('sealed desk client cannot contain a closing script tag');
  const desk = {
    mode: 'index',
    folders: folders.map((folder) => ({
      id: folder.id,
      label: folder.label,
      private: folder.private === true,
    })),
    lab,
  };
  const inner = `<header class="top">
  <div>
    <p class="kicker">Private index</p>
    <h1>Sealed shelves</h1>
  </div>
  <button type="button" class="add" id="add-open">+ Add</button>
</header>
<p class="lede">Writings, note shelves, and resource links. A folder sets the default. A file or link can still be public or private on its own.</p>
<p class="status" id="folder-status" role="status"></p>
<div id="view-index">
${folders.map(section).join('\n')}
<section>
  <div class="sh"><h2>Resource links</h2><span class="count" id="lab-count">${lab.length}</span></div>
  ${labFilterChips(lab)}
  <ul class="entries" id="lab-list">${labRows(lab)}</ul>
  <p class="status" id="lab-index-status" role="status"></p>
</section>
</div>
<div id="view-compose" hidden>
  <div id="compose-choose">
    <div class="bar"><button type="button" class="textbtn" id="compose-back">← Shelves</button></div>
    <h2 id="compose-heading">Add</h2>
    <div class="choices" id="mode-choice" role="group" aria-label="What to add">
      <button type="button" id="mode-link" aria-pressed="false"><b>Add a resource link</b><span>Title, URL, and a short description for the Links shelf.</span></button>
      <button type="button" id="mode-page" aria-pressed="false"><b>Add a page in a folder</b><span>A Markdown page. Pick the folder and whether it is public.</span></button>
    </div>
    <p class="hint" id="mode-hint">Choose one. The shelves stay as they are until you do.</p>
  </div>
  <form id="link-form" class="link-fields" autocomplete="off" hidden>
    <div class="bar"><button type="button" class="textbtn" id="link-back">← Back</button></div>
    <label for="lab-title">Title</label>
    <input id="lab-title" name="title" type="text" maxlength="120">
    <label for="lab-href">URL</label>
    <input id="lab-href" name="href" type="text" maxlength="400" spellcheck="false" placeholder="https://">
    <label for="lab-blurb">Description</label>
    <input id="lab-blurb" name="blurb" type="text" maxlength="400">
    <label for="lab-category">Category</label>
    <input id="lab-category" name="category" type="text" maxlength="40" list="lab-category-list" value="Resources" placeholder="Pick one or type a new category">
    <datalist id="lab-category-list">${[...new Set(['Resources', 'Projects', ...labCategoryOptions(lab)])].map((label) => `<option value="${escape(label)}"></option>`).join('')}</datalist>
    <div class="meta" style="margin-top:22px;padding-top:0;border:0">
      <div class="seg" role="group" aria-label="Link visibility">
        <button type="button" id="lab-vis-public" aria-pressed="true">Public</button>
        <button type="button" id="lab-vis-private" aria-pressed="false">Private</button>
      </div>
    </div>
    <label class="check"><input id="lab-on-lab" name="lab" type="checkbox"> Also show on the Lab page</label>
    <p class="status" id="lab-status" role="status"></p>
    <div class="bar"><button class="save" id="lab-submit" type="submit">Save</button></div>
  </form>
  <form id="page-form" autocomplete="off" hidden>
    <div class="bar">
      <button type="button" class="textbtn" id="page-back">← Back</button>
      <span class="pill" id="page-pill">Public</span>
      <span class="grow"></span>
      <span class="mode" role="group" aria-label="Mode">
        <button type="button" id="show-read" aria-pressed="false">Read</button>
        <button type="button" id="show-edit" aria-pressed="true">Edit</button>
      </span>
      <button class="save" id="save" type="submit">Save</button>
    </div>
    <input id="title" class="title" type="text" maxlength="180" placeholder="Title" aria-label="Title">
    <div class="meta">
      <label><span class="k">Folder</span><select id="folder" name="folder">${folderOptions(folders)}</select></label>
      <label id="slug-wrap"><span class="k">Slug</span><input id="slug" name="slug" type="text" maxlength="80" spellcheck="false" aria-label="Slug"></label>
      <label id="date-wrap"><span class="k">Date</span><input id="date" name="date" type="text" inputmode="numeric" maxlength="10" spellcheck="false" placeholder="YYYY-MM-DD" aria-label="Date"></label>
      <div class="seg" role="group" aria-label="Visibility">
        <button type="button" id="vis-public" aria-pressed="true">Public</button>
        <button type="button" id="vis-private" aria-pressed="false">Private</button>
      </div>
    </div>
    <p class="path" id="slug-file"></p>
    <input id="description" type="hidden">
    ${FMT}
    <article id="page-read" class="prose" hidden></article>
    <textarea id="body" class="body" spellcheck="true" aria-label="Writing"></textarea>
    <p class="status" id="save-status" role="status"></p>
  </form>
</div>
<script type="application/json" id="desk-data">${safeJson(desk)}</script>`;
  return shell('Sealed shelves', inner, false);
}
