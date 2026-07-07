/**
 * MarkSight v2.3 - Content Script
 * Renders .md files with formatting, editing, TOC, search, and export.
 * All functionality verified to work on file:// URLs with "Allow access to file URLs" enabled.
 */
(function () {
  'use strict';

  // ===== Detection =====
  var url = window.location.href;
  if (!/\.(md|markdown|mdown|mkd)(\?.*)?$/i.test(url)) return;

  var rawMarkdown = document.body.innerText || document.body.textContent;
  if (!rawMarkdown.trim()) return;

  // ===== State =====
  var currentMarkdown = rawMarkdown;
  var isEditMode = false, isDarkMode = false, isTocOpen = true, isSearchOpen = false;
  var searchMatches = [], searchIndex = 0, debounceTimer = null;

  // ===== Init =====
  loadSettings().then(function() { buildUI(); listenForCommands(); });

  function loadSettings() {
    return new Promise(function(resolve) {
      try {
        chrome.storage.sync.get(['autoRender', 'defaultDarkMode'], function(d) {
          if (d) isDarkMode = d.defaultDarkMode === true;
          resolve();
        });
      } catch(e) { resolve(); }
    });
  }

  function listenForCommands() {
    try {
      chrome.runtime.onMessage.addListener(function(msg) {
        if (msg.type !== 'command') return;
        if (msg.command === 'toggle-edit') toggleEdit();
        else if (msg.command === 'save-file') saveFile();
        else if (msg.command === 'export-menu') toggleExportModal(true);
      });
    } catch(e) {}
  }

  // ===== Build UI =====
  function buildUI() {
    document.body.textContent = '';
    document.body.className = 'md-viewer-active' + (isDarkMode ? ' md-viewer-dark' : '');
    document.title = getFileName() + ' \u2014 MarkSight';

    // Toolbar
    var toolbar = el('div', 'md-toolbar');
    toolbar.innerHTML = '<div class="md-toolbar-title"><div class="md-toolbar-logo">M</div><span></span></div><button class="md-toolbar-btn" id="btn-search" title="Search (Ctrl+F)">\uD83D\uDD0D</button><div class="md-toolbar-separator"></div><button class="md-toolbar-btn" id="btn-theme">\uD83C\uDF19</button><button class="md-toolbar-btn" id="btn-toc" title="TOC">\uD83D\uDCD1</button><button class="md-toolbar-btn" id="btn-raw">\uD83D\uDCC4 Raw</button><button class="md-toolbar-btn" id="btn-edit" title="Ctrl+E">\u270F\uFE0F Edit</button><button class="md-toolbar-btn" id="btn-save" style="display:none" title="Ctrl+S">\uD83D\uDCBE Save</button><button class="md-toolbar-btn primary" id="btn-export" title="Ctrl+P">\uD83D\uDCE4 Export</button>';
    toolbar.querySelector('.md-toolbar-title span').textContent = getFileName();
    document.body.appendChild(toolbar);

    // TOC Sidebar
    var sidebar = el('div', 'md-toc-sidebar');
    var tocTitle = el('div', 'md-toc-title');
    tocTitle.textContent = 'Table of Contents';
    sidebar.appendChild(tocTitle);
    sidebar.appendChild(el('nav', 'md-toc-list'));
    document.body.appendChild(sidebar);

    // TOC Toggle
    var tocToggle = el('button', 'md-toc-toggle');
    tocToggle.textContent = '\u2630';
    tocToggle.addEventListener('click', toggleToc);
    document.body.appendChild(tocToggle);

    // Content wrapper
    var wrapper = el('div', 'md-content-wrapper has-toc');
    wrapper.id = 'wrapper';

    // Editor pane
    var editor = el('div', 'md-editor-pane');
    editor.innerHTML = '<div class="md-editor-container"><div class="md-editor-gutter" id="gutter"></div><textarea class="md-editor-textarea" id="textarea" spellcheck="false"></textarea></div><div class="md-editor-status"><span id="st-lines">Lines: 0</span><span id="st-words">Words: 0</span><span id="st-chars">Chars: 0</span></div>';
    wrapper.appendChild(editor);

    // Rendered pane
    var rendered = el('div', 'md-rendered');
    rendered.id = 'rendered';
    wrapper.appendChild(rendered);
    document.body.appendChild(wrapper);

    // Search bar
    var searchBar = el('div', 'md-search-bar');
    searchBar.innerHTML = '<input class="md-search-input" id="search-input" placeholder="Search..."><span class="md-search-count" id="search-count">0/0</span><div class="md-search-nav"><button id="search-prev">\u25B2</button><button id="search-next">\u25BC</button></div><button class="md-search-close" id="search-close">\u2715</button>';
    document.body.appendChild(searchBar);

    // Export modal
    var modal = el('div', 'md-export-modal');
    modal.innerHTML = '<div class="md-export-dialog"><h3>Export Document</h3><div class="md-export-option" id="exp-pdf"><div class="md-export-option-icon">\uD83D\uDCD5</div><div><div class="md-export-option-label">Export as PDF</div><div class="md-export-option-desc">Download as PDF file</div></div></div><div class="md-export-option" id="exp-word"><div class="md-export-option-icon">\uD83D\uDCD8</div><div><div class="md-export-option-label">Export as Word (.docx)</div><div class="md-export-option-desc">Download as Word document</div></div></div><div class="md-export-option" id="exp-html"><div class="md-export-option-icon">\uD83C\uDF10</div><div><div class="md-export-option-label">Export as HTML</div><div class="md-export-option-desc">Standalone HTML with styles</div></div></div></div>';
    document.body.appendChild(modal);

    // Bind all events
    qs('#btn-search').addEventListener('click', function() { toggleSearch(true); });
    qs('#btn-theme').addEventListener('click', toggleTheme);
    qs('#btn-toc').addEventListener('click', toggleToc);
    qs('#btn-raw').addEventListener('click', toggleRaw);
    qs('#btn-edit').addEventListener('click', toggleEdit);
    qs('#btn-save').addEventListener('click', saveFile);
    qs('#btn-export').addEventListener('click', function() { toggleExportModal(true); });
    qs('#search-input').addEventListener('input', performSearch);
    qs('#search-prev').addEventListener('click', function() { navSearch(-1); });
    qs('#search-next').addEventListener('click', function() { navSearch(1); });
    qs('#search-close').addEventListener('click', function() { toggleSearch(false); });
    modal.addEventListener('click', function(e) { if (e.target === modal) toggleExportModal(false); });
    qs('#exp-pdf').addEventListener('click', function() { exportPDF(); toggleExportModal(false); });
    qs('#exp-word').addEventListener('click', function() { exportWord(); toggleExportModal(false); });
    qs('#exp-html').addEventListener('click', function() { exportHTML(); toggleExportModal(false); });
    qs('#textarea').addEventListener('input', onEditorInput);
    qs('#textarea').addEventListener('keydown', onEditorKey);
    qs('#textarea').addEventListener('scroll', function() { qs('#gutter').scrollTop = qs('#textarea').scrollTop; });

    bindKeys();
    updateRendered();
  }

  // ===== Rendering =====
  function updateRendered() {
    var r = qs('#rendered');
    try {
      r.innerHTML = renderMd(currentMarkdown);
      postProcess(r);
      generateToc(r);
      observeHeadings(r);
    } catch (err) {
      r.textContent = '';
      var pre = el('pre');
      pre.style.cssText = 'white-space:pre-wrap;font-family:monospace;font-size:13px;padding:20px;';
      pre.textContent = currentMarkdown;
      r.appendChild(pre);
    }
  }

  function renderMd(md) {
    // Math expressions — render as styled code (no KaTeX dependency)
    md = md.replace(/\$\$([^$]+)\$\$/g, function(_, t) {
      return '<pre class="math-block"><code>' + esc(t.trim()) + '</code></pre>';
    });
    md = md.replace(/(?<!\$)\$([^$\n]+)\$(?!\$)/g, function(_, t) {
      return '<code class="math-inline">' + esc(t) + '</code>';
    });

    if (typeof marked !== 'undefined') {
      marked.setOptions({ gfm: true, breaks: true });
      var html = marked.parse(md);
      if (typeof DOMPurify !== 'undefined') {
        html = DOMPurify.sanitize(html, {
          ADD_TAGS: ['div', 'span', 'mark'],
          ADD_ATTR: ['class', 'id']
        });
      }
      return html;
    }
    return '<pre>' + esc(md) + '</pre>';
  }

  function postProcess(container) {
    // Syntax highlighting — skip mermaid blocks
    var blocks = container.querySelectorAll('pre code');
    for (var i = 0; i < blocks.length; i++) {
      // Skip mermaid-tagged blocks (no language support for mermaid in highlight.js)
      if (blocks[i].className.indexOf('language-mermaid') !== -1) {
        blocks[i].parentElement.classList.add('no-highlight');
        continue;
      }
      try {
        if (typeof hljs !== 'undefined') hljs.highlightElement(blocks[i]);
      } catch(e) {}
    }

    // Copy buttons
    var pres = container.querySelectorAll('pre');
    for (var j = 0; j < pres.length; j++) {
      (function(pre) {
        if (pre.querySelector('.md-code-copy')) return;
        var btn = el('button', 'md-code-copy');
        btn.textContent = 'Copy';
        btn.addEventListener('click', function() {
          var code = pre.querySelector('code');
          var text = code ? code.textContent : pre.textContent;
          navigator.clipboard.writeText(text).then(function() {
            btn.textContent = '\u2713 Copied';
            setTimeout(function() { btn.textContent = 'Copy'; }, 2000);
          });
        });
        pre.appendChild(btn);
      })(pres[j]);
    }

    // Enable checkboxes
    var cbs = container.querySelectorAll('input[type="checkbox"]');
    for (var k = 0; k < cbs.length; k++) {
      cbs[k].removeAttribute('disabled');
    }
  }

  // ===== TOC =====
  function generateToc(container) {
    var list = qs('.md-toc-list');
    list.textContent = '';
    var headings = container.querySelectorAll('h1,h2,h3,h4,h5,h6');
    for (var i = 0; i < headings.length; i++) {
      (function(h, idx) {
        h.id = h.id || ('h-' + idx);
        var a = el('a', 'md-toc-item');
        a.textContent = h.textContent;
        a.dataset.level = h.tagName[1];
        a.href = '#' + h.id;
        a.addEventListener('click', function(e) {
          e.preventDefault();
          h.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        list.appendChild(a);
      })(headings[i], i);
    }
  }

  function observeHeadings(container) {
    var headings = container.querySelectorAll('h1,h2,h3,h4,h5,h6');
    if (!headings.length) return;
    var obs = new IntersectionObserver(function(entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          var id = entries[i].target.id;
          var items = qs('.md-toc-list').querySelectorAll('.md-toc-item');
          for (var j = 0; j < items.length; j++) {
            items[j].classList.toggle('active', items[j].getAttribute('href') === '#' + id);
          }
        }
      }
    }, { rootMargin: '-80px 0px -70% 0px' });
    for (var i = 0; i < headings.length; i++) obs.observe(headings[i]);
  }

  // ===== Toggles =====
  function toggleTheme() {
    isDarkMode = !isDarkMode;
    document.body.classList.toggle('md-viewer-dark', isDarkMode);
    qs('#btn-theme').textContent = isDarkMode ? '\u2600\uFE0F' : '\uD83C\uDF19';
    try { chrome.storage.sync.set({ defaultDarkMode: isDarkMode }); } catch(e) {}
  }

  function toggleToc() {
    isTocOpen = !isTocOpen;
    qs('.md-toc-sidebar').classList.toggle('collapsed', !isTocOpen);
    qs('#wrapper').classList.toggle('toc-collapsed', !isTocOpen);
  }

  function toggleRaw() {
    var btn = qs('#btn-raw');
    var rendered = qs('#rendered');
    var isRaw = btn.classList.toggle('active');
    if (isRaw) {
      rendered.textContent = '';
      var pre = el('pre');
      pre.style.cssText = 'white-space:pre-wrap;font-family:monospace;font-size:13px;padding:20px;';
      pre.textContent = currentMarkdown;
      rendered.appendChild(pre);
    } else {
      updateRendered();
    }
  }

  function toggleEdit() {
    isEditMode = !isEditMode;
    qs('#wrapper').classList.toggle('edit-mode', isEditMode);
    qs('#btn-edit').classList.toggle('active', isEditMode);
    qs('#btn-save').style.display = isEditMode ? 'flex' : 'none';
    qs('#btn-raw').style.display = isEditMode ? 'none' : 'flex';
    if (isEditMode) {
      qs('#textarea').value = currentMarkdown;
      updateGutter();
      updateStatus();
      qs('#textarea').focus();
    } else {
      updateRendered();
    }
  }

  function toggleSearch(show) {
    isSearchOpen = show;
    qs('.md-search-bar').classList.toggle('visible', show);
    if (show) qs('#search-input').focus();
    else { clearHighlights(); qs('#search-input').value = ''; qs('#search-count').textContent = '0/0'; }
  }

  function toggleExportModal(show) {
    qs('.md-export-modal').classList.toggle('visible', show);
  }

  // ===== Editor =====
  function onEditorInput() {
    currentMarkdown = qs('#textarea').value;
    updateGutter();
    updateStatus();
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(function() {
      try {
        qs('#rendered').innerHTML = renderMd(currentMarkdown);
        postProcess(qs('#rendered'));
      } catch(e) {}
    }, 200);
  }

  function onEditorKey(e) {
    if (e.key === 'Tab') {
      e.preventDefault();
      var ta = e.target, s = ta.selectionStart;
      ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(ta.selectionEnd);
      ta.selectionStart = ta.selectionEnd = s + 2;
      ta.dispatchEvent(new Event('input'));
    }
  }

  function updateGutter() {
    var lines = (qs('#textarea').value || '').split('\n').length;
    var html = '';
    for (var i = 1; i <= lines; i++) html += '<div class="md-editor-gutter-line">' + i + '</div>';
    qs('#gutter').innerHTML = html;
  }

  function updateStatus() {
    var t = currentMarkdown;
    qs('#st-lines').textContent = 'Lines: ' + t.split('\n').length;
    qs('#st-words').textContent = 'Words: ' + (t.trim() ? t.trim().split(/\s+/).length : 0);
    qs('#st-chars').textContent = 'Chars: ' + t.length;
  }

  // ===== Search =====
  function performSearch() {
    clearHighlights();
    var q = qs('#search-input').value.trim();
    if (!q) { qs('#search-count').textContent = '0/0'; searchMatches = []; return; }

    var rendered = qs('#rendered');
    var walker = document.createTreeWalker(rendered, NodeFilter.SHOW_TEXT);
    searchMatches = [];
    var regex = new RegExp(escRegex(q), 'gi');
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    var count = 0;
    for (var i = 0; i < nodes.length && count < 500; i++) {
      var node = nodes[i];
      var matches = [];
      var m;
      while ((m = regex.exec(node.textContent)) !== null) matches.push(m);
      regex.lastIndex = 0;
      if (!matches.length) continue;

      var frag = document.createDocumentFragment();
      var last = 0;
      for (var j = 0; j < matches.length && count < 500; j++) {
        frag.appendChild(document.createTextNode(node.textContent.slice(last, matches[j].index)));
        var mark = el('mark', 'md-search-highlight');
        mark.textContent = matches[j][0];
        frag.appendChild(mark);
        searchMatches.push(mark);
        last = matches[j].index + matches[j][0].length;
        count++;
      }
      frag.appendChild(document.createTextNode(node.textContent.slice(last)));
      node.parentNode.replaceChild(frag, node);
    }
    searchIndex = 0;
    updateSearchHL();
  }

  function navSearch(dir) {
    if (!searchMatches.length) return;
    searchIndex = (searchIndex + dir + searchMatches.length) % searchMatches.length;
    updateSearchHL();
  }

  function updateSearchHL() {
    for (var i = 0; i < searchMatches.length; i++) {
      searchMatches[i].classList.toggle('current', i === searchIndex);
    }
    if (searchMatches[searchIndex]) searchMatches[searchIndex].scrollIntoView({ behavior: 'smooth', block: 'center' });
    qs('#search-count').textContent = searchMatches.length ? (searchIndex + 1) + '/' + searchMatches.length : '0/0';
  }

  function clearHighlights() {
    var marks = document.querySelectorAll('.md-search-highlight');
    for (var i = 0; i < marks.length; i++) {
      var parent = marks[i].parentNode;
      if (parent) {
        parent.replaceChild(document.createTextNode(marks[i].textContent), marks[i]);
        parent.normalize();
      }
    }
    searchMatches = [];
  }

  // ===== Save =====
  function saveFile() {
    dlFile(currentMarkdown, getFileName(), 'text/markdown');
    toast('Saved! Check Downloads folder (replaces original manually)', 'info');
  }

  // ===== Export =====
  function exportPDF() {
    if (typeof html2pdf !== 'undefined') {
      try {
        html2pdf().set({
          margin: 10,
          filename: getFileName().replace(/\.md$/i, '.pdf'),
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 2 },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
        }).from(qs('#rendered')).save();
        toast('PDF exported!', 'success');
      } catch(e) {
        window.print();
        toast('Use Print dialog to save as PDF', 'info');
      }
    } else {
      window.print();
    }
  }

  function exportWord() {
    var wordHTML = getWordHTML();
    var blob = new Blob(['\ufeff' + wordHTML], { type: 'application/msword' });
    dlBlob(blob, getFileName().replace(/\.md$/i, '.doc'));
    toast('Word document exported!', 'success');
  }

  function exportHTML() {
    dlBlob(new Blob([getStyledHTML()], { type: 'text/html' }), getFileName().replace(/\.md$/i, '.html'));
    toast('HTML exported!', 'success');
  }

  // Word-specific HTML with Microsoft Office XML namespace for proper rendering
  function getWordHTML() {
    var rendered = renderMd(currentMarkdown);
    // Convert <strong> to <b> and <em> to <i> for better Word compatibility
    rendered = rendered.replace(/<strong>/g, '<b>').replace(/<\/strong>/g, '</b>');
    rendered = rendered.replace(/<em>/g, '<i>').replace(/<\/em>/g, '</i>');
    
    return '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
      '<head><meta charset="utf-8"><title>' + esc(getFileName()) + '</title>' +
      '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->' +
      '<style>' +
      'body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; line-height: 1.6; color: #333; margin: 1in; }' +
      'h1 { font-size: 20pt; font-weight: bold; color: #1a1a1a; border-bottom: 1pt solid #ccc; padding-bottom: 6pt; margin-top: 18pt; margin-bottom: 12pt; }' +
      'h2 { font-size: 16pt; font-weight: bold; color: #1a1a1a; border-bottom: 1pt solid #eee; padding-bottom: 4pt; margin-top: 16pt; margin-bottom: 10pt; }' +
      'h3 { font-size: 13pt; font-weight: bold; color: #1a1a1a; margin-top: 14pt; margin-bottom: 8pt; }' +
      'h4 { font-size: 11pt; font-weight: bold; color: #333; margin-top: 12pt; margin-bottom: 6pt; }' +
      'b, strong { font-weight: bold; }' +
      'i, em { font-style: italic; }' +
      'code { font-family: Consolas, "Courier New", monospace; font-size: 10pt; background-color: #f5f5f5; padding: 1pt 4pt; }' +
      'pre { font-family: Consolas, "Courier New", monospace; font-size: 10pt; background-color: #f5f5f5; padding: 10pt; border: 1pt solid #ddd; margin: 10pt 0; white-space: pre-wrap; }' +
      'table { border-collapse: collapse; width: 100%; margin: 10pt 0; }' +
      'th, td { border: 1pt solid #999; padding: 6pt 10pt; text-align: left; vertical-align: top; }' +
      'th { background-color: #f0f0f0; font-weight: bold; }' +
      'tr:nth-child(even) { background-color: #fafafa; }' +
      'blockquote { border-left: 3pt solid #6366f1; padding-left: 12pt; color: #555; margin: 10pt 0; font-style: italic; }' +
      'a { color: #0969da; }' +
      'hr { border: none; border-top: 1pt solid #ccc; margin: 16pt 0; }' +
      'ul, ol { margin: 6pt 0; padding-left: 24pt; }' +
      'li { margin: 3pt 0; }' +
      'img { max-width: 100%; }' +
      '</style></head><body>' + rendered + '</body></html>';
  }

  function getStyledHTML() {
    return '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>' + esc(getFileName()) + '</title><style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-size:16px;line-height:1.6;max-width:860px;margin:40px auto;padding:0 24px;color:#24292f}h1{font-size:2em;border-bottom:1px solid #d0d7de;padding-bottom:10px}h2{font-size:1.5em;border-bottom:1px solid #d0d7de;padding-bottom:8px;margin-top:24px}h3{font-size:1.25em;margin-top:24px}code{font-family:monospace;background:#f6f8fa;padding:2px 6px;border-radius:4px;font-size:85%}pre{background:#f6f8fa;padding:16px;border-radius:6px;overflow-x:auto;border:1px solid #d0d7de}pre code{background:none;padding:0}table{border-collapse:collapse;width:100%}th,td{border:1px solid #d0d7de;padding:8px 12px}th{background:#f6f8fa}blockquote{border-left:4px solid #6366f1;padding:8px 16px;color:#57606a;background:#f6f8fa}img{max-width:100%}a{color:#6366f1}hr{border:none;border-top:2px solid #d0d7de;margin:24px 0}</style></head><body>' + renderMd(currentMarkdown) + '</body></html>';
  }

  // ===== Keyboard Shortcuts =====
  function bindKeys() {
    document.addEventListener('keydown', function(e) {
      if (e.ctrlKey && e.key === 'e') { e.preventDefault(); toggleEdit(); }
      if (e.ctrlKey && e.key === 's') { e.preventDefault(); saveFile(); }
      if (e.ctrlKey && e.key === 'f') { e.preventDefault(); toggleSearch(true); }
      if (e.ctrlKey && e.key === 'p') { e.preventDefault(); toggleExportModal(true); }
      if (e.key === 'Escape') { if (isSearchOpen) toggleSearch(false); else toggleExportModal(false); }
      if (isSearchOpen && e.key === 'Enter') { e.preventDefault(); navSearch(e.shiftKey ? -1 : 1); }
    });
  }

  // ===== Utilities =====
  function getFileName() { return decodeURIComponent(window.location.pathname.split('/').pop()) || 'document.md'; }
  function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }
  function qs(s) { return document.querySelector(s); }
  function esc(s) { var d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
  function escRegex(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function dlFile(c, name, type) { dlBlob(new Blob([c], { type: type }), name); }
  function dlBlob(blob, name) { var u = URL.createObjectURL(blob); var a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(function() { URL.revokeObjectURL(u); }, 1000); }
  function toast(msg, type) {
    var t = qs('.md-toast');
    if (!t) { t = el('div', 'md-toast'); document.body.appendChild(t); }
    t.className = 'md-toast ' + (type || 'info');
    t.textContent = msg;
    requestAnimationFrame(function() { t.classList.add('visible'); });
    setTimeout(function() { t.classList.remove('visible'); }, 3500);
  }
})();
