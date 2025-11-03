document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  const API_BASE = window.PRINTSVR_API_BASE || '/api';
  const DEFAULT_TIMEOUT_MS = 8000;

  const state = {
    summary: null,
    printers: [],
    jobs: [],
    jobsMeta: { total: 0, limit: 0, skip: 0 },
    users: [],
    useMock: false,
    mockQuotas: new Map()
  };

  let isLoading = false;
  let globalChart = null;
  let activePrinterTab = 'ALL';
  const perPrinterCharts = new Map();

  const dom = {
    status: document.getElementById('connection-status'),
    totalPages: document.getElementById('total-pages'),
    totalJobs: document.getElementById('total-jobs'),
    activePrinters: document.getElementById('active-printers'),
    refreshButton: document.getElementById('refresh-chart-global'),
    chartCanvas: document.getElementById('chart-users-global'),
    printerTabs: document.getElementById('printer-tabs'),
    printerPanels: document.getElementById('printer-panels'),
    jobsTableBody: document.getElementById('jobs-table-body'),
    jobsPrinterFilter: document.getElementById('jobs-printer-filter'),
    jobsSearch: document.getElementById('jobs-search'),
    userPrinterFilter: document.getElementById('user-printer-filter'),
    userQuotaSelect: document.getElementById('user-quota-select'),
    quotaText: document.getElementById('quota-text'),
    quotaBar: document.getElementById('quota-bar'),
    setQuotaBtn: document.getElementById('set-quota-btn')
  };

  const mockData = buildMockData();

  initTabs();
  bindEvents();
  loadData();

  async function loadData() {
    if (isLoading) return;
    isLoading = true;
    updateStatus('loading', state.useMock ? 'Actualizando datos demo...' : 'Conectando API...');

    try {
      const payload = await requestPayload();
      applyPayload(payload);
      updateStatus(state.useMock ? 'fallback' : 'connected', state.useMock ? 'Modo demo (mock local)' : 'API conectada');
    } catch (error) {
      console.error('[PrintSvr] Error al cargar datos', error);
      if (!state.useMock) {
        state.useMock = true;
        applyPayload(mockData);
      }
      updateStatus('error', 'No fue posible obtener datos');
    } finally {
      isLoading = false;
    }
  }

  async function requestPayload() {
    try {
      const printersRaw = await fetchPrinters();
      const printers = normalizePrinters(printersRaw);
      if (!printers.length) throw new Error('API devolvio lista de impresoras vacia');

      const [summaryRaw, jobsRaw, usersRaw] = await Promise.allSettled([
        fetchSummary(),
        fetchJobs(),
        fetchUsers()
      ]);

      const summary = normalizeSummary(summaryRaw.status === 'fulfilled' ? summaryRaw.value : null, printers);
      const jobsNormalized = normalizeJobsResponse(
        jobsRaw.status === 'fulfilled' ? jobsRaw.value : null,
        printers
      );
      const users = normalizeUsers(usersRaw.status === 'fulfilled' ? usersRaw.value : null, printers);

      state.useMock = false;
      state.mockQuotas = mockData.quotas;

      return {
        summary,
        printers,
        jobs: jobsNormalized.rows,
        jobsMeta: jobsNormalized.meta,
        users
      };
    } catch (error) {
      console.warn('[PrintSvr] API no disponible, se usara mock local', error);
      state.useMock = true;
      state.mockQuotas = mockData.quotas;
      return mockData;
    }
  }

  function applyPayload(payload) {
    state.summary = payload.summary;
    state.printers = payload.printers;
    state.jobs = payload.jobs;
    state.jobsMeta = payload.jobsMeta || { total: payload.jobs.length, limit: payload.jobs.length, skip: 0 };
    state.users = payload.users;

    renderSummary(state.summary);
    renderGlobalChart(state.printers);
    renderPrinters(state.printers);
    renderJobsFilters(state.printers);
    renderJobsTable(state.jobs);
    renderUserFilters(state.printers, state.users);
    resetQuotaDisplay();
  }

  async function fetchSummary() {
    return fetchJSON('/summary');
  }

  async function fetchPrinters() {
    const data = await fetchJSON('/printers');
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.printers)) return data.printers;
    return [];
  }

  async function fetchJobs() {
    return fetchJSON('/jobs?limit=200');
  }

  async function fetchUsers() {
    return fetchJSON('/users');
  }

  async function fetchUserQuota(username, printerId) {
    if (state.useMock) {
      const fallback = createQuotaFallback(username, printerId);
      return normalizeQuota(fallback, username);
    }

    const params = new URLSearchParams();
    if (printerId) params.set('printer_id', printerId);
    const qs = params.toString();
    return fetchJSON(`/users/${encodeURIComponent(username)}/quota${qs ? `?${qs}` : ''}`);
  }

  async function handleQuotaChange() {
    const username = dom.userQuotaSelect?.value;
    const printerId = dom.userPrinterFilter?.value === 'ALL' ? null : dom.userPrinterFilter?.value;

    if (!username) {
      resetQuotaDisplay();
      return;
    }

    setQuotaLoading();
    try {
      const quotaRaw = await fetchUserQuota(username, printerId || undefined);
      const quota = normalizeQuota(quotaRaw, username);
      renderQuota(quota, { isFallback: state.useMock });
    } catch (error) {
      console.warn('[PrintSvr] No se pudo obtener la cuota, se usa estimacion', error);
      const quota = normalizeQuota(createQuotaFallback(username, printerId || undefined), username);
      renderQuota(quota, { isFallback: true });
    }
  }

  function initTabs() {
    const tabs = document.querySelectorAll('.tab');
    const panels = document.querySelectorAll('.panel');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const id = tab.getAttribute('data-tab');
        tabs.forEach((button) => {
          button.classList.toggle('active', button === tab);
          button.setAttribute('aria-selected', button === tab ? 'true' : 'false');
        });
        panels.forEach((panel) => {
          const isActive = panel.id === `${id}-content`;
          panel.classList.toggle('active', isActive);
          panel.setAttribute('aria-hidden', isActive ? 'false' : 'true');
        });
      });
    });
  }

  function bindEvents() {
    dom.refreshButton?.addEventListener('click', () => loadData());
    dom.jobsPrinterFilter?.addEventListener('change', applyJobsFilters);
    dom.jobsSearch?.addEventListener('input', applyJobsFilters);
    dom.printerTabs?.addEventListener('click', onPrinterTabClick);
    dom.userPrinterFilter?.addEventListener('change', handleQuotaChange);
    dom.userQuotaSelect?.addEventListener('change', handleQuotaChange);
    dom.setQuotaBtn?.addEventListener('click', () => {
      window.alert('El ajuste de cuota requiere integracion con el backend.');
    });
  }

  function onPrinterTabClick(event) {
    const button = event.target.closest('.subtab');
    if (!button) return;
    const tabId = button.dataset.tab;
    activatePrinterTab(tabId);
  }

  function activatePrinterTab(tabId) {
    if (!dom.printerTabs || !dom.printerPanels) return;
    activePrinterTab = tabId;
    [...dom.printerTabs.children].forEach((button) => {
      button.classList.toggle('active', button.dataset.tab === tabId);
    });
    [...dom.printerPanels.children].forEach((panel) => {
      const matches = panel.id === `panel-${tabId}`;
      panel.classList.toggle('active', matches);
    });
  }

  function updateStatus(stateName, text) {
    if (!dom.status) return;
    dom.status.dataset.state = stateName;
    const textNode = dom.status.querySelector('.status-text');
    if (textNode) textNode.textContent = text;
  }

  async function fetchJSON(path, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeout ?? DEFAULT_TIMEOUT_MS);
    try {
      const response = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: {
          Accept: 'application/json',
          ...(options.headers || {})
        },
        signal: options.signal ?? controller.signal
      });

      if (!response.ok) {
        const error = new Error(`HTTP ${response.status} en ${path}`);
        error.status = response.status;
        throw error;
      }

      if (response.status === 204) return null;
      return await response.json();
    } finally {
      clearTimeout(timeout);
    }
  }

  function renderSummary(summary) {
    if (!summary) summary = buildSummaryFromPrinters(state.printers);
    dom.totalPages.textContent = formatNumber(summary.totalPages || 0);
    dom.totalJobs.textContent = formatNumber(summary.totalJobs || 0);
    dom.activePrinters.textContent = formatNumber(summary.activePrinters || 0);
  }

  function renderGlobalChart(printers) {
    if (!dom.chartCanvas) return;
    if (globalChart) {
      globalChart.destroy();
      globalChart = null;
    }

    const usage = aggregateUserUsage(printers);
    const labels = Object.keys(usage);
    const values = Object.values(usage);
    const ctx = dom.chartCanvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, dom.chartCanvas.height);
    gradient.addColorStop(0, 'rgba(16,163,127,0.9)');
    gradient.addColorStop(1, 'rgba(16,163,127,0.25)');

    Chart.defaults.color = '#e9ecf1';
    Chart.defaults.font.family = "'Inter', system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
    Chart.defaults.borderColor = 'rgba(255,255,255,0.08)';

    globalChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            data: values,
            label: 'Paginas impresas',
            backgroundColor: gradient,
            hoverBackgroundColor: 'rgba(16,163,127,1)',
            borderRadius: 8,
            borderSkipped: false
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(13,15,18,0.95)',
            borderColor: 'rgba(255,255,255,0.08)',
            borderWidth: 1,
            padding: 10,
            callbacks: {
              label(context) {
                return ` ${context.raw} paginas`;
              }
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(255,255,255,0.06)' },
            ticks: { color: '#cfd2dc' }
          },
          x: {
            grid: { color: 'rgba(255,255,255,0.04)' },
            ticks: { color: '#cfd2dc' }
          }
        }
      }
    });
  }

  function renderPrinters(printers) {
    if (!dom.printerTabs || !dom.printerPanels) return;

    perPrinterCharts.forEach((chart) => chart.destroy());
    perPrinterCharts.clear();
    dom.printerTabs.innerHTML = '';
    dom.printerPanels.innerHTML = '';

    const overviewBtn = createSubtabButton('ALL', 'Todas');
    dom.printerTabs.appendChild(overviewBtn);

    const overviewPanel = document.createElement('div');
    overviewPanel.className = 'printer-panel';
    overviewPanel.id = 'panel-ALL';
    overviewPanel.innerHTML = `
      <div class="printer-head">
        <h3>Resumen general</h3>
        <span class="chip"><i class="fa-solid fa-chart-line"></i> Consolidado</span>
      </div>
      <p>Selecciona una impresora para ver sus metricas y trabajos recientes.</p>
    `;
    dom.printerPanels.appendChild(overviewPanel);

    if (!printers.length) {
      overviewPanel.classList.add('active');
      activatePrinterTab('ALL');
      return;
    }

    printers.forEach((printer) => {
      const btn = createSubtabButton(printer.id, printer.name);
      dom.printerTabs.appendChild(btn);

      const panel = document.createElement('div');
      panel.className = 'printer-panel';
      panel.id = `panel-${printer.id}`;
      panel.innerHTML = buildPrinterPanelHtml(printer);
      dom.printerPanels.appendChild(panel);

      const canvas = panel.querySelector('canvas');
      if (canvas) {
        const ctx = canvas.getContext('2d');
        const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
        grad.addColorStop(0, 'rgba(16,163,127,0.9)');
        grad.addColorStop(1, 'rgba(16,163,127,0.25)');
        const labels = Object.keys(printer.usersUsage);
        const data = Object.values(printer.usersUsage);
        const chart = new Chart(ctx, {
          type: 'bar',
          data: {
            labels,
            datasets: [
              {
                data,
                label: 'Paginas',
                backgroundColor: grad,
                hoverBackgroundColor: 'rgba(16,163,127,1)',
                borderRadius: 8,
                borderSkipped: false
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true } }
          }
        });
        perPrinterCharts.set(printer.id, chart);
      }
    });

    const firstPrinterId = printers[0]?.id || 'ALL';
    const targetTab = printers.some((p) => p.id === activePrinterTab) ? activePrinterTab : firstPrinterId;
    activatePrinterTab(targetTab);
  }

  function renderJobsFilters(printers) {
    if (!dom.jobsPrinterFilter) return;
    dom.jobsPrinterFilter.innerHTML = '<option value="ALL">Todas las impresoras</option>';
    printers.forEach((printer) => {
      const option = document.createElement('option');
      option.value = printer.id;
      option.textContent = printer.name;
      dom.jobsPrinterFilter.appendChild(option);
    });
  }

  function renderJobsTable(rows) {
    if (!dom.jobsTableBody) return;
    if (!rows.length) {
      dom.jobsTableBody.innerHTML = '<tr><td colspan="6">Sin datos disponibles</td></tr>';
      return;
    }

    const html = rows
      .map((job) => {
        return `
          <tr>
            <td>#${escapeHtml(job.id)}</td>
            <td>${escapeHtml(job.printer)}</td>
            <td>${escapeHtml(job.user)}</td>
            <td>${escapeHtml(job.doc)}</td>
            <td>${escapeHtml(job.pages)}</td>
            <td>${escapeHtml(formatDateTime(job.date))}</td>
          </tr>
        `;
      })
      .join('');

    dom.jobsTableBody.innerHTML = html;
  }

  function applyJobsFilters() {
    const printerId = dom.jobsPrinterFilter?.value;
    const query = dom.jobsSearch?.value.trim().toLowerCase() || '';
    let list = state.jobs;

    if (printerId && printerId !== 'ALL') {
      list = list.filter((job) => job.printerId === printerId);
    }
    if (query) {
      list = list.filter((job) => {
        const user = job.user?.toLowerCase() || '';
        const doc = job.doc?.toLowerCase() || '';
        return user.includes(query) || doc.includes(query);
      });
    }

    renderJobsTable(list);
  }

  function renderUserFilters(printers, users) {
    if (dom.userPrinterFilter) {
      dom.userPrinterFilter.innerHTML = '<option value="ALL">Todas las impresoras</option>';
      printers.forEach((printer) => {
        const option = document.createElement('option');
        option.value = printer.id;
        option.textContent = printer.name;
        dom.userPrinterFilter.appendChild(option);
      });
    }

    if (dom.userQuotaSelect) {
      dom.userQuotaSelect.innerHTML = '<option value="">Seleccione un usuario...</option>';
      users.forEach((user) => {
        const option = document.createElement('option');
        option.value = user;
        option.textContent = user;
        dom.userQuotaSelect.appendChild(option);
      });
    }
  }

  function resetQuotaDisplay() {
    if (dom.quotaText) dom.quotaText.textContent = '-- / -- paginas';
    if (dom.quotaBar) dom.quotaBar.style.width = '0%';
  }

  function setQuotaLoading() {
    if (dom.quotaText) dom.quotaText.textContent = 'Cargando cuota...';
    if (dom.quotaBar) dom.quotaBar.style.width = '0%';
  }

  function renderQuota(quota, { isFallback } = {}) {
    const used = Number(quota.pagesPrinted || 0);
    const limit = Number(quota.quotaLimit || 0);

    if (dom.quotaText) {
      const remainingText =
        limit > 0
          ? `${formatNumber(used)} / ${formatNumber(limit)} paginas`
          : `${formatNumber(used)} paginas (sin limite)`;
      dom.quotaText.textContent = isFallback ? `${remainingText} *estimado` : remainingText;
    }

    if (dom.quotaBar) {
      if (limit > 0) {
        const percent = Math.max(0, Math.min(100, Math.round((used / limit) * 100)));
        dom.quotaBar.style.width = `${percent}%`;
      } else {
        dom.quotaBar.style.width = '100%';
      }
    }
  }

  function normalizeSummary(summary, printers) {
    if (!summary) return buildSummaryFromPrinters(printers);
    return {
      totalPages: Number(summary.totalPages ?? summary.total_pages ?? 0),
      totalJobs: Number(summary.totalJobs ?? summary.total_jobs ?? 0),
      activePrinters: Number(summary.activePrinters ?? summary.active_printers ?? countActivePrinters(printers)),
      totalUsers: Number(summary.totalUsers ?? summary.total_users ?? deriveUsersFromPrinters(printers).length)
    };
  }

  function normalizePrinters(list) {
    if (!Array.isArray(list)) return [];
    return list
      .map((printer, index) => {
        const id = printer.id ?? printer.printerId ?? `printer-${index + 1}`;
        const name = printer.name ?? printer.displayName ?? id;
        const status = String(printer.status ?? printer.state ?? 'unknown').toLowerCase();
        const pageCount = Number(printer.pageCount ?? printer.totalPages ?? printer.pages ?? 0);
        const usersUsage = normalizeUsersUsage(printer.usersUsage ?? printer.usage ?? printer.users);
        const jobs = normalizeJobs(printer.jobs ?? [], { id, name });
        const ip = printer.ip ?? printer.address ?? printer.host ?? 'N/D';
        return { id, name, status, pageCount, usersUsage, jobs, ip };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  function normalizeUsersUsage(usage) {
    if (!usage) return {};
    if (Array.isArray(usage)) {
      return usage.reduce((acc, item) => {
        const user = item.user ?? item.username ?? item.name;
        const pages = Number(item.pages ?? item.totalPages ?? 0);
        if (user) acc[user] = pages;
        return acc;
      }, {});
    }
    if (typeof usage === 'object') {
      return Object.entries(usage).reduce((acc, [user, value]) => {
        acc[user] = Number(value ?? 0);
        return acc;
      }, {});
    }
    return {};
  }

  function normalizeJobsResponse(response, printers) {
    if (!response) {
      const fallback = aggregateJobsFromPrinters(printers);
      return { rows: fallback, meta: { total: fallback.length, limit: fallback.length, skip: 0 } };
    }

    const rowsRaw = Array.isArray(response) ? response : response.jobs ?? [];
    const rows = normalizeJobs(rowsRaw, null);
    const meta = {
      total: Number(response.total ?? rows.length),
      limit: Number(response.limit ?? rows.length),
      skip: Number(response.skip ?? response.offset ?? 0)
    };
    return { rows, meta };
  }

  function normalizeJobs(list, context) {
    if (!Array.isArray(list)) return [];
    return list
      .map((item, index) => {
        const id = item.id ?? item.job_id ?? item.jobId ?? `job-${index + 1}`;
        const printerId = item.printerId ?? item.printer_id ?? context?.id ?? null;
        const printerName = item.printerName ?? item.printer ?? context?.name ?? 'Desconocida';
        const user = item.user ?? item.username ?? 'N/D';
        const doc = item.doc ?? item.document ?? item.job_name ?? item.title ?? 'Documento';
        const pages = Number(item.pages ?? item.numSheets ?? item.num_sheets ?? 0);
        const rawDate = item.date ?? item.timestamp ?? item.created_at ?? item.createdAt ?? null;
        const date = normalizeDate(rawDate);
        return { id, printerId, printer: printerName, user, doc, pages, date };
      })
      .sort((a, b) => {
        if (typeof a.id === 'number' && typeof b.id === 'number') return b.id - a.id;
        return String(b.date || '').localeCompare(String(a.date || ''));
      });
  }

  function normalizeUsers(users, printers) {
    if (Array.isArray(users)) {
      const list = users.map((user) => {
        if (typeof user === 'string') return user;
        return user.username ?? user.user ?? user.name ?? '';
      });
      return [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    }
    return deriveUsersFromPrinters(printers);
  }

  function normalizeQuota(quota, username) {
    if (!quota) return { username, pagesPrinted: 0, quotaLimit: 0, quotaRemaining: 0 };
    return {
      username: quota.username ?? username,
      pagesPrinted: Number(quota.pagesPrinted ?? quota.pages_printed ?? quota.used ?? 0),
      quotaLimit: Number(quota.quotaLimit ?? quota.quota_limit ?? quota.limit ?? 0),
      quotaRemaining: Number(quota.quotaRemaining ?? quota.quota_remaining ?? quota.remaining ?? 0),
      periodStart: quota.periodStart ?? quota.period_start ?? null,
      periodEnd: quota.periodEnd ?? quota.period_end ?? null
    };
  }

  function createQuotaFallback(username, printerId) {
    const mock = state.mockQuotas.get(username);
    if (mock) {
      if (!printerId) return mock;
      const perPrinter = mock.perPrinter?.[printerId];
      if (perPrinter) {
        return {
          username,
          pagesPrinted: perPrinter.pagesPrinted,
          quotaLimit: perPrinter.quotaLimit ?? mock.quotaLimit,
          quotaRemaining: Math.max(0, (perPrinter.quotaLimit ?? mock.quotaLimit ?? 0) - perPrinter.pagesPrinted),
          periodStart: mock.periodStart,
          periodEnd: mock.periodEnd
        };
      }
    }

    const usage = aggregateUserUsage(state.printers);
    const pagesPrinted = usage[username] ?? 0;
    const quotaLimit = mock?.quotaLimit ?? 0;
    const quotaRemaining = quotaLimit ? Math.max(0, quotaLimit - pagesPrinted) : 0;
    return {
      username,
      pagesPrinted,
      quotaLimit,
      quotaRemaining,
      periodStart: mock?.periodStart ?? null,
      periodEnd: mock?.periodEnd ?? null
    };
  }

  function createSubtabButton(id, label) {
    const button = document.createElement('button');
    button.className = 'subtab';
    button.type = 'button';
    button.dataset.tab = id;
    button.textContent = label;
    return button;
  }

  function buildPrinterPanelHtml(printer) {
    const statusChip = createStatusChip(printer.status);
    const usageRows = printer.jobs.length
      ? printer.jobs
          .slice(0, 10)
          .map(
            (job) => `
              <tr>
                <td>#${escapeHtml(job.id)}</td>
                <td>${escapeHtml(job.user)}</td>
                <td>${escapeHtml(job.doc)}</td>
                <td>${escapeHtml(job.pages)}</td>
                <td>${escapeHtml(formatDateTime(job.date))}</td>
              </tr>
            `
          )
          .join('')
      : '<tr><td colspan="5">Sin trabajos recientes</td></tr>';

    return `
      <div class="printer-head">
        <h3>${escapeHtml(printer.name)}</h3>
        ${statusChip}
      </div>
      <div class="grid-3" style="margin-bottom:10px">
        <p><strong><i class="fa-solid fa-network-wired"></i> IP:</strong> ${escapeHtml(printer.ip)}</p>
        <p><strong><i class="fa-solid fa-copy"></i> Contador:</strong> ${formatNumber(printer.pageCount)}</p>
        <p><strong><i class="fa-solid fa-file"></i> Trabajos recientes:</strong> ${printer.jobs.length}</p>
      </div>
      <div class="card">
        <div class="card-head"><h3>Uso por usuario</h3></div>
        <div class="chart-wrap"><canvas id="chart-${escapeHtml(printer.id)}" height="110"></canvas></div>
      </div>
      <div class="card" style="margin-top:12px">
        <div class="card-head"><h3>Trabajos recientes</h3></div>
        <div class="table">
          <table>
            <thead>
              <tr><th>ID</th><th>Usuario</th><th>Documento</th><th>Paginas</th><th>Fecha</th></tr>
            </thead>
            <tbody>${usageRows}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  function createStatusChip(status) {
    const normalized = (status || 'unknown').toLowerCase();
    if (normalized === 'online' || normalized === 'idle' || normalized === 'printing') {
      return '<span class="chip"><i class="fa-solid fa-circle"></i> En linea</span>';
    }
    if (normalized === 'offline') {
      return '<span class="chip chip-error"><i class="fa-solid fa-circle"></i> Fuera de linea</span>';
    }
    return '<span class="chip chip-warn"><i class="fa-solid fa-circle"></i> Desconocido</span>';
  }

  function aggregateUserUsage(printers) {
    return printers.reduce((acc, printer) => {
      Object.entries(printer.usersUsage).forEach(([user, pages]) => {
        acc[user] = (acc[user] || 0) + (pages || 0);
      });
      return acc;
    }, {});
  }

  function aggregateJobsFromPrinters(printers) {
    return printers
      .flatMap((printer) =>
        printer.jobs.map((job) => ({
          ...job,
          printerId: printer.id,
          printer: printer.name
        }))
      )
      .sort((a, b) => {
        if (typeof a.id === 'number' && typeof b.id === 'number') return b.id - a.id;
        return String(b.date || '').localeCompare(String(a.date || ''));
      });
  }

  function buildSummaryFromPrinters(printers) {
    const totals = printers.reduce(
      (acc, printer) => {
        acc.pages += printer.pageCount || 0;
        acc.jobs += printer.jobs.length;
        if (printer.status === 'online' || printer.status === 'printing' || printer.status === 'idle') {
          acc.active += 1;
        }
        return acc;
      },
      { pages: 0, jobs: 0, active: 0 }
    );
    return {
      totalPages: totals.pages,
      totalJobs: totals.jobs,
      activePrinters: totals.active,
      totalUsers: deriveUsersFromPrinters(printers).length
    };
  }

  function countActivePrinters(printers) {
    return printers.filter((printer) => printer.status === 'online' || printer.status === 'printing' || printer.status === 'idle').length;
  }

  function deriveUsersFromPrinters(printers) {
    const set = new Set();
    printers.forEach((printer) => {
      Object.keys(printer.usersUsage).forEach((user) => set.add(user));
    });
    return [...set].sort((a, b) => a.localeCompare(b, 'es'));
  }

  function formatNumber(value) {
    return Number(value || 0).toLocaleString('es-SV');
  }

  function formatDateTime(value) {
    if (!value) return '--';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString('es-SV', { dateStyle: 'medium', timeStyle: 'short' });
  }

  function normalizeDate(value) {
    if (!value) return null;
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'number') return new Date(value).toISOString();
    const candidate = String(value).includes('T') ? String(value) : String(value).replace(' ', 'T');
    const parsed = new Date(candidate);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
    return String(value);
  }

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildMockData() {
    const printersSeed = [
      {
        id: 'L3250',
        name: 'Epson L3250',
        ip: '192.168.50.10',
        status: 'online',
        pageCount: 4521,
        usersUsage: { rodrigo: 210, heber: 120, admin: 70, invitado: 18 },
        jobs: [
          { id: 6121, user: 'rodrigo', doc: 'Contrato_2025.pdf', pages: 12, date: '2025-10-30T14:22:00Z' },
          { id: 6118, user: 'heber', doc: 'Reporte_Mensual.xlsx', pages: 8, date: '2025-10-29T11:05:00Z' },
          { id: 6110, user: 'admin', doc: 'Inventario.csv', pages: 2, date: '2025-10-28T18:44:00Z' }
        ]
      },
      {
        id: 'M404dn',
        name: 'HP LaserJet M404dn',
        ip: '192.168.50.11',
        status: 'online',
        pageCount: 10322,
        usersUsage: { rodrigo: 120, heber: 62, admin: 40, invitado: 5 },
        jobs: [
          { id: 6201, user: 'heber', doc: 'Plan_Estrategico.docx', pages: 6, date: '2025-10-30T16:40:00Z' },
          { id: 6195, user: 'admin', doc: 'Acta_Reunion.pdf', pages: 3, date: '2025-10-29T09:21:00Z' },
          { id: 6189, user: 'invitado', doc: 'Cartel_A3.png', pages: 1, date: '2025-10-28T10:11:00Z' }
        ]
      },
      {
        id: 'C332dn',
        name: 'OKI C332dn',
        ip: '192.168.50.12',
        status: 'offline',
        pageCount: 2890,
        usersUsage: { rodrigo: 32, heber: 26, admin: 18, invitado: 6 },
        jobs: [{ id: 6303, user: 'admin', doc: 'Etiquetas.csv', pages: 2, date: '2025-10-27T13:08:00Z' }]
      }
    ];

    const printers = normalizePrinters(printersSeed);
    const jobs = aggregateJobsFromPrinters(printers);
    const summary = buildSummaryFromPrinters(printers);
    const users = deriveUsersFromPrinters(printers);
    const quotas = new Map(
      Object.entries({
        rodrigo: {
          username: 'rodrigo',
          pagesPrinted: 362,
          quotaLimit: 500,
          quotaRemaining: 138,
          periodStart: '2025-10-27T00:00:00Z',
          periodEnd: '2025-11-03T00:00:00Z',
          perPrinter: {
            L3250: { pagesPrinted: 210 },
            M404dn: { pagesPrinted: 120 },
            C332dn: { pagesPrinted: 32 }
          }
        },
        heber: {
          username: 'heber',
          pagesPrinted: 208,
          quotaLimit: 500,
          quotaRemaining: 292,
          periodStart: '2025-10-27T00:00:00Z',
          periodEnd: '2025-11-03T00:00:00Z',
          perPrinter: {
            L3250: { pagesPrinted: 120 },
            M404dn: { pagesPrinted: 62 },
            C332dn: { pagesPrinted: 26 }
          }
        }
      })
    );

    return {
      summary,
      printers,
      jobs,
      jobsMeta: { total: jobs.length, limit: jobs.length, skip: 0 },
      users,
      quotas
    };
  }
});
