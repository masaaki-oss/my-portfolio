// ==================== App State ====================
let currentPage = 'dashboard';

// ==================== Init ====================
document.addEventListener('DOMContentLoaded', () => {
  if (API.token && API.user) {
    showApp();
  } else {
    showAuth();
  }
  setupAuthForms();
});

// ==================== Auth ====================
function showAuth() {
  document.getElementById('auth-view').classList.remove('hidden');
  document.getElementById('app-view').classList.add('hidden');
}

function showApp() {
  document.getElementById('auth-view').classList.add('hidden');
  document.getElementById('app-view').classList.remove('hidden');
  document.getElementById('user-name').textContent = API.user.name;
  document.getElementById('user-role').textContent = API.user.role;
  buildSidebar();
  navigateTo('dashboard');
}

function setupAuthForms() {
  let isLogin = true;
  const toggle = document.getElementById('auth-toggle');

  toggle.addEventListener('click', () => {
    isLogin = !isLogin;
    document.getElementById('login-form').classList.toggle('hidden', !isLogin);
    document.getElementById('register-form').classList.toggle('hidden', isLogin);
    toggle.textContent = isLogin ? 'Create an account' : 'Back to login';
  });

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await API.login(
        document.getElementById('login-email').value,
        document.getElementById('login-password').value
      );
      API.setAuth(res.token, res.user);
      showApp();
    } catch (err) {
      showAuthAlert(err.message, 'error');
    }
  });

  document.getElementById('register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await API.register({
        name: document.getElementById('reg-name').value,
        email: document.getElementById('reg-email').value,
        password: document.getElementById('reg-password').value,
        role: document.getElementById('reg-role').value,
      });
      API.setAuth(res.token, res.user);
      showApp();
    } catch (err) {
      showAuthAlert(err.message, 'error');
    }
  });

  document.getElementById('logout-btn').addEventListener('click', () => {
    API.clearAuth();
    showAuth();
  });
}

function showAuthAlert(msg, type) {
  const el = document.getElementById('auth-alert');
  el.innerHTML = `<div class="alert alert-${type}">${escapeHtml(msg)}</div>`;
  setTimeout(() => { el.innerHTML = ''; }, 5000);
}

// ==================== Sidebar ====================
function buildSidebar() {
  const nav = document.getElementById('sidebar-nav');
  const role = API.user.role;
  const items = [
    { id: 'dashboard', label: 'Dashboard', roles: ['admin', 'advertiser', 'affiliate'] },
    { id: 'campaigns', label: 'Campaigns', roles: ['admin', 'advertiser', 'affiliate'] },
    { id: 'links', label: 'Affiliate Links', roles: ['admin', 'affiliate', 'advertiser'] },
    { id: 'reports', label: 'Reports', roles: ['admin', 'advertiser', 'affiliate'] },
  ];

  nav.innerHTML = items
    .filter(i => i.roles.includes(role))
    .map(i => `<a href="#" data-page="${i.id}">${i.label}</a>`)
    .join('');

  nav.addEventListener('click', (e) => {
    e.preventDefault();
    const page = e.target.dataset.page;
    if (page) navigateTo(page);
  });
}

function navigateTo(page) {
  currentPage = page;
  document.querySelectorAll('#sidebar-nav a').forEach(a => {
    a.classList.toggle('active', a.dataset.page === page);
  });
  renderPage(page);
}

// ==================== Page Router ====================
async function renderPage(page) {
  const main = document.getElementById('main-content');
  main.innerHTML = '<p class="text-muted">Loading...</p>';

  try {
    switch (page) {
      case 'dashboard': await renderDashboard(main); break;
      case 'campaigns': await renderCampaigns(main); break;
      case 'links': await renderLinks(main); break;
      case 'reports': await renderReports(main); break;
    }
  } catch (err) {
    main.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
  }
}

// ==================== Dashboard ====================
async function renderDashboard(main) {
  const [summary, daily] = await Promise.all([
    API.getSummary(),
    API.getDaily(7)
  ]);

  main.innerHTML = `
    <div class="page-header"><h2>Dashboard</h2></div>
    <div class="stats-grid">
      <div class="stat-card">
        <div class="label">Total Clicks</div>
        <div class="value">${summary.total_clicks.toLocaleString()}</div>
      </div>
      <div class="stat-card">
        <div class="label">Conversions</div>
        <div class="value">${summary.total_conversions.toLocaleString()}</div>
      </div>
      <div class="stat-card">
        <div class="label">CVR</div>
        <div class="value">${summary.cvr}%</div>
      </div>
      <div class="stat-card">
        <div class="label">${API.user.role === 'affiliate' ? 'Total Commission' : 'Total Revenue'}</div>
        <div class="value">&yen;${(API.user.role === 'affiliate' ? summary.total_commission : summary.total_revenue).toLocaleString()}</div>
      </div>
    </div>
    <div class="card">
      <div class="card-header">Last 7 Days</div>
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th class="text-right">Clicks</th>
            <th class="text-right">CVs</th>
            <th class="text-right">Commission</th>
          </tr>
        </thead>
        <tbody>
          ${daily.length === 0 ? '<tr><td colspan="4" class="text-center text-muted">No data</td></tr>' : ''}
          ${daily.map(d => `
            <tr>
              <td>${d.date}</td>
              <td class="text-right">${d.clicks}</td>
              <td class="text-right">${d.conversions}</td>
              <td class="text-right">&yen;${(d.commission || 0).toLocaleString()}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// ==================== Campaigns ====================
async function renderCampaigns(main) {
  const campaigns = await API.getCampaigns();
  const canCreate = ['advertiser', 'admin'].includes(API.user.role);

  main.innerHTML = `
    <div class="page-header">
      <h2>Campaigns</h2>
      ${canCreate ? '<button class="btn btn-primary" id="create-campaign-btn">+ New Campaign</button>' : ''}
    </div>
    <div class="card">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Type</th>
            <th>Commission</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${campaigns.length === 0 ? '<tr><td colspan="5" class="text-center text-muted">No campaigns</td></tr>' : ''}
          ${campaigns.map(c => `
            <tr>
              <td>
                <strong>${escapeHtml(c.name)}</strong>
                <div class="text-muted">${escapeHtml(c.description || '')}</div>
              </td>
              <td><span class="badge badge-${c.commission_type}">${c.commission_type}</span></td>
              <td>${c.commission_type === 'percentage' ? c.commission_value + '%' : '&yen;' + c.commission_value.toLocaleString()}</td>
              <td><span class="badge badge-${c.status}">${c.status}</span></td>
              <td>
                ${API.user.role === 'affiliate'
                  ? `<button class="btn btn-sm btn-primary" onclick="generateLink(${c.id})">Get Link</button>`
                  : `<button class="btn btn-sm" onclick="editCampaign(${c.id})">Edit</button>
                     <button class="btn btn-sm btn-danger" onclick="deleteCampaign(${c.id})">Delete</button>`
                }
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  if (canCreate) {
    document.getElementById('create-campaign-btn')?.addEventListener('click', () => showCampaignModal());
  }
}

function showCampaignModal(campaign = null) {
  const isEdit = !!campaign;
  const container = document.getElementById('modal-container');

  container.innerHTML = `
    <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
      <div class="modal">
        <h3>${isEdit ? 'Edit Campaign' : 'New Campaign'}</h3>
        <div id="campaign-modal-alert"></div>
        <form id="campaign-form">
          <div class="form-group">
            <label>Campaign Name</label>
            <input type="text" id="cm-name" required value="${escapeHtml(campaign?.name || '')}">
          </div>
          <div class="form-group">
            <label>Description</label>
            <textarea id="cm-desc" rows="2">${escapeHtml(campaign?.description || '')}</textarea>
          </div>
          <div class="form-group">
            <label>Destination URL</label>
            <input type="url" id="cm-url" required value="${escapeHtml(campaign?.url || '')}" placeholder="https://example.com/landing">
          </div>
          <div class="form-group">
            <label>Commission Type</label>
            <select id="cm-type">
              <option value="percentage" ${campaign?.commission_type === 'percentage' ? 'selected' : ''}>Percentage (%)</option>
              <option value="fixed" ${campaign?.commission_type === 'fixed' ? 'selected' : ''}>Fixed Amount</option>
            </select>
          </div>
          <div class="form-group">
            <label>Commission Value</label>
            <input type="number" id="cm-value" required step="0.01" min="0" value="${campaign?.commission_value || ''}">
          </div>
          ${isEdit ? `
          <div class="form-group">
            <label>Status</label>
            <select id="cm-status">
              <option value="active" ${campaign?.status === 'active' ? 'selected' : ''}>Active</option>
              <option value="paused" ${campaign?.status === 'paused' ? 'selected' : ''}>Paused</option>
              <option value="closed" ${campaign?.status === 'closed' ? 'selected' : ''}>Closed</option>
            </select>
          </div>` : ''}
          <div class="modal-actions">
            <button type="button" class="btn" onclick="closeModal()">Cancel</button>
            <button type="submit" class="btn btn-primary">${isEdit ? 'Update' : 'Create'}</button>
          </div>
        </form>
      </div>
    </div>
  `;

  document.getElementById('campaign-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
      name: document.getElementById('cm-name').value,
      description: document.getElementById('cm-desc').value,
      url: document.getElementById('cm-url').value,
      commission_type: document.getElementById('cm-type').value,
      commission_value: parseFloat(document.getElementById('cm-value').value),
    };
    if (isEdit) {
      data.status = document.getElementById('cm-status').value;
    }

    try {
      if (isEdit) {
        await API.updateCampaign(campaign.id, data);
      } else {
        await API.createCampaign(data);
      }
      closeModal();
      renderPage('campaigns');
    } catch (err) {
      document.getElementById('campaign-modal-alert').innerHTML =
        `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
    }
  });
}

async function editCampaign(id) {
  const campaign = await API.getCampaign(id);
  showCampaignModal(campaign);
}

async function deleteCampaign(id) {
  if (!confirm('Are you sure you want to delete this campaign?')) return;
  await API.deleteCampaign(id);
  renderPage('campaigns');
}

async function generateLink(campaignId) {
  try {
    const link = await API.createLink(campaignId);
    const container = document.getElementById('modal-container');
    container.innerHTML = `
      <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
        <div class="modal">
          <h3>Tracking URL</h3>
          <p class="text-muted mb-1">Use this URL for affiliate tracking:</p>
          <div class="tracking-url">
            <span id="tracking-url-text">${escapeHtml(link.tracking_url)}</span>
            <button class="btn btn-sm" onclick="copyUrl()">Copy</button>
          </div>
          <p class="text-muted mt-1">Sub ID: <code>${escapeHtml(link.tracking_url)}?sub_id=YOUR_SUB_ID</code></p>
          <div class="modal-actions">
            <button class="btn" onclick="closeModal()">Close</button>
          </div>
        </div>
      </div>
    `;
  } catch (err) {
    alert(err.message);
  }
}

function copyUrl() {
  const text = document.getElementById('tracking-url-text').textContent;
  navigator.clipboard.writeText(text);
}

// ==================== Links ====================
async function renderLinks(main) {
  const links = await API.getLinks();

  main.innerHTML = `
    <div class="page-header"><h2>Affiliate Links</h2></div>
    <div class="card">
      <table>
        <thead>
          <tr>
            <th>Campaign</th>
            ${API.user.role !== 'affiliate' ? '<th>Affiliate</th>' : ''}
            <th>Tracking URL</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${links.length === 0 ? `<tr><td colspan="${API.user.role !== 'affiliate' ? 4 : 3}" class="text-center text-muted">No links</td></tr>` : ''}
          ${links.map(l => `
            <tr>
              <td>
                <strong>${escapeHtml(l.campaign_name)}</strong>
                <div class="text-muted">${l.commission_type === 'percentage' ? l.commission_value + '%' : '&yen;' + (l.commission_value || 0).toLocaleString()}</div>
              </td>
              ${API.user.role !== 'affiliate' ? `<td>${escapeHtml(l.affiliate_name || '')}</td>` : ''}
              <td>
                <div class="tracking-url">
                  <span>${escapeHtml(l.tracking_url)}</span>
                </div>
              </td>
              <td>
                <button class="btn btn-sm" onclick="viewLinkStats(${l.id})">Stats</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function viewLinkStats(linkId) {
  try {
    const data = await API.getLinkStats(linkId);
    const container = document.getElementById('modal-container');
    container.innerHTML = `
      <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
        <div class="modal">
          <h3>Link Statistics</h3>
          <div class="stats-grid" style="margin-top:1rem">
            <div class="stat-card">
              <div class="label">Clicks</div>
              <div class="value">${data.summary.total_clicks}</div>
            </div>
            <div class="stat-card">
              <div class="label">CVs</div>
              <div class="value">${data.summary.total_conversions}</div>
            </div>
            <div class="stat-card">
              <div class="label">CVR</div>
              <div class="value">${data.summary.cvr}%</div>
            </div>
            <div class="stat-card">
              <div class="label">Commission</div>
              <div class="value">&yen;${data.summary.total_commission.toLocaleString()}</div>
            </div>
          </div>
          ${data.daily_clicks.length > 0 ? `
          <div class="card" style="margin-top:1rem">
            <div class="card-header">Daily Clicks</div>
            <table>
              <thead><tr><th>Date</th><th class="text-right">Clicks</th></tr></thead>
              <tbody>
                ${data.daily_clicks.map(d => `<tr><td>${d.date}</td><td class="text-right">${d.clicks}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>` : ''}
          <div class="modal-actions">
            <button class="btn" onclick="closeModal()">Close</button>
          </div>
        </div>
      </div>
    `;
  } catch (err) {
    alert(err.message);
  }
}

// ==================== Reports ====================
async function renderReports(main) {
  const summary = await API.getSummary();
  const canViewCampaignReport = ['advertiser', 'admin'].includes(API.user.role);

  main.innerHTML = `
    <div class="page-header">
      <h2>Reports</h2>
      <div>
        <button class="btn btn-sm" onclick="API.exportCSV('clicks')">Export Clicks CSV</button>
        <button class="btn btn-sm" onclick="API.exportCSV('conversions')">Export CVs CSV</button>
      </div>
    </div>
    <div class="stats-grid">
      <div class="stat-card">
        <div class="label">Total Clicks</div>
        <div class="value">${summary.total_clicks.toLocaleString()}</div>
      </div>
      <div class="stat-card">
        <div class="label">Conversions</div>
        <div class="value">${summary.total_conversions.toLocaleString()}</div>
      </div>
      <div class="stat-card">
        <div class="label">CVR</div>
        <div class="value">${summary.cvr}%</div>
      </div>
      <div class="stat-card">
        <div class="label">Revenue</div>
        <div class="value">&yen;${summary.total_revenue.toLocaleString()}</div>
      </div>
      <div class="stat-card">
        <div class="label">Commission</div>
        <div class="value">&yen;${summary.total_commission.toLocaleString()}</div>
      </div>
    </div>
    <div id="report-details"></div>
  `;

  if (canViewCampaignReport) {
    try {
      const campaigns = await API.getCampaignReports();
      document.getElementById('report-details').innerHTML = `
        <div class="card">
          <div class="card-header">Campaign Performance</div>
          <table>
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Type</th>
                <th>Rate</th>
                <th class="text-right">Clicks</th>
                <th class="text-right">CVs</th>
                <th class="text-right">Revenue</th>
                <th class="text-right">Commission</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${campaigns.map(c => `
                <tr>
                  <td>${escapeHtml(c.name)}</td>
                  <td><span class="badge badge-${c.commission_type}">${c.commission_type}</span></td>
                  <td>${c.commission_type === 'percentage' ? c.commission_value + '%' : '&yen;' + c.commission_value.toLocaleString()}</td>
                  <td class="text-right">${c.clicks}</td>
                  <td class="text-right">${c.conversions}</td>
                  <td class="text-right">&yen;${c.revenue.toLocaleString()}</td>
                  <td class="text-right">&yen;${c.commission.toLocaleString()}</td>
                  <td><span class="badge badge-${c.status}">${c.status}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } catch (err) {
      // Campaign report not available for this role
    }
  }
}

// ==================== Utilities ====================
function closeModal() {
  document.getElementById('modal-container').innerHTML = '';
}

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
