(() => {
  const marker = document.querySelector('meta[name="traderxbd-app"][content="true"]');
  if (!marker) return;

  function sendStatusToPage() {
    chrome.runtime.sendMessage({ type: 'TRADERXBD_GET_CONFIG' }, (resp) => {
      if (chrome.runtime.lastError || !resp?.ok) return;
      const cfg = resp.config || {};
      window.postMessage(
        {
          source: 'traderxbd-extension',
          type: 'TRADERXBD_PONG_EXTENSION',
          version: chrome.runtime.getManifest().version,
          paired: Boolean(cfg.extensionKey && cfg.backendUrl),
          backendUrl: cfg.backendUrl || '',
          botEnabled: cfg.botEnabled !== false,
        },
        window.location.origin
      );
    });
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const msg = event.data;
    if (!msg || msg.source !== 'traderxbd-web') return;

    if (msg.type === 'TRADERXBD_PING_EXTENSION') {
      sendStatusToPage();
      return;
    }

    if (msg.type === 'TRADERXBD_PAIR_EXTENSION') {
      chrome.runtime.sendMessage(
        {
          type: 'TRADERXBD_PAIR_FROM_WEBSITE',
          backendUrl: msg.backendUrl,
          extensionKey: msg.extensionKey,
          botEnabled: msg.botEnabled,
        },
        (resp) => {
          window.postMessage(
            {
              source: 'traderxbd-extension',
              type: 'TRADERXBD_PAIR_RESULT',
              ok: Boolean(resp?.ok),
              error: resp?.error || chrome.runtime.lastError?.message || null,
              config: resp?.config || null,
            },
            window.location.origin
          );
        }
      );
      return;
    }

    if (msg.type === 'TRADERXBD_SYNC_BOT_STATE') {
      chrome.runtime.sendMessage(
        {
          type: 'TRADERXBD_SYNC_STATE_FROM_WEBSITE',
          botEnabled: msg.botEnabled,
        },
        () => {}
      );
    }
  });

  // Announce presence immediately on TraderXBD dashboard load
  sendStatusToPage();
})();
