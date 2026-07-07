// MarkSight Demo Page - renders sample markdown to demonstrate functionality
(function() {
  'use strict';

  var sampleMarkdown = [
    '# MarkSight Demo Document',
    '',
    '> This is a live demonstration of MarkSight rendering markdown content.',
    '',
    '---',
    '',
    '## Features Demonstrated',
    '',
    '### Text Formatting',
    '',
    'This paragraph shows **bold text**, *italic text*, `inline code`, and [links](https://example.com).',
    '',
    '### Lists',
    '',
    '- Unordered item 1',
    '- Unordered item 2',
    '  - Nested item',
    '',
    '1. Ordered item 1',
    '2. Ordered item 2',
    '',
    '### Task List',
    '',
    '- [x] Render markdown beautifully',
    '- [x] Syntax highlighting',
    '- [ ] Future: collaborative editing',
    '',
    '---',
    '',
    '## Code Block (Syntax Highlighted)',
    '',
    '```javascript',
    'function greet(name) {',
    '  const message = "Hello, " + name + "!";',
    '  console.log(message);',
    '  return message;',
    '}',
    '',
    'greet("MarkSight User");',
    '```',
    '',
    '---',
    '',
    '## Table',
    '',
    '| Feature | Status | Description |',
    '|---------|--------|-------------|',
    '| Rendering | Active | GitHub-flavored markdown |',
    '| Editor | Active | Split-pane with live preview |',
    '| Export | Active | PDF, Word, HTML |',
    '| Dark Mode | Active | Toggle in toolbar |',
    '| Search | Active | Ctrl+F |',
    '',
    '---',
    '',
    '## Blockquote',
    '',
    '> MarkSight transforms raw .md files into beautifully formatted documents.',
    '> No server required. Everything runs locally in your browser.',
    '',
    '---',
    '',
    '*This demo page is bundled with MarkSight to verify rendering works correctly.*'
  ].join('\n');

  var rendered = document.getElementById('rendered');

  if (typeof marked !== 'undefined') {
    marked.setOptions({ gfm: true, breaks: true });
    var html = marked.parse(sampleMarkdown);
    if (typeof DOMPurify !== 'undefined') {
      html = DOMPurify.sanitize(html);
    }
    rendered.innerHTML = html;

    // Syntax highlighting
    var codeBlocks = rendered.querySelectorAll('pre code');
    for (var i = 0; i < codeBlocks.length; i++) {
      if (typeof hljs !== 'undefined') {
        try { hljs.highlightElement(codeBlocks[i]); } catch(e) {}
      }
    }
  } else {
    rendered.textContent = sampleMarkdown;
  }

  // Theme toggle
  document.getElementById('btn-theme').addEventListener('click', function() {
    document.body.classList.toggle('md-viewer-dark');
    this.textContent = document.body.classList.contains('md-viewer-dark') ? String.fromCodePoint(9728) : String.fromCodePoint(127769);
  });

  // Export info
  document.getElementById('btn-export-info').addEventListener('click', function() {
    alert('Export is available when viewing local .md files.\n\nTo use:\n1. Enable "Allow access to file URLs" in extension settings\n2. Open any .md file in Chrome\n3. Click Export to save as PDF, Word, or HTML');
  });
})();
