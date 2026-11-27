/**
 * OpenCode Studio - Action-Driven Zero-Prompt Frontend
 * Manages dynamic model discovery, preset workflow actions, live token/tool streaming,
 * bottom-left model limit & cooldown timer, and one-click project runner.
 */

(function () {
  'use strict';

  // Action Titles and Metadata
  const ACTION_META = {
    analyze_arch: { title: 'Architecture Audit Report', icon: '🏛️' },
    smart_run: { title: 'Smart AI Run & Launch', icon: '🚀' },
    code_audit: { title: 'Code Quality & Security Audit', icon: '🛡️' },
    gen_notion: { title: 'Notion Project Status Page', icon: '📓' },
    explain_entry: { title: 'Entry Points & Flow Analysis', icon: '🧭' }
  };

  const LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15-minute rate limit window

  // State Management
  const state = {
    currentProjectPath: null,
    fileTree: [],
    flattenedFiles: [],
    discoveredModels: [],
    selectedModel: 'opencode/big-pickle',
    isActionRunning: false,
    activeActionId: null,
    activeReportRawText: '',
    activeReportRawCliText: '',
    showRawCliLogs: false,
    renderScheduled: false,
    viewMode: 'rendered', // 'rendered' or 'raw'
    notionMode: 'create',
    notionPagesCache: [],
    notionHasEnvToken: false,

    // Project Runner State
    isProjectRunning: false,
    currentRunningCommand: null,
    currentRunningPort: null,
    currentDetectedUrl: null,
    autoScrollLogs: true,
    logEntriesCount: 0
  };

  // Model Token Quotas (Per 15-Minute Window)
  const MODEL_TOKEN_QUOTAS = {
    'opencode/big-pickle': 100000,
    'opencode/deepseek-v4.1-flash-free': 100000,
    'opencode/mimo-v2.6-flash-free': 100000,
    'opencode/nemotron-3.5-lightning-free': 100000,
    'opencode/nemotron-3.5-super-vl-free': 100000,
    'opencode/flint-40b-free': 100000,
    'opencode/hy4-flash-free': 100000,
    'openrouter/qwen/qwen3-coder:free': 80000,
    'openrouter/meta-llama/llama-3.3-70b-instruct:free': 80000,
    'openrouter/google/gemini-2.0-flash-exp:free': 80000
  };
  const DEFAULT_TOKEN_QUOTA = 100000;

  // Model Limit & Cooldown Tracker State (Persisted in localStorage)
  const limitState = {
    sessionRequests: 0,
    tokensUsed: {}, // modelId -> number of tokens used
    windowStartTime: Date.now(),
    cooldownUntil: null,
    rateLimited: false,
    timerInterval: null
  };

  // DOM Elements Cache
  const elements = {
    // Header
    activeProjectPill: document.getElementById('active-project-pill'),
    projectPillLabel: document.getElementById('project-pill-label'),
    projectWorkspaceDot: document.getElementById('project-workspace-dot'),
    modelSelect: document.getElementById('model-select'),
    btnRefreshModels: document.getElementById('btn-refresh-models'),
    customModelInput: document.getElementById('custom-model-input'),
    btnCliStatus: document.getElementById('btn-cli-status'),
    cliStatusDot: document.getElementById('cli-status-dot'),
    cliStatusLabel: document.getElementById('cli-status-label'),
    btnToggleOutput: document.getElementById('btn-toggle-output'),
    outputBadge: document.getElementById('output-badge'),

    // Sidebar
    btnSelectFolder: document.getElementById('btn-select-folder'),
    recentProjectsSelect: document.getElementById('recent-projects-select'),
    fileSearchInput: document.getElementById('file-search-input'),
    btnClearSearch: document.getElementById('btn-clear-search'),
    btnRefreshTree: document.getElementById('btn-refresh-tree'),
    fileTreeContainer: document.getElementById('file-tree-container'),

    // Pinned Bottom-Left Limit & Cooldown Widget
    sidebarLimitWidget: document.getElementById('sidebar-limit-widget'),
    limitModelName: document.getElementById('limit-model-name'),
    limitStatusBadge: document.getElementById('limit-status-badge'),
    tokenRestCount: document.getElementById('token-rest-count'),
    tokenRestUnit: document.getElementById('token-rest-unit'),
    tokenRestPercent: document.getElementById('token-rest-percent'),
    tokenUsedCount: document.getElementById('token-used-count'),
    timerLabel: document.getElementById('timer-label'),
    timerVal: document.getElementById('timer-val'),
    limitProgressFill: document.getElementById('limit-progress-fill'),

    // Workflow Cards
    workflowCards: document.querySelectorAll('.workflow-card'),
    workflowActiveBadge: document.getElementById('workflow-active-badge'),
    workflowActiveText: document.getElementById('workflow-active-text'),

    // Report Section
    reportTitle: document.getElementById('report-title'),
    reportModelBadge: document.getElementById('report-model-badge'),
    reportStatusBadge: document.getElementById('report-status-badge'),
    tabRenderedView: document.getElementById('tab-rendered-view'),
    tabRawView: document.getElementById('tab-raw-view'),
    btnToggleCliLogs: document.getElementById('btn-toggle-cli-logs'),
    btnStopAgent: document.getElementById('btn-stop-agent'),
    btnPushNotion: document.getElementById('btn-push-notion'),
    btnCopyReport: document.getElementById('btn-copy-report'),
    btnClearReport: document.getElementById('btn-clear-report'),
    reportBody: document.getElementById('report-body'),
    reportPlaceholder: document.getElementById('report-placeholder'),
    reportMarkdownContent: document.getElementById('report-markdown-content'),
    reportRawContent: document.getElementById('report-raw-content'),
    rawMarkdownCode: document.getElementById('raw-markdown-code'),

    // Live App Console Drawer
    outputDrawer: document.getElementById('output-drawer'),
    drawerHeader: document.getElementById('drawer-header'),
    btnCollapseToggle: document.getElementById('btn-collapse-toggle'),
    drawerCommandBadge: document.getElementById('drawer-command-badge'),
    drawerStatusPill: document.getElementById('drawer-status-pill'),
    drawerStatusText: document.getElementById('drawer-status-text'),
    btnOpenBrowser: document.getElementById('btn-open-browser'),
    btnBrowserLabel: document.getElementById('btn-browser-label'),
    btnRestartProject: document.getElementById('btn-restart-project'),
    btnStopProject: document.getElementById('btn-stop-project'),
    btnAutoScroll: document.getElementById('btn-autoscroll'),
    btnClearLogs: document.getElementById('btn-clear-logs'),
    btnExpandDrawer: document.getElementById('btn-expand-drawer'),
    terminalLogs: document.getElementById('terminal-logs'),

    // File Preview Modal
    filePreviewModal: document.getElementById('file-preview-modal'),
    modalFilename: document.getElementById('modal-filename'),
    modalFilesize: document.getElementById('modal-filesize'),
    modalCodeGutter: document.getElementById('modal-code-gutter'),
    modalCodeContent: document.getElementById('modal-code-content'),
    btnCopyPreview: document.getElementById('btn-copy-preview'),
    btnCloseModal: document.getElementById('btn-close-modal'),

    // CLI Settings Modal
    cliSettingsModal: document.getElementById('cli-settings-modal'),
    btnCloseCliModal: document.getElementById('btn-close-cli-modal'),
    cliDetailStatus: document.getElementById('cli-detail-status'),
    cliDetailPath: document.getElementById('cli-detail-path'),
    cliDetailVersion: document.getElementById('cli-detail-version'),
    cliDetailConfig: document.getElementById('cli-detail-config'),
    customBinPathInput: document.getElementById('custom-bin-path-input'),
    btnBrowseBin: document.getElementById('btn-browse-bin'),
    btnSaveBin: document.getElementById('btn-save-bin'),

    // Push to Notion Modal
    notionPushModal: document.getElementById('notion-push-modal'),
    btnCloseNotionModal: document.getElementById('btn-close-notion-modal'),
    notionTokenInput: document.getElementById('notion-token-input'),
    btnLoadNotionPages: document.getElementById('btn-load-notion-pages'),
    notionModeCreate: document.getElementById('notion-mode-create'),
    notionModeAppend: document.getElementById('notion-mode-append'),
    notionCreatePanel: document.getElementById('notion-create-panel'),
    notionAppendPanel: document.getElementById('notion-append-panel'),
    notionPageTitleInput: document.getElementById('notion-page-title-input'),
    notionParentSelect: document.getElementById('notion-parent-select'),
    notionParentIdInput: document.getElementById('notion-parent-id-input'),
    notionTargetSearch: document.getElementById('notion-target-search'),
    notionTargetSelect: document.getElementById('notion-target-select'),
    notionPushFeedback: document.getElementById('notion-push-feedback'),
    btnConfirmPushNotion: document.getElementById('btn-confirm-push-notion')
  };

  /**
   * Escape HTML entities
   */
  function escapeHtml(str) {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  function formatTime(timestamp) {
    const d = new Date(timestamp);
    return d.toTimeString().split(' ')[0];
  }

  function formatDuration(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  /**
   * ANSI Escape Code Parser to Styled Spans
   */
  function parseAnsiToHtml(ansiString) {
    if (!ansiString) return '';
    const ansiRegex = /\u001b\[([0-9;]*)m/g;
    let html = '';
    let lastIndex = 0;
    let match;
    let currentClasses = new Set();

    const colorMap = {
      '30': 'ansi-black',
      '31': 'ansi-red',
      '32': 'ansi-green',
      '33': 'ansi-yellow',
      '34': 'ansi-blue',
      '35': 'ansi-magenta',
      '36': 'ansi-cyan',
      '37': 'ansi-white',
      '90': 'ansi-dim',
      '1': 'ansi-bold',
      '2': 'ansi-dim'
    };

    while ((match = ansiRegex.exec(ansiString)) !== null) {
      const textChunk = ansiString.substring(lastIndex, match.index);
      if (textChunk) {
        if (currentClasses.size > 0) {
          html += `<span class="${Array.from(currentClasses).join(' ')}">${escapeHtml(textChunk)}</span>`;
        } else {
          html += escapeHtml(textChunk);
        }
      }

      const codes = match[1].split(';').filter(Boolean);
      if (codes.length === 0 || codes.includes('0')) {
        currentClasses.clear();
      } else {
        for (const code of codes) {
          if (colorMap[code]) {
            currentClasses.add(colorMap[code]);
          }
        }
      }

      lastIndex = ansiRegex.lastIndex;
    }

    const remainingText = ansiString.substring(lastIndex);
    if (remainingText) {
      if (currentClasses.size > 0) {
        html += `<span class="${Array.from(currentClasses).join(' ')}">${escapeHtml(remainingText)}</span>`;
      } else {
        html += escapeHtml(remainingText);
      }
    }

    return html;
  }

  /**
   * Client-Side Lightweight SVG Mermaid Flowchart Generator
   * Zero external dependencies, 100% in-memory rendering.
   */
  function renderMermaidToSvg(code) {
    const lines = code.trim().split('\n');
    let direction = 'TD';
    const nodes = new Map();
    const edges = [];

    for (let rawLine of lines) {
      let line = rawLine.trim();
      if (!line || line.startsWith('%%') || line.startsWith('subgraph') || line === 'end') continue;
      if (line.startsWith('graph') || line.startsWith('flowchart')) {
        const parts = line.split(/\s+/);
        if (parts[1]) direction = parts[1].toUpperCase();
        continue;
      }

      // Match edge: fromNode --> toNode with optional shapes & labels
      const edgeRegex = /^([a-zA-Z0-9_\-]+)(?:\[(?:\"|\')?(.*?)(?:\"|\')?\]|\((?:\"|\')?(.*?)(?:\"|\')?\))?\s*(-->|---|-.->|==>)(?:\|(.*?)\|)?\s*([a-zA-Z0-9_\-]+)(?:\[(?:\"|\')?(.*?)(?:\"|\')?\]|\((?:\"|\')?(.*?)(?:\"|\')?\))?/;
      const m = line.match(edgeRegex);
      if (m) {
        const fromId = m[1];
        const fromLabel = m[2] || m[3] || fromId;
        const edgeType = m[4];
        const edgeLabel = m[5] || '';
        const toId = m[6];
        const toLabel = m[7] || m[8] || toId;

        const cleanFrom = fromLabel.replace(/^[\"\'\(\[\{]+|[\"\'\)\]\}]+$/g, '');
        const cleanTo = toLabel.replace(/^[\"\'\(\[\{]+|[\"\'\)\]\}]+$/g, '');

        if (!nodes.has(fromId)) nodes.set(fromId, { id: fromId, label: cleanFrom });
        else if (fromLabel !== fromId) nodes.get(fromId).label = cleanFrom;

        if (!nodes.has(toId)) nodes.set(toId, { id: toId, label: cleanTo });
        else if (toLabel !== toId) nodes.get(toId).label = cleanTo;

        edges.push({ from: fromId, to: toId, label: edgeLabel.trim(), type: edgeType });
      } else {
        // Single node definition: ID["Label"]
        const nodeRegex = /^([a-zA-Z0-9_\-]+)(?:\[(?:\"|\')?(.*?)(?:\"|\')?\]|\((?:\"|\')?(.*?)(?:\"|\')?\))/;
        const nm = line.match(nodeRegex);
        if (nm) {
          const nId = nm[1];
          const nLabel = nm[2] || nm[3] || nId;
          nodes.set(nId, { id: nId, label: nLabel.replace(/^[\"\'\(\[\{]+|[\"\'\)\]\}]+$/g, '') });
        }
      }
    }

    if (nodes.size === 0) {
      return `<div class="code-block-wrapper"><pre><code>${escapeHtml(code)}</code></pre></div>`;
    }

    // Assign layers / ranks using BFS
    const inDegree = new Map();
    const adj = new Map();
    for (const [id] of nodes) {
      inDegree.set(id, 0);
      adj.set(id, []);
    }
    for (const edge of edges) {
      if (adj.has(edge.from) && inDegree.has(edge.to)) {
        adj.get(edge.from).push(edge.to);
        inDegree.set(edge.to, inDegree.get(edge.to) + 1);
      }
    }

    const layers = [];
    const nodeLayer = new Map();
    let currentLayerNodes = [];
    for (const [id, deg] of inDegree) {
      if (deg === 0) {
        currentLayerNodes.push(id);
        nodeLayer.set(id, 0);
      }
    }
    if (currentLayerNodes.length === 0) {
      currentLayerNodes.push(Array.from(nodes.keys())[0]);
      nodeLayer.set(currentLayerNodes[0], 0);
    }

    let layerIdx = 0;
    while (currentLayerNodes.length > 0) {
      layers.push(currentLayerNodes);
      const nextLayerNodes = [];
      for (const u of currentLayerNodes) {
        for (const v of adj.get(u) || []) {
          if (!nodeLayer.has(v)) {
            nodeLayer.set(v, layerIdx + 1);
            nextLayerNodes.push(v);
          }
        }
      }
      layerIdx++;
      currentLayerNodes = Array.from(new Set(nextLayerNodes));
    }

    for (const [id] of nodes) {
      if (!nodeLayer.has(id)) {
        if (layers.length === 0) layers.push([]);
        layers[0].push(id);
        nodeLayer.set(id, 0);
      }
    }

    const isLR = direction === 'LR';
    const nodeCoords = new Map();
    const nodeW = 165;
    const nodeH = 46;
    const gapX = isLR ? 130 : 45;
    const gapY = isLR ? 45 : 85;

    let totalW = 0;
    let totalH = 0;

    if (isLR) {
      let maxLayerLen = 0;
      for (const lyr of layers) maxLayerLen = Math.max(maxLayerLen, lyr.length);
      totalW = layers.length * (nodeW + gapX) + 60;
      totalH = Math.max(220, maxLayerLen * (nodeH + gapY) + 60);

      for (let c = 0; c < layers.length; c++) {
        const colNodes = layers[c];
        const colHeight = colNodes.length * (nodeH + gapY) - gapY;
        const startY = (totalH - colHeight) / 2;
        for (let r = 0; r < colNodes.length; r++) {
          const id = colNodes[r];
          const x = 30 + c * (nodeW + gapX);
          const y = startY + r * (nodeH + gapY);
          nodeCoords.set(id, { x, y, cx: x + nodeW / 2, cy: y + nodeH / 2 });
        }
      }
    } else {
      let maxLayerLen = 0;
      for (const lyr of layers) maxLayerLen = Math.max(maxLayerLen, lyr.length);
      totalW = Math.max(500, maxLayerLen * (nodeW + gapX) + 60);
      totalH = layers.length * (nodeH + gapY) + 60;

      for (let r = 0; r < layers.length; r++) {
        const rowNodes = layers[r];
        const rowWidth = rowNodes.length * (nodeW + gapX) - gapX;
        const startX = (totalW - rowWidth) / 2;
        for (let c = 0; c < rowNodes.length; c++) {
          const id = rowNodes[c];
          const x = startX + c * (nodeW + gapX);
          const y = 30 + r * (nodeH + gapY);
          nodeCoords.set(id, { x, y, cx: x + nodeW / 2, cy: y + nodeH / 2 });
        }
      }
    }

    let pathsSvg = '';
    for (const edge of edges) {
      const from = nodeCoords.get(edge.from);
      const to = nodeCoords.get(edge.to);
      if (!from || !to) continue;

      let sx, sy, tx, ty, c1x, c1y, c2x, c2y;
      if (isLR) {
        sx = from.x + nodeW;
        sy = from.cy;
        tx = to.x;
        ty = to.cy;
        const dx = (tx - sx) / 2;
        c1x = sx + dx;
        c1y = sy;
        c2x = tx - dx;
        c2y = ty;
      } else {
        sx = from.cx;
        sy = from.y + nodeH;
        tx = to.cx;
        ty = to.y;
        const dy = (ty - sy) / 2;
        c1x = sx;
        c1y = sy + dy;
        c2x = tx;
        c2y = ty - dy;
      }

      const isDashed = edge.type.includes('.');
      const isThick = edge.type.includes('=');
      const strokeDash = isDashed ? 'stroke-dasharray="4,4"' : '';
      const strokeWidth = isThick ? '2.5' : '1.5';

      pathsSvg += `<path d="M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tx} ${ty}" fill="none" stroke="#38bdf8" stroke-width="${strokeWidth}" ${strokeDash} marker-end="url(#mermaid-arrow-cyan)" opacity="0.85" />`;

      if (edge.label) {
        const midX = (sx + tx) / 2;
        const midY = (sy + ty) / 2;
        pathsSvg += `
          <rect x="${midX - 30}" y="${midY - 9}" width="60" height="18" rx="4" fill="#0f172a" stroke="#334155" stroke-width="1" />
          <text x="${midX}" y="${midY + 3.5}" text-anchor="middle" font-size="9" fill="#94a3b8" font-family="monospace">${escapeHtml(edge.label)}</text>
        `;
      }
    }

    let nodesSvg = '';
    for (const [id, node] of nodes) {
      const pos = nodeCoords.get(id);
      if (!pos) continue;
      const isRoot = (inDegree.get(id) || 0) === 0;
      const strokeColor = isRoot ? '#38bdf8' : '#334155';
      const bgGradient = isRoot ? 'url(#mermaid-grad-root)' : 'url(#mermaid-grad-node)';

      nodesSvg += `
        <g class="mermaid-node-group" data-id="${escapeHtml(id)}">
          <rect x="${pos.x}" y="${pos.y}" width="${nodeW}" height="${nodeH}" rx="7" ry="7"
            fill="${bgGradient}" stroke="${strokeColor}" stroke-width="${isRoot ? 1.5 : 1}"
            filter="url(#mermaid-shadow)" />
          <text x="${pos.cx}" y="${pos.cy + 4}" text-anchor="middle" font-size="11.5" font-weight="${isRoot ? '600' : '500'}"
            fill="#f8fafc" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif">
            ${escapeHtml(node.label)}
          </text>
        </g>
      `;
    }

    const escapedRawCode = escapeHtml(code);

    return `
      <div class="mermaid-diagram-card">
        <div class="mermaid-card-header">
          <div class="mermaid-title-row">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="mermaid-icon">
              <polygon points="12 2 2 7 12 12 22 7 12 2"></polygon>
              <polyline points="2 17 12 22 22 17"></polyline>
              <polyline points="2 12 12 17 22 12"></polyline>
            </svg>
            <span class="mermaid-card-label">Architecture Diagram (${direction})</span>
          </div>
          <button class="code-copy-btn" data-code="${escapedRawCode}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:12px;height:12px">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
            <span>Copy Mermaid</span>
          </button>
        </div>
        <div class="mermaid-svg-scroll">
          <svg viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}" class="mermaid-svg">
            <defs>
              <marker id="mermaid-arrow-cyan" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#38bdf8" />
              </marker>
              <filter id="mermaid-shadow" x="-10%" y="-10%" width="125%" height="125%">
                <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000000" flood-opacity="0.35" />
              </filter>
              <linearGradient id="mermaid-grad-root" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#1e293b" />
                <stop offset="100%" stop-color="#0f172a" />
              </linearGradient>
              <linearGradient id="mermaid-grad-node" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#1e293b" />
                <stop offset="100%" stop-color="#131e32" />
              </linearGradient>
            </defs>
            <g class="mermaid-edges">${pathsSvg}</g>
            <g class="mermaid-nodes">${nodesSvg}</g>
          </svg>
        </div>
      </div>
    `;
  }

  /**
   * Parse Markdown Tables to Styled Responsive HTML Tables
   */
  function parseMarkdownTables(text) {
    const lines = text.split('\n');
    const result = [];
    let inTable = false;
    let tableRows = [];

    function formatNotionCell(cellHtml) {
      const trimmed = cellHtml.trim();
      if (/^(?:✅\s*)?Done$/i.test(trimmed)) {
        return '<span class="notion-badge notion-badge-done">✅ Done</span>';
      }
      if (/^High$/i.test(trimmed)) {
        return '<span class="notion-badge notion-badge-high">High</span>';
      }
      if (/^Medium$/i.test(trimmed)) {
        return '<span class="notion-badge notion-badge-medium">Medium</span>';
      }
      if (/^Low$/i.test(trimmed)) {
        return '<span class="notion-badge notion-badge-low">Low</span>';
      }
      if (/^(Frontend|Backend|Config|Testing)$/i.test(trimmed)) {
        return `<span class="notion-badge notion-badge-cat">${trimmed}</span>`;
      }
      return cellHtml;
    }

    function buildHtmlTable(rows) {
      if (rows.length < 2) return rows.join('\n');
      const parseRow = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

      const headers = parseRow(rows[0]);
      const hasSeparator = rows.length > 1 && /^\|?[\s\-:]+\|?/.test(rows[1]);
      const bodyRows = hasSeparator ? rows.slice(2) : rows.slice(1);

      let html = '<div class="table-wrapper"><table class="markdown-table notion-table"><thead><tr>';
      for (const h of headers) {
        html += `<th>${h}</th>`;
      }
      html += '</tr></thead><tbody>';

      for (const r of bodyRows) {
        const cells = parseRow(r);
        html += '<tr>';
        for (const c of cells) {
          html += `<td>${formatNotionCell(c)}</td>`;
        }
        html += '</tr>';
      }

      html += '</tbody></table></div>';
      return html;
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.startsWith('|') && line.endsWith('|')) {
        inTable = true;
        tableRows.push(line);
      } else {
        if (inTable) {
          if (tableRows.length >= 2) {
            result.push(buildHtmlTable(tableRows));
          } else {
            result.push(...tableRows);
          }
          tableRows = [];
          inTable = false;
        }
        result.push(lines[i]);
      }
    }

    if (inTable && tableRows.length >= 2) {
      result.push(buildHtmlTable(tableRows));
    }

    return result.join('\n');
  }

  /**
   * Custom Markdown, Notion Elements & Tool-Call Stream Parser
   */
  function parseMarkdown(text) {
    if (!text) return '';

    // 1. Protect Mermaid diagram blocks
    const mermaidBlocks = [];
    let processed = text.replace(/```mermaid\s*\n([\s\S]*?)```/gi, function (_, code) {
      const index = mermaidBlocks.length;
      mermaidBlocks.push(code.trim());
      return `__MERMAID_BLOCK_${index}__`;
    });

    // 2. Protect standard code blocks
    const codeBlocks = [];
    processed = processed.replace(/```([a-zA-Z0-9_\-\.\+]*)\n([\s\S]*?)```/g, function (_, lang, code) {
      const index = codeBlocks.length;
      codeBlocks.push({ lang: lang.trim().toLowerCase(), code });
      return `__CODE_BLOCK_${index}__`;
    });

    // 3. Escape HTML
    processed = escapeHtml(processed);

    // 4. Step Badges & Live Activity Events (after escaping so tags render cleanly)
    processed = processed.replace(/^(?:&gt;\s*)?\[STEP:\s*(.*?)\]/gim, '<div class="step-badge-pill"><span class="step-dot"></span><span>$1</span></div>');
    processed = processed.replace(/^(?:\[Tool Call\]|Tool Call:|Executing Tool:)\s*(.*$)/gim, '<div class="step-badge-pill"><span class="step-dot"></span><span>⚡ Tool Call: $1</span></div>');
    processed = processed.replace(/^(?:Reading file|Read file|File Read:)\s*(.*$)/gim, '<div class="step-badge-pill"><span class="step-dot"></span><span>📄 Read File: $1</span></div>');
    processed = processed.replace(/^(?:Editing file|Edit file|File Edit:)\s*(.*$)/gim, '<div class="step-badge-pill"><span class="step-dot"></span><span>✏️ Edit File: $1</span></div>');

    // 5. Markdown Tables (with Notion status/priority badges)
    processed = parseMarkdownTables(processed);

    // 6. Headers
    processed = processed.replace(/^### (.*$)/gim, '<h3>$1</h3>');
    processed = processed.replace(/^## (.*$)/gim, '<h2>$1</h2>');
    processed = processed.replace(/^# (.*$)/gim, '<h1>$1</h1>');

    // 7. Blockquotes & Notion Callout Cards (group consecutive > lines)
    processed = processed.replace(/(?:^&gt;\s?.*(?:\n|$))+/gim, function (block) {
      const rawLines = block
        .trimEnd()
        .split('\n')
        .map((l) => l.replace(/^&gt;\s?/, '').trim())
        .filter((l) => l.length > 0);
      if (rawLines.length === 0) return '';
      const joined = rawLines.join('<br>');
      const calloutMatch = rawLines[0].match(/^(💡|⚠️|📌|ℹ️|🔥|✅|🚧|🎯|🧠|🔍|🚀)\s*(.*)$/);
      if (calloutMatch && (rawLines[0].startsWith('💡') || rawLines[0].startsWith('⚠️') || rawLines[0].startsWith('📌') || rawLines[0].startsWith('ℹ️') || rawLines[0].startsWith('🎯'))) {
        const restLines = [calloutMatch[2], ...rawLines.slice(1)].filter(Boolean).join('<br>');
        return `<div class="notion-callout"><span class="notion-callout-icon">${calloutMatch[1]}</span><div class="notion-callout-body">${restLines}</div></div>\n`;
      }
      return `<blockquote>${joined}</blockquote>\n`;
    });

    // 8. Bold & Italic
    processed = processed.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    processed = processed.replace(/\*(.*?)\*/g, '<em>$1</em>');

    // 9. Inline code & Progress bar pills
    processed = processed.replace(/`([^`]+)`/g, function (_, snippet) {
      if (/^\[[█░]+\]\s*\d+%/.test(snippet)) {
        return `<span class="notion-progress-pill">${snippet}</span>`;
      }
      return `<code>${snippet}</code>`;
    });

    // 10. Notion Checklists & Lists
    processed = processed.replace(/^\s*[\-\*]\s+\[( |x|X)\]\s+(.*$)/gim, function (_, state, label) {
      const checked = state.toLowerCase() === 'x';
      return `<li class="notion-todo-item${checked ? ' checked' : ''}"><span class="notion-checkbox${checked ? ' checked' : ''}" aria-hidden="true">${checked ? '✓' : ''}</span><span class="notion-todo-text">${label}</span></li>`;
    });
    processed = processed.replace(/^\s*[\-\*]\s+(.*$)/gim, '<li>$1</li>');
    processed = processed.replace(/(<li(?:\s+class="notion-todo-item[^"]*")?>.*<\/li>)/gim, '<ul class="notion-list">$1</ul>');
    processed = processed.replace(/<\/ul>\s*<ul class="notion-list">/gim, '');

    // 11. Paragraphs
    const paragraphs = processed.split(/\n{2,}/);
    processed = paragraphs
      .map((p) => {
        p = p.trim();
        if (!p) return '';
        if (
          p.startsWith('<h') ||
          p.startsWith('<ul') ||
          p.startsWith('<blockquote>') ||
          p.startsWith('<div class="notion-callout"') ||
          p.startsWith('<div class="table-wrapper"') ||
          p.startsWith('<div class="step-badge-pill"') ||
          p.startsWith('__MERMAID_BLOCK_') ||
          p.startsWith('__CODE_BLOCK_')
        ) {
          return p;
        }
        return `<p>${p.replace(/\n/g, '<br>')}</p>`;
      })
      .join('\n');

    // 12. Reinsert Mermaid diagrams
    processed = processed.replace(/__MERMAID_BLOCK_(\d+)__/g, function (_, idx) {
      const code = mermaidBlocks[parseInt(idx, 10)];
      if (!code) return '';
      return renderMermaidToSvg(code);
    });

    // 13. Reinsert Code blocks
    processed = processed.replace(/__CODE_BLOCK_(\d+)__/g, function (_, idx) {
      const block = codeBlocks[parseInt(idx, 10)];
      if (!block) return '';

      const rawCode = block.code;
      const displayLang = block.lang || 'text';
      const escapedRawForAttribute = escapeHtml(rawCode);

      return `
        <div class="code-block-wrapper">
          <div class="code-block-header">
            <span class="code-lang-label">${escapeHtml(displayLang)}</span>
            <button class="code-copy-btn" data-code="${escapedRawForAttribute}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:12px;height:12px">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
              </svg>
              <span>Copy</span>
            </button>
          </div>
          <pre><code>${escapeHtml(rawCode)}</code></pre>
        </div>
      `;
    });

    return processed;
  }

  /**
   * Model Limit & Cooldown Tracker Logic (Survives Restarts via localStorage)
   */
  function loadLimitState() {
    try {
      const savedUsage = localStorage.getItem('opencode_session_usage');
      const savedTokensUsed = localStorage.getItem('opencode_tokens_used');
      const savedWindowStart = localStorage.getItem('opencode_window_start');
      const savedCooldown = localStorage.getItem('opencode_cooldown_until');
      const savedRateLimited = localStorage.getItem('opencode_is_rate_limited');

      if (savedUsage) limitState.sessionRequests = parseInt(savedUsage, 10) || 0;
      if (savedTokensUsed) {
        try {
          limitState.tokensUsed = JSON.parse(savedTokensUsed) || {};
        } catch {
          limitState.tokensUsed = {};
        }
      }
      if (savedWindowStart) {
        const start = parseInt(savedWindowStart, 10);
        if (Date.now() - start < LIMIT_WINDOW_MS) {
          limitState.windowStartTime = start;
        } else {
          // Window has elapsed, start fresh
          limitState.windowStartTime = Date.now();
          limitState.tokensUsed = {};
        }
      } else {
        limitState.windowStartTime = Date.now();
      }

      if (savedCooldown) {
        const until = parseInt(savedCooldown, 10);
        if (until > Date.now()) {
          limitState.cooldownUntil = until;
          limitState.rateLimited = savedRateLimited === 'true';
        }
      }
    } catch (e) {
      console.warn('Failed to load limit state:', e);
    }
  }

  function saveLimitState() {
    try {
      localStorage.setItem('opencode_session_usage', limitState.sessionRequests.toString());
      localStorage.setItem('opencode_tokens_used', JSON.stringify(limitState.tokensUsed));
      localStorage.setItem('opencode_window_start', limitState.windowStartTime.toString());
      if (limitState.cooldownUntil) {
        localStorage.setItem('opencode_cooldown_until', limitState.cooldownUntil.toString());
        localStorage.setItem('opencode_is_rate_limited', limitState.rateLimited.toString());
      } else {
        localStorage.removeItem('opencode_cooldown_until');
        localStorage.removeItem('opencode_is_rate_limited');
      }
    } catch {}
  }

  function consumeModelTokens(model, count) {
    const key = model || state.selectedModel || 'opencode/big-pickle';
    if (!limitState.tokensUsed[key]) {
      limitState.tokensUsed[key] = 0;
    }
    limitState.tokensUsed[key] += count;
    saveLimitState();
    updateLimitWidgetUi();
  }

  function recordLimitUsage(actionId, model) {
    limitState.sessionRequests++;
    // Add baseline overhead tokens for workflow invocation
    consumeModelTokens(model, 350);
  }

  function handleRateLimitEvent(payload) {
    const cooldownSecs = payload.retryAfterSeconds || 90;
    limitState.cooldownUntil = Date.now() + cooldownSecs * 1000;
    limitState.rateLimited = true;
    saveLimitState();
    updateLimitWidgetUi();
  }

  function updateLimitWidgetUi() {
    const now = Date.now();
    const currentModel = state.selectedModel || 'opencode/big-pickle';
    if (elements.limitModelName) {
      elements.limitModelName.textContent = currentModel;
    }

    const isOllama = currentModel.startsWith('ollama/');
    const quota = isOllama ? Infinity : (MODEL_TOKEN_QUOTAS[currentModel] || DEFAULT_TOKEN_QUOTA);
    const used = limitState.tokensUsed[currentModel] || 0;
    const rest = isOllama ? Infinity : Math.max(0, quota - used);
    const pct = isOllama ? 100 : Math.max(0, Math.min(100, (rest / quota) * 100));

    // Update Token Rest Metrics UI
    if (elements.tokenRestCount) {
      elements.tokenRestCount.textContent = isOllama ? 'Unlimited' : rest.toLocaleString('en-US');
    }
    if (elements.tokenRestPercent) {
      elements.tokenRestPercent.textContent = isOllama ? '100% available' : `${pct.toFixed(1)}% available`;
    }
    if (elements.tokenUsedCount) {
      elements.tokenUsedCount.textContent = `${used.toLocaleString('en-US')} used`;
    }
    if (elements.limitProgressFill) {
      elements.limitProgressFill.style.width = `${pct}%`;
    }

    // 1. Cooldown / Rate Limit Mode
    if (limitState.cooldownUntil && limitState.cooldownUntil > now) {
      const remainingSecs = Math.ceil((limitState.cooldownUntil - now) / 1000);
      const totalSecs = 90; // Default gauge base
      const cooldownPct = Math.min(100, Math.max(0, (remainingSecs / totalSecs) * 100));

      if (elements.timerLabel) elements.timerLabel.textContent = 'Cooldown:';
      if (elements.timerVal) elements.timerVal.textContent = formatDuration(remainingSecs);
      if (elements.limitProgressFill) elements.limitProgressFill.style.width = `${cooldownPct}%`;

      if (limitState.rateLimited) {
        elements.sidebarLimitWidget.className = 'sidebar-limit-widget limited';
        elements.limitStatusBadge.className = 'limit-status-badge limited';
        elements.limitStatusBadge.textContent = '429 Limit';
      } else {
        elements.sidebarLimitWidget.className = 'sidebar-limit-widget cooldown';
        elements.limitStatusBadge.className = 'limit-status-badge cooldown';
        elements.limitStatusBadge.textContent = 'Cooldown';
      }
      return;
    }

    // Cooldown expired
    if (limitState.cooldownUntil && limitState.cooldownUntil <= now) {
      limitState.cooldownUntil = null;
      limitState.rateLimited = false;
      saveLimitState();
    }

    // 2. Normal Rolling 15-Minute Window Countdown
    const elapsedInWindow = now - limitState.windowStartTime;
    if (elapsedInWindow >= LIMIT_WINDOW_MS) {
      // Window reset! Replenish all tokens
      limitState.windowStartTime = now;
      limitState.tokensUsed = {};
      saveLimitState();
    }

    const remainingInWindow = Math.max(0, LIMIT_WINDOW_MS - (now - limitState.windowStartTime));
    const remainingSecs = Math.ceil(remainingInWindow / 1000);

    if (elements.timerLabel) elements.timerLabel.textContent = 'Reset in:';
    if (elements.timerVal) elements.timerVal.textContent = formatDuration(remainingSecs);

    // Color states based on token percentage remaining
    if (pct < 15) {
      elements.sidebarLimitWidget.className = 'sidebar-limit-widget limited';
      elements.limitStatusBadge.className = 'limit-status-badge limited';
      elements.limitStatusBadge.textContent = 'Low Quota';
    } else if (pct < 40) {
      elements.sidebarLimitWidget.className = 'sidebar-limit-widget cooldown';
      elements.limitStatusBadge.className = 'limit-status-badge cooldown';
      elements.limitStatusBadge.textContent = 'Warning';
    } else {
      elements.sidebarLimitWidget.className = 'sidebar-limit-widget';
      elements.limitStatusBadge.className = 'limit-status-badge ready';
      elements.limitStatusBadge.textContent = 'Active';
    }
  }

  function startLimitTimerLoop() {
    loadLimitState();
    updateLimitWidgetUi();
    if (limitState.timerInterval) clearInterval(limitState.timerInterval);
    limitState.timerInterval = setInterval(updateLimitWidgetUi, 1000);
  }

  /**
   * Dynamic Free Model Discovery
   */
  async function loadDynamicModels() {
    elements.btnRefreshModels.classList.add('spinning');
    try {
      const discovered = await window.electronAPI.getAvailableModels();
      state.discoveredModels = discovered || [];
      populateModelDropdown(state.discoveredModels);
    } catch (err) {
      console.warn('Failed to load dynamic models:', err);
    } finally {
      setTimeout(() => {
        elements.btnRefreshModels.classList.remove('spinning');
      }, 500);
    }
  }

  function populateModelDropdown(modelsList) {
    elements.modelSelect.innerHTML = '';

    if (!modelsList || modelsList.length === 0) {
      const opt = document.createElement('option');
      opt.value = 'opencode/big-pickle';
      opt.textContent = 'opencode/big-pickle (Default Free)';
      elements.modelSelect.appendChild(opt);
      return;
    }

    // Group models by group
    const groups = {};
    for (const m of modelsList) {
      const gName = m.group || (m.isFree ? 'Free Models' : 'Configured Models');
      if (!groups[gName]) groups[gName] = [];
      groups[gName].push(m);
    }

    // Render optgroups
    for (const [groupName, groupModels] of Object.entries(groups)) {
      const optgroup = document.createElement('optgroup');
      optgroup.label = groupName;
      for (const m of groupModels) {
        const option = document.createElement('option');
        option.value = m.id;
        option.textContent = `${m.name} ${m.badge ? `[${m.badge}]` : ''}`;
        if (m.id === state.selectedModel) {
          option.selected = true;
        }
        optgroup.appendChild(option);
      }
      elements.modelSelect.appendChild(optgroup);
    }

    // Add Custom Model Option
    const customGroup = document.createElement('optgroup');
    customGroup.label = 'Custom';
    const customOpt = document.createElement('option');
    customOpt.value = 'custom';
    customOpt.textContent = '✏️ Custom Model Identifier...';
    if (state.selectedModel === 'custom') customOpt.selected = true;
    customGroup.appendChild(customOpt);
    elements.modelSelect.appendChild(customGroup);

    // If current selected model not in list and not custom, default to first option
    const availableValues = Array.from(elements.modelSelect.querySelectorAll('option')).map((o) => o.value);
    if (!availableValues.includes(state.selectedModel) && state.selectedModel !== 'custom') {
      state.selectedModel = availableValues[0] || 'opencode/big-pickle';
      elements.modelSelect.value = state.selectedModel;
    }

    elements.reportModelBadge.textContent = state.selectedModel;
    elements.limitModelName.textContent = state.selectedModel;
  }

  /**
   * App Initialization
   */
  async function init() {
    setupEventListeners();
    setupIpcListeners();

    // Start Model Limit Tracker Loop
    startLimitTimerLoop();

    // Check OpenCode CLI
    await checkCliStatus();

    // Dynamically discover all free models
    await loadDynamicModels();

    try {
      const cfg = await window.electronAPI.getConfig();
      if (cfg && cfg.recentProjects) {
        updateRecentProjectsDropdown(cfg.recentProjects, cfg.lastProjectPath);
      }
      if (cfg && cfg.lastProjectPath) {
        await loadProject(cfg.lastProjectPath);
      }
    } catch (err) {
      console.warn('Initialization notice:', err.message);
    }
  }

  /**
   * Setup Event Listeners
   */
  function setupEventListeners() {
    // Select Folder
    elements.btnSelectFolder.addEventListener('click', handleSelectFolder);

    // Recent Projects Dropdown
    elements.recentProjectsSelect.addEventListener('change', (e) => {
      const selected = e.target.value;
      if (selected) {
        loadProject(selected);
      }
    });

    // Refresh Tree
    elements.btnRefreshTree.addEventListener('click', () => {
      if (state.currentProjectPath) refreshFileTree();
    });

    // Refresh Models Button
    elements.btnRefreshModels.addEventListener('click', () => {
      loadDynamicModels();
    });

    // File Search
    elements.fileSearchInput.addEventListener('input', (e) => {
      const query = e.target.value.trim().toLowerCase();
      elements.btnClearSearch.classList.toggle('hidden', query.length === 0);
      filterFileTree(query);
    });

    elements.btnClearSearch.addEventListener('click', () => {
      elements.fileSearchInput.value = '';
      elements.btnClearSearch.classList.add('hidden');
      filterFileTree('');
    });

    // Model Dropdown Change
    elements.modelSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      if (val === 'custom') {
        elements.customModelInput.classList.remove('hidden');
        elements.customModelInput.focus();
        state.selectedModel = elements.customModelInput.value.trim() || 'custom';
      } else {
        elements.customModelInput.classList.add('hidden');
        state.selectedModel = val;
      }
      elements.reportModelBadge.textContent = state.selectedModel;
      elements.limitModelName.textContent = state.selectedModel;
      updateLimitWidgetUi();
    });

    elements.customModelInput.addEventListener('input', (e) => {
      state.selectedModel = e.target.value.trim();
      elements.reportModelBadge.textContent = state.selectedModel;
      elements.limitModelName.textContent = state.selectedModel;
      updateLimitWidgetUi();
    });

    // Limit Widget Reset Click
    elements.sidebarLimitWidget.addEventListener('click', () => {
      const currentModel = state.selectedModel || 'opencode/big-pickle';
      const quota = MODEL_TOKEN_QUOTAS[currentModel] || DEFAULT_TOKEN_QUOTA;
      if (confirm(`Reset and replenish token allowance (${quota.toLocaleString('en-US')} tokens rest) for ${currentModel}?`)) {
        limitState.tokensUsed[currentModel] = 0;
        limitState.sessionRequests = 0;
        limitState.windowStartTime = Date.now();
        limitState.cooldownUntil = null;
        limitState.rateLimited = false;
        saveLimitState();
        updateLimitWidgetUi();
      }
    });

    // 5 Workflow Cards Click Handlers (NO text input bar!)
    elements.workflowCards.forEach((card) => {
      card.addEventListener('click', () => {
        const actionId = card.getAttribute('data-action');
        if (actionId) {
          triggerWorkflowAction(actionId);
        }
      });
    });

    // View Mode Tabs (Rendered View vs Raw .md Source)
    if (elements.tabRenderedView) {
      elements.tabRenderedView.addEventListener('click', () => switchViewMode('rendered'));
    }
    if (elements.tabRawView) {
      elements.tabRawView.addEventListener('click', () => switchViewMode('raw'));
    }
    if (elements.btnToggleCliLogs) {
      elements.btnToggleCliLogs.addEventListener('click', toggleRawCliLogs);
    }

    // Stop Agent Button
    elements.btnStopAgent.addEventListener('click', handleStopAction);

    // Send to Notion Button & Modal Controls
    if (elements.btnPushNotion) {
      elements.btnPushNotion.addEventListener('click', openNotionModal);
    }
    if (elements.btnLoadNotionPages) {
      elements.btnLoadNotionPages.addEventListener('click', loadNotionPages);
    }
    if (elements.notionModeCreate) {
      elements.notionModeCreate.addEventListener('click', () => setNotionMode('create'));
    }
    if (elements.notionModeAppend) {
      elements.notionModeAppend.addEventListener('click', () => setNotionMode('append'));
    }
    if (elements.notionTargetSearch) {
      elements.notionTargetSearch.addEventListener('input', () => {
        renderNotionPageSelectors(elements.notionTargetSearch.value);
      });
    }

    // Copy Report (Clean Markdown for Notion)
    elements.btnCopyReport.addEventListener('click', () => {
      navigator.clipboard.writeText(state.activeReportRawText).then(() => {
        const span = elements.btnCopyReport.querySelector('span');
        const orig = span ? span.textContent : 'Copy for Notion';
        if (span) span.textContent = 'Copied!';
        setTimeout(() => { if (span) span.textContent = orig; }, 1500);
      });
    });

    // Clear Report
    elements.btnClearReport.addEventListener('click', () => {
      state.activeReportRawText = '';
      state.activeReportRawCliText = '';
      elements.reportMarkdownContent.innerHTML = '';
      if (elements.rawMarkdownCode) elements.rawMarkdownCode.textContent = '';
      elements.reportMarkdownContent.classList.add('hidden');
      if (elements.reportRawContent) elements.reportRawContent.classList.add('hidden');
      elements.reportPlaceholder.classList.remove('hidden');
      if (elements.btnPushNotion) elements.btnPushNotion.classList.add('hidden');
      elements.reportTitle.textContent = 'Workflow Output';
      elements.reportStatusBadge.classList.add('hidden');
    });

    // Drawer Controls
    elements.btnToggleOutput.addEventListener('click', toggleDrawer);
    elements.btnCollapseToggle.addEventListener('click', toggleDrawer);
    elements.drawerHeader.addEventListener('click', (e) => {
      if (!e.target.closest('button')) toggleDrawer();
    });

    elements.btnExpandDrawer.addEventListener('click', () => {
      elements.outputDrawer.classList.toggle('full-height');
      elements.outputDrawer.classList.remove('collapsed');
    });

    elements.btnAutoScroll.addEventListener('click', () => {
      state.autoScrollLogs = !state.autoScrollLogs;
      elements.btnAutoScroll.classList.toggle('active', state.autoScrollLogs);
    });

    elements.btnClearLogs.addEventListener('click', () => {
      elements.terminalLogs.innerHTML = '<div class="log-placeholder">Logs cleared.</div>';
      state.logEntriesCount = 0;
      elements.outputBadge.textContent = '0';
    });

    // Live Runner Controls
    elements.btnOpenBrowser.addEventListener('click', () => {
      window.electronAPI.openBrowser(state.currentDetectedUrl);
    });

    elements.btnRestartProject.addEventListener('click', async () => {
      appendProjectLog('system', '\n🔄 [zeroTerm] Restarting server process...\n', Date.now());
      await window.electronAPI.restartProject();
    });

    elements.btnStopProject.addEventListener('click', async () => {
      await window.electronAPI.stopProject();
      appendProjectLog('system', '\n🛑 [zeroTerm] Sent SIGTERM to server process.\n', Date.now());
    });

    // Delegate copy buttons in code blocks
    elements.reportMarkdownContent.addEventListener('click', (e) => {
      const copyBtn = e.target.closest('.code-copy-btn');
      if (copyBtn) {
        const code = copyBtn.getAttribute('data-code') || '';
        navigator.clipboard.writeText(code).then(() => {
          const span = copyBtn.querySelector('span');
          if (span) {
            span.textContent = 'Copied!';
            setTimeout(() => { span.textContent = 'Copy'; }, 1500);
          }
        });
      }
    });

    // File Preview Modal
    elements.btnCloseModal.addEventListener('click', closeModal);
    elements.filePreviewModal.addEventListener('click', (e) => {
      if (e.target === elements.filePreviewModal) closeModal();
    });

    elements.btnCopyPreview.addEventListener('click', () => {
      const code = elements.modalCodeContent.textContent;
      navigator.clipboard.writeText(code).then(() => {
        const span = elements.btnCopyPreview.querySelector('span');
        const orig = span.textContent;
        span.textContent = 'Copied!';
        setTimeout(() => { span.textContent = orig; }, 1500);
      });
    });

    // CLI Modal
    elements.btnCliStatus.addEventListener('click', openCliModal);
    elements.btnCloseCliModal.addEventListener('click', closeCliModal);
    elements.cliSettingsModal.addEventListener('click', (e) => {
      if (e.target === elements.cliSettingsModal) closeCliModal();
    });

    elements.btnBrowseBin.addEventListener('click', handleBrowseBin);
    elements.btnSaveBin.addEventListener('click', handleSaveBin);

    // Push to Notion Modal Controls
    if (elements.btnCloseNotionModal) {
      elements.btnCloseNotionModal.addEventListener('click', closeNotionModal);
    }
    if (elements.notionPushModal) {
      elements.notionPushModal.addEventListener('click', (e) => {
        if (e.target === elements.notionPushModal) closeNotionModal();
      });
    }
    if (elements.btnConfirmPushNotion) {
      elements.btnConfirmPushNotion.addEventListener('click', handlePushToNotion);
    }

    // Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!elements.filePreviewModal.classList.contains('hidden')) closeModal();
        if (!elements.cliSettingsModal.classList.contains('hidden')) closeCliModal();
        if (elements.notionPushModal && !elements.notionPushModal.classList.contains('hidden')) closeNotionModal();
      }
      if (e.ctrlKey && e.key === '`') {
        e.preventDefault();
        toggleDrawer();
      }
    });
  }

  /**
   * Setup IPC Stream Listeners
   */
  const ANSI_ESCAPE_REGEX = /[\u001b\u009b][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g;

  function stripAnsi(text) {
    return String(text || '').replace(ANSI_ESCAPE_REGEX, '').replace(/\r/g, '');
  }

  /**
   * Filter out ANSI escape codes and CLI tool execution lines ($ ..., → ..., ✓ ..., ✗ ...)
   * outside fenced code blocks so the primary AI response stays clean.
   */
  function filterCliToolLines(text) {
    const clean = stripAnsi(text);
    const lines = clean.split('\n');
    const kept = [];
    let inFence = false;

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('```')) {
        inFence = !inFence;
        kept.push(line);
        continue;
      }
      if (!inFence && /^(\$ |→ |✓ |✗ |\|  (Read|Glob|Grep|Bash|Edit|Write)\b)/.test(trimmed)) {
        continue;
      }
      kept.push(line);
    }

    return kept.join('\n').replace(/\n{3,}/g, '\n\n');
  }

  function setupIpcListeners() {
    // Live Streaming Token / Chunk Handler
    window.electronAPI.onOpenCodeChunk((payload) => {
      if (!state.isActionRunning) return;
      const chunkType = payload.type || 'stdout';
      const data = payload.data || '';

      if (chunkType === 'raw') {
        state.activeReportRawCliText += data;
      } else if (chunkType === 'clean') {
        state.activeReportRawText += data;
      } else if (chunkType === 'stderr') {
        state.activeReportRawCliText += data;
      } else {
        // Plain stdout fallback (e.g., non-JSON CLI or local smart workflow report)
        state.activeReportRawCliText += data;
        state.activeReportRawText += filterCliToolLines(data);
      }

      // Real-time token consumption deduction
      if (data.length > 0 && chunkType !== 'raw') {
        const tokens = Math.max(1, Math.ceil(data.length / 3.8));
        consumeModelTokens(state.selectedModel, tokens);
      }

      scheduleRenderReport();
    });

    // OpenCode Exit
    window.electronAPI.onOpenCodeExit((payload) => {
      finishWorkflowAction(payload.code, payload.signal, payload.smartRunResult);
    });

    // OpenCode Error
    window.electronAPI.onOpenCodeError((payload) => {
      state.activeReportRawText += `\n\n**Agent Execution Error:** ${payload.message}\n`;
      scheduleRenderReport();
      finishWorkflowAction(1, null, null);
    });

    // Model Rate Limit Event Listener
    if (window.electronAPI.onRateLimited) {
      window.electronAPI.onRateLimited((payload) => {
        handleRateLimitEvent(payload);
      });
    }

    // Live Project Runner Output
    window.electronAPI.onProjectOutput((payload) => {
      appendProjectLog(payload.type, payload.data, payload.timestamp);
    });

    // Live Project Runner Exit
    window.electronAPI.onProjectExit((payload) => {
      state.isProjectRunning = false;
      elements.btnStopProject.classList.add('hidden');
      elements.btnRestartProject.disabled = true;
      elements.btnOpenBrowser.disabled = true;
      elements.drawerStatusPill.className = 'drawer-status-pill';
      elements.drawerStatusText.textContent = payload.code === 0 ? 'Exited (0)' : `Exited (${payload.code ?? 'err'})`;
    });

    // Detected Port / Localhost URL
    window.electronAPI.onPortDetected((payload) => {
      state.currentRunningPort = payload.port;
      state.currentDetectedUrl = payload.url;
      elements.btnOpenBrowser.disabled = false;
      elements.btnBrowserLabel.textContent = `Open in Browser (:${payload.port})`;
      elements.btnOpenBrowser.classList.add('btn-primary');
    });
  }

  /**
   * Folder Selection
   */
  async function handleSelectFolder() {
    try {
      const folderPath = await window.electronAPI.selectFolder();
      if (folderPath) {
        await loadProject(folderPath);
      }
    } catch (err) {
      console.error('Failed to select folder:', err);
    }
  }

  /**
   * Load and Initialize Project
   */
  async function loadProject(folderPath) {
    state.currentProjectPath = folderPath;

    // Update Header Pill
    const folderName = folderPath.split('/').filter(Boolean).pop() || folderPath;
    elements.projectPillLabel.textContent = folderName;
    elements.activeProjectPill.title = folderPath;
    elements.projectWorkspaceDot.classList.add('active');

    // Update Config & Dropdown
    try {
      const cfg = await window.electronAPI.saveRecentProject(folderPath);
      if (cfg && cfg.recentProjects) {
        updateRecentProjectsDropdown(cfg.recentProjects, folderPath);
      }
    } catch {}

    // Refresh File Tree
    await refreshFileTree();
  }

  function updateRecentProjectsDropdown(recentProjects, currentPath) {
    elements.recentProjectsSelect.innerHTML = '<option value="">Switch to recent project...</option>';
    for (const projPath of recentProjects) {
      const opt = document.createElement('option');
      opt.value = projPath;
      const base = projPath.split('/').filter(Boolean).pop() || projPath;
      opt.textContent = `${base} (${projPath})`;
      if (projPath === currentPath) opt.selected = true;
      elements.recentProjectsSelect.appendChild(opt);
    }
  }

  /**
   * File Tree Explorer
   */
  async function refreshFileTree() {
    if (!state.currentProjectPath) return;

    elements.fileTreeContainer.innerHTML = `
      <div class="tree-empty-state"><p>Scanning files...</p></div>
    `;

    const res = await window.electronAPI.readTree(state.currentProjectPath);
    if (res.error) {
      elements.fileTreeContainer.innerHTML = `
        <div class="tree-empty-state"><p style="color:var(--accent-rose)">${escapeHtml(res.error)}</p></div>
      `;
      return;
    }

    state.fileTree = res.tree || [];
    state.flattenedFiles = [];
    flattenTree(state.fileTree, state.flattenedFiles);

    renderFileTree(state.fileTree);
  }

  function flattenTree(nodes, outList) {
    for (const node of nodes) {
      outList.push(node);
      if (node.isDirectory && node.children) {
        flattenTree(node.children, outList);
      }
    }
  }

  function renderFileTree(treeNodes, container = elements.fileTreeContainer) {
    container.innerHTML = '';
    if (!treeNodes || treeNodes.length === 0) {
      container.innerHTML = '<div class="tree-empty-state"><p>Folder is empty</p></div>';
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const node of treeNodes) {
      fragment.appendChild(createTreeNodeElement(node));
    }
    container.appendChild(fragment);
  }

  function createTreeNodeElement(node) {
    const itemWrapper = document.createElement('div');
    itemWrapper.className = 'tree-item-group';

    const nodeRow = document.createElement('div');
    nodeRow.className = `tree-node ${node.isDirectory ? 'folder' : 'file'}`;
    nodeRow.setAttribute('data-path', node.path);

    if (node.isDirectory) {
      const arrow = document.createElement('span');
      arrow.className = 'tree-arrow';
      arrow.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="9 18 15 12 9 6"></polyline>
        </svg>
      `;
      nodeRow.appendChild(arrow);

      const icon = document.createElement('span');
      icon.className = 'tree-icon';
      icon.innerHTML = `
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
        </svg>
      `;
      nodeRow.appendChild(icon);
    } else {
      const spacer = document.createElement('span');
      spacer.className = 'tree-arrow';
      nodeRow.appendChild(spacer);

      const icon = document.createElement('span');
      icon.className = 'tree-icon';
      icon.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path>
          <polyline points="13 2 13 9 20 9"></polyline>
        </svg>
      `;
      nodeRow.appendChild(icon);
    }

    const label = document.createElement('span');
    label.className = 'tree-node-name';
    label.textContent = node.name;
    nodeRow.appendChild(label);

    itemWrapper.appendChild(nodeRow);

    if (node.isDirectory && node.children) {
      const childrenContainer = document.createElement('div');
      childrenContainer.className = 'tree-children hidden';
      for (const child of node.children) {
        childrenContainer.appendChild(createTreeNodeElement(child));
      }
      itemWrapper.appendChild(childrenContainer);

      nodeRow.addEventListener('click', (e) => {
        e.stopPropagation();
        const arrow = nodeRow.querySelector('.tree-arrow');
        const isCollapsed = childrenContainer.classList.contains('hidden');
        if (isCollapsed) {
          childrenContainer.classList.remove('hidden');
          arrow.classList.add('expanded');
        } else {
          childrenContainer.classList.add('hidden');
          arrow.classList.remove('expanded');
        }
      });
    } else {
      nodeRow.addEventListener('click', () => {
        openFilePreview(node.path, node.name, node.size);
      });
    }

    return itemWrapper;
  }

  function filterFileTree(query) {
    if (!query) {
      renderFileTree(state.fileTree);
      return;
    }

    const matchedFiles = state.flattenedFiles.filter((node) =>
      !node.isDirectory && node.name.toLowerCase().includes(query)
    );

    elements.fileTreeContainer.innerHTML = '';
    if (matchedFiles.length === 0) {
      elements.fileTreeContainer.innerHTML = `
        <div class="tree-empty-state"><p>No files matching "${escapeHtml(query)}"</p></div>
      `;
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const node of matchedFiles) {
      const row = document.createElement('div');
      row.className = 'tree-node file';
      row.innerHTML = `
        <span class="tree-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path>
            <polyline points="13 2 13 9 20 9"></polyline>
          </svg>
        </span>
        <span class="tree-node-name">${escapeHtml(node.name)}</span>
      `;
      row.addEventListener('click', () => openFilePreview(node.path, node.name, node.size));
      fragment.appendChild(row);
    }
    elements.fileTreeContainer.appendChild(fragment);
  }

  /**
   * File Preview Modal
   */
  async function openFilePreview(filePath, name, size) {
    elements.modalFilename.textContent = name || filePath.split('/').pop();
    elements.modalFilesize.textContent = formatBytes(size);
    elements.modalCodeGutter.innerHTML = '';
    elements.modalCodeContent.textContent = 'Loading file content...';
    elements.filePreviewModal.classList.remove('hidden');

    try {
      const res = await window.electronAPI.readFile(filePath);
      if (res.error) {
        elements.modalCodeContent.textContent = `Error: ${res.error}`;
        return;
      }
      elements.modalCodeContent.textContent = res.content;
      elements.modalFilesize.textContent = formatBytes(res.size);

      const lineCount = (res.content.match(/\n/g) || []).length + 1;
      let gutter = '';
      for (let i = 1; i <= lineCount; i++) gutter += `${i}\n`;
      elements.modalCodeGutter.textContent = gutter;
    } catch (err) {
      elements.modalCodeContent.textContent = `Error reading file: ${err.message}`;
    }
  }

  function closeModal() {
    elements.filePreviewModal.classList.add('hidden');
  }

  /**
   * CLI Status & Settings Modal
   */
  async function checkCliStatus() {
    try {
      const info = await window.electronAPI.checkOpenCodeInstalled();
      if (info.installed) {
        elements.cliStatusDot.className = 'status-dot active';
        elements.cliStatusLabel.textContent = 'CLI: Ready';
        elements.cliDetailStatus.textContent = 'Installed & Ready';
        elements.cliDetailStatus.className = 'cli-badge success';
        elements.cliDetailPath.textContent = info.path || 'opencode';
        elements.cliDetailVersion.textContent = info.version || 'Detected';
      } else {
        elements.cliStatusDot.className = 'status-dot';
        elements.cliStatusLabel.textContent = 'CLI: Not Found';
        elements.cliDetailStatus.textContent = 'Not Found';
        elements.cliDetailStatus.className = 'cli-badge warning';
        elements.cliDetailPath.textContent = 'Not detected in PATH';
        elements.cliDetailVersion.textContent = 'Unavailable';
      }
      elements.cliDetailConfig.textContent = info.configPath || '~/.config/opencode/opencode.jsonc';
      if (info.customBin) elements.customBinPathInput.value = info.customBin;
      return info;
    } catch (e) {
      console.warn('CLI status check error:', e);
      elements.cliStatusLabel.textContent = 'CLI: Error';
    }
  }

  function openCliModal() {
    elements.cliSettingsModal.classList.remove('hidden');
    checkCliStatus();
  }

  function closeCliModal() {
    elements.cliSettingsModal.classList.add('hidden');
  }

  async function handleBrowseBin() {
    try {
      const file = await window.electronAPI.selectExecutable();
      if (file) elements.customBinPathInput.value = file;
    } catch (e) {
      console.warn('Browse binary failed:', e);
    }
  }

  async function handleSaveBin() {
    const customBin = elements.customBinPathInput.value.trim();
    try {
      await window.electronAPI.saveOpenCodeSettings({ customBin });
      const info = await checkCliStatus();
      if (info.installed) {
        alert('OpenCode binary configured and verified successfully!');
        closeCliModal();
      } else {
        alert('Path saved, but executable test failed. Please verify the binary path.');
      }
    } catch (e) {
      alert(`Error saving binary: ${e.message}`);
    }
  }

  /**
   * TRIGGER PRESET WORKFLOW ACTION (No Text Input Bar!)
   */
  async function triggerWorkflowAction(actionId) {
    if (state.isActionRunning) {
      alert('Another AI workflow is currently executing. Click "Stop Agent" first if you wish to cancel it.');
      return;
    }

    if (!state.currentProjectPath) {
      alert('Please select a project folder first before running workflows.');
      handleSelectFolder();
      return;
    }

    // Record request in rate-limit tracker
    recordLimitUsage(actionId, state.selectedModel);

    const meta = ACTION_META[actionId] || { title: 'Workflow Execution', icon: '⚡' };
    state.isActionRunning = true;
    state.activeActionId = actionId;
    state.activeReportRawText = '';
    state.activeReportRawCliText = '';

    // Update UI states
    elements.workflowCards.forEach((c) => {
      c.classList.toggle('active-running', c.getAttribute('data-action') === actionId);
    });

    elements.workflowActiveBadge.classList.remove('hidden');
    elements.workflowActiveText.textContent = `Live Streaming: ${meta.title}...`;

    elements.reportTitle.textContent = `${meta.icon} ${meta.title}`;
    elements.reportModelBadge.textContent = state.selectedModel;
    elements.reportStatusBadge.classList.remove('hidden');
    elements.reportStatusBadge.textContent = 'Streaming Tokens...';

    elements.btnStopAgent.classList.remove('hidden');
    if (elements.btnPushNotion) elements.btnPushNotion.classList.add('hidden');

    elements.reportPlaceholder.classList.add('hidden');
    if (state.viewMode === 'rendered') {
      elements.reportMarkdownContent.classList.remove('hidden');
      if (elements.reportRawContent) elements.reportRawContent.classList.add('hidden');
    } else {
      elements.reportMarkdownContent.classList.add('hidden');
      if (elements.reportRawContent) elements.reportRawContent.classList.remove('hidden');
    }
    elements.reportMarkdownContent.innerHTML = '<span class="streaming-cursor"></span>';
    if (elements.rawMarkdownCode) elements.rawMarkdownCode.textContent = '';

    try {
      const res = await window.electronAPI.runAction({
        projectPath: state.currentProjectPath,
        actionId,
        model: state.selectedModel
      });

      if (res.error) {
        state.activeReportRawText += `\n\n**Action Error:** ${res.error}\n`;
        scheduleRenderReport();
        finishWorkflowAction(1, null, null);
      }
    } catch (err) {
      state.activeReportRawText += `\n\n**Error:** ${err.message}\n`;
      scheduleRenderReport();
      finishWorkflowAction(1, null, null);
    }
  }

  /**
   * Stop Agent Run
   */
  async function handleStopAction() {
    try {
      await window.electronAPI.stopAction();
      state.activeReportRawText += '\n\n*(Workflow stopped by user)*\n';
      scheduleRenderReport();
      finishWorkflowAction(0, 'SIGINT', null);
    } catch (e) {
      console.warn('Failed to stop agent:', e);
    }
  }

  function getDisplayedReportText() {
    if (state.showRawCliLogs) {
      return stripAnsi(state.activeReportRawCliText || state.activeReportRawText);
    }
    return state.activeReportRawText;
  }

  function renderCurrentReportOutput() {
    const displayText = getDisplayedReportText();
    const cursor = state.isActionRunning ? '<span class="streaming-cursor"></span>' : '';

    if (elements.reportMarkdownContent) {
      if (state.showRawCliLogs) {
        elements.reportMarkdownContent.innerHTML = `<pre class="raw-cli-logs-pre"><code>${escapeHtml(displayText)}</code></pre>${cursor}`;
      } else {
        elements.reportMarkdownContent.innerHTML = parseMarkdown(displayText) + cursor;
      }
    }

    if (elements.rawMarkdownCode) {
      elements.rawMarkdownCode.textContent = displayText;
    }

    if (state.viewMode === 'rendered') {
      if (elements.reportMarkdownContent) elements.reportMarkdownContent.classList.remove('hidden');
      if (elements.reportRawContent) elements.reportRawContent.classList.add('hidden');
    } else {
      if (elements.reportMarkdownContent) elements.reportMarkdownContent.classList.add('hidden');
      if (elements.reportRawContent) elements.reportRawContent.classList.remove('hidden');
    }
  }

  /**
   * Toggle between Clean AI Response View and Raw CLI Logs
   */
  function toggleRawCliLogs() {
    state.showRawCliLogs = !state.showRawCliLogs;
    if (elements.btnToggleCliLogs) {
      elements.btnToggleCliLogs.classList.toggle('active', state.showRawCliLogs);
      const label = elements.btnToggleCliLogs.querySelector('span');
      if (label) {
        label.textContent = state.showRawCliLogs ? 'Clean View' : 'Show Raw CLI Logs';
      }
    }
    if (state.activeReportRawText || state.activeReportRawCliText) {
      renderCurrentReportOutput();
    }
  }

  /**
   * Switch between Rendered View and Raw .md Source View
   */
  function switchViewMode(mode) {
    state.viewMode = mode;
    if (elements.tabRenderedView) elements.tabRenderedView.classList.toggle('active', mode === 'rendered');
    if (elements.tabRawView) elements.tabRawView.classList.toggle('active', mode === 'raw');

    if (state.activeReportRawText || state.activeReportRawCliText) {
      renderCurrentReportOutput();
    }
  }

  /**
   * Schedule Smooth Markdown Render with Auto-Scroll
   */
  function scheduleRenderReport() {
    if (state.renderScheduled) return;
    state.renderScheduled = true;

    requestAnimationFrame(() => {
      state.renderScheduled = false;
      renderCurrentReportOutput();

      // Auto-scroll stream to bottom
      if (elements.reportBody) {
        elements.reportBody.scrollTop = elements.reportBody.scrollHeight;
      }
    });
  }

  /**
   * Finalize Workflow Action & Handle Smart Run Launch
   */
  async function finishWorkflowAction(code, signal, smartRunResult) {
    state.isActionRunning = false;
    elements.workflowCards.forEach((c) => c.classList.remove('active-running'));
    elements.workflowActiveBadge.classList.add('hidden');
    elements.btnStopAgent.classList.add('hidden');

    elements.reportStatusBadge.textContent = code === 0 ? 'Completed' : (signal ? 'Stopped' : 'Error');

    renderCurrentReportOutput();

    // Reveal "Send to Notion" button for any completed workflow with clean AI output
    if (code === 0 && state.activeReportRawText && state.activeReportRawText.trim() && elements.btnPushNotion) {
      elements.btnPushNotion.classList.remove('hidden');
    }

    // SMART AI RUN: Automatically execute the detected command!
    if (state.activeActionId === 'smart_run' && smartRunResult && smartRunResult.command) {
      handleSmartRunAutoLaunch(smartRunResult);
    }
  }

  /**
   * Smart AI Run Auto-Launcher
   */
  async function handleSmartRunAutoLaunch(result) {
    const { command, port, explanation } = result;

    appendProjectLog(
      'system',
      `\n🤖 [Smart AI Run] Architecture Analysis Complete!\n` +
      `   Command Detected: ${command}\n` +
      `   Port: ${port || 'Auto/None'}\n` +
      `   Reasoning: ${explanation || 'Standard dev server'}\n` +
      `------------------------------------------------------------\n` +
      `🚀 Auto-launching project server now...\n\n`,
      Date.now()
    );

    // Expand Drawer
    elements.outputDrawer.classList.remove('collapsed');

    // Update runner state
    state.isProjectRunning = true;
    state.currentRunningCommand = command;
    state.currentRunningPort = port || null;
    state.currentDetectedUrl = port ? `http://localhost:${port}` : null;

    elements.drawerCommandBadge.textContent = command;
    elements.drawerStatusPill.className = 'drawer-status-pill running';
    elements.drawerStatusText.textContent = 'Running';

    elements.btnStopProject.classList.remove('hidden');
    elements.btnRestartProject.disabled = false;

    if (port) {
      elements.btnOpenBrowser.disabled = false;
      elements.btnBrowserLabel.textContent = `Open in Browser (:${port})`;
      elements.btnOpenBrowser.classList.add('btn-primary');
    }

    try {
      await window.electronAPI.startProject({
        projectPath: state.currentProjectPath,
        command,
        port
      });
    } catch (e) {
      appendProjectLog('stderr', `Launch failed: ${e.message}\n`, Date.now());
    }
  }

  /**
   * Send Clean AI Response to Notion via Notion API
   */
  function getDefaultNotionTitle() {
    const cleanText = state.activeReportRawText || '';
    const headingMatch = cleanText.match(/^#\s+(.+)$/m);
    if (headingMatch && headingMatch[1]) {
      return headingMatch[1].replace(/[*`]/g, '').trim().slice(0, 100);
    }
    const folderName = state.currentProjectPath
      ? state.currentProjectPath.split('/').filter(Boolean).pop()
      : 'Project';
    const meta = ACTION_META[state.activeActionId] || { title: 'AI Response' };
    const stamp = new Date().toLocaleString();
    return `${folderName} — ${meta.title} (${stamp})`;
  }

  function setNotionMode(mode) {
    state.notionMode = mode === 'append' ? 'append' : 'create';
    if (elements.notionModeCreate) {
      elements.notionModeCreate.classList.toggle('active', state.notionMode === 'create');
    }
    if (elements.notionModeAppend) {
      elements.notionModeAppend.classList.toggle('active', state.notionMode === 'append');
    }
    if (elements.notionCreatePanel) {
      elements.notionCreatePanel.classList.toggle('hidden', state.notionMode !== 'create');
    }
    if (elements.notionAppendPanel) {
      elements.notionAppendPanel.classList.toggle('hidden', state.notionMode !== 'append');
    }
    if (elements.btnConfirmPushNotion) {
      elements.btnConfirmPushNotion.textContent =
        state.notionMode === 'append' ? 'Append to Notion Page' : 'Create Notion Page';
    }
  }

  function renderNotionPageSelectors(filterQuery = '') {
    const q = filterQuery.trim().toLowerCase();
    const allItems = state.notionPagesCache || [];

    if (elements.notionParentSelect) {
      const prevParent = elements.notionParentSelect.value;
      elements.notionParentSelect.innerHTML = '<option value="">Auto-detect accessible workspace page</option>';
      for (const item of allItems) {
        const opt = document.createElement('option');
        opt.value = `${item.object}:${item.id}`;
        opt.textContent = `${item.object === 'database' ? '🗃️' : '📄'} ${item.title}`;
        elements.notionParentSelect.appendChild(opt);
      }
      if (prevParent) elements.notionParentSelect.value = prevParent;
    }

    if (elements.notionTargetSelect) {
      const pagesOnly = allItems.filter((item) => item.object === 'page' && (!q || item.title.toLowerCase().includes(q)));
      elements.notionTargetSelect.innerHTML = '';
      if (pagesOnly.length === 0) {
        const emptyOpt = document.createElement('option');
        emptyOpt.value = '';
        emptyOpt.textContent = allItems.length === 0
          ? 'Click "Load Pages" to list accessible pages'
          : 'No matching Notion pages found';
        elements.notionTargetSelect.appendChild(emptyOpt);
      } else {
        for (const page of pagesOnly) {
          const opt = document.createElement('option');
          opt.value = page.id;
          opt.textContent = `📄 ${page.title}`;
          elements.notionTargetSelect.appendChild(opt);
        }
      }
    }
  }

  async function loadNotionPages() {
    const token = (elements.notionTokenInput && elements.notionTokenInput.value.trim()) || '';
    if (!token && !state.notionHasEnvToken) {
      if (elements.notionPushFeedback) {
        elements.notionPushFeedback.textContent = 'Enter your Notion Integration Token (or set NOTION_API_KEY in .env) first to load accessible pages.';
        elements.notionPushFeedback.className = 'notion-push-feedback error';
      }
      return;
    }

    if (token) {
      localStorage.setItem('notion_integration_token', token);
    }
    if (elements.btnLoadNotionPages) {
      elements.btnLoadNotionPages.disabled = true;
      elements.btnLoadNotionPages.textContent = 'Loading...';
    }

    try {
      const res = await window.electronAPI.listNotionPages({ token });
      if (res && res.success) {
        state.notionPagesCache = res.pages || [];
        renderNotionPageSelectors(elements.notionTargetSearch ? elements.notionTargetSearch.value : '');
        if (elements.notionPushFeedback) {
          elements.notionPushFeedback.textContent = `Loaded ${state.notionPagesCache.length} accessible Notion item(s).`;
          elements.notionPushFeedback.className = 'notion-push-feedback info';
        }
      } else {
        if (elements.notionPushFeedback) {
          elements.notionPushFeedback.textContent = `Notion Error: ${(res && res.error) || 'Failed to load pages'}`;
          elements.notionPushFeedback.className = 'notion-push-feedback error';
        }
      }
    } catch (err) {
      if (elements.notionPushFeedback) {
        elements.notionPushFeedback.textContent = `Failed to load pages: ${err.message}`;
        elements.notionPushFeedback.className = 'notion-push-feedback error';
      }
    } finally {
      if (elements.btnLoadNotionPages) {
        elements.btnLoadNotionPages.disabled = false;
        elements.btnLoadNotionPages.textContent = 'Load Pages';
      }
    }
  }

  async function openNotionModal() {
    if (!elements.notionPushModal) return;
    let envConfig = { hasEnvToken: false, defaultParentPageId: '' };
    if (window.electronAPI && window.electronAPI.getNotionConfig) {
      try {
        envConfig = (await window.electronAPI.getNotionConfig()) || envConfig;
      } catch {
        // Fallback to manual input if IPC fails
      }
    }
    state.notionHasEnvToken = Boolean(envConfig.hasEnvToken);

    const savedToken = localStorage.getItem('notion_integration_token') || '';
    if (elements.notionTokenInput) {
      elements.notionTokenInput.value = savedToken;
      elements.notionTokenInput.placeholder = state.notionHasEnvToken
        ? 'Using NOTION_API_KEY from .env (leave blank or override)'
        : 'ntn_... or secret_...';
    }
    if (elements.notionParentIdInput) {
      elements.notionParentIdInput.value =
        localStorage.getItem('notion_parent_page_id') || envConfig.defaultParentPageId || '';
    }
    if (elements.notionPageTitleInput) {
      elements.notionPageTitleInput.value = getDefaultNotionTitle();
    }
    if (elements.notionTargetSearch) {
      elements.notionTargetSearch.value = '';
    }
    if (elements.notionPushFeedback) {
      elements.notionPushFeedback.classList.add('hidden');
      elements.notionPushFeedback.textContent = '';
    }
    setNotionMode('create');
    elements.notionPushModal.classList.remove('hidden');

    if ((savedToken || state.notionHasEnvToken) && state.notionPagesCache.length === 0) {
      loadNotionPages();
    }
  }

  function closeNotionModal() {
    if (elements.notionPushModal) elements.notionPushModal.classList.add('hidden');
  }

  async function handlePushToNotion() {
    const cleanMarkdown = (state.activeReportRawText || '').trim();
    if (!cleanMarkdown) return;

    const token = (elements.notionTokenInput && elements.notionTokenInput.value.trim()) || '';
    if (!token && !state.notionHasEnvToken) {
      if (elements.notionPushFeedback) {
        elements.notionPushFeedback.textContent = 'Please provide your Notion Integration Token (API Key) or set NOTION_API_KEY in .env.';
        elements.notionPushFeedback.className = 'notion-push-feedback error';
      }
      return;
    }

    if (token) {
      localStorage.setItem('notion_integration_token', token);
    }

    let parentPageId = (elements.notionParentIdInput && elements.notionParentIdInput.value.trim()) || '';
    let parentType = 'page';
    if (!parentPageId && elements.notionParentSelect && elements.notionParentSelect.value) {
      const [selType, selId] = elements.notionParentSelect.value.split(':');
      parentType = selType || 'page';
      parentPageId = selId || '';
    }

    if (parentPageId && elements.notionParentIdInput && elements.notionParentIdInput.value.trim()) {
      localStorage.setItem('notion_parent_page_id', parentPageId);
    } else if (!elements.notionParentIdInput || !elements.notionParentIdInput.value.trim()) {
      localStorage.removeItem('notion_parent_page_id');
    }

    const targetPageId = (elements.notionTargetSelect && elements.notionTargetSelect.value) || '';
    const title = (elements.notionPageTitleInput && elements.notionPageTitleInput.value.trim()) || getDefaultNotionTitle();

    if (state.notionMode === 'append' && !targetPageId) {
      if (elements.notionPushFeedback) {
        elements.notionPushFeedback.textContent = 'Please load and select an existing Notion page to append to.';
        elements.notionPushFeedback.className = 'notion-push-feedback error';
      }
      return;
    }

    if (elements.btnConfirmPushNotion) {
      elements.btnConfirmPushNotion.disabled = true;
      elements.btnConfirmPushNotion.innerHTML = '<span class="notion-spinner"></span>Exporting to Notion...';
    }
    if (elements.notionPushFeedback) {
      elements.notionPushFeedback.innerHTML = `<span class="notion-spinner"></span>${
        state.notionMode === 'append'
          ? 'Appending formatted blocks to Notion page...'
          : 'Converting Markdown & creating Notion page...'
      }`;
      elements.notionPushFeedback.className = 'notion-push-feedback info';
    }

    try {
      const res = await window.electronAPI.pushToNotion({
        token,
        mode: state.notionMode,
        parentPageId,
        parentType,
        targetPageId,
        title,
        markdown: cleanMarkdown
      });

      if (res && res.success) {
        if (elements.notionPushFeedback) {
          const actionVerb = res.mode === 'append' ? 'Appended' : 'Created';
          elements.notionPushFeedback.innerHTML = `${actionVerb} ${res.blockCount || ''} Notion blocks! <a href="#" id="notion-open-external-link">Open in Notion</a>`;
          elements.notionPushFeedback.className = 'notion-push-feedback success';
          const openLink = document.getElementById('notion-open-external-link');
          if (openLink) {
            openLink.addEventListener('click', (e) => {
              e.preventDefault();
              if (res.url && window.electronAPI.openExternal) {
                window.electronAPI.openExternal(res.url);
              }
            });
          }
        }
      } else {
        if (elements.notionPushFeedback) {
          elements.notionPushFeedback.textContent = `Notion API Error: ${(res && res.error) || 'Unknown error'}`;
          elements.notionPushFeedback.className = 'notion-push-feedback error';
        }
      }
    } catch (err) {
      if (elements.notionPushFeedback) {
        elements.notionPushFeedback.textContent = `Request Failed: ${err.message}`;
        elements.notionPushFeedback.className = 'notion-push-feedback error';
      }
    } finally {
      if (elements.btnConfirmPushNotion) {
        elements.btnConfirmPushNotion.disabled = false;
        elements.btnConfirmPushNotion.textContent =
          state.notionMode === 'append' ? 'Append to Notion Page' : 'Create Notion Page';
      }
    }
  }

  /**
   * Append Project Output to Live App Console
   */
  function appendProjectLog(type, text, timestamp) {
    const placeholder = elements.terminalLogs.querySelector('.log-placeholder');
    if (placeholder) placeholder.remove();

    const logEntry = document.createElement('div');
    logEntry.className = 'log-entry';

    const timeSpan = document.createElement('span');
    timeSpan.className = 'log-timestamp';
    timeSpan.textContent = formatTime(timestamp || Date.now());

    const contentSpan = document.createElement('span');
    contentSpan.className = type === 'stderr' ? 'log-stderr' : (type === 'system' ? 'log-system' : 'log-stdout');
    contentSpan.innerHTML = parseAnsiToHtml(text);

    logEntry.appendChild(timeSpan);
    logEntry.appendChild(contentSpan);
    elements.terminalLogs.appendChild(logEntry);

    state.logEntriesCount++;
    elements.outputBadge.textContent = state.logEntriesCount > 99 ? '99+' : state.logEntriesCount;

    if (state.autoScrollLogs) {
      elements.terminalLogs.scrollTop = elements.terminalLogs.scrollHeight;
    }
  }

  function toggleDrawer() {
    elements.outputDrawer.classList.toggle('collapsed');
  }

  // Boot Application
  document.addEventListener('DOMContentLoaded', init);
})();
