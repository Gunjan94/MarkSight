// MarkSight popup settings script

document.addEventListener('DOMContentLoaded', function() {
  const ar = document.getElementById('autorender');
  const dm = document.getElementById('darkmode');
  const demoBtn = document.getElementById('demo-btn');

  // Load saved settings
  chrome.storage.sync.get(['autoRender', 'defaultDarkMode'], function(d) {
    ar.checked = d.autoRender !== false;
    dm.checked = d.defaultDarkMode === true;
  });

  // Save settings on change
  ar.addEventListener('change', function() {
    chrome.storage.sync.set({ autoRender: ar.checked });
  });

  dm.addEventListener('change', function() {
    chrome.storage.sync.set({ defaultDarkMode: dm.checked });
  });

  // Demo button - opens the bundled demo page
  demoBtn.addEventListener('click', function() {
    chrome.tabs.create({ url: chrome.runtime.getURL('demo.html') });
  });
});
