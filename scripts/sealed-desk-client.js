'use strict';

(function () {
  var dataNode = document.getElementById('desk-data');
  if (!dataNode) return;
  var data = JSON.parse(dataNode.textContent || '{}');
  if (data.mode === 'read') bootRead(data.page || {});
  else bootIndex(data);

  function closest(event, selector) {
    var node = event.target;
    if (node && !node.closest) node = node.parentElement;
    if (!node || !node.closest) return null;
    return node.closest(selector);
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

  function grow(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.max(el.scrollHeight, 280) + 'px';
  }

  function bindToolbar(root, bodyEl, onChange) {
    if (!root || !bodyEl) return;
    root.addEventListener('click', function (event) {
      var button = closest(event, '[data-fmt]');
      if (!button) return;
      var fmt = button.getAttribute('data-fmt');
      if (fmt === 'bold') wrap(bodyEl, '**', '**');
      else if (fmt === 'italic') wrap(bodyEl, '*', '*');
      else if (fmt === 'h2') prefixLines(bodyEl, '## ', /^#{1,6}\s+/);
      else if (fmt === 'h3') prefixLines(bodyEl, '### ', /^#{1,6}\s+/);
      else if (fmt === 'link') insertLink(bodyEl);
      else if (fmt === 'code') wrap(bodyEl, '`', '`');
      else if (fmt === 'quote') prefixLines(bodyEl, '> ', /^>\s?/);
      else if (fmt === 'list') prefixLines(bodyEl, '- ', /^[-*]\s+/);
      if (onChange) onChange();
    });
  }

  function wrap(bodyEl, before, after) {
    var start = bodyEl.selectionStart;
    var end = bodyEl.selectionEnd;
    var selected = bodyEl.value.slice(start, end) || 'text';
    bodyEl.setRangeText(before + selected + after, start, end, 'end');
    var inner = start + before.length;
    bodyEl.setSelectionRange(inner, inner + selected.length);
    bodyEl.focus();
  }

  function insertLink(bodyEl) {
    var start = bodyEl.selectionStart;
    var end = bodyEl.selectionEnd;
    var selected = bodyEl.value.slice(start, end) || 'link text';
    bodyEl.setRangeText('[' + selected + '](https://)', start, end, 'end');
    var urlStart = start + selected.length + 3;
    bodyEl.setSelectionRange(urlStart, urlStart + 8);
    bodyEl.focus();
  }

  function prefixLines(bodyEl, prefix, strip) {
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
  }

  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function slugify(value) {
    return String(value || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  function validSlug(value) {
    return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
  }

  async function readError(res) {
    var type = res.headers.get('content-type') || '';
    if (type.indexOf('json') === -1) return 'The sealed shelves are closed. Enter again, then retry.';
    var payload = await res.json().catch(function () { return {}; });
    return payload.error || ('Save failed (' + res.status + ').');
  }

  // Keep in step with safeEditorReturn in netlify/edge-shared/admin-files.js.
  function safeReturn(value) {
    if (typeof value !== 'string') return '';
    var path = value.trim();
    if (path.length < 2 || path.length > 300) return '';
    if (path.charAt(0) !== '/' || path.charAt(1) === '/') return '';
    if (path.indexOf('\\') !== -1 || path.indexOf('..') !== -1 || path.indexOf('://') !== -1) return '';
    if (path.indexOf('?') !== -1 || path.indexOf('#') !== -1 || path.indexOf('%') !== -1) return '';
    if (/[\u0000-\u001f\s]/.test(path)) return '';
    if (path === '/api/void' || path === '/api/void/') return '/api/void';
    if (path === '/notes/' || path === '/blog/') return path;
    if (/^\/(?:notes|blog)\/(?:[a-z0-9-]+\/)+$/.test(path)) return path;
    return '';
  }

  function editorRoute() {
    var path = location.pathname.length > 1 && location.pathname.charAt(location.pathname.length - 1) === '/'
      ? location.pathname.slice(0, -1)
      : location.pathname;
    var params = new URLSearchParams(location.search);
    return path === '/api/void/edit' || (path === '/api/void' && params.has('edit'));
  }

  function bootRead(page) {
    var titleEl = document.getElementById('title');
    var bodyEl = document.getElementById('body');
    var readEl = document.getElementById('read-view');
    var editEl = document.getElementById('edit-view');
    var pill = document.getElementById('vis-pill');
    var editBtn = document.getElementById('show-edit');
    var saveBtn = document.getElementById('save');
    var backRead = document.getElementById('back-read');
    var backShelves = document.getElementById('back-shelves');
    var status = document.getElementById('save-status');
    var dateEl = document.getElementById('read-date');
    var isPrivate = page.private === true;
    var busy = false;
    var extra = Array.isArray(page.extra) ? page.extra : [];
    var params = new URLSearchParams(location.search);
    var route = editorRoute();
    var returnTo = safeReturn(params.get('from'));
    if (route && !returnTo) returnTo = '/api/void';
    var historyUrl = route ? location.pathname + location.search : location.pathname;
    bodyEl.value = page.body || '';
    grow(bodyEl);

    function returnLabel(href) {
      return href === '/api/void' ? '← Shelves' : '← Back';
    }

    function paintPill() {
      pill.textContent = isPrivate ? 'Private' : 'Public';
      pill.className = isPrivate ? 'pill private' : 'pill';
      document.getElementById('vis-public').setAttribute('aria-pressed', isPrivate ? 'false' : 'true');
      document.getElementById('vis-private').setAttribute('aria-pressed', isPrivate ? 'true' : 'false');
    }

    function show(mode, fromPop) {
      var editing = mode === 'edit';
      readEl.hidden = editing;
      editEl.hidden = !editing;
      editBtn.hidden = editing;
      saveBtn.hidden = !editing;
      if (returnTo) {
        backRead.hidden = true;
        backShelves.hidden = false;
        backShelves.href = returnTo;
        backShelves.textContent = returnLabel(returnTo);
      } else {
        backRead.hidden = !editing;
        backShelves.hidden = editing;
      }
      if (editing) {
        grow(bodyEl);
        if (!fromPop) titleEl.focus();
      } else if (titleEl.value !== (page.title || '') || bodyEl.value !== (page.body || '')) {
        var heading = titleEl.value.trim();
        readEl.innerHTML = (heading ? '<h1>' + escapeHtml(heading) + '</h1>' : '') + renderMarkdown(withoutDuplicateTitle(heading, bodyEl.value));
      }
      if (fromPop) return;
      var state = history.state && history.state.view;
      if (editing && state !== 'edit') history.pushState({ view: 'edit' }, '', historyUrl);
      if (!editing && state === 'edit') history.back();
    }

    paintPill();
    document.getElementById('vis-public').addEventListener('click', function () { isPrivate = false; paintPill(); });
    document.getElementById('vis-private').addEventListener('click', function () { isPrivate = true; paintPill(); });
    editBtn.addEventListener('click', function () { show('edit'); });
    backRead.addEventListener('click', function () {
      if (history.state && history.state.view === 'edit') history.back();
      else show('read', true);
    });
    bodyEl.addEventListener('input', function () { grow(bodyEl); });
    titleEl.addEventListener('input', grow.bind(null, bodyEl));
    bindToolbar(document.getElementById('toolbar'), bodyEl, function () { grow(bodyEl); });
    window.addEventListener('popstate', function (event) {
      show(event.state && event.state.view === 'edit' ? 'edit' : 'read', true);
    });

    editEl.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (busy) return;
      busy = true;
      saveBtn.disabled = true;
      status.className = 'status';
      status.textContent = 'Saving…';
      try {
        if (!page.path) {
          status.className = 'status err';
          status.textContent = 'That file is not editable.';
          return;
        }
        var res = await fetch('/api/void-admin/file', {
          method: 'PUT',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            path: page.path,
            title: titleEl.value,
            date: dateEl ? dateEl.value.trim() : (page.date || ''),
            description: page.description || '',
            private: isPrivate,
            body: bodyEl.value,
            extra: extra,
            create: false,
          }),
        });
        if (!res.ok) {
          status.className = 'status err';
          status.textContent = await readError(res);
          return;
        }
        var payload = await res.json();
        markSaved(status, payload, function () {
          if (returnTo) {
            show('read', true);
            return;
          }
          if (history.state && history.state.view === 'edit') history.back();
          else show('read', true);
        }, returnTo);
      } catch (error) {
        status.className = 'status err';
        status.textContent = 'The save did not reach the server.';
      } finally {
        busy = false;
        saveBtn.disabled = false;
      }
    });

    if (route) {
      history.replaceState({ view: 'edit' }, '', historyUrl);
      show('edit', true);
    } else if (location.hash === '#edit') {
      history.replaceState({ view: 'read' }, '', location.pathname);
      history.pushState({ view: 'edit' }, '', location.pathname);
      show('edit', true);
    } else {
      history.replaceState({ view: 'read' }, '', location.pathname);
    }
  }

  function markSaved(node, payload, onRead, returnHref) {
    node.className = 'status ok';
    node.replaceChildren();
    if (payload && payload.unchanged) {
      node.append('Nothing changed.');
      return;
    }
    node.append('Saved · deploying in ~1m');
    if (onRead) {
      node.append(' · ');
      var read = document.createElement('button');
      read.type = 'button';
      read.className = 'textbtn';
      read.textContent = 'Back to Read';
      read.addEventListener('click', onRead);
      node.append(read);
    }
    node.append(' · ');
    var shelves = document.createElement('a');
    shelves.href = returnHref || '/api/void';
    shelves.textContent = returnHref && returnHref !== '/api/void' ? 'Back' : 'Back to Shelves';
    node.append(shelves);
  }

  function bootIndex(desk) {
    var folders = Array.isArray(desk.folders) ? desk.folders : [];
    var lab = Array.isArray(desk.lab) ? desk.lab : [];
    var folderEl = document.getElementById('folder');
    var titleEl = document.getElementById('title');
    var slugEl = document.getElementById('slug');
    var dateEl = document.getElementById('date');
    var descriptionEl = document.getElementById('description');
    var bodyEl = document.getElementById('body');
    var slugHint = document.getElementById('slug-file');
    var saveStatus = document.getElementById('save-status');
    var labStatus = document.getElementById('lab-status');
    var pageRead = document.getElementById('page-read');
    var slugLocked = false;
    var slugTouched = false;
    var isPrivate = false;
    var extra = [];
    var editingLab = null;
    var busy = false;
    var applying = false;

    function folderPrivate(id) {
      var option = folderEl.querySelector('option[value="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
      if (option) return option.getAttribute('data-private') === 'true';
      for (var i = 0; i < folders.length; i++) {
        if (folders[i].id === id) return folders[i].private === true;
      }
      return false;
    }

    function paintPill() {
      var pill = document.getElementById('page-pill');
      pill.textContent = isPrivate ? 'Private' : 'Public';
      pill.className = isPrivate ? 'pill private' : 'pill';
      document.getElementById('vis-public').setAttribute('aria-pressed', isPrivate ? 'false' : 'true');
      document.getElementById('vis-private').setAttribute('aria-pressed', isPrivate ? 'true' : 'false');
    }

    function setPrivate(value) {
      isPrivate = value === true;
      paintPill();
    }

    function showSlugHint() {
      var folder = folderEl.value;
      var slug = slugEl.value.trim();
      if (!slug) {
        slugHint.textContent = '';
        return;
      }
      if (!validSlug(slug)) {
        slugHint.textContent = 'Use lowercase letters, numbers, and single hyphens.';
        return;
      }
      slugHint.textContent = folder === 'writings'
        ? 'src/content/blog/' + slug + '.md'
        : 'src/content/docs/notes/' + folder + '/' + slug + '.md';
    }

    function syncFolder() {
      var writings = folderEl.value === 'writings';
      document.getElementById('date-wrap').hidden = !writings;
      document.getElementById('slug-wrap').hidden = slugLocked;
      if (!slugLocked) setPrivate(folderPrivate(folderEl.value));
      showSlugHint();
    }

    function renderPreview() {
      var heading = titleEl.value.trim();
      pageRead.innerHTML = (heading ? '<h1>' + escapeHtml(heading) + '</h1>' : '') + renderMarkdown(withoutDuplicateTitle(heading, bodyEl.value));
    }

    function setDocMode(mode) {
      var editing = mode !== 'read';
      pageRead.hidden = editing;
      bodyEl.hidden = !editing;
      document.getElementById('toolbar').hidden = !editing;
      document.getElementById('show-read').setAttribute('aria-pressed', editing ? 'false' : 'true');
      document.getElementById('show-edit').setAttribute('aria-pressed', editing ? 'true' : 'false');
      if (!editing) renderPreview();
      else grow(bodyEl);
    }

    function apply(state) {
      applying = true;
      var view = state && state.view ? state.view : 'index';
      document.getElementById('view-index').hidden = view !== 'index';
      document.getElementById('view-compose').hidden = view === 'index';
      document.getElementById('add-open').hidden = view !== 'index';
      document.getElementById('compose-choose').hidden = view !== 'choose';
      document.getElementById('link-form').hidden = view !== 'link';
      document.getElementById('page-form').hidden = view !== 'page';
      if (view === 'page') {
        setDocMode(state.doc === 'read' ? 'read' : 'edit');
        grow(bodyEl);
      }
      applying = false;
      window.scrollTo(0, 0);
    }

    function push(state) {
      var depth = ((history.state && history.state.depth) || 0) + 1;
      var next = Object.assign({ depth: depth }, state);
      history.pushState(next, '', location.pathname);
      apply(next);
    }

    function goBack() {
      if (history.state && history.state.depth) history.back();
      else apply({ view: 'index', depth: 0 });
    }

    function resetLinkForm() {
      editingLab = null;
      document.getElementById('lab-title').value = '';
      document.getElementById('lab-href').value = '';
      document.getElementById('lab-blurb').value = '';
      document.getElementById('lab-category').value = 'Resources';
      document.getElementById('lab-on-lab').checked = false;
      setLabVisibility(false);
      labStatus.textContent = '';
      labStatus.className = 'status';
    }

    function openAdd() {
      slugLocked = false;
      slugTouched = false;
      extra = [];
      folderEl.disabled = false;
      folderEl.value = 'writings';
      titleEl.value = '';
      slugEl.value = '';
      slugEl.readOnly = false;
      dateEl.value = today();
      descriptionEl.value = '';
      bodyEl.value = '';
      saveStatus.textContent = '';
      saveStatus.className = 'status';
      resetLinkForm();
      syncFolder();
      setDocMode('edit');
      push({ view: 'choose' });
    }

    titleEl.addEventListener('input', function () {
      if (!slugLocked && !slugTouched) slugEl.value = slugify(titleEl.value);
      showSlugHint();
      if (!pageRead.hidden) renderPreview();
    });
    slugEl.addEventListener('input', function () {
      if (!slugLocked) slugTouched = true;
      showSlugHint();
    });
    folderEl.addEventListener('change', syncFolder);
    bodyEl.addEventListener('input', function () { grow(bodyEl); });
    document.getElementById('vis-public').addEventListener('click', function () { setPrivate(false); });
    document.getElementById('vis-private').addEventListener('click', function () { setPrivate(true); });
    document.getElementById('show-read').addEventListener('click', function () {
      setDocMode('read');
      var state = history.state || {};
      if (state.view === 'page' && state.doc !== 'read') {
        history.pushState(Object.assign({}, state, { doc: 'read', depth: (state.depth || 0) + 1 }), '', location.pathname);
      }
    });
    document.getElementById('show-edit').addEventListener('click', function () {
      setDocMode('edit');
      var state = history.state || {};
      if (state.view === 'page' && state.doc === 'read') history.back();
    });
    document.getElementById('add-open').addEventListener('click', openAdd);
    document.getElementById('compose-back').addEventListener('click', goBack);
    document.getElementById('page-back').addEventListener('click', goBack);
    document.getElementById('link-back').addEventListener('click', goBack);
    document.getElementById('mode-link').addEventListener('click', function () {
      if (editingLab === null) resetLinkForm();
      push({ view: 'link' });
    });
    document.getElementById('mode-page').addEventListener('click', function () {
      syncFolder();
      setDocMode('edit');
      push({ view: 'page', doc: 'edit' });
      titleEl.focus();
    });
    bindToolbar(document.getElementById('toolbar'), bodyEl, function () { grow(bodyEl); });

    document.getElementById('page-form').addEventListener('submit', async function (event) {
      event.preventDefault();
      if (busy) return;
      var slug = slugEl.value.trim();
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
            folder: folderEl.value,
            slug: slug,
            ext: 'md',
            title: titleEl.value,
            date: dateEl.value.trim(),
            description: descriptionEl.value,
            private: isPrivate,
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
        slugLocked = true;
        slugEl.readOnly = true;
        folderEl.disabled = true;
        syncFolder();
        markSaved(saveStatus, payload, function () { setDocMode('read'); });
        var shelvesLink = saveStatus.querySelector('a[href="/api/void"]');
        if (shelvesLink) {
          shelvesLink.addEventListener('click', function (click) {
            click.preventDefault();
            var depth = (history.state && history.state.depth) || 0;
            if (depth > 0) history.go(-depth);
            else apply({ view: 'index', depth: 0 });
          });
        }
      } catch (error) {
        saveStatus.className = 'status err';
        saveStatus.textContent = 'The save did not reach the server.';
      } finally {
        busy = false;
        document.getElementById('save').disabled = false;
      }
    });

    function categoryKey(category) {
      return String(category || '')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    }

    function labCategories() {
      var seen = {};
      var list = [];
      lab.forEach(function (entry) {
        var label = String(entry.category || '').trim();
        if (!label || seen[label]) return;
        seen[label] = true;
        list.push(label);
      });
      list.sort(function (a, b) { return a.localeCompare(b); });
      return list;
    }

    function setLabVisibility(isPrivate) {
      document.getElementById('lab-vis-public').setAttribute('aria-pressed', isPrivate ? 'false' : 'true');
      document.getElementById('lab-vis-private').setAttribute('aria-pressed', isPrivate ? 'true' : 'false');
    }

    function labVisibilityPrivate() {
      return document.getElementById('lab-vis-private').getAttribute('aria-pressed') === 'true';
    }

    function refreshCategoryList() {
      var dataList = document.getElementById('lab-category-list');
      if (!dataList) return;
      dataList.replaceChildren();
      labCategories().forEach(function (label) {
        var option = document.createElement('option');
        option.value = label;
        dataList.append(option);
      });
    }

    function renderLabFilter() {
      var host = document.getElementById('lab-filter');
      var section = document.getElementById('lab-list') && document.getElementById('lab-list').parentElement;
      var cats = labCategories();
      if (!cats.length) {
        if (host) host.remove();
        return;
      }
      if (!host && section) {
        host = document.createElement('div');
        host.className = 'chips';
        host.id = 'lab-filter';
        host.setAttribute('role', 'group');
        host.setAttribute('aria-label', 'Filter links by category');
        section.insertBefore(host, document.getElementById('lab-list'));
      }
      if (!host) return;
      var current = host.querySelector('button[aria-pressed="true"]');
      var selected = current ? current.getAttribute('data-lab-filter') : 'all';
      if (selected !== 'all' && cats.every(function (label) { return categoryKey(label) !== selected; })) {
        selected = 'all';
      }
      host.replaceChildren();
      function addChip(value, label) {
        var button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('data-lab-filter', value);
        button.setAttribute('aria-pressed', value === selected ? 'true' : 'false');
        button.textContent = label;
        host.append(button);
      }
      addChip('all', 'All');
      cats.forEach(function (label) { addChip(categoryKey(label), label); });
      applyLabFilter(selected);
    }

    function applyLabFilter(selected) {
      var value = selected || 'all';
      var list = document.getElementById('lab-list');
      if (!list) return;
      Array.prototype.forEach.call(list.children, function (li) {
        var cat = li.getAttribute('data-cat') || '_';
        li.hidden = !(value === 'all' || cat === value);
      });
      var host = document.getElementById('lab-filter');
      if (!host) return;
      Array.prototype.forEach.call(host.querySelectorAll('button'), function (button) {
        button.setAttribute('aria-pressed', button.getAttribute('data-lab-filter') === value ? 'true' : 'false');
      });
    }

    function renderLab() {
      var list = document.getElementById('lab-list');
      list.replaceChildren();
      lab.forEach(function (entry, index) {
        var li = document.createElement('li');
        var category = String(entry.category || '').trim();
        li.setAttribute('data-cat', categoryKey(category) || '_');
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
        meta.className = 'when';
        meta.textContent = category;
        var vis = document.createElement('span');
        vis.className = entry.visibility === 'private' ? 'badge private' : 'badge';
        vis.textContent = entry.visibility === 'private' ? 'Private' : 'Public';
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
        li.append(main, meta, vis, edit, remove);
        list.append(li);
      });
      var count = document.getElementById('lab-count') || list.parentElement.querySelector('.count');
      if (count) count.textContent = String(lab.length);
      refreshCategoryList();
      renderLabFilter();
    }

    async function putLab(entries) {
      if (busy) return;
      busy = true;
      document.getElementById('lab-submit').disabled = true;
      var statusNode = document.getElementById('view-compose').hidden
        ? document.getElementById('lab-index-status')
        : labStatus;
      statusNode.className = 'status';
      statusNode.textContent = 'Saving…';
      try {
        var res = await fetch('/api/void-admin/lab', {
          method: 'PUT',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ entries: entries }),
        });
        if (!res.ok) {
          statusNode.className = 'status err';
          statusNode.textContent = await readError(res);
          return;
        }
        var payload = await res.json();
        lab = Array.isArray(payload.entries) ? payload.entries : entries;
        renderLab();
        markSaved(statusNode, payload, null);
        var link = statusNode.querySelector('a[href="/api/void"]');
        if (link && !document.getElementById('view-compose').hidden) {
          link.addEventListener('click', function (click) {
            click.preventDefault();
            var depth = (history.state && history.state.depth) || 0;
            if (depth > 0) history.go(-depth);
            else apply({ view: 'index', depth: 0 });
          });
        }
      } catch (error) {
        statusNode.className = 'status err';
        statusNode.textContent = 'The save did not reach the server.';
      } finally {
        busy = false;
        document.getElementById('lab-submit').disabled = false;
      }
    }

    document.getElementById('lab-vis-public').addEventListener('click', function () { setLabVisibility(false); });
    document.getElementById('lab-vis-private').addEventListener('click', function () { setLabVisibility(true); });

    document.getElementById('link-form').addEventListener('submit', function (event) {
      event.preventDefault();
      var title = document.getElementById('lab-title').value.trim();
      var href = document.getElementById('lab-href').value.trim();
      var blurb = document.getElementById('lab-blurb').value.trim();
      var category = document.getElementById('lab-category').value.trim();
      var visibility = labVisibilityPrivate() ? 'private' : 'public';
      var onLab = document.getElementById('lab-on-lab').checked;
      if (!title || !href) {
        labStatus.className = 'status err';
        labStatus.textContent = 'Add a title and a URL.';
        return;
      }
      var next = lab.slice();
      if (editingLab === null) {
        next.push({
          title: title,
          blurb: blurb,
          href: href,
          category: category,
          visibility: visibility,
          lab: onLab,
        });
      } else {
        next[editingLab] = Object.assign({}, lab[editingLab], {
          title: title,
          blurb: blurb,
          href: href,
          category: category,
          visibility: visibility,
          lab: onLab,
        });
      }
      putLab(next);
    });

    document.getElementById('lab-list').addEventListener('click', function (event) {
      var edit = closest(event, '[data-lab-edit]');
      var remove = closest(event, '[data-lab-del]');
      if (edit) {
        var index = Number(edit.getAttribute('data-lab-edit'));
        var entry = lab[index];
        if (!entry) return;
        editingLab = index;
        document.getElementById('lab-title').value = entry.title || '';
        document.getElementById('lab-href').value = entry.href || '';
        document.getElementById('lab-blurb').value = entry.blurb || '';
        document.getElementById('lab-category').value = entry.category || '';
        setLabVisibility(entry.visibility === 'private');
        document.getElementById('lab-on-lab').checked = entry.lab === true;
        push({ view: 'link' });
        return;
      }
      if (!remove) return;
      if (remove.getAttribute('data-confirm') !== '1') {
        remove.setAttribute('data-confirm', '1');
        remove.textContent = 'Confirm';
        return;
      }
      putLab(lab.filter(function (_, i) { return i !== Number(remove.getAttribute('data-lab-del')); }));
    });

    document.getElementById('view-index').addEventListener('click', async function (event) {
      var filter = closest(event, '[data-lab-filter]');
      if (filter) {
        applyLabFilter(filter.getAttribute('data-lab-filter') || 'all');
        return;
      }
      var button = closest(event, '[data-folder-private]');
      if (!button) return;
      event.preventDefault();
      if (busy) return;
      var folder = button.getAttribute('data-folder');
      var nextPrivate = button.getAttribute('data-folder-private') === 'true';
      var statusNode = document.getElementById('folder-status');
      busy = true;
      statusNode.className = 'status';
      statusNode.textContent = 'Saving…';
      try {
        var res = await fetch('/api/void-admin/folders', {
          method: 'PUT',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ folder: folder, private: nextPrivate }),
        });
        if (!res.ok) {
          statusNode.className = 'status err';
          statusNode.textContent = await readError(res);
          return;
        }
        var payload = await res.json();
        var group = button.parentElement;
        group.querySelectorAll('button').forEach(function (item) {
          item.setAttribute('aria-pressed', item === button ? 'true' : 'false');
        });
        var option = folderEl.querySelector('option[value="' + (window.CSS && CSS.escape ? CSS.escape(folder) : folder) + '"]');
        if (option) option.setAttribute('data-private', nextPrivate ? 'true' : 'false');
        folders.forEach(function (item) {
          if (item.id === folder) item.private = nextPrivate;
        });
        markSaved(statusNode, payload, null);
      } catch (error) {
        statusNode.className = 'status err';
        statusNode.textContent = 'The save did not reach the server.';
      } finally {
        busy = false;
      }
    });

    window.addEventListener('popstate', function (event) {
      if (applying) return;
      apply(event.state || { view: 'index', depth: 0 });
    });

    if (!history.state || !history.state.view) history.replaceState({ view: 'index', depth: 0 }, '', location.pathname);
    else apply(history.state);
    if (location.hash === '#new' || location.hash === '#add' || location.hash === '#add=page' || location.hash === '#add=link') {
      history.replaceState({ view: 'index', depth: 0 }, '', location.pathname);
      openAdd();
      if (location.hash === '#add=page') {
        syncFolder();
        push({ view: 'page', doc: 'edit' });
      } else if (location.hash === '#add=link') push({ view: 'link' });
    }
  }
})();
