(() => {
  if (document.getElementById('traderxbd-ai-bot-host')) return;

  const host = document.createElement('div');
  host.id = 'traderxbd-ai-bot-host';
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    * { box-sizing: border-box; font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    .txbd-root { position: fixed; inset: 0; pointer-events: none; }
    .txbd-anchor {
      position: fixed;
      pointer-events: auto;
      user-select: none;
      touch-action: none;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .txbd-anchor.align-right { align-items: flex-end; }
    .txbd-anchor.align-left { align-items: flex-start; }
    .txbd-launcher {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 12px 6px 6px;
      border-radius: 16px;
      background: linear-gradient(135deg, rgba(11, 17, 32, 0.96), rgba(17, 24, 46, 0.96));
      border: 1px solid rgba(139, 92, 246, 0.45);
      box-shadow: 0 0 24px rgba(59, 130, 246, 0.25), 0 12px 32px rgba(0, 0, 0, 0.55);
      cursor: grab;
      transition: transform 0.18s ease, box-shadow 0.18s ease, opacity 0.2s ease;
    }
    .txbd-launcher:active { cursor: grabbing; }
    .txbd-launcher.is-off {
      opacity: 0.65;
      border-color: rgba(148, 163, 184, 0.25);
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
    }
    .txbd-logo-wrap {
      position: relative;
      width: 44px;
      height: 44px;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid rgba(56, 189, 248, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      background: #060913;
      flex-shrink: 0;
    }
    .txbd-logo-wrap.glow {
      animation: txbdPulse 2.4s ease-in-out infinite;
    }
    @keyframes txbdPulse {
      0%, 100% { box-shadow: 0 0 8px rgba(59, 130, 246, 0.45), 0 0 16px rgba(139, 92, 246, 0.35); }
      50% { box-shadow: 0 0 16px rgba(56, 189, 248, 0.8), 0 0 28px rgba(139, 92, 246, 0.65); }
    }
    .txbd-logo-img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .txbd-brand-col { display: flex; flex-direction: column; gap: 1px; padding-right: 4px; }
    .txbd-brand-title { font-size: 13px; font-weight: 700; color: #f8fafc; letter-spacing: 0.02em; white-space: nowrap; }
    .txbd-brand-sub { font-size: 10px; font-weight: 600; color: #38bdf8; letter-spacing: 0.08em; white-space: nowrap; }
    .txbd-controls { display: flex; align-items: center; gap: 4px; border-left: 1px solid rgba(148, 163, 184, 0.16); padding-left: 8px; }
    .txbd-icon-btn {
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.08);
      color: #cbd5e1;
      font-size: 11px;
      font-weight: 600;
      padding: 4px 7px;
      border-radius: 7px;
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .txbd-icon-btn:hover { background: rgba(139, 92, 246, 0.25); color: #ffffff; }
    .txbd-power-on { color: #10b981; border-color: rgba(16, 185, 129, 0.35); }
    .txbd-power-off { color: #f59e0b; border-color: rgba(245, 158, 11, 0.35); }

    .txbd-panel {
      width: min(372px, calc(100vw - 24px));
      max-height: 75vh;
      overflow-y: auto;
      border-radius: 16px;
      background: rgba(7, 11, 22, 0.97);
      border: 1px solid rgba(59, 130, 246, 0.35);
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.72), 0 0 30px rgba(139, 92, 246, 0.15);
      color: #e2e8f0;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .txbd-panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid rgba(148, 163, 184, 0.14);
      padding-bottom: 10px;
    }
    .txbd-grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .txbd-kv {
      background: rgba(15, 23, 42, 0.75);
      border: 1px solid rgba(148, 163, 184, 0.12);
      border-radius: 10px;
      padding: 8px 10px;
    }
    .txbd-kv-label { font-size: 10px; color: #94a3b8; margin-bottom: 2px; }
    .txbd-kv-val { font-size: 12px; font-weight: 600; color: #f8fafc; font-variant-numeric: tabular-nums; }
    .txbd-signal-box {
      border-radius: 12px;
      padding: 12px 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border: 1px solid rgba(148, 163, 184, 0.2);
    }
    .sig-call { background: rgba(16, 185, 129, 0.14); border-color: rgba(16, 185, 129, 0.45); color: #34d399; }
    .sig-put { background: rgba(239, 68, 68, 0.14); border-color: rgba(239, 68, 68, 0.45); color: #f87171; }
    .sig-wait { background: rgba(245, 158, 11, 0.14); border-color: rgba(245, 158, 11, 0.45); color: #fbbf24; }
    .txbd-signal-main { font-size: 22px; font-weight: 800; letter-spacing: 0.03em; }
    .txbd-signal-sub { font-size: 11px; color: #cbd5e1; margin-top: 2px; }
    .txbd-confidence { text-align: right; }
    .txbd-confidence-val { font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; color: #f8fafc; }
    .txbd-section-title { font-size: 11px; font-weight: 700; color: #94a3b8; margin-bottom: 4px; }
    .txbd-text-block { font-size: 12px; line-height: 1.5; color: #cbd5e1; background: rgba(15, 23, 42, 0.55); border: 1px solid rgba(148, 163, 184, 0.1); border-radius: 10px; padding: 9px 10px; }
    .txbd-warn-block { font-size: 11px; line-height: 1.45; color: #fde68a; background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.28); border-radius: 10px; padding: 9px 10px; }
    .txbd-otc-banner { font-size: 11px; color: #c4b5fd; background: rgba(139, 92, 246, 0.14); border: 1px solid rgba(139, 92, 246, 0.35); border-radius: 9px; padding: 7px 10px; }
    .txbd-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .txbd-action-btn {
      padding: 7px 10px;
      border-radius: 8px;
      border: 1px solid rgba(148, 163, 184, 0.22);
      background: rgba(30, 41, 59, 0.7);
      color: #e2e8f0;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }
    .txbd-action-btn:hover { background: rgba(59, 130, 246, 0.22); border-color: rgba(59, 130, 246, 0.45); }
    .txbd-action-btn.active-win { background: rgba(16, 185, 129, 0.22); border-color: #10b981; color: #34d399; }
    .txbd-action-btn.active-loss { background: rgba(239, 68, 68, 0.22); border-color: #ef4444; color: #f87171; }
    .txbd-scan-btn {
      width: 100%;
      padding: 10px 14px;
      border-radius: 10px;
      border: none;
      background: linear-gradient(90deg, #3b82f6, #8b5cf6);
      color: #ffffff;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .txbd-scan-btn:disabled { opacity: 0.6; cursor: wait; }
    .txbd-spinner {
      width: 28px;
      height: 28px;
      border: 3px solid rgba(56, 189, 248, 0.2);
      border-top-color: #38bdf8;
      border-radius: 50%;
      animation: txbdSpin 0.8s linear infinite;
      margin: 8px auto;
    }
    @keyframes txbdSpin { to { transform: rotate(360deg); } }
    .txbd-evidence-list { margin: 0; padding-left: 16px; font-size: 11px; color: #cbd5e1; line-height: 1.5; }
  `;
  shadow.appendChild(style);

  const root = document.createElement('div');
  root.className = 'txbd-root';
  shadow.appendChild(root);

  const state = {
    x: Math.max(12, window.innerWidth - 290),
    y: 84,
    botEnabled: true,
    minimized: false,
    hidden: false,
    panelOpen: false,
    loading: false,
    error: null,
    signal: null,
  };

  function clampPosition() {
    state.x = Math.min(Math.max(12, state.x), Math.max(12, window.innerWidth - 90));
    state.y = Math.min(Math.max(12, state.y), Math.max(12, window.innerHeight - 64));
  }

  window.addEventListener('resize', () => {
    clampPosition();
    render();
  });

  chrome.storage.local.get(['posX', 'posY', 'botEnabled', 'widgetHidden'], (res) => {
    if (typeof res.posX === 'number') state.x = res.posX;
    if (typeof res.posY === 'number') state.y = res.posY;
    if (typeof res.botEnabled === 'boolean') state.botEnabled = res.botEnabled;
    if (typeof res.widgetHidden === 'boolean') state.hidden = res.widgetHidden;
    clampPosition();
    render();
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'TRADERXBD_STATE_SYNC') {
      if (typeof msg.botEnabled === 'boolean') state.botEnabled = msg.botEnabled;
      if (typeof msg.widgetHidden === 'boolean') state.hidden = msg.widgetHidden;
      render();
    } else if (msg?.type === 'TRADERXBD_SHOW_SIGNAL' && msg.signal) {
      state.signal = msg.signal;
      state.error = null;
      state.loading = false;
      state.hidden = false;
      state.minimized = false;
      state.panelOpen = true;
      render();
    }
  });

  function extractVisibleChartHint() {
    const candidates = document.querySelectorAll(
      '[class*="asset"], [class*="pair"], [class*="chart-header"], [class*="timeframe"], [class*="tab__label"]'
    );
    const texts = [];
    for (const el of candidates) {
      if (el.closest('input, textarea, form, [type="password"]')) continue;
      const t = (el.textContent || '').trim().replace(/\s+/g, ' ');
      if (t && t.length <= 40 && !texts.includes(t)) {
        texts.push(t);
      }
      if (texts.length >= 6) break;
    }
    return texts.join(' | ');
  }

  function runAnalysis() {
    if (state.loading) return;
    if (!state.botEnabled) {
      state.panelOpen = true;
      state.error = 'TraderXBD AI BOT is currently OFF. Toggle ON to analyze the visible chart.';
      render();
      return;
    }
    state.panelOpen = true;
    state.loading = true;
    state.error = null;
    render();

    const domHintText = extractVisibleChartHint();
    chrome.runtime.sendMessage(
      { type: 'TRADERXBD_ANALYZE_VISIBLE_CHART', domHintText },
      (resp) => {
        state.loading = false;
        if (chrome.runtime.lastError) {
          state.error = chrome.runtime.lastError.message;
        } else if (!resp || !resp.ok) {
          state.error = resp?.error || 'Chart analysis failed.';
        } else {
          state.signal = resp.data;
        }
        render();
      }
    );
  }

  function verifySignal(payload) {
    if (!state.signal?.id) return;
    chrome.runtime.sendMessage(
      { type: 'TRADERXBD_VERIFY_SIGNAL', signalId: state.signal.id, payload },
      (resp) => {
        if (resp?.ok && resp.data) {
          state.signal = resp.data;
          render();
        }
      }
    );
  }

  let dragStart = null;
  let moved = false;

  function attachDrag(el) {
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragStart = {
        px: e.clientX,
        py: e.clientY,
        sx: state.x,
        sy: state.y,
      };
      moved = false;
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      if (!dragStart) return;
      const dx = e.clientX - dragStart.px;
      const dy = e.clientY - dragStart.py;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
      state.x = dragStart.sx + dx;
      state.y = dragStart.sy + dy;
      clampPosition();
      const anchor = shadow.querySelector('.txbd-anchor');
      if (anchor) {
        if (state.x > window.innerWidth / 2) {
          anchor.style.left = 'auto';
          anchor.style.right = `${Math.max(12, window.innerWidth - state.x - 240)}px`;
          anchor.className = 'txbd-anchor align-right';
        } else {
          anchor.style.right = 'auto';
          anchor.style.left = `${state.x}px`;
          anchor.className = 'txbd-anchor align-left';
        }
        anchor.style.top = `${state.y}px`;
      }
    });

    el.addEventListener('pointerup', (e) => {
      if (!dragStart) return;
      dragStart = null;
      chrome.storage.local.set({ posX: state.x, posY: state.y });
      if (!moved && !e.target.closest('button')) {
        runAnalysis();
      }
    });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function render() {
    root.innerHTML = '';
    if (state.hidden) return;

    const anchor = document.createElement('div');
    const isRightSide = state.x > window.innerWidth / 2;
    anchor.className = `txbd-anchor ${isRightSide ? 'align-right' : 'align-left'}`;

    if (isRightSide) {
      anchor.style.right = `${Math.max(12, window.innerWidth - state.x - 240)}px`;
    } else {
      anchor.style.left = `${state.x}px`;
    }
    anchor.style.top = `${state.y}px`;

    const launcher = document.createElement('div');
    launcher.className = `txbd-launcher ${state.botEnabled ? '' : 'is-off'}`;

    const logoUrl = chrome.runtime.getURL('logo.jpg');
    launcher.innerHTML = `
      <div class="txbd-logo-wrap ${state.botEnabled ? 'glow' : ''}" title="Click to analyze open Quotex chart">
        <img class="txbd-logo-img" src="${logoUrl}" alt="TraderXBD AI BOT" />
      </div>
      ${
        state.minimized
          ? ''
          : `
        <div class="txbd-brand-col">
          <span class="txbd-brand-title">TraderXBD</span>
          <span class="txbd-brand-sub">AI BOT</span>
        </div>
        <div class="txbd-controls">
          <button class="txbd-icon-btn ${state.botEnabled ? 'txbd-power-on' : 'txbd-power-off'}" data-act="toggle-power" title="Toggle ON/OFF">
            ${state.botEnabled ? 'ON' : 'OFF'}
          </button>
          <button class="txbd-icon-btn" data-act="minimize" title="Minimize">_</button>
          <button class="txbd-icon-btn" data-act="close" title="Close">✕</button>
        </div>
      `
      }
    `;

    attachDrag(launcher);

    launcher.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const act = btn.getAttribute('data-act');
      if (act === 'toggle-power') {
        state.botEnabled = !state.botEnabled;
        chrome.storage.local.set({ botEnabled: state.botEnabled });
        render();
      } else if (act === 'minimize') {
        state.minimized = !state.minimized;
        state.panelOpen = false;
        render();
      } else if (act === 'close') {
        state.hidden = true;
        state.panelOpen = false;
        chrome.storage.local.set({ widgetHidden: true });
        render();
      }
    });

    if (state.minimized) {
      launcher.addEventListener('dblclick', () => {
        state.minimized = false;
        render();
      });
    }

    anchor.appendChild(launcher);

    if (state.panelOpen && !state.minimized) {
      const panel = document.createElement('div');
      panel.className = 'txbd-panel';

      if (state.loading) {
        panel.innerHTML = `
          <div class="txbd-panel-header">
            <div>
              <div class="txbd-brand-title">TraderXBD · AI BOT</div>
              <div style="font-size:11px;color:#94a3b8;">Capturing current visible chart</div>
            </div>
            <button class="txbd-icon-btn" data-act="close-panel">Hide</button>
          </div>
          <div style="padding:18px 8px;text-align:center;">
            <div class="txbd-spinner"></div>
            <div style="font-size:12px;font-weight:600;color:#e2e8f0;margin-top:8px;">Analyzing Visible Candles & 20 Strategies</div>
            <div style="font-size:11px;color:#94a3b8;margin-top:4px;">Detecting asset, OTC status, timeframe, and S/R confluence...</div>
          </div>
        `;
      } else if (state.error) {
        panel.innerHTML = `
          <div class="txbd-panel-header">
            <div class="txbd-brand-title">TraderXBD · AI BOT</div>
            <button class="txbd-icon-btn" data-act="close-panel">Hide</button>
          </div>
          <div class="txbd-warn-block">${escapeHtml(state.error)}</div>
          <button class="txbd-scan-btn" data-act="rescan">Retry Chart Scan</button>
        `;
      } else if (state.signal) {
        const s = state.signal;
        const sigCls =
          s.recommendation === 'CALL'
            ? 'sig-call'
            : s.recommendation === 'PUT'
              ? 'sig-put'
              : 'sig-wait';
        const predColor =
          s.nextCandlePrediction === 'UP'
            ? '#34d399'
            : s.nextCandlePrediction === 'DOWN'
              ? '#f87171'
              : '#fbbf24';

        panel.innerHTML = `
          <div class="txbd-panel-header">
            <div>
              <div class="txbd-brand-title">TraderXBD · AI BOT</div>
              <div style="font-size:10px;color:#94a3b8;">Validity: ${escapeHtml(s.validityStatus)}</div>
            </div>
            <button class="txbd-icon-btn" data-act="close-panel">Hide</button>
          </div>

          ${
            s.marketType === 'OTC'
              ? `<div class="txbd-otc-banner"><strong>OTC Market Detected:</strong> Dedicated OTC screenshot analysis active. Regular Forex feeds are not substituted.</div>`
              : ''
          }

          <div class="txbd-signal-box ${sigCls}">
            <div>
              <div style="font-size:10px;opacity:0.85;">TRADE SIGNAL</div>
              <div class="txbd-signal-main">${escapeHtml(s.recommendation)}</div>
              <div class="txbd-signal-sub">Next Candle: <strong style="color:${predColor}">${escapeHtml(s.nextCandlePrediction)}</strong></div>
            </div>
            <div class="txbd-confidence">
              <div style="font-size:10px;opacity:0.85;">AI CONFIDENCE</div>
              <div class="txbd-confidence-val">${Number(s.aiConfidence)}%</div>
            </div>
          </div>

          <div class="txbd-grid-2">
            <div class="txbd-kv"><div class="txbd-kv-label">Current Chart</div><div class="txbd-kv-val">${escapeHtml(s.detectedAsset)}</div></div>
            <div class="txbd-kv"><div class="txbd-kv-label">Market Type / TF</div><div class="txbd-kv-val">${escapeHtml(s.marketType)} · ${escapeHtml(s.timeframe)}</div></div>
            <div class="txbd-kv"><div class="txbd-kv-label">Market Trend</div><div class="txbd-kv-val">${escapeHtml(s.marketTrend)} (${escapeHtml(s.trendStrength)})</div></div>
            <div class="txbd-kv"><div class="txbd-kv-label">Momentum</div><div class="txbd-kv-val">${escapeHtml(s.momentum)}</div></div>
            <div class="txbd-kv"><div class="txbd-kv-label">Support Level</div><div class="txbd-kv-val">${escapeHtml(s.supportLevel)}</div></div>
            <div class="txbd-kv"><div class="txbd-kv-label">Resistance Level</div><div class="txbd-kv-val">${escapeHtml(s.resistanceLevel)}</div></div>
          </div>

          <div class="txbd-kv">
            <div class="txbd-kv-label">Selected Strategy</div>
            <div class="txbd-kv-val" style="color:#38bdf8;">${escapeHtml(s.selectedStrategy)}</div>
          </div>

          <div>
            <div class="txbd-section-title">Reason for Signal</div>
            <div class="txbd-text-block">${escapeHtml(s.reason)}</div>
          </div>

          <div class="txbd-grid-2">
            <div class="txbd-text-block">
              <div class="txbd-section-title" style="color:#34d399;">Bullish Evidence</div>
              <ul class="txbd-evidence-list">${(s.bullishEvidence || []).map((b) => `<li>${escapeHtml(b)}</li>`).join('') || '<li>None</li>'}</ul>
            </div>
            <div class="txbd-text-block">
              <div class="txbd-section-title" style="color:#f87171;">Bearish Evidence</div>
              <ul class="txbd-evidence-list">${(s.bearishEvidence || []).map((b) => `<li>${escapeHtml(b)}</li>`).join('') || '<li>None</li>'}</ul>
            </div>
          </div>

          <div class="txbd-warn-block"><strong>Risk Warning:</strong> ${escapeHtml(s.riskWarning)}</div>

          <div>
            <div class="txbd-section-title">Manual Trade Confirmation</div>
            <div class="txbd-actions">
              <button class="txbd-action-btn ${s.tradeTaken === 'TAKEN' ? 'active-win' : ''}" data-verify="TAKEN">Trade Taken</button>
              <button class="txbd-action-btn ${s.tradeTaken === 'NOT_TAKEN' ? 'active-loss' : ''}" data-verify="NOT_TAKEN">Not Taken</button>
              <button class="txbd-action-btn ${s.actualOutcome === 'CORRECT' ? 'active-win' : ''}" data-outcome="CORRECT">Prediction Correct</button>
              <button class="txbd-action-btn ${s.actualOutcome === 'INCORRECT' ? 'active-loss' : ''}" data-outcome="INCORRECT">Prediction Incorrect</button>
            </div>
          </div>

          <button class="txbd-scan-btn" data-act="rescan">Analyze Current Chart Again</button>
        `;
      }

      panel.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        const act = btn.getAttribute('data-act');
        const vTrade = btn.getAttribute('data-verify');
        const vOut = btn.getAttribute('data-outcome');
        if (act === 'close-panel') {
          state.panelOpen = false;
          render();
        } else if (act === 'rescan') {
          runAnalysis();
        } else if (vTrade) {
          verifySignal({ tradeTaken: vTrade });
        } else if (vOut) {
          verifySignal({ actualOutcome: vOut });
        }
      });

      anchor.appendChild(panel);
    }

    root.appendChild(anchor);
  }
})();
