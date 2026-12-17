import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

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
  main { max-width: 640px; margin: 0 auto; padding: 72px 24px 96px; }
  main.wide { max-width: 980px; }
  a { color: #0d0d0d; text-decoration: none; }
  a:hover { color: #d63c00; }
  h1 { margin: 0 0 8px; font: 400 44px/1.05 Georgia, "Iowan Old Style", serif; letter-spacing: -0.025em; color: #0d0d0d; }
  h2 { margin: 36px 0 0; font: 500 14px/1.4 ui-sans-serif, system-ui, sans-serif; color: #0d0d0d; }
  button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
  .nav { margin: 0 0 28px; font-size: 13px; }
  .nav a { color: #6b6b69; }
  .kicker { margin: 0 0 18px; font: 11px/1 ui-monospace, monospace; letter-spacing: .08em; text-transform: uppercase; color: #8a8a86; }
  .rowline { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; margin-top: 36px; }
  .rowline h2 { margin: 0; }
  .hint { margin: 6px 0 0; font-size: 13px; color: #8a8a86; }
  .textbtn { font-size: 13px; color: #6b6b69; }
  .textbtn:hover { color: #d63c00; }
  ul.notes { list-style: none; margin: 8px 0 0; padding: 0; }
  ul.notes li { border-top: 1px solid rgba(0,0,0,.075); }
  ul.notes li:last-child { border-bottom: 1px solid rgba(0,0,0,.075); }
  ul.notes a { display: block; padding: 10px 0; }
  ul.entries { list-style: none; margin: 10px 0 0; padding: 0; }
  ul.entries > li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto auto; gap: 8px 16px; align-items: baseline; border-top: 1px solid rgba(0,0,0,.075); padding: 10px 0; }
  ul.entries > li:last-child { border-bottom: 1px solid rgba(0,0,0,.075); }
  ul.entries.lab > li { grid-template-columns: minmax(0, 1fr) auto auto; }
  .lab-main { display: grid; gap: 2px; min-width: 0; }
  .lab-main .d, .when { color: #8a8a86; font-size: 13px; }
  .when { font-family: ui-monospace, monospace; font-size: 12px; }
  .badge { font: 11px/1 ui-monospace, monospace; letter-spacing: .04em; color: #8a8a86; }
  .badge.private { color: #3f3f3c; border: 1px solid rgba(0,0,0,.18); border-radius: 99px; padding: 3px 7px; }
  label, .label { display: block; margin: 14px 0 4px; font-size: 12px; color: #8a8a86; }
  input[type="text"], input[type="url"] { width: 100%; box-sizing: border-box; border: 0; border-bottom: 1px solid rgba(0,0,0,.16); background: transparent; color: #0d0d0d; font: inherit; padding: 8px 0; border-radius: 0; outline: none; }
  input::placeholder { color: #b0afa9; }
  input:focus, textarea:focus { border-color: #0d0d0d; }
  input[readonly] { color: #8a8a86; }
  .fields { max-width: 520px; }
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
  .preview h1 { font-size: 32px; line-height: 1.1; margin: 0 0 12px; }
  .preview h2, .prose h2 { font-size: 26px; margin: 1.2em 0 .4em; }
  .preview h3 { font-size: 18px; margin: 1.1em 0 .35em; }
  .preview p, .prose p { margin: 0 0 1em; }
  .preview ul, .prose ul { margin: 0 0 1em; padding-left: 1.2em; }
  .preview blockquote, .prose blockquote { margin: 0 0 1em; padding-left: 14px; border-left: 2px solid rgba(0,0,0,.16); }
  pre { overflow: auto; padding: 12px 14px; background: #151515; color: #eee; }
  code { font-family: ui-monospace, monospace; font-size: 0.9em; }
  .save { margin-top: 16px; background: #0d0d0d; color: #f7f6f3; border-radius: 99px; padding: 8px 16px; font-size: 14px; }
  .save:disabled { opacity: .45; cursor: default; }
  .status { min-height: 1.4em; margin: 12px 0 0; font-size: 14px; }
  .status.err { color: #9a3412; }
  .status.ok { color: #3f4a38; }
  .status a { text-decoration: underline; text-underline-offset: 2px; }
  @media (max-width: 800px) {
    main, main.wide { padding: 48px 20px 72px; }
    h1 { font-size: 36px; }
    .pane-toggle { display: flex; }
    .panes { grid-template-columns: 1fr; }
    .preview-wrap { border-left: 0; padding-left: 0; border-top: 1px solid rgba(0,0,0,.08); padding-top: 12px; }
    .panes[data-show="write"] .preview-wrap { display: none; }
    .panes[data-show="preview"] .write { display: none; }
    ul.entries > li { grid-template-columns: minmax(0, 1fr) auto auto; }
    .when { display: none; }
  }
  @media (prefers-color-scheme: dark) {
    body { background: #0f0f0e; color: #9b9a95; }
    h1, h2, a, input[type="text"], input[type="url"], textarea, .preview h1, .preview h2, .preview h3, .prose h1 { color: #f3f2ee; }
    input::placeholder { color: #6f6e69; }
    .nav a, .textbtn, .hint, .when, .lab-main .d, .badge, label, .label { color: #8d8c86; }
    .badge.private { color: #f3f2ee; border-color: rgba(255,255,255,.22); }
    ul.notes li, ul.entries > li { border-color: rgba(255,255,255,.08); }
    input[type="text"], input[type="url"], textarea, .vis button, .toolbar button, .pane-toggle button { border-color: rgba(255,255,255,.16); }
    .preview-wrap { border-color: rgba(255,255,255,.08); }
    .vis button, .toolbar button, .pane-toggle button { color: #d9d8d2; }
    .vis button[aria-pressed="true"], .pane-toggle button[aria-pressed="true"] { color: #f3f2ee; border-color: #f3f2ee; }
    .save { background: #f3f2ee; color: #141413; }
    .status.err { color: #e7a394; }
    .status.ok { color: #c5cbb8; }
  }
`;

function shell(title, inner, wide) {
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
<main class="${wide ? 'wide' : ''}">
${inner}
</main>
</body>
</html>`;
}

export function renderArticle(title, inner) {
  return shell(title, `<div class="prose">${inner}</div>`, false);
}

function writingRows(writings) {
  return writings
    .map((post) => {
      const badge = post.private ? '<span class="badge private">Private</span>' : '<span class="badge">Public</span>';
      const when = post.date ? `<span class="when">${escape(post.date)}</span>` : '<span class="when"></span>';
      return `<li><a href="${escape(post.href)}">${escape(post.title)}</a>${when}${badge}<button type="button" class="textbtn" data-edit="${escape(post.slug)}">Edit</button></li>`;
    })
    .join('');
}

function labRows(lab) {
  return lab
    .map((entry, index) => {
      const external = /^https?:\/\//i.test(entry.href);
      const attrs = external ? ' target="_blank" rel="noreferrer"' : '';
      return `<li><div class="lab-main"><a href="${escape(entry.href)}"${attrs}>${escape(entry.title)}</a><span class="d">${escape(entry.blurb || entry.href)}</span></div><button type="button" class="textbtn" data-lab-edit="${index}">Edit</button><button type="button" class="textbtn" data-lab-del="${index}">Delete</button></li>`;
    })
    .join('');
}

export async function renderSealedIndex({ shelfHtml, writings, lab }) {
  const client = await readFile(CLIENT, 'utf8');
  if (client.includes('</script>')) throw new Error('sealed desk client cannot contain a closing script tag');
  const desk = {
    writings: writings.map((post) => ({
      slug: post.slug,
      title: post.title,
      date: post.date,
      description: post.description,
      private: post.private,
      body: post.body,
      extra: post.extra,
    })),
    lab,
  };
  const inner = `<p class="nav"><a href="/">← index</a></p>
<h1>Sealed shelves</h1>
<section id="writings">
  <div class="rowline"><h2>Writings</h2><button type="button" class="textbtn" id="new-writing">New writing</button></div>
  <ul class="entries" id="writing-list">${writingRows(writings)}</ul>
</section>
<section id="editor" hidden>
  <div class="rowline"><h2 id="editor-heading">New writing</h2><button type="button" class="textbtn" id="editor-close">Close</button></div>
  <form id="editor-form" autocomplete="off">
    <div class="fields">
      <label for="title">Title</label>
      <input id="title" name="title" type="text" maxlength="180">
      <label for="slug">Slug</label>
      <input id="slug" name="slug" type="text" maxlength="80" spellcheck="false">
      <p class="hint" id="slug-file"></p>
      <label for="date">Date</label>
      <input id="date" name="date" type="text" inputmode="numeric" spellcheck="false" maxlength="10" placeholder="YYYY-MM-DD">
      <label for="description">Description</label>
      <input id="description" name="description" type="text" maxlength="400">
      <span class="label">Visibility</span>
      <div class="vis" role="group" aria-label="Visibility">
        <button type="button" id="vis-public" aria-pressed="true">Public</button>
        <button type="button" id="vis-private" aria-pressed="false">Private</button>
      </div>
      <p class="hint">Public writings stay on /blog/. Private writings are served only from these shelves.</p>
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
    <button class="save" id="save" type="submit">Save</button>
    <p class="status" id="save-status" role="status"></p>
  </form>
</section>
<section id="lab">
  <div class="rowline"><h2>Links &amp; Lab</h2></div>
  <p class="hint">Projects and links on the Lab page.</p>
  <ul class="entries lab" id="lab-list">${labRows(lab)}</ul>
  <form id="lab-form" class="fields" autocomplete="off">
    <label for="lab-title">Title</label>
    <input id="lab-title" name="title" type="text" maxlength="120">
    <label for="lab-href">URL</label>
    <input id="lab-href" name="href" type="text" maxlength="400" spellcheck="false" placeholder="https://">
    <label for="lab-blurb">Description</label>
    <input id="lab-blurb" name="blurb" type="text" maxlength="400">
    <button class="save" id="lab-submit" type="submit">Add link</button>
    <button type="button" class="textbtn" id="lab-cancel" hidden>Cancel</button>
    <p class="status" id="lab-status" role="status"></p>
  </form>
</section>
${shelfHtml}
<script type="application/json" id="desk-data">${safeJson(desk)}</script>
<script>${client}</script>`;
  return shell('Sealed', inner, true);
}
