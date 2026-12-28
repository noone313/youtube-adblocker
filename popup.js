'use strict';

const toggleSwitch = document.getElementById('toggleSwitch');
const statusPill = document.getElementById('statusPill');
const statusText = document.getElementById('statusText');
const blockedCountEl = document.getElementById('blockedCount');
const resetBtn = document.getElementById('resetBtn');

function renderUI(enabled, blockedCount) {
  toggleSwitch.checked = enabled;
  blockedCountEl.textContent = Number(blockedCount || 0).toLocaleString('en-US');

  if (enabled) {
    statusPill.classList.remove('paused');
    statusText.textContent = 'الحماية مفعّلة';
  } else {
    statusPill.classList.add('paused');
    statusText.textContent = 'الحماية متوقفة';
  }
}

chrome.storage.local.get({ enabled: true, blockedCount: 0 }, (res) => {
  renderUI(Boolean(res.enabled), res.blockedCount);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  chrome.storage.local.get({ enabled: true, blockedCount: 0 }, (res) => {
    renderUI(Boolean(res.enabled), res.blockedCount);
  });
});

toggleSwitch.addEventListener('change', () => {
  const enabled = toggleSwitch.checked;
  chrome.runtime.sendMessage({ type: 'TOGGLE_ENABLED', enabled });
});

resetBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'RESET_STATS' });
});
