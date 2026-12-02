const backendInput = document.getElementById('backendUrl');
const keyInput = document.getElementById('extensionKey');
const saveBtn = document.getElementById('saveBtn');
const togglePowerBtn = document.getElementById('togglePowerBtn');
const showWidgetBtn = document.getElementById('showWidgetBtn');
const openDashboardBtn = document.getElementById('openDashboardBtn');
const statusMsg = document.getElementById('statusMsg');

let botEnabled = true;

function updatePowerLabel() {
  togglePowerBtn.textContent = botEnabled ? 'Bot: ON' : 'Bot: OFF';
}

chrome.storage.local.get(['backendUrl', 'extensionKey', 'botEnabled'], (res) => {
  backendInput.value = res.backendUrl || 'http://localhost:3000';
  keyInput.value = res.extensionKey || '';
  botEnabled = typeof res.botEnabled === 'boolean' ? res.botEnabled : true;
  updatePowerLabel();
});

async function notifyActiveTab(payload) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: 'TRADERXBD_STATE_SYNC', ...payload }).catch(() => {});
  }
}

saveBtn.addEventListener('click', async () => {
  const backendUrl = backendInput.value.trim().replace(/\/+$/, '');
  const extensionKey = keyInput.value.trim();
  await chrome.storage.local.set({ backendUrl, extensionKey });
  statusMsg.textContent = 'Connection saved securely.';
  setTimeout(() => (statusMsg.textContent = ''), 2500);
});

togglePowerBtn.addEventListener('click', async () => {
  botEnabled = !botEnabled;
  await chrome.storage.local.set({ botEnabled });
  updatePowerLabel();
  await notifyActiveTab({ botEnabled });
});

showWidgetBtn.addEventListener('click', async () => {
  await chrome.storage.local.set({ widgetHidden: false });
  await notifyActiveTab({ widgetHidden: false });
  statusMsg.textContent = 'Floating logo restored on active Quotex tab.';
});

openDashboardBtn.addEventListener('click', () => {
  const url = (backendInput.value || 'http://localhost:3000').trim().replace(/\/+$/, '');
  chrome.tabs.create({ url });
});
