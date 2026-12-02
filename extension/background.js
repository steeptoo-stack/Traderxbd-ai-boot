const FALLBACK_BACKEND_URL = 'http://localhost:3000';

async function loadPackagedDefaults() {
  try {
    const url = chrome.runtime.getURL('defaults.json');
    const res = await fetch(url);
    if (res.ok) {
      const json = await res.json();
      if (typeof json?.defaultBackendUrl === 'string' && json.defaultBackendUrl.startsWith('http')) {
        return json.defaultBackendUrl.replace(/\/+$/, '');
      }
    }
  } catch {
    // defaults.json is optional when loaded directly from repo
  }
  return FALLBACK_BACKEND_URL;
}

async function getConfig() {
  const defaultBackend = await loadPackagedDefaults();
  const defaults = {
    backendUrl: defaultBackend,
    extensionKey: '',
    botEnabled: true,
    widgetHidden: false,
  };
  const stored = await chrome.storage.local.get(Object.keys(defaults));
  return {
    ...defaults,
    ...stored,
    backendUrl: (stored.backendUrl || defaultBackend).replace(/\/+$/, ''),
  };
}

chrome.runtime.onInstalled.addListener(async () => {
  const defaultBackend = await loadPackagedDefaults();
  const existing = await chrome.storage.local.get(['backendUrl', 'extensionKey', 'botEnabled', 'widgetHidden']);
  await chrome.storage.local.set({
    backendUrl: existing.backendUrl || defaultBackend,
    extensionKey: existing.extensionKey || '',
    botEnabled: typeof existing.botEnabled === 'boolean' ? existing.botEnabled : true,
    widgetHidden: typeof existing.widgetHidden === 'boolean' ? existing.widgetHidden : false,
  });
});

async function broadcastToQuotexTabs(payload) {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (tab.id && tab.url && /^https?:\/\//i.test(tab.url)) {
      chrome.tabs.sendMessage(tab.id, { type: 'TRADERXBD_STATE_SYNC', ...payload }).catch(() => {});
    }
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'TRADERXBD_ANALYZE_VISIBLE_CHART') {
    const targetWindowId = sender?.tab?.windowId ?? message.windowId;
    const targetTabUrl = sender?.tab?.url || message.tabUrl || '';
    handleAnalyzeVisibleChart(targetWindowId, targetTabUrl, message.domHintText || '')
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

  if (message?.type === 'TRADERXBD_TEST_CONNECTION') {
    handleTestConnection(message.backendUrl, message.extensionKey)
      .then((info) => sendResponse({ ok: true, info }))
      .catch((err) => sendResponse({ ok: false, error: err.message || 'Connection test failed' }));
    return true;
  }

  if (message?.type === 'TRADERXBD_PAIR_FROM_WEBSITE') {
    handlePairFromWebsite(message)
      .then((cfg) => sendResponse({ ok: true, config: cfg }))
      .catch((err) => sendResponse({ ok: false, error: err.message || 'Pairing failed' }));
    return true;
  }

  if (message?.type === 'TRADERXBD_SYNC_STATE_FROM_WEBSITE') {
    const updates = {};
    if (typeof message.botEnabled === 'boolean') updates.botEnabled = message.botEnabled;
    chrome.storage.local.set(updates).then(async () => {
      await broadcastToQuotexTabs(updates);
      sendResponse({ ok: true });
    });
    return true;
  }

  return false;
});

async function handleTestConnection(overrideUrl, overrideKey) {
  const cfg = await getConfig();
  const baseUrl = (overrideUrl || cfg.backendUrl || '').trim().replace(/\/+$/, '');
  const extensionKey = (overrideKey || cfg.extensionKey || '').trim();

  if (!/^https?:\/\/.+/i.test(baseUrl)) {
    throw new Error('Backend URL must start with http:// or https://');
  }
  if (!extensionKey) {
    throw new Error('Extension Sync Key is required.');
  }

  const res = await fetch(`${baseUrl}/api/auth/me`, {
    method: 'GET',
    headers: {
      'X-TraderXBD-Key': extensionKey,
    },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.error || `Backend rejected connection (${res.status})`);
  }

  if (json.settings && typeof json.settings.botEnabled === 'boolean') {
    await chrome.storage.local.set({ botEnabled: json.settings.botEnabled });
    await broadcastToQuotexTabs({ botEnabled: json.settings.botEnabled });
  }

  return {
    email: json.user?.email || 'Authenticated User',
    botEnabled: json.settings?.botEnabled ?? true,
  };
}

async function handlePairFromWebsite(message) {
  const backendUrl = String(message.backendUrl || '').trim().replace(/\/+$/, '');
  const extensionKey = String(message.extensionKey || '').trim();
  const botEnabled = typeof message.botEnabled === 'boolean' ? message.botEnabled : true;

  if (!/^https?:\/\/.+/i.test(backendUrl) || !extensionKey) {
    throw new Error('Invalid pairing payload from website.');
  }

  await handleTestConnection(backendUrl, extensionKey);
  await chrome.storage.local.set({
    backendUrl,
    extensionKey,
    botEnabled,
    widgetHidden: false,
  });
  await broadcastToQuotexTabs({ botEnabled, widgetHidden: false });
  return { backendUrl, botEnabled, paired: true };
}

async function handleAnalyzeVisibleChart(windowId, tabUrl, domHintText) {
  const config = await getConfig();

  if (!config.botEnabled) {
    throw new Error('TraderXBD AI BOT is currently OFF. Turn it ON to scan the current chart.');
  }
  if (!config.extensionKey) {
    throw new Error(
      'Extension Sync Key is missing. Open the extension popup or click One-Click Pair Extension on the TraderXBD dashboard.'
    );
  }
  if (tabUrl && /^(chrome|chrome-extension|edge|about):/i.test(tabUrl)) {
    throw new Error('Cannot capture browser system pages. Switch to your open Quotex trading chart tab first.');
  }

  let targetWindowId = windowId;
  if (typeof targetWindowId !== 'number') {
    const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!activeTab) {
      throw new Error('No active browser tab found to capture.');
    }
    if (activeTab.url && /^(chrome|chrome-extension|edge|about):/i.test(activeTab.url)) {
      throw new Error('Cannot capture browser system pages. Switch to your open Quotex trading chart tab first.');
    }
    targetWindowId = activeTab.windowId;
  }

  const baseUrl = config.backendUrl.replace(/\/+$/, '');

  // Explicit user-triggered capture of the currently visible tab
  const dataUrl = await chrome.tabs.captureVisibleTab(targetWindowId, {
    format: 'png',
  });

  if (!dataUrl || !dataUrl.startsWith('data:image/')) {
    throw new Error(
      'Screen capture failed. Ensure site access permission is granted in chrome://extensions and the Quotex tab is visible.'
    );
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
