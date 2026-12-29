import { store } from './store.js';
import { calculateDepreciation, getWarrantyStatus } from './depreciation.js';
import { renderQrSvg, renderBarcodeSvg } from './qr.js';
import { exportToCsv, parseCsv } from './csv.js';
import { getSupabaseConfig, saveSupabaseConfig, clearSupabaseConfig } from './config.js';

const STATUS_META = {
  available: { label: 'Available', tone: 'success' },
  checked_out: { label: 'Checked Out', tone: 'info' },
  maintenance: { label: 'In Maintenance', tone: 'warning' },
  retired: { label: 'Retired', tone: 'neutral' },
  lost: { label: 'Lost / Missing', tone: 'danger' },
};

const appState = {
  view: 'dashboard',
  search: '',
  filterStatus: 'all',
  filterCategory: 'all',
  filterLocation: 'all',
  assetViewMode: 'table', // 'table' | 'grid'
  selectedAssetIds: new Set(),
  authMode: 'signin',
  scannerStream: null,
  scannerRaf: null,
};

function esc(val) {
  return String(val ?? '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[m]));
}

function money(val) {
  return '$' + Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function toast(msg, type = 'success') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function openModal(html, wide = false) {
  const backdrop = document.getElementById('modal-backdrop');
  const container = document.getElementById('modal-container');
  container.className = wide ? 'modal-container modal-wide' : 'modal-container';
  container.innerHTML = html;
  backdrop.classList.remove('hidden');
}

function closeModal() {
  stopCameraScanner();
  document.getElementById('modal-backdrop').classList.add('hidden');
  document.getElementById('modal-container').innerHTML = '';
}

function updateTopbarAndUser() {
  document.getElementById('nav-asset-count').textContent = store.state.assets.length;
  const badge = document.getElementById('mode-badge');
  if (store.mode === 'supabase') {
    badge.textContent = 'Supabase Cloud';
    badge.className = 'mode-badge mode-cloud';
  } else {
    badge.textContent = 'Local Demo Mode';
    badge.className = 'mode-badge mode-local';
  }

  const user = store.currentUser || { full_name: 'Guest', role: 'viewer' };
  const initials = (user.full_name || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
  document.getElementById('user-avatar').textContent = initials || 'BL';
  document.getElementById('user-name').textContent = user.full_name || user.email || 'User';
  document.getElementById('user-role').textContent =
    `${(user.role || 'staff').toUpperCase()} • ${store.mode === 'supabase' ? 'Cloud' : 'Local'}`;

  const addBtn = document.getElementById('quick-add-asset-btn');
  if (addBtn) addBtn.classList.toggle('hidden', !isAdmin());
}

function isAdmin() {
  return (store.currentUser?.role || 'viewer') === 'admin';
}

function canOperate() {
  return ['admin', 'staff'].includes(store.currentUser?.role || 'viewer');
}

function switchView(view) {
  stopCameraScanner();
  appState.view = view;
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  document.getElementById('sidebar').classList.remove('open');
  renderCurrentView();
}

function renderCurrentView() {
  updateTopbarAndUser();
  const root = document.getElementById('main-content');
  switch (appState.view) {
    case 'dashboard': renderDashboard(root); break;
    case 'assets': renderAssets(root); break;
    case 'custody': renderCustody(root); break;
    case 'maintenance': renderMaintenance(root); break;
    case 'labels': renderLabelsAndScanner(root); break;
    case 'depreciation': renderDepreciationAndReports(root); break;
    case 'users': renderUsers(root); break;
    case 'taxonomy': renderTaxonomy(root); break;
    case 'settings': renderSettings(root); break;
    default: renderDashboard(root);
  }
}

// ============================================================================
// 1. DASHBOARD VIEW
// ============================================================================
function renderDashboard(root) {
  const assets = store.state.assets;
  const totalPurchase = assets.reduce((s, a) => s + Number(a.purchase_cost || 0), 0);
  const totalBook = assets.reduce((s, a) => s + calculateDepreciation(a).currentValue, 0);
  const checkedOut = assets.filter((a) => a.status === 'checked_out');
  const inMaint = assets.filter((a) => a.status === 'maintenance');
  const expiringSoon = assets.filter((a) => {
    const w = getWarrantyStatus(a.warranty_expiry);
    return w.status === 'expiring' || w.status === 'expired';
  });

  // Category breakdown
  const catCounts = {};
  for (const a of assets) {
    catCounts[a.category] = (catCounts[a.category] || 0) + 1;
  }
  const catEntries = Object.entries(catCounts).sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(1, ...catEntries.map((e) => e[1]));

  // Status breakdown
  const statusEntries = Object.keys(STATUS_META).map((k) => ({
    key: k,
    label: STATUS_META[k].label,
    count: assets.filter((a) => a.status === k).length,
  }));
  const maxStat = Math.max(1, ...statusEntries.map((e) => e.count));

  const upcomingMaint = store.state.maintenance_logs
    .filter((m) => m.status !== 'completed' && m.status !== 'cancelled')
    .slice(0, 5);

  const recentTx = store.state.asset_transactions.slice(0, 6);

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Boxwood Learning Center — Asset Overview</h1>
        <p class="page-subtitle">Real-time inventory, custody, depreciation, and maintenance health across campus.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-outline" id="dash-export-btn">⬇ Export Register</button>
        ${isAdmin() ? '<button class="btn btn-primary" id="dash-add-btn">+ Register Asset</button>' : ''}
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Total Assets</div>
        <div class="kpi-value">${assets.length}</div>
        <div class="kpi-foot">Unlimited capacity • ${store.state.categories.length} categories</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Original Cost / Book Value</div>
        <div class="kpi-value">${money(totalBook)}</div>
        <div class="kpi-foot">Purchase total: ${money(totalPurchase)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Checked Out</div>
        <div class="kpi-value">${checkedOut.length}</div>
        <div class="kpi-foot">${assets.filter((a) => a.status === 'available').length} available for assignment</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Maintenance &amp; Warranties</div>
        <div class="kpi-value">${inMaint.length} <span style="font-size:14px;font-weight:600;color:var(--text-muted)">in repair</span></div>
        <div class="kpi-foot">${expiringSoon.length} warranties expired or &le;60d</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Assets by Category</h2>
        </div>
        <div class="card-body">
          ${catEntries.length ? catEntries.map(([name, count]) => `
            <div class="bar-row">
              <div class="bar-label" title="${esc(name)}">${esc(name)}</div>
              <div class="bar-track"><div class="bar-fill" style="width:${Math.round((count / maxCat) * 100)}%"></div></div>
              <div class="bar-val">${count}</div>
            </div>
          `).join('') : '<p class="page-subtitle">No assets registered yet.</p>'}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Assets by Status</h2>
        </div>
        <div class="card-body">
          ${statusEntries.map((s) => `
            <div class="bar-row">
              <div class="bar-label">${esc(s.label)}</div>
              <div class="bar-track"><div class="bar-fill" style="width:${Math.round((s.count / maxStat) * 100)}%"></div></div>
              <div class="bar-val">${s.count}</div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Open Maintenance &amp; Warranty Alerts</h2>
          <button class="btn btn-ghost btn-xs" id="dash-view-maint">View all →</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Asset</th><th>Issue / Alert</th><th>Status</th></tr></thead>
            <tbody>
              ${upcomingMaint.map((m) => `
                <tr>
                  <td><strong class="mono">${esc(m.asset_tag)}</strong><br><span style="font-size:12px;color:var(--text-muted)">${esc(m.asset_name)}</span></td>
                  <td>${esc(m.title)}</td>
                  <td><span class="badge badge-${m.priority === 'critical' || m.priority === 'high' ? 'danger' : 'warning'}">${esc(m.status.replace('_', ' '))}</span></td>
                </tr>
              `).join('')}
              ${expiringSoon.slice(0, 3).map((a) => {
                const w = getWarrantyStatus(a.warranty_expiry);
                return `
                  <tr>
                    <td><strong class="mono">${esc(a.asset_tag)}</strong><br><span style="font-size:12px;color:var(--text-muted)">${esc(a.name)}</span></td>
                    <td>Warranty check (${esc(a.warranty_expiry)})</td>
                    <td><span class="badge badge-${w.tone}">${esc(w.label)}</span></td>
                  </tr>
                `;
              }).join('')}
              ${upcomingMaint.length === 0 && expiringSoon.length === 0 ? '<tr><td colspan="3" style="text-align:center;color:var(--text-muted)">All clear! No open maintenance or warranty alerts.</td></tr>' : ''}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Recent Activity &amp; Audit Trail</h2>
          <button class="btn btn-ghost btn-xs" id="dash-view-custody">Check-In/Out →</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Asset</th><th>Action</th><th>Details</th></tr></thead>
            <tbody>
              ${recentTx.length ? recentTx.map((t) => `
                <tr>
                  <td><strong class="mono">${esc(t.asset_tag)}</strong></td>
                  <td><span class="badge badge-neutral">${esc(t.action.replace('_', ' '))}</span></td>
                  <td>${esc(t.notes || t.target_person || '')}<br><span style="font-size:11px;color:var(--text-muted)">by ${esc(t.actor_name)}</span></td>
                </tr>
              `).join('') : '<tr><td colspan="3" style="text-align:center;color:var(--text-muted)">No recent activity.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  if (document.getElementById('dash-add-btn')) {
    document.getElementById('dash-add-btn').onclick = () => openAssetFormModal();
  }
  document.getElementById('dash-export-btn').onclick = exportAssetsCsv;
  document.getElementById('dash-view-maint').onclick = () => switchView('maintenance');
  document.getElementById('dash-view-custody').onclick = () => switchView('custody');
}

// ============================================================================
// 2. ALL ASSETS VIEW
// ============================================================================
function getFilteredAssets() {
  const q = appState.search.trim().toLowerCase();
  return store.state.assets.filter((a) => {
    if (appState.filterStatus !== 'all' && a.status !== appState.filterStatus) return false;
    if (appState.filterCategory !== 'all' && a.category !== appState.filterCategory) return false;
    if (appState.filterLocation !== 'all' && a.location !== appState.filterLocation) return false;
    if (!q) return true;
    return [
      a.asset_tag, a.name, a.category, a.location, a.brand, a.model, a.serial_number, a.assigned_to, a.department,
    ].some((field) => String(field || '').toLowerCase().includes(q));
  });
}

function renderAssets(root) {
  const filtered = getFilteredAssets();
  const categories = store.state.categories.map((c) => c.name);
  const locations = store.state.locations.map((l) => l.name);

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Asset Register</h1>
        <p class="page-subtitle">Manage unlimited equipment, devices, furniture, and campus resources.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-outline" id="assets-print-selected-btn">🏷️ Print Labels (${appState.selectedAssetIds.size || 'Filtered'})</button>
        <button class="btn btn-outline" id="assets-export-btn">⬇ Export CSV</button>
        ${isAdmin() ? '<button class="btn btn-primary" id="assets-add-btn">+ Add Asset</button>' : ''}
      </div>
    </div>

    <div class="card">
      <div class="toolbar">
        <div class="filter-group">
          <select id="filter-status">
            <option value="all">All Statuses</option>
            ${Object.entries(STATUS_META).map(([k, v]) => `<option value="${k}" ${appState.filterStatus === k ? 'selected' : ''}>${v.label}</option>`).join('')}
          </select>
          <select id="filter-category">
            <option value="all">All Categories</option>
            ${categories.map((c) => `<option value="${esc(c)}" ${appState.filterCategory === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
          <select id="filter-location">
            <option value="all">All Locations</option>
            ${locations.map((l) => `<option value="${esc(l)}" ${appState.filterLocation === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}
          </select>
        </div>
        <div class="filter-group">
          <span style="font-size:12px;color:var(--text-muted)">${filtered.length} assets</span>
          <button class="btn btn-outline btn-xs" id="toggle-view-mode">${appState.assetViewMode === 'table' ? '⊞ Grid View' : '☰ Table View'}</button>
        </div>
      </div>

      ${appState.assetViewMode === 'table' ? renderAssetsTable(filtered) : renderAssetsGrid(filtered)}
    </div>
  `;

  if (document.getElementById('assets-add-btn')) {
    document.getElementById('assets-add-btn').onclick = () => openAssetFormModal();
  }
  document.getElementById('assets-export-btn').onclick = () => exportAssetsCsv(filtered);
  document.getElementById('assets-print-selected-btn').onclick = () => {
    const targets = appState.selectedAssetIds.size
      ? store.state.assets.filter((a) => appState.selectedAssetIds.has(a.id))
      : filtered;
    printAssetLabels(targets);
  };

  document.getElementById('filter-status').onchange = (e) => { appState.filterStatus = e.target.value; renderAssets(root); };
  document.getElementById('filter-category').onchange = (e) => { appState.filterCategory = e.target.value; renderAssets(root); };
  document.getElementById('filter-location').onchange = (e) => { appState.filterLocation = e.target.value; renderAssets(root); };
  document.getElementById('toggle-view-mode').onclick = () => {
    appState.assetViewMode = appState.assetViewMode === 'table' ? 'grid' : 'table';
    renderAssets(root);
  };

  root.querySelectorAll('[data-asset-select]').forEach((cb) => {
    cb.onchange = () => {
      if (cb.checked) appState.selectedAssetIds.add(cb.dataset.assetSelect);
      else appState.selectedAssetIds.delete(cb.dataset.assetSelect);
      document.getElementById('assets-print-selected-btn').textContent =
        `🏷️ Print Labels (${appState.selectedAssetIds.size || 'Filtered'})`;
    };
  });

  root.querySelectorAll('[data-open-asset]').forEach((btn) => {
    btn.onclick = () => openAssetDetailModal(btn.dataset.openAsset);
  });
  root.querySelectorAll('[data-edit-asset]').forEach((btn) => {
    btn.onclick = () => openAssetFormModal(store.state.assets.find((a) => a.id === btn.dataset.editAsset));
  });
  root.querySelectorAll('[data-checkout-asset]').forEach((btn) => {
    btn.onclick = () => openCheckoutModal(btn.dataset.checkoutAsset);
  });
  root.querySelectorAll('[data-checkin-asset]').forEach((btn) => {
    btn.onclick = () => openCheckinModal(btn.dataset.checkinAsset);
  });
  root.querySelectorAll('[data-ticket-asset]').forEach((btn) => {
    btn.onclick = () => openMaintenanceModal(null, btn.dataset.ticketAsset);
  });
}

function renderAssetsTable(items) {
  if (!items.length) {
    return '<div class="card-body" style="text-align:center;color:var(--text-muted)">No matching assets found.</div>';
  }
  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th style="width:32px"></th>
            <th>Tag</th>
            <th>Asset Name</th>
            <th>Category</th>
            <th>Location</th>
            <th>Status / Custody</th>
            <th>Book Value</th>
            <th>Warranty</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${items.map((a) => {
            const st = STATUS_META[a.status] || STATUS_META.available;
            const dep = calculateDepreciation(a);
            const war = getWarrantyStatus(a.warranty_expiry);
            return `
              <tr>
                <td><input type="checkbox" data-asset-select="${a.id}" ${appState.selectedAssetIds.has(a.id) ? 'checked' : ''} /></td>
                <td><button class="btn btn-ghost btn-xs mono" data-open-asset="${a.id}"><strong>${esc(a.asset_tag)}</strong></button></td>
                <td>
                  <strong>${esc(a.name)}</strong>
                  <div style="font-size:11.5px;color:var(--text-muted)">${esc([a.brand, a.model].filter(Boolean).join(' • '))}</div>
                </td>
                <td>${esc(a.category)}</td>
                <td>${esc(a.location)}</td>
                <td>
                  <span class="badge badge-${st.tone}">${st.label}</span>
                  ${a.assigned_to ? `<div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px">→ ${esc(a.assigned_to)}</div>` : ''}
                </td>
                <td>
                  <strong>${money(dep.currentValue)}</strong>
                  <div style="font-size:11px;color:var(--text-muted)">Cost: ${money(a.purchase_cost)}</div>
                </td>
                <td><span class="badge badge-${war.tone}">${esc(war.label)}</span></td>
                <td>
                  <div style="display:flex;gap:4px">
                    ${canOperate() && a.status === 'available'
                      ? `<button class="btn btn-outline btn-xs" data-checkout-asset="${a.id}">Out</button>`
                      : canOperate() && a.status === 'checked_out'
                        ? `<button class="btn btn-outline btn-xs" data-checkin-asset="${a.id}">In</button>`
                        : ''}
                    ${canOperate() ? `<button class="btn btn-outline btn-xs" data-ticket-asset="${a.id}" title="Submit Tech Ticket">🛠️ Ticket</button>` : ''}
                    ${isAdmin() ? `<button class="btn btn-outline btn-xs" data-edit-asset="${a.id}">Edit</button>` : ''}
                  </div>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderAssetsGrid(items) {
  if (!items.length) {
    return '<div class="card-body" style="text-align:center;color:var(--text-muted)">No matching assets found.</div>';
  }
  return `
    <div class="asset-cards-grid">
      ${items.map((a) => {
        const st = STATUS_META[a.status] || STATUS_META.available;
        const dep = calculateDepreciation(a);
        return `
          <div class="asset-tile">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="mono" style="font-weight:800;color:var(--brand-primary)">${esc(a.asset_tag)}</span>
              <span class="badge badge-${st.tone}">${st.label}</span>
            </div>
            <div>
              <div style="font-weight:700;font-size:14.5px">${esc(a.name)}</div>
              <div style="font-size:12px;color:var(--text-muted)">${esc(a.category)} • ${esc(a.location)}</div>
            </div>
            <div style="font-size:12px;color:var(--text-secondary)">
              Book Value: <strong>${money(dep.currentValue)}</strong>
              ${a.assigned_to ? `<br>Custody: <strong>${esc(a.assigned_to)}</strong>` : ''}
            </div>
            <div style="display:flex;gap:6px;margin-top:auto;padding-top:6px;border-top:1px solid var(--border)">
              <button class="btn btn-outline btn-xs" data-open-asset="${a.id}">Details &amp; QR</button>
              ${canOperate() ? `<button class="btn btn-outline btn-xs" data-ticket-asset="${a.id}">🛠️ Ticket</button>` : ''}
              ${isAdmin() ? `<button class="btn btn-outline btn-xs" data-edit-asset="${a.id}">Edit</button>` : ''}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

// ============================================================================
// 3. CHECK-IN / CHECK-OUT VIEW
// ============================================================================
function renderCustody(root) {
  const checkedOut = store.state.assets.filter((a) => a.status === 'checked_out');
  const available = store.state.assets.filter((a) => a.status === 'available');
  const today = new Date().toISOString().slice(0, 10);

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Check-In / Check-Out &amp; Custody</h1>
        <p class="page-subtitle">Track equipment assigned to teachers, classrooms, students, and staff.</p>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Currently Checked Out (${checkedOut.length})</h2>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Asset</th><th>Assigned To</th><th>Due Date</th><th>Action</th></tr></thead>
            <tbody>
              ${checkedOut.length ? checkedOut.map((a) => {
                const overdue = a.due_date && a.due_date < today;
                return `
                  <tr>
                    <td><strong class="mono">${esc(a.asset_tag)}</strong><br><span style="font-size:12px">${esc(a.name)}</span></td>
                    <td>${esc(a.assigned_to)}<br><span style="font-size:11px;color:var(--text-muted)">Out: ${esc(a.checkout_date || '')}</span></td>
                    <td>${a.due_date ? `<span class="badge badge-${overdue ? 'danger' : 'info'}">${esc(a.due_date)}${overdue ? ' (Overdue)' : ''}</span>` : '<span style="color:var(--text-muted)">No due date</span>'}</td>
                    <td><button class="btn btn-primary btn-xs" data-checkin="${a.id}">Check In</button></td>
                  </tr>
                `;
              }).join('') : '<tr><td colspan="4" style="text-align:center;color:var(--text-muted)">No assets currently checked out.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Available for Check-Out (${available.length})</h2>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Asset</th><th>Location</th><th>Action</th></tr></thead>
            <tbody>
              ${available.length ? available.map((a) => `
                <tr>
                  <td><strong class="mono">${esc(a.asset_tag)}</strong><br><span style="font-size:12px">${esc(a.name)}</span></td>
                  <td>${esc(a.location)}</td>
                  <td><button class="btn btn-outline btn-xs" data-checkout="${a.id}">Check Out →</button></td>
                </tr>
              `).join('') : '<tr><td colspan="3" style="text-align:center;color:var(--text-muted)">No available assets.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  root.querySelectorAll('[data-checkin]').forEach((b) => { b.onclick = () => openCheckinModal(b.dataset.checkin); });
  root.querySelectorAll('[data-checkout]').forEach((b) => { b.onclick = () => openCheckoutModal(b.dataset.checkout); });
}

// ============================================================================
// 4. MAINTENANCE & WARRANTIES VIEW
// ============================================================================
function renderMaintenance(root) {
  const logs = store.state.maintenance_logs;
  const totalMaintCost = logs.reduce((s, m) => s + Number(m.cost || 0), 0);
  const warrantyAssets = store.state.assets
    .filter((a) => a.warranty_expiry)
    .sort((a, b) => a.warranty_expiry.localeCompare(b.warranty_expiry));

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Maintenance &amp; Warranties</h1>
        <p class="page-subtitle">Schedule repairs, preventive inspections, and monitor warranty expirations.</p>
      </div>
      <div class="page-actions">
        ${canOperate() ? '<button class="btn btn-primary" id="add-maint-btn">+ New Tech Ticket</button>' : ''}
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Open Work Orders</div><div class="kpi-value">${logs.filter((m) => m.status === 'scheduled' || m.status === 'in_progress').length}</div></div>
      <div class="kpi-card"><div class="kpi-label">Completed</div><div class="kpi-value">${logs.filter((m) => m.status === 'completed').length}</div></div>
      <div class="kpi-card"><div class="kpi-label">Total Maintenance Cost</div><div class="kpi-value">${money(totalMaintCost)}</div></div>
    </div>

    <div class="card" style="margin-bottom:20px">
      <div class="card-header"><h2 class="card-title">Maintenance &amp; Repair Log</h2></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Asset</th><th>Work Order</th><th>Type</th><th>Priority</th><th>Status</th><th>Scheduled</th><th>Cost</th><th>Actions</th></tr></thead>
          <tbody>
            ${logs.length ? logs.map((m) => `
              <tr>
                <td><strong class="mono">${esc(m.asset_tag)}</strong><br><span style="font-size:11.5px;color:var(--text-muted)">${esc(m.asset_name)}</span></td>
                <td><strong>${esc(m.title)}</strong><div style="font-size:11.5px;color:var(--text-muted)">${esc(m.vendor || m.performed_by || '')}</div></td>
                <td>${esc(m.maintenance_type)}</td>
                <td><span class="badge badge-${m.priority === 'critical' || m.priority === 'high' ? 'danger' : 'neutral'}">${esc(m.priority)}</span></td>
                <td><span class="badge badge-${m.status === 'completed' ? 'success' : m.status === 'in_progress' ? 'warning' : 'info'}">${esc(m.status.replace('_', ' '))}</span></td>
                <td>${esc(m.scheduled_date || '—')}</td>
                <td>${money(m.cost)}</td>
                <td><button class="btn btn-outline btn-xs" data-edit-maint="${m.id}">Update</button></td>
              </tr>
            `).join('') : '<tr><td colspan="8" style="text-align:center;color:var(--text-muted)">No maintenance records yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2 class="card-title">Warranty Expiration Tracker</h2></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Tag</th><th>Asset</th><th>Vendor</th><th>Expiry Date</th><th>Status</th></tr></thead>
          <tbody>
            ${warrantyAssets.length ? warrantyAssets.map((a) => {
              const w = getWarrantyStatus(a.warranty_expiry);
              return `
                <tr>
                  <td class="mono"><strong>${esc(a.asset_tag)}</strong></td>
                  <td>${esc(a.name)}</td>
                  <td>${esc(a.vendor || '—')}</td>
                  <td>${esc(a.warranty_expiry)}</td>
                  <td><span class="badge badge-${w.tone}">${esc(w.label)}</span></td>
                </tr>
              `;
            }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-muted)">No warranty dates recorded.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;

  if (document.getElementById('add-maint-btn')) {
    document.getElementById('add-maint-btn').onclick = () => openMaintenanceModal();
  }
  root.querySelectorAll('[data-edit-maint]').forEach((b) => {
    b.onclick = () => openMaintenanceModal(store.state.maintenance_logs.find((m) => m.id === b.dataset.editMaint));
  });
}

// ============================================================================
// 5. LABELS & QR SCANNER VIEW
// ============================================================================
function renderLabelsAndScanner(root) {
  const assets = store.state.assets;

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">QR / Barcode Labels &amp; Scanner</h1>
        <p class="page-subtitle">Scan any Boxwood asset tag with your camera or USB scanner, or print batch QR labels.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" id="print-all-labels-btn">🖨️ Print All Labels (${assets.length})</button>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Live Camera &amp; Scanner Lookup</h2>
          <button class="btn btn-primary btn-xs" id="start-cam-btn">📷 Start Camera</button>
        </div>
        <div class="card-body">
          <div class="scanner-box" id="scanner-box">
            <div style="text-align:center;padding:16px">
              <div style="font-size:28px;margin-bottom:6px">📷</div>
              <div>Click <strong>Start Camera</strong> to scan a QR code or barcode,<br>or type/scan with a USB barcode wedge below.</div>
            </div>
          </div>
          <div style="display:flex;gap:8px;margin-top:12px">
            <input id="manual-scan-input" class="input" style="flex:1" placeholder="Scan or enter Asset Tag (e.g. BLC-0001)..." />
            <button id="manual-scan-go" class="btn btn-primary">Lookup</button>
          </div>
          <div id="scan-result-box" style="margin-top:12px"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Avery 8160 Label Preview (2.625" × 1", 30-up)</h2>
        </div>
        <div class="card-body">
          <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-bottom:14px;padding:10px 12px;background:#f9fafb;border:1px solid var(--border);border-radius:8px">
            <label style="font-size:12px;font-weight:700;display:flex;align-items:center;gap:6px">
              Start Position (1–30):
              <input id="avery-start-pos" type="number" min="1" max="30" value="1" class="input" style="width:68px;padding:4px 8px" />
            </label>
            <label style="font-size:12px;font-weight:600;display:flex;align-items:center;gap:6px;cursor:pointer">
              <input id="avery-show-borders" type="checkbox" />
              Print alignment borders (for test paper)
            </label>
          </div>
          <div class="label-preview-grid">
            ${assets.slice(0, 6).map((a) => renderSingleLabelCard(a)).join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('print-all-labels-btn').onclick = () => {
    const startPos = Math.max(1, Math.min(30, parseInt(document.getElementById('avery-start-pos').value || '1', 10)));
    const showBorders = document.getElementById('avery-show-borders').checked;
    printAssetLabels(assets, startPos, showBorders);
  };
  document.getElementById('start-cam-btn').onclick = startCameraScanner;
  const lookup = () => {
    const val = document.getElementById('manual-scan-input').value.trim();
    handleScannedCode(val);
  };
  document.getElementById('manual-scan-go').onclick = lookup;
  document.getElementById('manual-scan-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') lookup();
  });
}

function renderSingleLabelCard(a, isPrint = false) {
  return `
    <div class="${isPrint ? 'avery-8160-label' : 'asset-label-card'}">
      <div class="asset-label-qr">${renderQrSvg(a.asset_tag, 72)}</div>
      <div class="asset-label-info">
        <div class="asset-label-brand">Boxwood Learning Center</div>
        <div class="asset-label-tag">${esc(a.asset_tag)}</div>
        <div class="asset-label-name" title="${esc(a.name)}">${esc(a.name)}</div>
        <div class="asset-label-loc">${esc(a.location)}</div>
        <div class="asset-label-barcode" style="margin-top:2px">${renderBarcodeSvg(a.asset_tag, 136, 24)}</div>
      </div>
    </div>
  `;
}

function printAssetLabels(assets, startPos = 1, showBorders = false) {
  const sheet = document.getElementById('print-sheet');
  const blanks = Array.from({ length: Math.max(0, startPos - 1) }, () => '<div class="avery-8160-label"></div>');
  const items = [...blanks, ...assets.map((a) => renderSingleLabelCard(a, true))];

  const pages = [];
  for (let i = 0; i < items.length; i += 30) {
    const chunk = items.slice(i, i + 30);
    pages.push(`<div class="avery-8160-page${showBorders ? ' show-borders' : ''}">${chunk.join('')}</div>`);
  }
  sheet.innerHTML = pages.join('');
  window.print();
}

async function startCameraScanner() {
  const box = document.getElementById('scanner-box');
  if (!navigator.mediaDevices?.getUserMedia) {
    toast('Camera access requires HTTPS or localhost.', 'error');
    return;
  }
  try {
    stopCameraScanner();
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    appState.scannerStream = stream;
    box.innerHTML = '<video id="scanner-video" autoplay playsinline muted></video>';
    const video = document.getElementById('scanner-video');
    video.srcObject = stream;

    if ('BarcodeDetector' in window) {
      const detector = new window.BarcodeDetector({ formats: ['qr_code', 'code_39', 'code_128', 'ean_13'] });
      const tick = async () => {
        if (!appState.scannerStream) return;
        try {
          const codes = await detector.detect(video);
          if (codes.length > 0 && codes[0].rawValue) {
            handleScannedCode(codes[0].rawValue);
            stopCameraScanner();
            return;
          }
        } catch {}
        appState.scannerRaf = requestAnimationFrame(tick);
      };
      appState.scannerRaf = requestAnimationFrame(tick);
    } else {
      toast('Camera active. Note: Automatic BarcodeDetector is supported in Chrome/Edge; use manual input if needed.', 'info');
    }
  } catch (err) {
    toast('Could not access camera: ' + err.message, 'error');
  }
}

function stopCameraScanner() {
  if (appState.scannerRaf) cancelAnimationFrame(appState.scannerRaf);
  appState.scannerRaf = null;
  if (appState.scannerStream) {
    appState.scannerStream.getTracks().forEach((t) => t.stop());
    appState.scannerStream = null;
  }
}

function handleScannedCode(raw) {
  const code = String(raw || '').trim().toLowerCase();
  const asset = store.state.assets.find(
    (a) => a.asset_tag.toLowerCase() === code || (a.serial_number && a.serial_number.toLowerCase() === code)
  );
  const resBox = document.getElementById('scan-result-box');
  if (asset) {
    toast(`Found ${asset.asset_tag}: ${asset.name}`);
    if (resBox) {
      resBox.innerHTML = `<div class="alert alert-success">Matched <strong>${esc(asset.asset_tag)}</strong> — ${esc(asset.name)}</div>`;
    }
    openAssetDetailModal(asset.id);
  } else {
    toast(`No asset found matching "${raw}"`, 'error');
    if (resBox) {
      resBox.innerHTML = `<div class="alert alert-warning">No asset found for tag/serial <strong>${esc(raw)}</strong>.</div>`;
    }
  }
}

// ============================================================================
// 6. DEPRECIATION & REPORTS VIEW
// ============================================================================
function renderDepreciationAndReports(root) {
  const assets = store.state.assets;
  const rows = assets.map((a) => ({ asset: a, dep: calculateDepreciation(a) }));
  const totalCost = rows.reduce((s, r) => s + r.dep.purchaseCost, 0);
  const totalBook = rows.reduce((s, r) => s + r.dep.currentValue, 0);
  const totalAcc = rows.reduce((s, r) => s + r.dep.accumulatedDepreciation, 0);

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Depreciation &amp; Reports</h1>
        <p class="page-subtitle">Automated Straight-Line &amp; Double-Declining Balance valuation and CSV exports.</p>
      </div>
      <div class="page-actions">
        <button class="btn btn-outline" id="rep-assets-btn">⬇ Asset Register CSV</button>
        <button class="btn btn-outline" id="rep-dep-btn">⬇ Depreciation CSV</button>
        <button class="btn btn-outline" id="rep-maint-btn">⬇ Maintenance CSV</button>
        <button class="btn btn-outline" id="rep-tx-btn">⬇ Audit Trail CSV</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Original Acquisition Cost</div><div class="kpi-value">${money(totalCost)}</div></div>
      <div class="kpi-card"><div class="kpi-label">Accumulated Depreciation</div><div class="kpi-value">${money(totalAcc)}</div></div>
      <div class="kpi-card"><div class="kpi-label">Current Net Book Value</div><div class="kpi-value">${money(totalBook)}</div></div>
    </div>

    <div class="card">
      <div class="card-header"><h2 class="card-title">Portfolio Depreciation Schedule</h2></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Tag</th><th>Asset</th><th>Method</th><th>Purchase</th><th>Cost</th><th>Salvage</th><th>Life</th><th>Annual Dep.</th><th>Book Value</th></tr></thead>
          <tbody>
            ${rows.map(({ asset: a, dep }) => `
              <tr>
                <td class="mono"><strong>${esc(a.asset_tag)}</strong></td>
                <td>${esc(a.name)}</td>
                <td>${esc((a.depreciation_method || 'straight_line').replace('_', ' '))}</td>
                <td>${esc(a.purchase_date || '—')}</td>
                <td>${money(dep.purchaseCost)}</td>
                <td>${money(a.salvage_value)}</td>
                <td>${a.useful_life_years || 5} yrs</td>
                <td>${money(dep.annualDepreciation)}/yr</td>
                <td><strong>${money(dep.currentValue)}</strong> <span style="font-size:11px;color:var(--text-muted)">(${dep.percentDepreciated}%)</span></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('rep-assets-btn').onclick = () => exportAssetsCsv(assets);
  document.getElementById('rep-dep-btn').onclick = () => {
    exportToCsv('boxwood-depreciation-report.csv', rows, [
      { label: 'Asset Tag', value: (r) => r.asset.asset_tag },
      { label: 'Name', value: (r) => r.asset.name },
      { label: 'Method', value: (r) => r.asset.depreciation_method },
      { label: 'Purchase Date', value: (r) => r.asset.purchase_date || '' },
      { label: 'Purchase Cost', value: (r) => r.dep.purchaseCost },
      { label: 'Salvage Value', value: (r) => r.asset.salvage_value || 0 },
      { label: 'Useful Life (Yrs)', value: (r) => r.asset.useful_life_years || 5 },
      { label: 'Accumulated Depreciation', value: (r) => r.dep.accumulatedDepreciation },
      { label: 'Current Book Value', value: (r) => r.dep.currentValue },
    ]);
  };
  document.getElementById('rep-maint-btn').onclick = () => {
    exportToCsv('boxwood-maintenance-report.csv', store.state.maintenance_logs, [
      { label: 'Asset Tag', key: 'asset_tag' },
      { label: 'Asset Name', key: 'asset_name' },
      { label: 'Title', key: 'title' },
      { label: 'Type', key: 'maintenance_type' },
      { label: 'Priority', key: 'priority' },
      { label: 'Status', key: 'status' },
      { label: 'Scheduled Date', key: 'scheduled_date' },
      { label: 'Completed Date', key: 'completed_date' },
      { label: 'Cost', key: 'cost' },
      { label: 'Vendor', key: 'vendor' },
    ]);
  };
  document.getElementById('rep-tx-btn').onclick = () => {
    exportToCsv('boxwood-audit-trail.csv', store.state.asset_transactions, [
      { label: 'Timestamp', key: 'created_at' },
      { label: 'Asset Tag', key: 'asset_tag' },
      { label: 'Asset Name', key: 'asset_name' },
      { label: 'Action', key: 'action' },
      { label: 'Actor', key: 'actor_name' },
      { label: 'Assigned To', key: 'target_person' },
      { label: 'Notes', key: 'notes' },
    ]);
  };
}

// ============================================================================
// 7. USERS & ROLES VIEW (Unlimited Users)
// ============================================================================
function renderUsers(root) {
  const users = store.state.profiles;
  const pendingUsers = users.filter((u) => !u.is_active);
  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Users &amp; Role-Based Access</h1>
        <p class="page-subtitle">Unlimited team members across Boxwood Learning Center (Admins &amp; Staff).</p>
      </div>
      <div class="page-actions">
        ${store.mode === 'local' ? '<button class="btn btn-primary" id="add-user-btn">+ Add User</button>' : ''}
      </div>
    </div>

    ${pendingUsers.length ? `
      <div class="card" style="margin-bottom:20px;border-color:#f59e0b">
        <div class="card-header" style="background:#fffbeb">
          <h2 class="card-title" style="color:#92400e">⏳ Pending Admin Approval (${pendingUsers.length})</h2>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Assign Role</th><th>Action</th></tr></thead>
            <tbody>
              ${pendingUsers.map((u) => `
                <tr>
                  <td><strong>${esc(u.full_name || '—')}</strong></td>
                  <td>${esc(u.email)}</td>
                  <td>
                    <select data-pending-role="${u.id}">
                      <option value="staff" selected>Staff</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td>
                    <button class="btn btn-primary btn-xs" data-approve-user="${u.id}">✓ Approve Access</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    ` : ''}

    ${store.mode === 'supabase' ? `
      <div class="alert alert-info" style="margin-bottom:16px">
        <strong>Supabase Cloud Mode:</strong> New sign-ups require Admin approval before they can view or edit any assets.
      </div>
    ` : ''}

    <div class="card">
      <div class="card-header"><h2 class="card-title">Directory (${users.length} Users)</h2></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Department</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${users.map((u) => `
              <tr>
                <td><strong>${esc(u.full_name || '—')}</strong></td>
                <td>${esc(u.email)}</td>
                <td>${esc(u.department || 'General')}</td>
                <td>
                  <select data-user-role="${u.id}">
                    <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option>
                    <option value="staff" ${u.role === 'staff' ? 'selected' : ''}>Staff</option>
                  </select>
                </td>
                <td><span class="badge badge-${u.is_active ? 'success' : 'neutral'}">${u.is_active ? 'Active' : 'Inactive'}</span></td>
                <td>
                  <button class="btn btn-outline btn-xs" data-toggle-user="${u.id}">${u.is_active ? 'Deactivate' : 'Activate'}</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  if (document.getElementById('add-user-btn')) {
    document.getElementById('add-user-btn').onclick = openAddLocalUserModal;
  }

  root.querySelectorAll('[data-user-role]').forEach((sel) => {
    sel.onchange = async () => {
      try {
        await store.updateUserProfile(sel.dataset.userRole, { role: sel.value });
        toast('User role updated');
        renderUsers(root);
      } catch (e) {
        toast(e.message, 'error');
      }
    };
  });

  root.querySelectorAll('[data-approve-user]').forEach((btn) => {
    btn.onclick = async () => {
      const uid = btn.dataset.approveUser;
      const roleSel = root.querySelector(`[data-pending-role="${uid}"]`);
      const role = roleSel ? roleSel.value : 'staff';
      try {
        await store.updateUserProfile(uid, { is_active: true, role });
        toast('User approved and activated');
        renderUsers(root);
      } catch (e) {
        toast(e.message, 'error');
      }
    };
  });

  root.querySelectorAll('[data-toggle-user]').forEach((btn) => {
    btn.onclick = async () => {
      const u = store.state.profiles.find((p) => p.id === btn.dataset.toggleUser);
      if (!u) return;
      try {
        await store.updateUserProfile(u.id, { is_active: !u.is_active });
        toast(u.is_active ? 'User deactivated' : 'User activated');
        renderUsers(root);
      } catch (e) {
        toast(e.message, 'error');
      }
    };
  });
}

// ============================================================================
// 8. CATEGORIES & LOCATIONS VIEW
// ============================================================================
function renderTaxonomy(root) {
  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Categories, Locations &amp; Departments</h1>
        <p class="page-subtitle">Organize Boxwood Learning Center buildings, classrooms, and asset classifications.</p>
      </div>
    </div>

    <div class="grid-3">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Categories</h2>
          <button class="btn btn-primary btn-xs" id="add-cat-btn">+ Add</button>
        </div>
        <div class="card-body">
          ${store.state.categories.map((c) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)">
              <div><strong>${esc(c.name)}</strong><div style="font-size:11px;color:var(--text-muted)">Code: ${esc(c.code)} • Life: ${c.default_useful_life_years}y</div></div>
              <button class="btn btn-ghost btn-xs" data-del-lookup="categories:${c.id}">✕</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Locations &amp; Rooms</h2>
          <button class="btn btn-primary btn-xs" id="add-loc-btn">+ Add</button>
        </div>
        <div class="card-body">
          ${store.state.locations.map((l) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)">
              <div><strong>${esc(l.name)}</strong><div style="font-size:11px;color:var(--text-muted)">${esc(l.building || '')} ${esc(l.room || '')}</div></div>
              <button class="btn btn-ghost btn-xs" data-del-lookup="locations:${l.id}">✕</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Departments</h2>
          <button class="btn btn-primary btn-xs" id="add-dep-btn">+ Add</button>
        </div>
        <div class="card-body">
          ${store.state.departments.map((d) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)">
              <div><strong>${esc(d.name)}</strong><div style="font-size:11px;color:var(--text-muted)">${esc(d.head_name || '')}</div></div>
              <button class="btn btn-ghost btn-xs" data-del-lookup="departments:${d.id}">✕</button>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  document.getElementById('add-cat-btn').onclick = () => openLookupModal('categories', 'Add Category');
  document.getElementById('add-loc-btn').onclick = () => openLookupModal('locations', 'Add Location');
  document.getElementById('add-dep-btn').onclick = () => openLookupModal('departments', 'Add Department');

  root.querySelectorAll('[data-del-lookup]').forEach((btn) => {
    btn.onclick = async () => {
      const [table, id] = btn.dataset.delLookup.split(':');
      try {
        await store.deleteLookup(table, id);
        toast('Removed');
        renderTaxonomy(root);
      } catch (e) {
        toast(e.message, 'error');
      }
    };
  });
}

// ============================================================================
// 9. SETTINGS & CLOUD SYNC VIEW
// ============================================================================
function renderSettings(root) {
  const cfg = getSupabaseConfig();
  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Settings &amp; Supabase Cloud Sync</h1>
        <p class="page-subtitle">Connect your Supabase project for unlimited multi-user cloud storage, or import/backup data.</p>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h2 class="card-title">Supabase Cloud Connection</h2></div>
        <div class="card-body">
          <form id="supabase-cfg-form" style="display:flex;flex-direction:column;gap:12px">
            <div class="form-group">
              <label for="cfg-url">Supabase Project URL</label>
              <input id="cfg-url" class="input" type="url" value="${esc(cfg.supabaseUrl)}" placeholder="https://xxxxxxxxxxxx.supabase.co" />
            </div>
            <div class="form-group">
              <label for="cfg-key">Supabase Publishable / Anon Key</label>
              <input id="cfg-key" class="input mono" type="text" value="${esc(cfg.supabaseKey)}" placeholder="sb_publishable_..." />
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="submit" class="btn btn-primary">Save &amp; Connect Cloud</button>
              <button type="button" id="disconnect-cloud-btn" class="btn btn-outline">Use Local Demo Mode</button>
              ${store.mode === 'supabase' ? '<button type="button" id="signout-btn" class="btn btn-danger">Sign Out</button>' : ''}
            </div>
          </form>
          <div class="alert alert-info" style="margin-top:14px">
            First time connecting? Run <code class="mono">supabase/schema.sql</code> in your Supabase SQL Editor to create all tables, triggers, and Row-Level Security policies.
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">Bulk CSV Import &amp; Data Tools</h2></div>
        <div class="card-body" style="display:flex;flex-direction:column;gap:12px">
          <div class="form-group">
            <label for="csv-import-file">Import Assets from CSV</label>
            <input id="csv-import-file" type="file" accept=".csv" class="input" />
            <span style="font-size:11.5px;color:var(--text-muted)">Columns supported: asset_tag, name, category, location, department, brand, model, serial_number, purchase_date, purchase_cost, warranty_expiry</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--border)">
            <button id="backup-json-btn" class="btn btn-outline">⬇ Download JSON Backup</button>
            ${store.mode === 'local' ? '<button id="reset-demo-btn" class="btn btn-outline">↺ Reset Demo Data</button>' : ''}
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('supabase-cfg-form').onsubmit = async (e) => {
    e.preventDefault();
    const url = document.getElementById('cfg-url').value.trim();
    const key = document.getElementById('cfg-key').value.trim();
    if (!url || !key) {
      toast('Enter both Supabase URL and Publishable Key', 'error');
      return;
    }
    saveSupabaseConfig(url, key);
    toast('Saved! Connecting to Supabase...');
    await bootApp();
  };

  document.getElementById('disconnect-cloud-btn').onclick = async () => {
    clearSupabaseConfig();
    await store.signOut();
    toast('Switched to Local Demo Mode');
    await bootApp();
  };

  if (document.getElementById('signout-btn')) {
    document.getElementById('signout-btn').onclick = async () => {
      await store.signOut();
      await bootApp();
    };
  }

  document.getElementById('csv-import-file').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const rows = parseCsv(text);
    if (!rows.length) {
      toast('No valid rows found in CSV', 'error');
      return;
    }
    let imported = 0;
    for (const r of rows) {
      if (!r.name && !r.asset_name) continue;
      await store.saveAsset({
        asset_tag: r.asset_tag || r.tag || store.generateNextAssetTag(),
        name: r.name || r.asset_name,
        category: r.category || 'IT & Computers',
        location: r.location || 'Main Campus - Room 101',
        department: r.department || 'Instruction',
        brand: r.brand || '',
        model: r.model || '',
        serial_number: r.serial_number || r.serial || '',
        status: r.status || 'available',
        purchase_date: r.purchase_date || null,
        purchase_cost: Number(r.purchase_cost || r.cost || 0),
        salvage_value: Number(r.salvage_value || 0),
        useful_life_years: Number(r.useful_life_years || 5),
        depreciation_method: r.depreciation_method || 'straight_line',
        warranty_expiry: r.warranty_expiry || null,
        vendor: r.vendor || '',
        notes: r.notes || '',
      });
      imported++;
    }
    toast(`Imported ${imported} assets!`);
    renderCurrentView();
  };

  document.getElementById('backup-json-btn').onclick = () => {
    const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `boxwood-assets-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (document.getElementById('reset-demo-btn')) {
    document.getElementById('reset-demo-btn').onclick = () => {
      store.resetDemoData();
      toast('Demo data restored');
      renderCurrentView();
    };
  }
}

// ============================================================================
// MODALS (Asset Form, Asset Detail, Check-Out, Check-In, Maintenance, Users)
// ============================================================================
function openAssetFormModal(existing = null) {
  const isEdit = Boolean(existing);
  const a = existing || {
    asset_tag: store.generateNextAssetTag(),
    name: '',
    category: store.state.categories[0]?.name || 'IT & Computers',
    location: store.state.locations[0]?.name || 'Main Campus - Room 101',
    department: store.state.departments[0]?.name || 'Instruction',
    brand: '',
    model: '',
    serial_number: '',
    status: 'available',
    purchase_date: new Date().toISOString().slice(0, 10),
    purchase_cost: 0,
    salvage_value: 0,
    useful_life_years: 5,
    depreciation_method: 'straight_line',
    warranty_expiry: '',
    vendor: '',
    notes: '',
  };

  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">${isEdit ? 'Edit Asset — ' + esc(a.asset_tag) : 'Register New Asset'}</h3>
      <button class="btn btn-ghost btn-xs" id="modal-close-x">✕</button>
    </div>
    <form id="asset-form">
      <div class="modal-body">
        <div class="form-grid">
          <div class="form-group">
            <label>Asset Tag ID *</label>
            <input name="asset_tag" class="input mono" required value="${esc(a.asset_tag)}" />
          </div>
          <div class="form-group">
            <label>Asset Name *</label>
            <input name="name" class="input" required value="${esc(a.name)}" placeholder="e.g. Dell Chromebook 3110" />
          </div>
          <div class="form-group">
            <label>Category</label>
            <select name="category">
              ${store.state.categories.map((c) => `<option value="${esc(c.name)}" ${a.category === c.name ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Location / Room</label>
            <select name="location">
              ${store.state.locations.map((l) => `<option value="${esc(l.name)}" ${a.location === l.name ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Department</label>
            <select name="department">
              ${store.state.departments.map((d) => `<option value="${esc(d.name)}" ${a.department === d.name ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Status</label>
            <select name="status">
              ${Object.entries(STATUS_META).map(([k, v]) => `<option value="${k}" ${a.status === k ? 'selected' : ''}>${v.label}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Brand</label>
            <input name="brand" class="input" value="${esc(a.brand || '')}" />
          </div>
          <div class="form-group">
            <label>Model</label>
            <input name="model" class="input" value="${esc(a.model || '')}" />
          </div>
          <div class="form-group">
            <label>Serial Number</label>
            <input name="serial_number" class="input mono" value="${esc(a.serial_number || '')}" />
          </div>
          <div class="form-group">
            <label>Vendor / Supplier</label>
            <input name="vendor" class="input" value="${esc(a.vendor || '')}" />
          </div>
          <div class="form-group">
            <label>Purchase Date</label>
            <input name="purchase_date" type="date" class="input" value="${esc(a.purchase_date || '')}" />
          </div>
          <div class="form-group">
            <label>Purchase Cost ($)</label>
            <input name="purchase_cost" type="number" step="0.01" min="0" class="input" value="${esc(a.purchase_cost || 0)}" />
          </div>
          <div class="form-group">
            <label>Salvage Value ($)</label>
            <input name="salvage_value" type="number" step="0.01" min="0" class="input" value="${esc(a.salvage_value || 0)}" />
          </div>
          <div class="form-group">
            <label>Useful Life (Years)</label>
            <input name="useful_life_years" type="number" min="1" max="50" class="input" value="${esc(a.useful_life_years || 5)}" />
          </div>
          <div class="form-group">
            <label>Depreciation Method</label>
            <select name="depreciation_method">
              <option value="straight_line" ${a.depreciation_method === 'straight_line' ? 'selected' : ''}>Straight-Line</option>
              <option value="declining_balance" ${a.depreciation_method === 'declining_balance' ? 'selected' : ''}>Double-Declining Balance</option>
              <option value="none" ${a.depreciation_method === 'none' ? 'selected' : ''}>None</option>
            </select>
          </div>
          <div class="form-group">
            <label>Warranty Expiration</label>
            <input name="warranty_expiry" type="date" class="input" value="${esc(a.warranty_expiry || '')}" />
          </div>
          <div class="form-group full">
            <label>Notes</label>
            <textarea name="notes" rows="2" class="input">${esc(a.notes || '')}</textarea>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        ${isEdit ? '<button type="button" id="delete-asset-btn" class="btn btn-danger" style="margin-right:auto">Delete Asset</button>' : ''}
        <button type="button" id="modal-cancel-btn" class="btn btn-outline">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Register Asset'}</button>
      </div>
    </form>
  `, true);

  document.getElementById('modal-close-x').onclick = closeModal;
  document.getElementById('modal-cancel-btn').onclick = closeModal;
  if (isEdit) {
    document.getElementById('delete-asset-btn').onclick = async () => {
      if (!confirm(`Delete ${a.asset_tag} (${a.name})?`)) return;
      await store.deleteAsset(a.id);
      toast('Asset deleted');
      closeModal();
      renderCurrentView();
    };
  }

  document.getElementById('asset-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      asset_tag: fd.get('asset_tag').trim(),
      name: fd.get('name').trim(),
      category: fd.get('category'),
      location: fd.get('location'),
      department: fd.get('department'),
      status: fd.get('status'),
      brand: fd.get('brand').trim(),
      model: fd.get('model').trim(),
      serial_number: fd.get('serial_number').trim(),
      vendor: fd.get('vendor').trim(),
      purchase_date: fd.get('purchase_date') || null,
      purchase_cost: Number(fd.get('purchase_cost') || 0),
      salvage_value: Number(fd.get('salvage_value') || 0),
      useful_life_years: Number(fd.get('useful_life_years') || 5),
      depreciation_method: fd.get('depreciation_method'),
      warranty_expiry: fd.get('warranty_expiry') || null,
      notes: fd.get('notes').trim(),
    };
    try {
      await store.saveAsset(payload, isEdit ? a.id : null);
      toast(isEdit ? 'Asset updated' : 'Asset registered');
      closeModal();
      renderCurrentView();
    } catch (err) {
      toast(err.message, 'error');
    }
  };
}

function openAssetDetailModal(assetId) {
  const a = store.state.assets.find((x) => x.id === assetId);
  if (!a) return;
  const dep = calculateDepreciation(a);
  const war = getWarrantyStatus(a.warranty_expiry);
  const st = STATUS_META[a.status] || STATUS_META.available;
  const txs = store.state.asset_transactions.filter((t) => t.asset_id === a.id || t.asset_tag === a.asset_tag).slice(0, 8);

  openModal(`
    <div class="modal-header">
      <div>
        <span class="mono" style="font-weight:800;color:var(--brand-primary)">${esc(a.asset_tag)}</span>
        <h3 class="modal-title">${esc(a.name)}</h3>
      </div>
      <button class="btn btn-ghost btn-xs" id="modal-close-x">✕</button>
    </div>
    <div class="modal-body">
      <div class="grid-2" style="margin-bottom:16px">
        <div style="display:flex;flex-direction:column;gap:8px">
          <div><span class="badge badge-${st.tone}">${st.label}</span> <span class="badge badge-${war.tone}">${esc(war.label)}</span></div>
          <div><strong>Category:</strong> ${esc(a.category)}</div>
          <div><strong>Location:</strong> ${esc(a.location)}</div>
          <div><strong>Department:</strong> ${esc(a.department)}</div>
          <div><strong>Brand / Model:</strong> ${esc([a.brand, a.model].filter(Boolean).join(' ') || '—')}</div>
          <div><strong>Serial:</strong> <span class="mono">${esc(a.serial_number || '—')}</span></div>
          <div><strong>Assigned To:</strong> ${esc(a.assigned_to || 'Unassigned')}</div>
          <div><strong>Book Value:</strong> ${money(dep.currentValue)} <span style="color:var(--text-muted)">(Cost: ${money(dep.purchaseCost)})</span></div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;border:1px dashed var(--border-strong);border-radius:10px;padding:12px">
          ${renderQrSvg(a.asset_tag, 128)}
          <div style="margin-top:8px">${renderBarcodeSvg(a.asset_tag, 170, 36)}</div>
          <button class="btn btn-outline btn-xs" id="detail-print-label" style="margin-top:8px">🖨️ Print Label</button>
        </div>
      </div>

      ${dep.schedule.length ? `
        <h4 style="margin:0 0 8px;font-size:13px">Depreciation Schedule (${esc(a.depreciation_method.replace('_', ' '))})</h4>
        <div class="table-wrap" style="margin-bottom:16px">
          <table>
            <thead><tr><th>Year</th><th>Beginning Value</th><th>Depreciation</th><th>Ending Book Value</th></tr></thead>
            <tbody>
              ${dep.schedule.map((s) => `
                <tr><td>${s.year} (Yr ${s.yearIndex})</td><td>${money(s.beginningValue)}</td><td>${money(s.depreciation)}</td><td><strong>${money(s.endingValue)}</strong></td></tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}

      <h4 style="margin:0 0 8px;font-size:13px">History &amp; Custody Log</h4>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Action</th><th>Actor</th><th>Details</th></tr></thead>
          <tbody>
            ${txs.length ? txs.map((t) => `
              <tr><td><span class="badge badge-neutral">${esc(t.action)}</span></td><td>${esc(t.actor_name)}</td><td>${esc(t.notes || t.target_person || '')}</td></tr>
            `).join('') : '<tr><td colspan="3" style="color:var(--text-muted)">No history logged.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
    <div class="modal-footer">
      ${canOperate() ? '<button class="btn btn-outline" id="detail-ticket-btn">🛠️ Add Tech Ticket</button>' : ''}
      ${isAdmin() ? '<button class="btn btn-outline" id="detail-edit-btn">Edit Asset</button>' : ''}
      <button class="btn btn-primary" id="modal-done-btn">Close</button>
    </div>
  `, true);

  document.getElementById('modal-close-x').onclick = closeModal;
  document.getElementById('modal-done-btn').onclick = closeModal;
  document.getElementById('detail-print-label').onclick = () => printAssetLabels([a]);
  if (document.getElementById('detail-ticket-btn')) {
    document.getElementById('detail-ticket-btn').onclick = () => openMaintenanceModal(null, a.id);
  }
  if (document.getElementById('detail-edit-btn')) {
    document.getElementById('detail-edit-btn').onclick = () => openAssetFormModal(a);
  }
}

function openCheckoutModal(assetId) {
  const a = store.state.assets.find((x) => x.id === assetId);
  if (!a) return;
  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">Check Out — ${esc(a.asset_tag)}</h3>
      <button class="btn btn-ghost btn-xs" id="modal-close-x">✕</button>
    </div>
    <form id="checkout-form">
      <div class="modal-body" style="display:flex;flex-direction:column;gap:12px">
        <div><strong>${esc(a.name)}</strong> (${esc(a.location)})</div>
        <div class="form-group">
          <label>Assign To (Teacher, Staff, Student, or Room) *</label>
          <input name="assigned_to" class="input" required placeholder="e.g. Ms. Clara Jenkins / Room 104" />
        </div>
        <div class="form-group">
          <label>Expected Return Date (Optional)</label>
          <input name="due_date" type="date" class="input" />
        </div>
        <div class="form-group">
          <label>Checkout Notes</label>
          <textarea name="notes" rows="2" class="input" placeholder="Condition, accessories included..."></textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" id="modal-cancel-btn" class="btn btn-outline">Cancel</button>
        <button type="submit" class="btn btn-primary">Confirm Check-Out</button>
      </div>
    </form>
  `);
  document.getElementById('modal-close-x').onclick = closeModal;
  document.getElementById('modal-cancel-btn').onclick = closeModal;
  document.getElementById('checkout-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await store.checkOutAsset(assetId, {
      assigned_to: fd.get('assigned_to').trim(),
      due_date: fd.get('due_date') || null,
      notes: fd.get('notes').trim(),
    });
    toast(`Checked out ${a.asset_tag}`);
    closeModal();
    renderCurrentView();
  };
}

function openCheckinModal(assetId) {
  const a = store.state.assets.find((x) => x.id === assetId);
  if (!a) return;
  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">Check In — ${esc(a.asset_tag)}</h3>
      <button class="btn btn-ghost btn-xs" id="modal-close-x">✕</button>
    </div>
    <form id="checkin-form">
      <div class="modal-body" style="display:flex;flex-direction:column;gap:12px">
        <div>Returning <strong>${esc(a.name)}</strong> from <strong>${esc(a.assigned_to)}</strong></div>
        <div class="form-group">
          <label>Return Location</label>
          <select name="newLocation">
            ${store.state.locations.map((l) => `<option value="${esc(l.name)}" ${a.location === l.name ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Condition / Return Notes</label>
          <textarea name="conditionNotes" rows="2" class="input" placeholder="Returned in good condition..."></textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" id="modal-cancel-btn" class="btn btn-outline">Cancel</button>
        <button type="submit" class="btn btn-primary">Confirm Check-In</button>
      </div>
    </form>
  `);
  document.getElementById('modal-close-x').onclick = closeModal;
  document.getElementById('modal-cancel-btn').onclick = closeModal;
  document.getElementById('checkin-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await store.checkInAsset(assetId, {
      newLocation: fd.get('newLocation'),
      conditionNotes: fd.get('conditionNotes').trim(),
    });
    toast(`Checked in ${a.asset_tag}`);
    closeModal();
    renderCurrentView();
  };
}

function openMaintenanceModal(existing = null, defaultAssetId = null) {
  const isEdit = Boolean(existing);
  const m = existing || {
    asset_id: defaultAssetId || store.state.assets[0]?.id || '',
    title: '',
    maintenance_type: 'repair',
    priority: 'medium',
    status: 'in_progress',
    scheduled_date: new Date().toISOString().slice(0, 10),
    completed_date: '',
    cost: 0,
    vendor: '',
    performed_by: store.currentUser?.full_name || '',
    notes: '',
  };

  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">${isEdit ? 'Update Tech Ticket / Work Order' : 'New Tech Ticket (Sets Asset to Maintenance)'}</h3>
      <button class="btn btn-ghost btn-xs" id="modal-close-x">✕</button>
    </div>
    <form id="maint-form">
      <div class="modal-body">
        <div class="form-grid">
          <div class="form-group full">
            <label>Asset *</label>
            <select name="asset_id" required>
              ${store.state.assets.map((a) => `<option value="${a.id}" ${m.asset_id === a.id ? 'selected' : ''}>${esc(a.asset_tag)} — ${esc(a.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group full">
            <label>Work Order Title *</label>
            <input name="title" class="input" required value="${esc(m.title)}" placeholder="e.g. Replace projector bulb" />
          </div>
          <div class="form-group">
            <label>Type</label>
            <select name="maintenance_type">
              ${['preventive', 'repair', 'inspection', 'calibration', 'upgrade'].map((t) => `<option value="${t}" ${m.maintenance_type === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Priority</label>
            <select name="priority">
              ${['low', 'medium', 'high', 'critical'].map((p) => `<option value="${p}" ${m.priority === p ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Status</label>
            <select name="status">
              ${['scheduled', 'in_progress', 'completed', 'cancelled'].map((s) => `<option value="${s}" ${m.status === s ? 'selected' : ''}>${s.replace('_', ' ')}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Cost ($)</label>
            <input name="cost" type="number" step="0.01" min="0" class="input" value="${esc(m.cost || 0)}" />
          </div>
          <div class="form-group">
            <label>Scheduled Date</label>
            <input name="scheduled_date" type="date" class="input" value="${esc(m.scheduled_date || '')}" />
          </div>
          <div class="form-group">
            <label>Completed Date</label>
            <input name="completed_date" type="date" class="input" value="${esc(m.completed_date || '')}" />
          </div>
          <div class="form-group">
            <label>Vendor</label>
            <input name="vendor" class="input" value="${esc(m.vendor || '')}" />
          </div>
          <div class="form-group">
            <label>Performed By</label>
            <input name="performed_by" class="input" value="${esc(m.performed_by || '')}" />
          </div>
          <div class="form-group full">
            <label>Notes</label>
            <textarea name="notes" rows="2" class="input">${esc(m.notes || '')}</textarea>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" id="modal-cancel-btn" class="btn btn-outline">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Work Order</button>
      </div>
    </form>
  `);

  document.getElementById('modal-close-x').onclick = closeModal;
  document.getElementById('modal-cancel-btn').onclick = closeModal;
  document.getElementById('maint-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await store.saveMaintenance({
      asset_id: fd.get('asset_id'),
      title: fd.get('title').trim(),
      maintenance_type: fd.get('maintenance_type'),
      priority: fd.get('priority'),
      status: fd.get('status'),
      cost: Number(fd.get('cost') || 0),
      scheduled_date: fd.get('scheduled_date') || null,
      completed_date: fd.get('completed_date') || null,
      vendor: fd.get('vendor').trim(),
      performed_by: fd.get('performed_by').trim(),
      notes: fd.get('notes').trim(),
    }, isEdit ? m.id : null);
    toast('Work order saved');
    closeModal();
    renderCurrentView();
  };
}

function openAddLocalUserModal() {
  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">Add Team Member</h3>
      <button class="btn btn-ghost btn-xs" id="modal-close-x">✕</button>
    </div>
    <form id="local-user-form">
      <div class="modal-body" style="display:flex;flex-direction:column;gap:12px">
        <div class="form-group"><label>Full Name *</label><input name="full_name" class="input" required /></div>
        <div class="form-group"><label>Email *</label><input name="email" type="email" class="input" required /></div>
        <div class="form-group"><label>Department</label><input name="department" class="input" value="Instruction" /></div>
        <div class="form-group">
          <label>Role</label>
          <select name="role">
            <option value="staff">Staff</option>
            <option value="admin">Admin</option>
          </select>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" id="modal-cancel-btn" class="btn btn-outline">Cancel</button>
        <button type="submit" class="btn btn-primary">Add User</button>
      </div>
    </form>
  `);
  document.getElementById('modal-close-x').onclick = closeModal;
  document.getElementById('modal-cancel-btn').onclick = closeModal;
  document.getElementById('local-user-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await store.addLocalUser({
      full_name: fd.get('full_name').trim(),
      email: fd.get('email').trim(),
      department: fd.get('department').trim(),
      role: fd.get('role'),
    });
    toast('User added');
    closeModal();
    renderCurrentView();
  };
}

function openLookupModal(table, title) {
  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">${esc(title)}</h3>
      <button class="btn btn-ghost btn-xs" id="modal-close-x">✕</button>
    </div>
    <form id="lookup-form">
      <div class="modal-body" style="display:flex;flex-direction:column;gap:12px">
        <div class="form-group"><label>Name *</label><input name="name" class="input" required /></div>
        ${table === 'categories' ? '<div class="form-group"><label>Code</label><input name="code" class="input" value="GEN" /></div>' : ''}
        ${table === 'locations' ? '<div class="form-group"><label>Building</label><input name="building" class="input" /></div><div class="form-group"><label>Room</label><input name="room" class="input" /></div>' : ''}
        ${table === 'departments' ? '<div class="form-group"><label>Department Head</label><input name="head_name" class="input" /></div>' : ''}
      </div>
      <div class="modal-footer">
        <button type="button" id="modal-cancel-btn" class="btn btn-outline">Cancel</button>
        <button type="submit" class="btn btn-primary">Save</button>
      </div>
    </form>
  `);
  document.getElementById('modal-close-x').onclick = closeModal;
  document.getElementById('modal-cancel-btn').onclick = closeModal;
  document.getElementById('lookup-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const obj = Object.fromEntries(fd.entries());
    await store.saveLookup(table, obj);
    toast('Saved');
    closeModal();
    renderCurrentView();
  };
}

function exportAssetsCsv(list = store.state.assets) {
  exportToCsv(`boxwood-assets-${new Date().toISOString().slice(0, 10)}.csv`, list, [
    { label: 'Asset Tag', key: 'asset_tag' },
    { label: 'Name', key: 'name' },
    { label: 'Category', key: 'category' },
    { label: 'Location', key: 'location' },
    { label: 'Department', key: 'department' },
    { label: 'Brand', key: 'brand' },
    { label: 'Model', key: 'model' },
    { label: 'Serial Number', key: 'serial_number' },
    { label: 'Status', key: 'status' },
    { label: 'Assigned To', key: 'assigned_to' },
    { label: 'Purchase Date', key: 'purchase_date' },
    { label: 'Purchase Cost', key: 'purchase_cost' },
    { label: 'Current Book Value', value: (a) => calculateDepreciation(a).currentValue },
    { label: 'Warranty Expiry', key: 'warranty_expiry' },
    { label: 'Vendor', key: 'vendor' },
  ]);
}

// ============================================================================
// AUTH & BOOTSTRAP
// ============================================================================
async function bootApp() {
  const status = await store.init();
  const authScreen = document.getElementById('auth-screen');
  const pendingScreen = document.getElementById('pending-approval-screen');

  if (status.mode === 'supabase' && !status.authenticated) {
    pendingScreen.classList.add('hidden');
    authScreen.classList.remove('hidden');
  } else if (status.mode === 'supabase' && status.pendingApproval) {
    authScreen.classList.add('hidden');
    document.getElementById('pending-user-email').textContent = store.currentUser?.email || '';
    pendingScreen.classList.remove('hidden');
  } else {
    authScreen.classList.add('hidden');
    pendingScreen.classList.add('hidden');
    renderCurrentView();
  }
}

async function handleSignOut() {
  stopCameraScanner();
  if (store.mode === 'supabase') {
    await store.signOut();
    toast('Signed out');
    await bootApp();
  } else {
    // In local demo mode, show the auth screen so the user can sign in to Supabase Cloud or resume Demo Mode
    document.getElementById('auth-screen').classList.remove('hidden');
    toast('Signed out of Local Demo Mode', 'info');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  // Navigation
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.onclick = () => switchView(btn.dataset.view);
  });

  document.getElementById('mobile-menu-btn').onclick = () => {
    document.getElementById('sidebar').classList.toggle('open');
  };

  document.getElementById('quick-add-asset-btn').onclick = () => openAssetFormModal();
  document.getElementById('quick-scan-btn').onclick = () => switchView('labels');
  document.getElementById('sidebar-signout-btn').onclick = handleSignOut;
  document.getElementById('topbar-signout-btn').onclick = handleSignOut;

  // Global Search
  const searchInput = document.getElementById('global-search-input');
  searchInput.addEventListener('input', (e) => {
    appState.search = e.target.value;
    if (appState.view !== 'assets') {
      switchView('assets');
    } else {
      renderAssets(document.getElementById('main-content'));
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
      e.preventDefault();
      searchInput.focus();
    }
    if (e.key === 'Escape') closeModal();
  });

  document.getElementById('modal-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') closeModal();
  });

  // Auth tabs & form
  document.querySelectorAll('[data-auth-tab]').forEach((tab) => {
    tab.onclick = () => {
      appState.authMode = tab.dataset.authTab;
      document.querySelectorAll('[data-auth-tab]').forEach((t) => t.classList.toggle('active', t === tab));
      document.getElementById('auth-fullname-group').classList.toggle('hidden', appState.authMode === 'signin');
      document.getElementById('auth-submit-btn').textContent =
        appState.authMode === 'signin' ? 'Sign In to Boxwood' : 'Create Boxwood Account';
    };
  });

  document.getElementById('auth-form').onsubmit = async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('auth-error');
    errEl.classList.add('hidden');
    const email = document.getElementById('auth-email').value.trim();
    const password = document.getElementById('auth-password').value;
    const fullName = document.getElementById('auth-fullname').value.trim();

    try {
      if (appState.authMode === 'signin') {
        await store.signIn(email, password);
      } else {
        const res = await store.signUp(email, password, fullName);
        if (!res.session) {
          toast('Account created! Check your email to confirm, then sign in.', 'info');
          return;
        }
      }
      await bootApp();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  };

  document.getElementById('google-signin-btn').onclick = async () => {
    const errEl = document.getElementById('auth-error');
    errEl.classList.add('hidden');
    try {
      await store.signInWithGoogle();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  };

  document.getElementById('use-local-demo-btn').onclick = async () => {
    clearSupabaseConfig();
    await bootApp();
  };

  document.getElementById('pending-refresh-btn').onclick = async () => {
    await bootApp();
    if (store.currentUser && !store.currentUser.is_active) {
      toast('Still pending admin approval.', 'info');
    }
  };
  document.getElementById('pending-signout-btn').onclick = handleSignOut;

  bootApp();
});
