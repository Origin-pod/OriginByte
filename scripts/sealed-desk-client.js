'use strict';

(function () {
  var dataNode = document.getElementById('desk-data');
  if (!dataNode) return;
  var data = JSON.parse(dataNode.textContent || '{}');
  var pages = Array.isArray(data.pages) ? data.pages : [];
  var lab = Array.isArray(data.lab) ? data.lab : [];
  var slugLocked = false;
  var slugTouched = false;
  var isPrivate = false;
  var extra = [];
  var currentExt = 'md';
  var editing = false;
  var editingLab = null;
  var busy = false;

  var titleEl = document.getElementById('title');
  var slugEl = document.getElementById('slug');
  var dateEl = document.getElementById('date');
  var descriptionEl = document.getElementById('description');
  var bodyEl = document.getElementById('body');
  var folderEl = document.getElementById('folder');
  var headingEl = document.getElementById('compose-heading');
  var slugHint = document.getElementById('slug-file');
  var saveStatus = document.getElementById('save-status');
  var labStatus = document.getElementById('lab-status');
  var labTitle = document.getElementById('lab-title');
  var labHref = document.getElementById('lab-href');
  var labBlurb = document.getElementById('lab-blurb');
  var labGroup = document.getElementById('lab-group');
  var labSubmit = document.getElementById('lab-submit');

  function today() {
    var d = new Date();
    var month = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + month + '-' + day;
  }

  function slugify(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function validSlug(value) {
    return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeHeading(value) {
    return String(value || '')
      .replace(/[ \t]+#+\s*$/, '')
      .replace(/[*_`~]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function withoutDuplicateTitle(title, source) {
    var text = String(source || '').replace(/\r\n/g, '\n');
    var pageTitle = normalizeHeading(title);
    if (!pageTitle) return text;
    var parts = text.split(/(```[\s\S]*?```)/g);
    return parts.map(function (part, index) {
      if (index % 2 === 1) return part;
      return part.replace(/^[ \t]{0,3}#(?!#)[ \t]+([^\n]+)$/gm, function (line, heading) {
        return normalizeHeading(heading) === pageTitle ? '' : line;
      });
    }).join('').replace(/^\n+/, '').replace(/\n{3,}/g, '\n\n');
  }

  function inline(source) {
    var text = escapeHtml(source);
    var codes = [];
    text = text.replace(/`([^`]+)`/g, function (_, code) {
      codes.push('<code>' + code + '</code>');
      return '\u0000' + (codes.length - 1) + '\u0000';
    });
    text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s"']+|\/[^)\s"']+)\)/g, function (_, label, href) {
      return '<a href="' + href + '">' + label + '</a>';
    });
    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    text = text.replace(/\u0000(\d+)\u0000/g, function (_, index) {
      return codes[Number(index)] || '';
    });
    return text;
  }

  function renderMarkdown(source) {
    var fences = [];
    var text = String(source || '').replace(/\r\n/g, '\n').replace(/```[^\n]*\n([\s\S]*?)```/g, function (_, code) {
      fences.push('<pre><code>' + escapeHtml(code.replace(/\n$/, '')) + '</code></pre>');
      return '\n\u0001F' + (fences.length - 1) + '\n';
    });
    var html = [];
    var para = [];
    var list = [];
    var quote = [];
    function flushPara() {
      if (!para.length) return;
      html.push('<p>' + inline(para.join(' ')) + '</p>');
      para = [];
    }
    function flushList() {
      if (!list.length) return;
      html.push('<ul>' + list.map(function (item) { return '<li>' + inline(item) + '</li>'; }).join('') + '</ul>');
      list = [];
    }
    function flushQuote() {
      if (!quote.length) return;
      html.push('<blockquote><p>' + inline(quote.join(' ')) + '</p></blockquote>');
      quote = [];
    }
    function flush() {
      flushPara();
      flushList();
      flushQuote();
    }
    text.split('\n').forEach(function (line) {
      var fence = line.match(/^\u0001F(\d+)$/);
      if (fence) {
        flush();
        html.push(fences[Number(fence[1])] || '');
        return;
      }
      if (!line.trim()) {
        flush();
        return;
      }
      var heading = line.match(/^(#{1,3})\s+(.*)$/);
      if (heading) {
        flush();
        var level = heading[1].length;
        html.push('<h' + level + '>' + inline(heading[2]) + '</h' + level + '>');
        return;
      }
      var quoted = line.match(/^>\s?(.*)$/);
      if (quoted) {
        flushPara();
        flushList();
        quote.push(quoted[1]);
        return;
      }
      var item = line.match(/^[-*]\s+(.*)$/);
      if (item) {
        flushPara();
        flushQuote();
        list.push(item[1]);
        return;
      }
      flushList();
      flushQuote();
      para.push(line.trim());
    });
    flush();
    return html.join('');
  }

  function updatePreview() {
    var title = titleEl.value.trim();
    var heading = title ? '<h1>' + escapeHtml(title) + '</h1>' : '';
    document.getElementById('preview').innerHTML = heading + renderMarkdown(withoutDuplicateTitle(title, bodyEl.value));
  }

  function filePath(folder, slug, ext) {
    if (!slug) return '';
    if (folder === 'writings') return 'src/content/blog/' + slug + '.md';
    return 'src/content/docs/notes/' + folder + '/' + slug + '.' + (ext || 'md');
  }

  function showSlugHint() {
    var slug = slugEl.value.trim();
    var folder = folderEl.value;
    if (!slug) {
      slugHint.textContent = slugLocked ? '' : 'The slug is filled in from the title until you edit it.';
      return;
    }
    if (!validSlug(slug)) {
      slugHint.textContent = 'Use lowercase letters, numbers, and single hyphens.';
      return;
    }
    slugHint.textContent = filePath(folder, slug, currentExt);
  }

  function syncFolderFields() {
    var writings = folderEl.value === 'writings';
    document.getElementById('date-wrap').hidden = !writings;
    document.getElementById('vis-wrap').hidden = !writings;
    showSlugHint();
  }

  function setPrivate(value) {
    isPrivate = value === true;
    document.getElementById('vis-public').setAttribute('aria-pressed', isPrivate ? 'false' : 'true');
    document.getElementById('vis-private').setAttribute('aria-pressed', isPrivate ? 'true' : 'false');
  }

  function setPane(mode) {
    document.getElementById('panes').setAttribute('data-show', mode);
    document.getElementById('show-write').setAttribute('aria-pressed', mode === 'write' ? 'true' : 'false');
    document.getElementById('show-preview').setAttribute('aria-pressed', mode === 'preview' ? 'true' : 'false');
  }

  function clearStatus(node) {
    node.className = 'status';
    node.textContent = '';
  }

  function showIndex() {
    document.getElementById('view-index').hidden = false;
    document.getElementById('view-compose').hidden = true;
    document.getElementById('add-open').hidden = false;
  }

  function showCompose() {
    document.getElementById('view-index').hidden = true;
    document.getElementById('view-compose').hidden = false;
    document.getElementById('add-open').hidden = true;
    window.scrollTo(0, 0);
  }

  function setMode(mode) {
    document.getElementById('mode-choice').hidden = editing;
    document.getElementById('mode-hint').hidden = editing || mode != null;
    document.getElementById('mode-link').setAttribute('aria-pressed', mode === 'link' ? 'true' : 'false');
    document.getElementById('mode-page').setAttribute('aria-pressed', mode === 'page' ? 'true' : 'false');
    document.getElementById('link-form').hidden = mode !== 'link';
    document.getElementById('page-form').hidden = mode !== 'page';
  }

  function resetPageFields() {
    titleEl.value = '';
    slugEl.value = '';
    slugEl.readOnly = false;
    dateEl.value = today();
    descriptionEl.value = '';
    bodyEl.value = '';
    extra = [];
    currentExt = 'md';
    setPrivate(false);
    setPane('write');
    clearStatus(saveStatus);
    updatePreview();
  }

  function resetLinkFields() {
    editingLab = null;
    labTitle.value = '';
    labHref.value = '';
    labBlurb.value = '';
    labGroup.value = '';
    labSubmit.textContent = 'Save link';
    clearStatus(labStatus);
  }

  function openAdd() {
    editing = false;
    slugLocked = false;
    slugTouched = false;
    folderEl.disabled = false;
    folderEl.value = 'writings';
    headingEl.textContent = 'Add';
    resetPageFields();
    resetLinkFields();
    syncFolderFields();
    setMode(null);
    showCompose();
    document.getElementById('mode-link').focus();
  }

  function chooseMode(mode) {
    if (editing) return;
    headingEl.textContent = 'Add';
    setMode(mode);
    if (mode === 'page') {
      syncFolderFields();
      folderEl.focus();
    } else {
      labSubmit.textContent = editingLab === null ? 'Save link' : 'Save link';
      labTitle.focus();
    }
  }

  function applyPage(doc) {
    editing = true;
    slugLocked = true;
    slugTouched = true;
    extra = Array.isArray(doc.extra) ? doc.extra : [];
    currentExt = doc.ext === 'mdx' ? 'mdx' : 'md';
    folderEl.value = doc.folder || 'writings';
    folderEl.disabled = true;
    headingEl.textContent = folderEl.value === 'writings' ? 'Edit writing' : 'Edit page';
    titleEl.value = doc.title || '';
    slugEl.value = doc.slug || '';
    slugEl.readOnly = true;
    dateEl.value = doc.date || today();
    descriptionEl.value = doc.description || '';
    bodyEl.value = doc.body || '';
    setPrivate(doc.private === true);
    setPane('write');
    clearStatus(saveStatus);
    syncFolderFields();
    updatePreview();
    setMode('page');
    showCompose();
    bodyEl.focus();
  }

  function findPage(folder, slug) {
    for (var i = 0; i < pages.length; i++) {
      if (pages[i].folder === folder && pages[i].slug === slug) return pages[i];
    }
    return null;
  }

  async function openPage(folder, slug, ext) {
    var local = findPage(folder, slug);
    if (local) applyPage(local);
    else {
      editing = true;
      slugLocked = true;
      folderEl.value = folder;
      folderEl.disabled = true;
      slugEl.value = slug;
      slugEl.readOnly = true;
      currentExt = ext === 'mdx' ? 'mdx' : 'md';
      headingEl.textContent = folder === 'writings' ? 'Edit writing' : 'Edit page';
      setMode('page');
      showCompose();
    }
    var fresh = null;
    try {
      var query = 'folder=' + encodeURIComponent(folder) + '&slug=' + encodeURIComponent(slug) + '&ext=' + encodeURIComponent(ext || (local && local.ext) || 'md');
      var res = await fetch('/api/void-admin/page?' + query, { credentials: 'same-origin' });
      var type = res.headers.get('content-type') || '';
      if (res.ok && type.indexOf('json') !== -1) fresh = await res.json();
    } catch (error) {
      fresh = null;
    }
    if (fresh && fresh.slug) applyPage(fresh);
  }

  function wrap(before, after) {
    var start = bodyEl.selectionStart;
    var end = bodyEl.selectionEnd;
    var selected = bodyEl.value.slice(start, end) || 'text';
    bodyEl.setRangeText(before + selected + after, start, end, 'end');
    var inner = start + before.length;
    bodyEl.setSelectionRange(inner, inner + selected.length);
    bodyEl.focus();
    updatePreview();
  }

  function insertLink() {
    var start = bodyEl.selectionStart;
    var end = bodyEl.selectionEnd;
    var selected = bodyEl.value.slice(start, end) || 'link text';
    bodyEl.setRangeText('[' + selected + '](https://)', start, end, 'end');
    var urlStart = start + selected.length + 3;
    bodyEl.setSelectionRange(urlStart, urlStart + 8);
    bodyEl.focus();
    updatePreview();
  }

  function insertFence() {
    var start = bodyEl.selectionStart;
    var end = bodyEl.selectionEnd;
    var selected = bodyEl.value.slice(start, end) || 'code';
    bodyEl.setRangeText('```\n' + selected + '\n```', start, end, 'end');
    var inner = start + 4;
    bodyEl.setSelectionRange(inner, inner + selected.length);
    bodyEl.focus();
    updatePreview();
  }

  function prefixLines(prefix, strip) {
    var value = bodyEl.value;
    var start = bodyEl.selectionStart;
    var end = bodyEl.selectionEnd;
    var lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    var lineEnd = value.indexOf('\n', end);
    if (lineEnd === -1) lineEnd = value.length;
    if (end > start && value.charAt(end - 1) === '\n') lineEnd = end - 1;
    var next = value.slice(lineStart, lineEnd).split('\n').map(function (line) {
      return prefix + line.replace(strip, '');
    }).join('\n');
    bodyEl.setRangeText(next, lineStart, lineEnd, 'end');
    bodyEl.focus();
    updatePreview();
  }

  function safeCommitUrl(url) {
    if (typeof url !== 'string') return '';
    if (!/^https:\/\/github\.com\/Origin-pod\/OriginByte\/commit\/[0-9a-f]{7,40}$/.test(url)) return '';
    return url;
  }

  function commitMessage(url, unchanged, lead) {
    var frag = document.createDocumentFragment();
    if (unchanged) {
      frag.append('Nothing changed in the file.');
      return frag;
    }
    frag.append(lead || 'Saved. ');
    var href = safeCommitUrl(url);
    if (href) {
      var link = document.createElement('a');
      link.href = href;
      link.rel = 'noreferrer';
      link.textContent = 'View the commit';
      frag.append(link);
      frag.append('. ');
    }
    frag.append('Netlify will redeploy automatically in about a minute.');
    return frag;
  }

  async function readError(res) {
    var type = res.headers.get('content-type') || '';
    if (type.indexOf('json') === -1) return 'The sealed shelves are closed. Enter again, then retry.';
    var payload = await res.json().catch(function () { return {}; });
    return payload.error || 'Save failed.';
  }

  function listFor(folder) {
    return document.querySelector('[data-folder-list="' + CSS.escape(folder) + '"]');
  }

  function rememberPage(doc) {
    var found = false;
    pages = pages.map(function (page) {
      if (page.folder === doc.folder && page.slug === doc.slug) {
        found = true;
        return Object.assign({}, page, doc);
      }
      return page;
    });
    if (!found) pages.push(doc);
    var list = listFor(doc.folder);
    if (!list) return;
    var selector = 'button[data-edit-page="' + CSS.escape(doc.folder) + '"][data-slug="' + CSS.escape(doc.slug) + '"]';
    var button = list.querySelector(selector);
    if (button) {
      var link = button.parentElement.querySelector('a');
      if (link) link.textContent = doc.title;
      var badge = button.parentElement.querySelector('.badge');
      if (badge && doc.folder === 'writings') {
        badge.className = doc.private ? 'badge private' : 'badge';
        badge.textContent = doc.private ? 'Private' : 'Public';
      }
      return;
    }
    var li = document.createElement('li');
    var link = document.createElement('a');
    link.textContent = doc.title;
    if (doc.folder === 'writings') link.href = '/blog/' + doc.slug + '/';
    li.append(link);
    if (doc.folder === 'writings') {
      var when = document.createElement('span');
      when.className = 'when';
      when.textContent = doc.date || '';
      var badge = document.createElement('span');
      badge.className = doc.private ? 'badge private' : 'badge';
      badge.textContent = doc.private ? 'Private' : 'Public';
      li.append(when, badge);
    }
    var edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'textbtn';
    edit.setAttribute('data-edit-page', doc.folder);
    edit.setAttribute('data-slug', doc.slug);
    edit.setAttribute('data-ext', doc.ext || 'md');
    edit.textContent = 'Edit';
    li.append(edit);
    list.append(li);
    var count = list.parentElement.querySelector('.count');
    if (count) count.textContent = String(list.children.length);
  }

  async function savePage(event) {
    event.preventDefault();
    if (busy) return;
    var slug = slugEl.value.trim();
    var folder = folderEl.value;
    if (!validSlug(slug)) {
      saveStatus.className = 'status err';
      saveStatus.textContent = 'Use lowercase letters, numbers, and single hyphens for the slug.';
      return;
    }
    busy = true;
    document.getElementById('save').disabled = true;
    saveStatus.className = 'status';
    saveStatus.textContent = 'Saving…';
    try {
      var res = await fetch('/api/void-admin/page', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          folder: folder,
          slug: slug,
          ext: currentExt,
          title: titleEl.value,
          date: dateEl.value.trim(),
          description: descriptionEl.value,
          private: folder === 'writings' ? isPrivate : false,
          body: bodyEl.value,
          extra: extra,
          create: !slugLocked,
        }),
      });
      if (!res.ok) {
        saveStatus.className = 'status err';
        saveStatus.textContent = await readError(res);
        return;
      }
      var payload = await res.json();
      var doc = {
        folder: folder,
        slug: slug,
        ext: currentExt,
        title: titleEl.value.trim(),
        date: dateEl.value.trim(),
        description: descriptionEl.value,
        private: folder === 'writings' ? isPrivate : false,
        body: bodyEl.value,
        extra: extra,
      };
      rememberPage(doc);
      if (!slugLocked) {
        slugLocked = true;
        slugEl.readOnly = true;
        folderEl.disabled = true;
        editing = true;
        headingEl.textContent = folder === 'writings' ? 'Edit writing' : 'Edit page';
        setMode('page');
        showSlugHint();
      }
      saveStatus.className = 'status ok';
      saveStatus.replaceChildren(commitMessage(payload.commitUrl, payload.unchanged, 'Saved. '));
    } catch (error) {
      saveStatus.className = 'status err';
      saveStatus.textContent = 'The save did not reach the server.';
    } finally {
      busy = false;
      document.getElementById('save').disabled = false;
    }
  }

  function groupLabel(group) {
    if (group === 'here') return 'here';
    if (group === 'ou') return 'origin';
    if (group === 'sq') return 'elsewhere';
    return '';
  }

  function renderLab() {
    var list = document.getElementById('lab-list');
    list.replaceChildren();
    lab.forEach(function (entry, index) {
      var li = document.createElement('li');
      var main = document.createElement('div');
      main.className = 'lab-main';
      var link = document.createElement('a');
      link.href = entry.href;
      link.textContent = entry.title;
      if (/^https?:/i.test(entry.href)) {
        link.target = '_blank';
        link.rel = 'noreferrer';
      }
      var blurb = document.createElement('span');
      blurb.className = 'd';
      blurb.textContent = entry.blurb || entry.href;
      main.append(link, blurb);
      var meta = document.createElement('span');
      meta.className = 'meta';
      meta.textContent = groupLabel(entry.group);
      var edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'textbtn';
      edit.setAttribute('data-lab-edit', String(index));
      edit.textContent = 'Edit';
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'textbtn';
      remove.setAttribute('data-lab-del', String(index));
      remove.textContent = 'Delete';
      li.append(main, meta, edit, remove);
      list.append(li);
    });
    var count = list.parentElement.querySelector('.count');
    if (count) count.textContent = String(lab.length);
  }

  async function putLab(entries) {
    if (busy) return;
    busy = true;
    labSubmit.disabled = true;
    labStatus.className = 'status';
    labStatus.textContent = 'Saving…';
    try {
      var res = await fetch('/api/void-admin/lab', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ entries: entries }),
      });
      if (!res.ok) {
        var errNode = document.getElementById(document.getElementById('view-compose').hidden ? 'lab-index-status' : 'lab-status');
        errNode.className = 'status err';
        errNode.textContent = await readError(res);
        return;
      }
      var payload = await res.json();
      lab = Array.isArray(payload.entries) ? payload.entries : entries;
      renderLab();
      var message = commitMessage(payload.commitUrl, payload.unchanged, 'Saved. ');
      if (document.getElementById('view-compose').hidden) {
        var indexStatus = document.getElementById('lab-index-status');
        indexStatus.className = 'status ok';
        indexStatus.replaceChildren(message);
      } else {
        resetLinkFields();
        editing = false;
        headingEl.textContent = 'Add';
        setMode('link');
        labStatus.className = 'status ok';
        labStatus.replaceChildren(message);
      }
    } catch (error) {
      var failNode = document.getElementById(document.getElementById('view-compose').hidden ? 'lab-index-status' : 'lab-status');
      failNode.className = 'status err';
      failNode.textContent = 'The save did not reach the server.';
    } finally {
      busy = false;
      labSubmit.disabled = false;
    }
  }

  function saveLabEntry(event) {
    event.preventDefault();
    var title = labTitle.value.trim();
    var href = labHref.value.trim();
    var blurb = labBlurb.value.trim();
    var group = labGroup.value;
    if (!title || !href) {
      labStatus.className = 'status err';
      labStatus.textContent = 'Add a title and a URL.';
      return;
    }
    var next = lab.slice();
    if (editingLab === null) {
      var created = { title: title, blurb: blurb, href: href };
      if (group) created.group = group;
      next.push(created);
    } else {
      var previous = Object.assign({}, lab[editingLab], { title: title, blurb: blurb, href: href });
      if (previous.blurb !== lab[editingLab].blurb) delete previous.blurbPlaceholder;
      if (group) previous.group = group;
      next[editingLab] = previous;
    }
    putLab(next);
  }

  function openLink(index) {
    var entry = lab[index];
    if (!entry) return;
    editing = true;
    editingLab = index;
    headingEl.textContent = 'Edit resource link';
    labTitle.value = entry.title || '';
    labHref.value = entry.href || '';
    labBlurb.value = entry.blurb || '';
    labGroup.value = entry.group || '';
    labSubmit.textContent = 'Save link';
    clearStatus(labStatus);
    setMode('link');
    showCompose();
    labTitle.focus();
  }

  titleEl.addEventListener('input', function () {
    if (!slugLocked && !slugTouched) slugEl.value = slugify(titleEl.value);
    showSlugHint();
    updatePreview();
  });
  slugEl.addEventListener('input', function () {
    if (!slugLocked) slugTouched = true;
    showSlugHint();
  });
  folderEl.addEventListener('change', syncFolderFields);
  bodyEl.addEventListener('input', updatePreview);
  document.getElementById('page-form').addEventListener('submit', savePage);
  document.getElementById('add-open').addEventListener('click', openAdd);
  document.getElementById('compose-close').addEventListener('click', showIndex);
  document.getElementById('mode-link').addEventListener('click', function () { chooseMode('link'); });
  document.getElementById('mode-page').addEventListener('click', function () { chooseMode('page'); });
  document.getElementById('vis-public').addEventListener('click', function () { setPrivate(false); });
  document.getElementById('vis-private').addEventListener('click', function () { setPrivate(true); });
  document.getElementById('show-write').addEventListener('click', function () { setPane('write'); });
  document.getElementById('show-preview').addEventListener('click', function () { setPane('preview'); });

  function closest(event, selector) {
    var node = event.target;
    if (node && !node.closest) node = node.parentElement;
    if (!node || !node.closest) return null;
    return node.closest(selector);
  }

  document.getElementById('toolbar').addEventListener('click', function (event) {
    var button = closest(event, '[data-fmt]');
    if (!button) return;
    var fmt = button.getAttribute('data-fmt');
    if (fmt === 'bold') wrap('**', '**');
    else if (fmt === 'italic') wrap('*', '*');
    else if (fmt === 'h2') prefixLines('## ', /^#{1,6}\s+/);
    else if (fmt === 'h3') prefixLines('### ', /^#{1,6}\s+/);
    else if (fmt === 'link') insertLink();
    else if (fmt === 'code') wrap('`', '`');
    else if (fmt === 'fence') insertFence();
    else if (fmt === 'quote') prefixLines('> ', /^>\s?/);
    else if (fmt === 'list') prefixLines('- ', /^[-*]\s+/);
  });
  document.getElementById('view-index').addEventListener('click', function (event) {
    var button = closest(event, '[data-edit-page]');
    if (!button) return;
    openPage(button.getAttribute('data-edit-page'), button.getAttribute('data-slug'), button.getAttribute('data-ext'));
  });
  document.getElementById('link-form').addEventListener('submit', saveLabEntry);
  document.getElementById('lab-list').addEventListener('click', function (event) {
    var edit = closest(event, '[data-lab-edit]');
    var remove = closest(event, '[data-lab-del]');
    if (edit) {
      openLink(Number(edit.getAttribute('data-lab-edit')));
      return;
    }
    if (!remove) return;
    if (remove.getAttribute('data-confirm') !== '1') {
      remove.setAttribute('data-confirm', '1');
      remove.textContent = 'Confirm';
      return;
    }
    var drop = Number(remove.getAttribute('data-lab-del'));
    putLab(lab.filter(function (_, i) { return i !== drop; }));
  });

  if (location.hash === '#new' || location.hash === '#add') openAdd();
  else if (location.hash === '#add=link') {
    openAdd();
    chooseMode('link');
  } else if (location.hash === '#add=page') {
    openAdd();
    chooseMode('page');
  }
})();
