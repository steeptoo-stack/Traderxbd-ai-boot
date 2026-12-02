const backendInput = document.getElementById('backendUrl');
const keyInput = document.getElementById('extensionKey');
const saveBtn = document.getElementById('saveBtn');
const togglePowerBtn = document.getElementById('togglePowerBtn');
const scanActiveBtn = document.getElementById('scanActiveBtn');
const showWidgetBtn = document.getElementById('showWidgetBtn');
const openDashboardBtn = document.getElementById('openDashboardBtn');
const statusMsg = document.getElementById('statusMsg');
const connBadge = document.getElementById('connBadge');

let botEnabled = true;

function setStatus(text, kind = 'info') {
  statusMsg.textContent = text;
  statusMsg.className = `status ${kind}`;
}

function updatePowerLabel() {
  togglePowerBtn.textContent = botEnabled ? 'Bot: ON' : 'Bot: OFF';
}

function initPopup() {
  chrome.runtime.sendMessage({ type: 'TRADERXBD_GET_CONFIG' }, (resp) => {
    const cfg = resp?.config || {};
    backendInput.value = cfg.backendUrl || 'http://localhost:3000';
    keyInput.value = cfg.extensionKey || '';
    botEnabled = typeof cfg.botEnabled === 'boolean' ? cfg.botEnabled : true;
    updatePowerLabel();

    if (cfg.extensionKey && cfg.backendUrl) {
      connBadge.textContent = 'Key Saved';
      connBadge.style.color = '#38bdf8';
    }
  });
}

async function notifyActiveTab(payload) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: 'TRADERXBD_STATE_SYNC', ...payload }).catch(() => {});
  }
}

saveBtn.addEventListener('click', async () => {
  const backendUrl = backendInput.value.trim().replace(/\/+$/, '');
  const extensionKey = keyInput.value.trim();

  if (!/^https?:\/\/.+/i.test(backendUrl)) {
    setStatus('Enter a valid http:// or https:// Backend URL.', 'err');
    return;
  }
  if (!extensionKey) {
    setStatus('Paste your Extension Sync Key from the Web Dashboard.', 'err');
    return;
  }

  saveBtn.disabled = true;
  setStatus('Verifying connection with TraderXBD backend...', 'info');

  chrome.runtime.sendMessage(
    { type: 'TRADERXBD_TEST_CONNECTION', backendUrl, extensionKey },
    async (resp) => {
      saveBtn.disabled = false;
      if (chrome.runtime.lastError || !resp?.ok) {
        connBadge.textContent = 'Error';
        connBadge.style.color = '#f87171';
        setStatus(resp?.error || chrome.runtime.lastError?.message || 'Verification failed.', 'err');
        return;
      }

      await chrome.storage.local.set({ backendUrl, extensionKey });
      connBadge.textContent = 'Verified';
      connBadge.style.color = '#34d399';
      setStatus(`Connected as ${resp.info.email}`, 'ok');
    }
  );
});

togglePowerBtn.addEventListener('click', async () => {
  botEnabled = !botEnabled;
  await chrome.storage.local.set({ botEnabled });
  updatePowerLabel();
  await notifyActiveTab({ botEnabled });
  setStatus(botEnabled ? 'AI BOT turned ON.' : 'AI BOT turned OFF.', 'info');
});

showWidgetBtn.addEventListener('click', async () => {
  await chrome.storage.local.set({ widgetHidden: false });
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/^https?:\/\//i.test(tab.url)) {
    setStatus('Open your Quotex chart tab first to show the floating logo.', 'err');
    return;
  }

  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'TRADERXBD_STATE_SYNC', widgetHidden: false });
    setStatus('Floating logo active on current tab.', 'ok');
  } catch {
    // Inject content.js on demand if user opened a new Quotex mirror domain
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js'],
      });
      setStatus('Floating AI BOT injected onto current Quotex tab.', 'ok');
    } catch (err) {
      setStatus(`Unable to inject on this tab: ${err.message}`, 'err');
    }
  }
});

scanActiveBtn.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    setStatus('No active tab found.', 'err');
    return;
  }
  scanActiveBtn.disabled = true;
  setStatus('Capturing visible Quotex chart & running 20 strategies...', 'info');

  chrome.runtime.sendMessage(
    {
      type: 'TRADERXBD_ANALYZE_VISIBLE_CHART',
      windowId: tab.windowId,
      tabUrl: tab.url,
    },
    async (resp) => {
      scanActiveBtn.disabled = false;
      if (chrome.runtime.lastError || !resp?.ok) {
        setStatus(resp?.error || chrome.runtime.lastError?.message || 'Scan failed.', 'err');
        return;
      }

      const s = resp.data;
      setStatus(
        `${s.detectedAsset} (${s.marketType} · ${s.timeframe}) -> ${s.recommendation} (${s.aiConfidence}%)`,
        'ok'
      );

      // Push result to floating panel if injected on that tab
      chrome.tabs
        .sendMessage(tab.id, { type: 'TRADERXBD_SHOW_SIGNAL', signal: s })
        .catch(() => {});
    }
  );
});

openDashboardBtn.addEventListener('click', () => {
  const url = (backendInput.value || 'http://localhost:3000').trim().replace(/\/+$/, '');
  chrome.tabs.create({ url });
});

initPopup();
