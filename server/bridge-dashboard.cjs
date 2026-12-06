// ============================================================================
// RoboLab Studio — Local Compiler Bridge Web Console
// Served at http://127.0.0.1:<port>/ when compile-server.cjs runs standalone.
// Zero external dependencies; works completely offline across Windows/macOS/Linux.
// ============================================================================

function renderBridgeDashboardHtml(port, version) {
  const safePort = Number(port) || 3001;
  const safeVersion = String(version || '1.5.0').replace(/[<>&"']/g, '');

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>RoboLab Compiler Bridge — Port ${safePort}</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 256 256'%3E%3Crect x='12' y='12' width='232' height='232' rx='56' fill='%230D1E40'/%3E%3Cpath fill='%232575FC' fill-rule='evenodd' d='M70 72L92 50h58c40 0 66 24 66 58s-26 56-66 56h-46v42c0 8-6 14-14 14h-6c-8 0-14-6-14-14V72zm34 32v52h44c19 0 32-10 32-26s-13-26-32-26h-44z'/%3E%3Ccircle cx='144' cy='106' r='13' fill='%23F5B21B'/%3E%3Cpath fill='%23F5B21B' d='M140 174h40l42 38c4 4 1 8-5 8h-35l-44-40c-3-3-1-6 2-6z'/%3E%3C/svg%3E" />
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f6f7f9;
      --surface: #ffffff;
      --surface-subtle: #f1f3f6;
      --border: #e2e5eb;
      --border-strong: #cfd5df;
      --text: #11141a;
      --text-secondary: #4e5869;
      --text-muted: #768195;
      --accent: #0f62fe;
      --accent-hover: #0353e9;
      --accent-soft: rgba(15, 98, 254, 0.08);
      --ok: #15803d;
      --ok-dot: #16a34a;
      --ok-soft: rgba(22, 163, 74, 0.1);
      --warn: #b45309;
      --warn-dot: #d97706;
      --warn-soft: rgba(217, 119, 6, 0.12);
      --err: #b91c1c;
      --err-soft: rgba(220, 38, 38, 0.1);
      --log-bg: #111318;
      --log-border: #232732;
      --log-text: #d7dde8;
      --log-muted: #7c8598;
      --shadow-sm: 0 1px 2px rgba(16, 24, 40, 0.04);
      --radius: 10px;
      --radius-sm: 7px;
      --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", Roboto, Helvetica, Arial, sans-serif;
      --font-mono: "JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }

    html[data-theme="dark"] {
      --bg: #0c0e12;
      --surface: #13161c;
      --surface-subtle: #1a1e26;
      --border: #232834;
      --border-strong: #323a4b;
      --text: #eef1f6;
      --text-secondary: #a1abbe;
      --text-muted: #6e788c;
      --accent: #3b82f6;
      --accent-hover: #2563eb;
      --accent-soft: rgba(59, 130, 246, 0.14);
      --ok: #4ade80;
      --ok-dot: #22c55e;
      --ok-soft: rgba(34, 197, 94, 0.12);
      --warn: #fbbf24;
      --warn-dot: #f59e0b;
      --warn-soft: rgba(245, 158, 11, 0.14);
      --err: #f87171;
      --err-soft: rgba(248, 113, 113, 0.14);
      --log-bg: #090b0f;
      --log-border: #1e232e;
      --log-text: #d7dde8;
      --log-muted: #697387;
      --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.28);
    }

    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      min-height: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 14px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }

    /* Top bar */
    .topbar {
      position: sticky;
      top: 0;
      z-index: 20;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
    }
    .topbar-inner {
      max-width: 1120px;
      margin: 0 auto;
      padding: 12px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 11px;
      min-width: 0;
    }
    .brand-mark {
      width: 36px;
      height: 36px;
      border-radius: 9px;
      display: grid;
      place-items: center;
      flex-shrink: 0;
    }
    .brand-badge-rect {
      fill: url(#db-bg-light);
      stroke: url(#db-rim-light);
      stroke-width: 5;
    }
    html[data-theme="dark"] .brand-badge-rect {
      fill: url(#db-bg-dark);
      stroke: url(#db-rim-dark);
      stroke-width: 4;
    }
    .brand-text {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .brand-title-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .brand-title {
      font-size: 14.5px;
      font-weight: 600;
      letter-spacing: -0.015em;
      white-space: nowrap;
    }
    .version-tag {
      font-family: var(--font-mono);
      font-size: 11px;
      font-weight: 500;
      color: var(--text-secondary);
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      padding: 1px 6px;
      border-radius: 5px;
    }
    .brand-sub {
      font-size: 12px;
      color: var(--text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .topbar-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .status-pill {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 5px 10px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 500;
      border: 1px solid var(--border);
      background: var(--surface-subtle);
      color: var(--text-secondary);
    }
    .status-pill.online {
      background: var(--ok-soft);
      border-color: rgba(22, 163, 74, 0.28);
      color: var(--ok);
    }
    .status-pill.offline {
      background: var(--err-soft);
      border-color: rgba(220, 38, 38, 0.28);
      color: var(--err);
    }
    .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: currentColor;
      flex-shrink: 0;
    }
    .status-pill.online .dot {
      background: var(--ok-dot);
    }

    /* Buttons */
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      height: 32px;
      padding: 0 12px;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 500;
      text-decoration: none;
      cursor: pointer;
      transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
      white-space: nowrap;
    }
    .btn:hover {
      background: var(--surface-subtle);
      border-color: var(--border-strong);
    }
    .btn:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .btn-primary {
      background: var(--accent);
      border-color: var(--accent);
      color: #ffffff;
    }
    .btn-primary:hover {
      background: var(--accent-hover);
      border-color: var(--accent-hover);
      color: #ffffff;
    }
    .btn-danger {
      color: var(--err);
      border-color: rgba(220, 38, 38, 0.28);
      background: transparent;
    }
    .btn-danger:hover {
      background: var(--err-soft);
      border-color: rgba(220, 38, 38, 0.45);
    }
    .btn-icon {
      width: 32px;
      padding: 0;
    }
    .btn-sm {
      height: 27px;
      padding: 0 9px;
      font-size: 12px;
    }

    /* Layout */
    .container {
      max-width: 1120px;
      margin: 0 auto;
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    /* Summary metrics */
    .metrics-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }
    @media (max-width: 900px) {
      .metrics-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 520px) {
      .metrics-grid { grid-template-columns: 1fr; }
    }

    .metric-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 14px 16px;
      box-shadow: var(--shadow-sm);
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
    }
    .metric-label {
      font-size: 11.5px;
      font-weight: 500;
      color: var(--text-muted);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .metric-value {
      font-size: 16px;
      font-weight: 600;
      letter-spacing: -0.015em;
      color: var(--text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .metric-value.mono {
      font-family: var(--font-mono);
      font-size: 14.5px;
    }
    .metric-sub {
      font-size: 12px;
      color: var(--text-secondary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* Main split */
    .workspace {
      display: grid;
      grid-template-columns: 360px minmax(0, 1fr);
      gap: 16px;
      align-items: start;
    }
    @media (max-width: 900px) {
      .workspace { grid-template-columns: 1fr; }
    }

    .stack {
      display: flex;
      flex-direction: column;
      gap: 16px;
      min-width: 0;
    }

    .panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow-sm);
      overflow: hidden;
      min-width: 0;
    }
    .panel-header {
      padding: 12px 16px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .panel-title {
      font-size: 13px;
      font-weight: 600;
      color: var(--text);
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .panel-body {
      padding: 14px 16px;
    }

    /* Ports list */
    .port-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .port-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 9px 11px;
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      background: var(--surface-subtle);
    }
    .port-addr {
      font-family: var(--font-mono);
      font-size: 12.5px;
      font-weight: 600;
      color: var(--text);
    }
    .port-desc {
      font-size: 11.5px;
      color: var(--text-secondary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 220px;
    }
    .port-badge {
      font-family: var(--font-mono);
      font-size: 10.5px;
      padding: 2px 6px;
      border-radius: 4px;
      background: var(--ok-soft);
      color: var(--ok);
      flex-shrink: 0;
    }
    .empty-state {
      font-size: 12.5px;
      color: var(--text-muted);
      padding: 12px 2px;
      text-align: center;
    }

    /* Spec table */
    .spec-list {
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .spec-row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      font-size: 12.5px;
      padding-bottom: 8px;
      border-bottom: 1px solid var(--border);
    }
    .spec-row:last-child {
      padding-bottom: 0;
      border-bottom: none;
    }
    .spec-key {
      color: var(--text-muted);
      flex-shrink: 0;
    }
    .spec-val {
      font-family: var(--font-mono);
      font-size: 11.5px;
      color: var(--text);
      text-align: right;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 220px;
    }

    /* Controls */
    .controls-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .controls-row .btn {
      flex: 1 1 auto;
    }

    /* Activity log console */
    .log-console {
      background: var(--log-bg);
      color: var(--log-text);
      font-family: var(--font-mono);
      font-size: 12px;
      line-height: 1.55;
      height: 460px;
      overflow-y: auto;
      padding: 12px 14px;
    }
    @media (max-width: 900px) {
      .log-console { height: 320px; }
    }
    .log-line {
      display: grid;
      grid-template-columns: 64px 44px minmax(0, 1fr);
      gap: 8px;
      padding: 2.5px 0;
      border-bottom: 1px solid rgba(255, 255, 255, 0.03);
      word-break: break-word;
    }
    .log-time {
      color: var(--log-muted);
      user-select: none;
    }
    .log-tag {
      font-weight: 600;
      font-size: 10.5px;
      letter-spacing: 0.02em;
      user-select: none;
    }
    .log-tag.info { color: #60a5fa; }
    .log-tag.ok { color: #4ade80; }
    .log-tag.warn { color: #fbbf24; }
    .log-tag.error { color: #f87171; }
    .log-msg {
      color: var(--log-text);
      white-space: pre-wrap;
    }

    .notice-banner {
      display: none;
      padding: 10px 14px;
      border-radius: var(--radius-sm);
      border: 1px solid rgba(220, 38, 38, 0.35);
      background: var(--err-soft);
      color: var(--err);
      font-size: 12.5px;
      font-weight: 500;
    }
    .notice-banner.visible { display: block; }

    .footer-note {
      font-size: 12px;
      color: var(--text-muted);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      padding-top: 4px;
    }
    .footer-note code {
      font-family: var(--font-mono);
      font-size: 11.5px;
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      padding: 1px 5px;
      border-radius: 4px;
      color: var(--text-secondary);
    }

    .toast {
      position: fixed;
      right: 18px;
      bottom: 18px;
      background: var(--text);
      color: var(--surface);
      padding: 8px 13px;
      border-radius: var(--radius-sm);
      font-size: 12.5px;
      font-weight: 500;
      opacity: 0;
      transform: translateY(6px);
      pointer-events: none;
      transition: opacity 0.16s ease, transform 0.16s ease;
      z-index: 50;
    }
    .toast.show {
      opacity: 1;
      transform: translateY(0);
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">
          <svg width="36" height="36" viewBox="0 0 256 256" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="db-bg-light" x1="16" y1="16" x2="240" y2="240" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="100%" stop-color="#EAF2FF"/></linearGradient>
              <linearGradient id="db-rim-light" x1="16" y1="16" x2="240" y2="240" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#BFDBFE"/><stop offset="55%" stop-color="#CBD5E1"/><stop offset="100%" stop-color="#FCD34D"/></linearGradient>
              <linearGradient id="db-bg-dark" x1="16" y1="16" x2="240" y2="240" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#11264F"/><stop offset="100%" stop-color="#071124"/></linearGradient>
              <linearGradient id="db-rim-dark" x1="16" y1="16" x2="240" y2="240" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#3B8BFF" stop-opacity="0.48"/><stop offset="100%" stop-color="#F5B21B" stop-opacity="0.48"/></linearGradient>
              <linearGradient id="db-b" x1="60" y1="42" x2="196" y2="212" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#2563EB"/><stop offset="52%" stop-color="#1452C4"/><stop offset="100%" stop-color="#09327D"/></linearGradient>
              <linearGradient id="db-g" x1="120" y1="74" x2="214" y2="214" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FCD34D"/><stop offset="50%" stop-color="#F5A918"/><stop offset="100%" stop-color="#D47B06"/></linearGradient>
            </defs>
            <rect class="brand-badge-rect" x="12" y="12" width="232" height="232" rx="56"/>
            <g transform="translate(8, 6) scale(0.94)">
              <path fill="url(#db-b)" fill-rule="evenodd" clip-rule="evenodd" d="M64 68 L88 44 L148 44 C190 44 218 70 218 106 C218 142 190 166 148 166 L100 166 L100 210 C100 218 94 224 86 224 L78 224 C70 224 64 218 64 210 Z M100 78 L146 78 C166 78 180 89 180 106 C180 123 166 133 146 133 L100 133 Z"/>
              <circle cx="144" cy="106" r="14" fill="url(#db-g)"/>
              <path fill="url(#db-g)" d="M140 176 L182 176 L226 216 C230 220 227 224 221 224 L184 224 L138 182 C135 179 137 176 140 176 Z"/>
              <rect x="64" y="230" width="36" height="6" rx="3" fill="url(#db-g)" opacity="0.92"/>
            </g>
          </svg>
        </div>
        <div class="brand-text">
          <div class="brand-title-row">
            <span class="brand-title">RoboLab Compiler Bridge</span>
            <span class="version-tag" id="verTag">v${safeVersion}</span>
          </div>
          <span class="brand-sub">Layanan kompilasi &amp; unggah firmware lokal</span>
        </div>
      </div>

      <div class="topbar-actions">
        <div class="status-pill online" id="statusPill">
          <span class="dot"></span>
          <span id="statusPillText">Aktif · 127.0.0.1:${safePort}</span>
        </div>
        <button type="button" class="btn btn-icon" id="themeBtn" title="Ganti tema terang/gelap" aria-label="Ganti tema">
          <svg id="themeIcon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="4"/>
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>
          </svg>
        </button>
        <a href="https://robolabstudios.vercel.app" target="_blank" rel="noopener noreferrer" class="btn btn-primary">
          <span>Buka RoboLab Studio</span>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M7 17L17 7M7 7h10v10"/>
          </svg>
        </a>
      </div>
    </div>
  </header>

  <main class="container">
    <div id="stoppedBanner" class="notice-banner">
      Layanan Compiler Bridge telah dihentikan. Jalankan kembali RoboLab Compiler Bridge dari menu aplikasi atau terminal untuk mengaktifkan kompilasi lokal.
    </div>

    <!-- Summary strip -->
    <section class="metrics-grid" aria-label="Ringkasan status bridge">
      <div class="metric-card">
        <div class="metric-label">
          <span>Endpoint Lokal</span>
          <span style="color: var(--ok-dot); font-weight: 600;" id="serviceStateTag">ONLINE</span>
        </div>
        <div class="metric-value mono" id="metricEndpoint">127.0.0.1:${safePort}</div>
        <div class="metric-sub" id="metricUptime">Aktif 00:00:00</div>
      </div>

      <div class="metric-card">
        <div class="metric-label">
          <span>Koneksi Website</span>
        </div>
        <div class="metric-value" id="metricWebState">Menunggu tab web</div>
        <div class="metric-sub" id="metricWebOrigin">Buka RoboLab Studio di browser</div>
      </div>

      <div class="metric-card">
        <div class="metric-label">
          <span>Toolchain Arduino</span>
        </div>
        <div class="metric-value" id="metricCliState">Memeriksa…</div>
        <div class="metric-sub" id="metricLibCount">Memuat daftar pustaka…</div>
      </div>

      <div class="metric-card">
        <div class="metric-label">
          <span>Port Serial USB</span>
        </div>
        <div class="metric-value" id="metricPortsCount">0 perangkat</div>
        <div class="metric-sub" id="metricCompileCount">0 kompilasi sesi ini</div>
      </div>
    </section>

    <!-- Main two-column workspace -->
    <section class="workspace">
      <div class="stack">
        <!-- USB Ports -->
        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M4 17l6-6-6-6M12 19h8"/>
              </svg>
              <span>Perangkat USB Serial</span>
            </div>
            <button type="button" class="btn btn-sm" id="refreshPortsBtn">Segarkan</button>
          </div>
          <div class="panel-body">
            <div class="port-list" id="portList">
              <div class="empty-state">Memindai port serial…</div>
            </div>
          </div>
        </div>

        <!-- Environment specs -->
        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"/>
                <path d="M12 16v-4M12 8h.01"/>
              </svg>
              <span>Lingkungan Sistem</span>
            </div>
          </div>
          <div class="panel-body">
            <div class="spec-list">
              <div class="spec-row">
                <span class="spec-key">Sistem Operasi</span>
                <span class="spec-val" id="specOs">—</span>
              </div>
              <div class="spec-row">
                <span class="spec-key">Runtime Node.js</span>
                <span class="spec-val" id="specNode">—</span>
              </div>
              <div class="spec-row">
                <span class="spec-key">Arduino CLI</span>
                <span class="spec-val" id="specCliPath" title="">—</span>
              </div>
              <div class="spec-row">
                <span class="spec-key">URL Health Check</span>
                <span class="spec-val" id="specHealthUrl">http://127.0.0.1:${safePort}/api/health</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Actions -->
        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">Kontrol Layanan</div>
          </div>
          <div class="panel-body">
            <div class="controls-row">
              <button type="button" class="btn" id="testConnBtn">Uji Koneksi</button>
              <button type="button" class="btn" id="copyUrlBtn">Salin Endpoint</button>
              <button type="button" class="btn btn-danger" id="stopBtn">Hentikan Bridge</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Live activity console -->
      <div class="panel">
        <div class="panel-header">
          <div class="panel-title">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="4 17 10 11 4 5"/>
              <line x1="12" y1="19" x2="20" y2="19"/>
            </svg>
            <span>Log Aktivitas &amp; Kompilasi</span>
          </div>
          <div style="display: flex; gap: 6px;">
            <button type="button" class="btn btn-sm" id="copyLogBtn">Salin Log</button>
            <button type="button" class="btn btn-sm" id="clearLogBtn">Bersihkan</button>
          </div>
        </div>
        <div class="log-console" id="logConsole" role="log" aria-live="polite"></div>
      </div>
    </section>

    <footer class="footer-note">
      <span>Biarkan layanan ini berjalan saat mengompilasi atau mengunggah sketch dari RoboLab Studio Web.</span>
      <span>Listening on <code>127.0.0.1:${safePort}</code> (loopback only)</span>
    </footer>
  </main>

  <div class="toast" id="toast" role="status" aria-live="polite"></div>

  <script>
    (function () {
      const $ = (id) => document.getElementById(id);
      const logEl = $('logConsole');
      const seenIds = new Set();
      let startedAt = Date.now();
      let isStopped = false;
      let eventSource = null;

      // Theme setup
      const savedTheme = localStorage.getItem('robolab_bridge_theme');
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      function applyTheme(mode) {
        document.documentElement.setAttribute('data-theme', mode);
        localStorage.setItem('robolab_bridge_theme', mode);
      }
      applyTheme(savedTheme || (prefersDark ? 'dark' : 'light'));
      $('themeBtn').addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme');
        applyTheme(cur === 'dark' ? 'light' : 'dark');
      });

      function showToast(msg) {
        const t = $('toast');
        t.textContent = msg;
        t.classList.add('show');
        clearTimeout(t._timer);
        t._timer = setTimeout(() => t.classList.remove('show'), 2200);
      }

      function fmtTime(ts) {
        const d = new Date(ts || Date.now());
        return d.toTimeString().slice(0, 8);
      }

      function fmtUptime(sec) {
        const s = Math.max(0, Math.floor(sec));
        const h = String(Math.floor(s / 3600)).padStart(2, '0');
        const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
        const r = String(s % 60).padStart(2, '0');
        return 'Aktif ' + h + ':' + m + ':' + r;
      }

      function fmtAgo(ts) {
        if (!ts) return '';
        const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
        if (diff < 5) return 'baru saja';
        if (diff < 60) return diff + ' dtk lalu';
        const mins = Math.floor(diff / 60);
        return mins + ' mnt lalu';
      }

      function appendLog(entry) {
        if (!entry || (entry.id && seenIds.has(entry.id))) return;
        if (entry.id) seenIds.add(entry.id);
        const line = document.createElement('div');
        line.className = 'log-line';

        const lvl = (entry.level || 'info').toLowerCase();
        const label = lvl === 'ok' ? 'OK' : lvl === 'warn' ? 'WARN' : lvl === 'error' ? 'ERR' : 'INFO';

        const tSpan = document.createElement('span');
        tSpan.className = 'log-time';
        tSpan.textContent = fmtTime(entry.ts);

        const tagSpan = document.createElement('span');
        tagSpan.className = 'log-tag ' + (lvl === 'ok' || lvl === 'warn' || lvl === 'error' ? lvl : 'info');
        tagSpan.textContent = label;

        const msgSpan = document.createElement('span');
        msgSpan.className = 'log-msg';
        msgSpan.textContent = String(entry.message || '');

        line.appendChild(tSpan);
        line.appendChild(tagSpan);
        line.appendChild(msgSpan);
        logEl.appendChild(line);

        while (logEl.children.length > 250) {
          logEl.removeChild(logEl.firstChild);
        }
        logEl.scrollTop = logEl.scrollHeight;
      }

      function setOfflineUI() {
        isStopped = true;
        const pill = $('statusPill');
        pill.classList.remove('online');
        pill.classList.add('offline');
        $('statusPillText').textContent = 'Terhenti';
        $('serviceStateTag').textContent = 'OFFLINE';
        $('serviceStateTag').style.color = 'var(--err)';
        $('stoppedBanner').classList.add('visible');
        $('stopBtn').disabled = true;
        if (eventSource) {
          eventSource.close();
          eventSource = null;
        }
      }

      function renderStatus(data) {
        if (!data) return;
        if (data.startedAt) startedAt = data.startedAt;
        const p = data.port || ${safePort};
        $('verTag').textContent = 'v' + (data.version || '${safeVersion}');
        $('statusPillText').textContent = 'Aktif · 127.0.0.1:' + p;
        $('metricEndpoint').textContent = '127.0.0.1:' + p;
        $('specHealthUrl').textContent = 'http://127.0.0.1:' + p + '/api/health';

        const webConnected = data.lastWebPingAt && (Date.now() - data.lastWebPingAt) < 20000;
        if (webConnected) {
          $('metricWebState').textContent = 'Terdeteksi di Web';
          $('metricWebState').style.color = 'var(--ok)';
          const host = (data.lastWebOrigin || 'RoboLab Web').replace(/^https?:\\/\\//, '');
          $('metricWebOrigin').textContent = host + ' · ' + fmtAgo(data.lastWebPingAt);
        } else {
          $('metricWebState').textContent = 'Siap dihubungkan';
          $('metricWebState').style.color = '';
          $('metricWebOrigin').textContent = data.lastWebOrigin
            ? 'Terakhir: ' + data.lastWebOrigin.replace(/^https?:\\/\\//, '')
            : 'Buka RoboLab Studio di browser';
        }

        $('metricCliState').textContent = data.arduinoCliExists ? 'Siap digunakan' : 'Perlu arduino-cli';
        $('metricCliState').style.color = data.arduinoCliExists ? '' : 'var(--warn)';
        $('metricLibCount').textContent = (data.librariesCount || 0) + ' pustaka C++ tersedia';
        $('metricCompileCount').textContent = (data.totalCompiles || 0) + ' kompilasi sesi ini';

        const osName = data.platform === 'win32' ? 'Windows' : data.platform === 'darwin' ? 'macOS' : 'Linux';
        $('specOs').textContent = osName + ' (' + (data.arch || '') + ')';
        $('specNode').textContent = data.nodeVersion || '—';
        $('specCliPath').textContent = data.arduinoCliPath || '—';
        $('specCliPath').title = data.arduinoCliPath || '';

        if (Array.isArray(data.recentLogs)) {
          data.recentLogs.forEach(appendLog);
        }
      }

      async function fetchStatus() {
        if (isStopped) return;
        try {
          const resp = await fetch('/api/bridge-status', { cache: 'no-store' });
          if (!resp.ok) throw new Error('HTTP ' + resp.status);
          const data = await resp.json();
          renderStatus(data);
        } catch (err) {
          if (isStopped) return;
        }
      }

      async function fetchPorts() {
        if (isStopped) return;
        const btn = $('refreshPortsBtn');
        btn.disabled = true;
        try {
          const resp = await fetch('/api/ports', { cache: 'no-store' });
          const data = await resp.json();
          const ports = Array.isArray(data.ports) ? data.ports : [];
          $('metricPortsCount').textContent = ports.length === 0
            ? 'Tidak ada perangkat'
            : ports.length + ' port terdeteksi';

          const list = $('portList');
          list.innerHTML = '';
          if (ports.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'empty-state';
            empty.textContent = 'Belum ada board Arduino / ESP yang tersambung ke USB.';
            list.appendChild(empty);
          } else {
            ports.forEach((p) => {
              const row = document.createElement('div');
              row.className = 'port-item';

              const left = document.createElement('div');
              left.style.minWidth = '0';
              const addr = document.createElement('div');
              addr.className = 'port-addr';
              addr.textContent = p.address || p.path || 'Port';
              const desc = document.createElement('div');
              desc.className = 'port-desc';
              desc.textContent = p.label || p.boardName || 'USB Serial Device';
              left.appendChild(addr);
              left.appendChild(desc);

              const badge = document.createElement('span');
              badge.className = 'port-badge';
              badge.textContent = p.isBluetooth ? 'BT' : 'USB';

              row.appendChild(left);
              row.appendChild(badge);
              list.appendChild(row);
            });
          }
        } catch (err) {
          $('portList').innerHTML = '<div class="empty-state">Gagal membaca daftar port serial.</div>';
        } finally {
          btn.disabled = false;
        }
      }

      function connectEvents() {
        if (isStopped || typeof EventSource === 'undefined') return;
        eventSource = new EventSource('/api/bridge-events');
        eventSource.onmessage = (ev) => {
          try {
            const payload = JSON.parse(ev.data);
            if (payload.type === 'log') appendLog(payload.entry);
            if (payload.type === 'status') renderStatus(payload.data);
          } catch {}
        };
        eventSource.onerror = () => {
          if (isStopped && eventSource) eventSource.close();
        };
      }

      $('refreshPortsBtn').addEventListener('click', () => {
        fetchPorts();
        showToast('Memindai port USB…');
      });

      $('testConnBtn').addEventListener('click', async () => {
        try {
          const r = await fetch('/api/health', { cache: 'no-store' });
          const j = await r.json();
          if (j && j.ok) {
            appendLog({ id: 'test-' + Date.now(), ts: Date.now(), level: 'ok', message: 'Uji koneksi berhasil — API aktif di port ' + (j.port || ${safePort}) });
            showToast('Bridge merespons normal');
          }
        } catch {
          showToast('Bridge tidak merespons');
        }
      });

      $('copyUrlBtn').addEventListener('click', () => {
        const url = 'http://' + $('metricEndpoint').textContent;
        navigator.clipboard.writeText(url).then(() => showToast('Endpoint disalin: ' + url));
      });

      $('copyLogBtn').addEventListener('click', () => {
        const lines = Array.from(logEl.querySelectorAll('.log-line')).map((el) => el.textContent).join('\\n');
        navigator.clipboard.writeText(lines).then(() => showToast('Log disalin ke clipboard'));
      });

      $('clearLogBtn').addEventListener('click', () => {
        logEl.innerHTML = '';
        showToast('Tampilan log dibersihkan');
      });

      $('stopBtn').addEventListener('click', async () => {
        if (!confirm('Hentikan layanan RoboLab Compiler Bridge sekarang?')) return;
        try {
          await fetch('/api/shutdown', { method: 'POST' });
          appendLog({ id: 'stop-' + Date.now(), ts: Date.now(), level: 'warn', message: 'Layanan dihentikan oleh pengguna.' });
          setOfflineUI();
          showToast('Layanan dihentikan');
        } catch {
          setOfflineUI();
        }
      });

      // Live uptime tick + periodic status sync
      setInterval(() => {
        if (!isStopped) {
          $('metricUptime').textContent = fmtUptime((Date.now() - startedAt) / 1000);
        }
      }, 1000);
      setInterval(fetchStatus, 4000);
      setInterval(fetchPorts, 12000);

      fetchStatus();
      fetchPorts();
      connectEvents();
    })();
  </script>
</body>
</html>`;
}

module.exports = {
  renderBridgeDashboardHtml,
};
