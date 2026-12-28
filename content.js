(() => {
  'use strict';

  let isEnabled = true;
  let wasMutedBeforeAd = false;
  let handlingAd = false;
  let activeAdPlayer = null;
  let lastAdReportTime = 0;

  const SKIP_SELECTORS = [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-ad-overlay-close-button',
    '[id^="skip-button"] button',
    'button[class*="skip-ad"]',
    'button[class*="ad-skip"]',
    '.videoAdUiSkipButton'
  ];

  function syncEnabledFlag(enabled) {
    isEnabled = enabled;
    if (document.documentElement) {
      document.documentElement.dataset.ytShieldEnabled = enabled ? 'true' : 'false';
      document.documentElement.classList.toggle('yt-shield-disabled', !enabled);
    }
  }

  chrome.storage.local.get({ enabled: true }, (res) => {
    syncEnabledFlag(Boolean(res.enabled));
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.enabled) {
      syncEnabledFlag(Boolean(changes.enabled.newValue));
    }
  });

  function reportBlocked(count = 1) {
    chrome.runtime.sendMessage({ type: 'AD_BLOCKED', count }).catch(() => {});
  }

  window.addEventListener('yt-shield-blocked', (e) => {
    if (!isEnabled) return;
    const count = e?.detail?.count || 1;
    reportBlocked(count);
  });

  function clickSkipButtons(scope) {
    const root = scope || document;
    for (const selector of SKIP_SELECTORS) {
      const btns = root.querySelectorAll(selector);
      for (const btn of btns) {
        if (!btn) continue;
        const rect = btn.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          btn.click();
          btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
        }
      }
    }
  }

  function dismissEnforcementPopups() {
    const enforcement = document.querySelector('ytd-enforcement-message-view-model');
    if (enforcement) {
      const dialog = enforcement.closest('tp-yt-paper-dialog');
      if (dialog) {
        dialog.remove();
      } else {
        enforcement.remove();
      }

      document.querySelectorAll('tp-yt-iron-overlay-backdrop').forEach((backdrop) => {
        backdrop.remove();
      });

      const app = document.querySelector('ytd-app');
      if (app && app.hasAttribute('inert')) {
        app.removeAttribute('inert');
      }

      const mainVideo = document.querySelector('#movie_player video.html5-main-video');
      if (mainVideo && mainVideo.paused) {
        mainVideo.play().catch(() => {});
      }
    }
  }

  function isRealAdPlaying(adPlayer) {
    if (!adPlayer) return false;
    if (adPlayer.classList.contains('ad-interrupting')) return true;
    return Boolean(
      adPlayer.querySelector('.ytp-ad-player-overlay, .ytp-ad-text, .ytp-ad-preview-container, .ytp-skip-ad-button, .ytp-ad-skip-button-modern')
    );
  }

  function handlePlayerAds() {
    if (!isEnabled) return;

    const adPlayer = document.querySelector(
      '#movie_player.ad-showing, #movie_player.ad-interrupting, .html5-video-player.ad-showing, .html5-video-player.ad-interrupting'
    );

    if (adPlayer && isRealAdPlaying(adPlayer)) {
      const video = adPlayer.querySelector('video.html5-main-video') || adPlayer.querySelector('video');
      if (video) {
        if (!handlingAd) {
          handlingAd = true;
          activeAdPlayer = adPlayer;
          wasMutedBeforeAd = video.muted;
          const now = Date.now();
          if (now - lastAdReportTime > 1500) {
            lastAdReportTime = now;
            reportBlocked(1);
          }
        }

        video.muted = true;
        if (video.playbackRate < 16) {
          video.playbackRate = 16;
        }
        if (Number.isFinite(video.duration) && video.duration > 0.3 && video.currentTime < video.duration - 0.1) {
          video.currentTime = video.duration;
        }
      }
      clickSkipButtons(adPlayer);
    } else if (handlingAd) {
      handlingAd = false;
      const prevPlayer = activeAdPlayer || document.querySelector('#movie_player');
      activeAdPlayer = null;
      const video = prevPlayer?.querySelector('video.html5-main-video') || prevPlayer?.querySelector('video');
      if (video) {
        video.muted = wasMutedBeforeAd;
        if (video.playbackRate > 4) {
          video.playbackRate = 1;
        }
        if (video.paused) {
          video.play().catch(() => {});
        }
      }
    }

    dismissEnforcementPopups();
  }

  const observer = new MutationObserver(() => {
    handlePlayerAds();
  });

  function startObserver() {
    const target = document.body || document.documentElement;
    if (!target) {
      requestAnimationFrame(startObserver);
      return;
    }
    observer.observe(target, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class']
    });
    handlePlayerAds();
  }

  window.addEventListener('yt-navigate-finish', handlePlayerAds);
  startObserver();
  setInterval(handlePlayerAds, 300);
})();
