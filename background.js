'use strict';

const RULESET_ID = 'yt_ad_rules';

function formatBadge(count) {
  if (!count || count <= 0) return '';
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
  return String(count);
}

async function syncState() {
  const { enabled = true, blockedCount = 0 } = await chrome.storage.local.get({
    enabled: true,
    blockedCount: 0
  });

  await chrome.declarativeNetRequest.updateEnabledRulesets({
    enableRulesetIds: enabled ? [RULESET_ID] : [],
    disableRulesetIds: enabled ? [] : [RULESET_ID]
  });

  await chrome.action.setBadgeBackgroundColor({
    color: enabled ? '#ef4444' : '#64748b'
  });
  await chrome.action.setBadgeText({
    text: enabled ? formatBadge(blockedCount) : 'OFF'
  });
}

chrome.runtime.onInstalled.addListener(async () => {
  const data = await chrome.storage.local.get(['enabled', 'blockedCount']);
  if (typeof data.enabled !== 'boolean') {
    await chrome.storage.local.set({ enabled: true });
  }
  if (typeof data.blockedCount !== 'number') {
    await chrome.storage.local.set({ blockedCount: 0 });
  }
  await syncState();
});

chrome.runtime.onStartup.addListener(syncState);

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !message.type) return;

  if (message.type === 'AD_BLOCKED') {
    (async () => {
      const { enabled = true, blockedCount = 0 } = await chrome.storage.local.get({
        enabled: true,
        blockedCount: 0
      });
      if (!enabled) {
        sendResponse({ blockedCount });
        return;
      }
      const nextCount = blockedCount + (message.count || 1);
      await chrome.storage.local.set({ blockedCount: nextCount });
      await chrome.action.setBadgeText({ text: formatBadge(nextCount) });
      sendResponse({ blockedCount: nextCount });
    })();
    return true;
  }

  if (message.type === 'TOGGLE_ENABLED') {
    (async () => {
      const enabled = Boolean(message.enabled);
      await chrome.storage.local.set({ enabled });
      await syncState();
      sendResponse({ enabled });
    })();
    return true;
  }

  if (message.type === 'RESET_STATS') {
    (async () => {
      await chrome.storage.local.set({ blockedCount: 0 });
      await syncState();
      sendResponse({ blockedCount: 0 });
    })();
    return true;
  }
});
