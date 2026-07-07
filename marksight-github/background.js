/**
 * MarkSight v2.3 - Background Service Worker
 * Forwards keyboard shortcut commands to the active tab's content script.
 */

chrome.commands.onCommand.addListener(async function(command) {
  var tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  var tab = tabs[0];
  if (!tab || !tab.id) return;

  var url = tab.url || '';
  if (!/\.(md|markdown|mdown|mkd)(\?.*)?$/i.test(url)) return;

  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'command', command: command });
  } catch (err) {
    // Content script not loaded on this page — ignore
  }
});
