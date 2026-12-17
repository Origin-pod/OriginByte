'use strict';

(function () {
  var dataNode = document.getElementById('desk-data');
  if (!dataNode) return;
  var data = JSON.parse(dataNode.textContent || '{}');
  var writings = Array.isArray(data.writings) ? data.writings : [];
  var lab = Array.isArray(data.lab) ? data.lab : [];
  var slugLocked = false;
  var slugTouched = false;
  var isPrivate = false;
  var extra = [];
  var editingLab = null;
  var busy = false;

  var titleEl = document.getElementById('title');
  var slugEl = document.getElementById('slug');
  var dateEl = document.getElementById('date');
  var descriptionEl = document.getElementById('description');
  var bodyEl = document.getElementById('body');
  var editorEl = document.getElementById('editor');
  var headingEl = document.getElementById('editor-heading');
  var slugHint = document.getElementById('slug-file');
  var saveStatus = document.getElementById('save-status');
  var labStatus = document.getElementById('lab-status');
  var labTitle = document.getElementById('lab-title');
  var labHref = document.getElementById('lab-href');
  var labBlurb = document.getElementById('lab-blurb');
  var labSubmit = document.getElementById('lab-submit');
  var labCancel = document.getElementById('lab-cancel');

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
    var normalized = String(source || '').replace(/\r\n/g, '\n');
    var text = normalized.replace(/```[^\n]*\n([\s\S]*?)```/g, function (_, code) {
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
    document.getElementById('preview').innerHTML = heading + renderMarkdown(bodyEl.value);
  }

  function showSlugHint() {
    var slug = slugEl.value.trim();
    if (!slug) {
      slugHint.textContent = slugLocked ? '' : 'The slug is filled in from the title until you edit it.';
      return;
    }
    if (!validSlug(slug)) {
      slugHint.textContent = 'Use lowercase letters, numbers, and single hyphens.';
      return;
    }
    slugHint.textContent = 'src/content/blog/' + slug + '.md';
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

  function openEditor() {
    editorEl.hidden = false;
    editorEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function openNew() {
    slugLocked = false;
    slugTouched = false;
    extra = [];
    headingEl.textContent = 'New writing';
    titleEl.value = '';
    slugEl.value = '';
    slugEl.readOnly = false;
    dateEl.value = today();
    descriptionEl.value = '';
    bodyEl.value = '';
    setPrivate(false);
    setPane('write');
    clearStatus(saveStatus);
    showSlugHint();
    updatePreview();
    openEditor();
    titleEl.focus();
  }

  function applyWriting(doc) {
    slugLocked = true;
    slugTouched = true;
    extra = Array.isArray(doc.extra) ? doc.extra : [];
    headingEl.textContent = 'Edit writing';
    titleEl.value = doc.title || '';
    slugEl.value = doc.slug || '';
    slugEl.readOnly = true;
    dateEl.value = doc.date || today();
    descriptionEl.value = doc.description || '';
    bodyEl.value = doc.body || '';
    setPrivate(doc.private === true);
    setPane('write');
    clearStatus(saveStatus);
    showSlugHint();
    updatePreview();
    openEditor();
    bodyEl.focus();
  }

  function findWriting(slug) {
    for (var i = 0; i < writings.length; i++) {
      if (writings[i].slug === slug) return writings[i];
    }
    return null;
  }

  async function openEdit(slug) {
    var local = findWriting(slug);
    var fresh = null;
    try {
      var res = await fetch('/api/void-admin/writing?slug=' + encodeURIComponent(slug), { credentials: 'same-origin' });
      var type = res.headers.get('content-type') || '';
      if (res.ok && type.indexOf('json') !== -1) fresh = await res.json();
    } catch (error) {
      fresh = null;
    }
    var doc = fresh && fresh.slug ? fresh : local;
    if (!doc) return;
    if (!doc.slug) doc.slug = slug;
    applyWriting(doc);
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

  async function saveWriting(event) {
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
      var res = await fetch('/api/void-admin/writing', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          slug: slug,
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
      if (!slugLocked) {
        slugLocked = true;
        slugEl.readOnly = true;
        headingEl.textContent = 'Edit writing';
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
      var edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'textbtn';
      edit.dataset.labEdit = String(index);
      edit.textContent = 'Edit';
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'textbtn';
      remove.dataset.labDel = String(index);
      remove.textContent = 'Delete';
      li.append(main, edit, remove);
      list.append(li);
    });
  }

  function resetLabForm() {
    editingLab = null;
    labTitle.value = '';
    labHref.value = '';
    labBlurb.value = '';
    labSubmit.textContent = 'Add link';
    labCancel.hidden = true;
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
        labStatus.className = 'status err';
        labStatus.textContent = await readError(res);
        return;
      }
      var payload = await res.json();
      lab = Array.isArray(payload.entries) ? payload.entries : entries;
      renderLab();
      resetLabForm();
      labStatus.className = 'status ok';
      labStatus.replaceChildren(commitMessage(payload.commitUrl, payload.unchanged, 'Saved. '));
    } catch (error) {
      labStatus.className = 'status err';
      labStatus.textContent = 'The save did not reach the server.';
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
    if (!title || !href) {
      labStatus.className = 'status err';
      labStatus.textContent = 'Add a title and a URL.';
      return;
    }
    var next = lab.slice();
    if (editingLab === null) {
      next.push({ title: title, blurb: blurb, href: href, group: 'sq', swatch: 'sand', icon: 'plus' });
    } else {
      var previous = Object.assign({}, lab[editingLab], { title: title, blurb: blurb, href: href });
      if (previous.blurb !== lab[editingLab].blurb) delete previous.blurbPlaceholder;
      next[editingLab] = previous;
    }
    putLab(next);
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
  bodyEl.addEventListener('input', updatePreview);
  document.getElementById('editor-form').addEventListener('submit', saveWriting);
  document.getElementById('new-writing').addEventListener('click', openNew);
  document.getElementById('editor-close').addEventListener('click', function () {
    editorEl.hidden = true;
  });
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
  document.getElementById('writing-list').addEventListener('click', function (event) {
    var button = closest(event, '[data-edit]');
    if (!button) return;
    openEdit(button.getAttribute('data-edit'));
  });
  document.getElementById('lab-form').addEventListener('submit', saveLabEntry);
  labCancel.addEventListener('click', function () {
    resetLabForm();
    clearStatus(labStatus);
  });
  document.getElementById('lab-list').addEventListener('click', function (event) {
    var edit = closest(event, '[data-lab-edit]');
    var remove = closest(event, '[data-lab-del]');
    if (edit) {
      var index = Number(edit.getAttribute('data-lab-edit'));
      var entry = lab[index];
      if (!entry) return;
      editingLab = index;
      labTitle.value = entry.title || '';
      labHref.value = entry.href || '';
      labBlurb.value = entry.blurb || '';
      labSubmit.textContent = 'Save link';
      labCancel.hidden = false;
      labTitle.focus();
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

  if (location.hash === '#new') openNew();
  else if (location.hash.indexOf('#edit=') === 0) openEdit(decodeURIComponent(location.hash.slice(6)));
})();
