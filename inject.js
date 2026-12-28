(() => {
  'use strict';

  const AD_KEYS = [
    'adPlacements',
    'playerAds',
    'adSlots',
    'adBreakHeartbeatParams',
    'adBreakParams',
    'adNextParams',
    'instreamAdBreak'
  ];

  function isEnabled() {
    return document.documentElement?.dataset?.ytShieldEnabled !== 'false';
  }

  function notifyBlocked(count = 1) {
    try {
      window.dispatchEvent(new CustomEvent('yt-shield-blocked', { detail: { count } }));
    } catch {
      // Ignore dispatch errors
    }
  }

  function hasPlayerAdFields(obj) {
    if (!obj || typeof obj !== 'object') return false;
    return (
      'adPlacements' in obj ||
      'playerAds' in obj ||
      'adSlots' in obj ||
      'adBreakHeartbeatParams' in obj ||
      'playerResponse' in obj
    );
  }

  function cleanPlayerObject(obj) {
    if (!obj || typeof obj !== 'object') return false;
    let removed = false;

    for (const key of AD_KEYS) {
      if (key in obj) {
        const val = obj[key];
        const hasContent = Array.isArray(val) ? val.length > 0 : Boolean(val);
        if (hasContent) removed = true;
        delete obj[key];
      }
    }

    if (obj.playerConfig && typeof obj.playerConfig === 'object') {
      if ('daiConfig' in obj.playerConfig) {
        delete obj.playerConfig.daiConfig;
        removed = true;
      }
      if ('adConfig' in obj.playerConfig) {
        delete obj.playerConfig.adConfig;
        removed = true;
      }
    }

    if (obj.playerResponse && typeof obj.playerResponse === 'object') {
      if (cleanPlayerObject(obj.playerResponse)) removed = true;
    }

    if (obj.args?.raw_player_response && typeof obj.args.raw_player_response === 'object') {
      if (cleanPlayerObject(obj.args.raw_player_response)) removed = true;
    }

    return removed;
  }

  // 1. Synchronous trap for window.ytInitialPlayerResponse (only on watch/shorts pages)
  if (location.pathname.startsWith('/watch') || location.pathname.startsWith('/shorts')) {
    let initialPlayerVal = window.ytInitialPlayerResponse;
    if (initialPlayerVal && isEnabled() && cleanPlayerObject(initialPlayerVal)) {
      notifyBlocked(1);
    }
    try {
      Object.defineProperty(window, 'ytInitialPlayerResponse', {
        configurable: true,
        enumerable: true,
        get() {
          return initialPlayerVal;
        },
        set(val) {
          if (val && typeof val === 'object' && isEnabled()) {
            if (cleanPlayerObject(val)) {
              notifyBlocked(1);
            }
          }
          initialPlayerVal = val;
        }
      });
    } catch {
      // Fallback if already non-configurable
    }
  }

  // 2. Targeted JSON.parse check (only touches objects that actually contain player ad fields)
  const nativeParse = JSON.parse;
  JSON.parse = function () {
    const result = nativeParse.apply(this, arguments);
    if (isEnabled() && hasPlayerAdFields(result)) {
      if (cleanPlayerObject(result)) {
        notifyBlocked(1);
      }
    }
    return result;
  };

  // 3. Targeted fetch interception (player & next endpoints)
  const nativeFetch = window.fetch;
  if (typeof nativeFetch === 'function') {
    window.fetch = async function (input) {
      const response = await nativeFetch.apply(this, arguments);
      if (!isEnabled()) return response;

      const url = typeof input === 'string' ? input : input?.url || '';
      const isPlayerApi = url.includes('/youtubei/v1/player') || url.includes('/youtubei/v1/next');
      if (!isPlayerApi) {
        return response;
      }

      try {
        const cloned = response.clone();
        const data = await cloned.json();
        if (!cleanPlayerObject(data)) {
          return response;
        }

        notifyBlocked(1);
        const headers = new Headers(response.headers);
        headers.delete('content-length');
        headers.delete('content-encoding');

        return new Response(JSON.stringify(data), {
          status: response.status,
          statusText: response.statusText,
          headers
        });
      } catch {
        return response;
      }
    };
  }

  // 4. Targeted XMLHttpRequest interception (player & next endpoints)
  const nativeXhrOpen = XMLHttpRequest.prototype.open;
  const nativeXhrSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url) {
    this._ytShieldUrl = typeof url === 'string' ? url : String(url || '');
    return nativeXhrOpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function () {
    const url = this._ytShieldUrl || '';
    const isPlayerApi = url.includes('/youtubei/v1/player') || url.includes('/youtubei/v1/next');

    if (isPlayerApi && isEnabled()) {
      this.addEventListener('readystatechange', function () {
        if (this.readyState !== 4 || this.status !== 200) return;
        if (this.responseType && this.responseType !== '' && this.responseType !== 'text') return;
        try {
          const data = nativeParse(this.responseText);
          if (cleanPlayerObject(data)) {
            notifyBlocked(1);
            const cleanedText = JSON.stringify(data);
            Object.defineProperty(this, 'responseText', { configurable: true, get: () => cleanedText });
            Object.defineProperty(this, 'response', { configurable: true, get: () => cleanedText });
          }
        } catch {
          // Leave original XHR response intact on parse error
        }
      });
    }
    return nativeXhrSend.apply(this, arguments);
  };

  function cleanInitialGlobals() {
    if (!isEnabled()) return;
    if (window.ytInitialPlayerResponse && cleanPlayerObject(window.ytInitialPlayerResponse)) {
      notifyBlocked(1);
    }
    if (window.ytplayer?.config && cleanPlayerObject(window.ytplayer.config)) {
      notifyBlocked(1);
    }
  }

  window.addEventListener('DOMContentLoaded', cleanInitialGlobals);
  window.addEventListener('yt-navigate-finish', cleanInitialGlobals);
  window.addEventListener('yt-page-data-updated', cleanInitialGlobals);
})();
