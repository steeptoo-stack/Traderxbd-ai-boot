const DEFAULT_SETTINGS = {
  backendUrl: 'http://localhost:3000',
  extensionKey: '',
  botEnabled: true,
  widgetHidden: false,
};

async function getConfig() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  return { ...DEFAULT_SETTINGS, ...stored };
}

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  if (Object.keys(existing).length === 0) {
    await chrome.storage.local.set(DEFAULT_SETTINGS);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'TRADERXBD_ANALYZE_VISIBLE_CHART') {
    handleAnalyzeVisibleChart(sender, message.domHintText || '')
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message || 'Analysis failed' }));
    return true;
  }

  if (message?.type === 'TRADERXBD_VERIFY_SIGNAL') {
    handleVerifySignal(message.signalId, message.payload)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message || 'Verification failed' }));
    return true;
  }

  if (message?.type === 'TRADERXBD_GET_CONFIG') {
    getConfig().then((cfg) => sendResponse({ ok: true, config: cfg }));
    return true;
  }

  return false;
});

async function handleAnalyzeVisibleChart(sender, domHintText) {
  const config = await getConfig();

  if (!config.botEnabled) {
    throw new Error('TraderXBD AI BOT is currently OFF. Turn it ON to scan the current chart.');
  }
  if (!config.extensionKey) {
    throw new Error('Extension Sync Key is missing. Open the extension popup and paste your key from the TraderXBD dashboard.');
  }
  if (!sender?.tab?.windowId) {
    throw new Error('No active browser window detected for screen capture.');
  }

  const baseUrl = config.backendUrl.replace(/\/+$/, '');

  // Capture fresh screenshot of ONLY the currently open visible tab
  const dataUrl = await chrome.tabs.captureVisibleTab(sender.tab.windowId, {
    format: 'png',
  });

  if (!dataUrl || !dataUrl.startsWith('data:image/')) {
    throw new Error('Unable to capture visible chart screenshot. Ensure the Quotex tab is active and visible.');
  }

  const response = await fetch(`${baseUrl}/api/analyze`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-TraderXBD-Key': config.extensionKey,
    },
    body: JSON.stringify({
      imageBase64: dataUrl,
      mimeType: 'image/png',
      source: 'extension',
      domHintText: String(domHintText || '').slice(0, 300),
    }),
  });

  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(json.error || `Server error (${response.status})`);
  }
  return json.signal;
}

async function handleVerifySignal(signalId, payload) {
  const config = await getConfig();
  if (!config.extensionKey) {
    throw new Error('Extension Sync Key not configured.');
  }
  const baseUrl = config.backendUrl.replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/api/signals/${signalId}/verify`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'X-TraderXBD-Key': config.extensionKey,
    },
    body: JSON.stringify(payload),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(json.error || `Verification error (${response.status})`);
  }
  return json.signal;
}
