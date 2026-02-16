const API = {
  token: localStorage.getItem('asp_token'),
  user: JSON.parse(localStorage.getItem('asp_user') || 'null'),

  setAuth(token, user) {
    this.token = token;
    this.user = user;
    localStorage.setItem('asp_token', token);
    localStorage.setItem('asp_user', JSON.stringify(user));
  },

  clearAuth() {
    this.token = null;
    this.user = null;
    localStorage.removeItem('asp_token');
    localStorage.removeItem('asp_user');
  },

  async request(method, path, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    const opts = { method, headers };
    if (body) opts.body = JSON.stringify(body);

    const res = await fetch(path, opts);
    if (res.status === 401) {
      this.clearAuth();
      location.reload();
      throw new Error('Session expired');
    }

    // Handle CSV downloads
    if (res.headers.get('content-type')?.includes('text/csv')) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const disposition = res.headers.get('content-disposition') || '';
      const match = disposition.match(/filename=(.+)/);
      a.href = url;
      a.download = match ? match[1] : 'export.csv';
      a.click();
      URL.revokeObjectURL(url);
      return { downloaded: true };
    }

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  },

  login: (email, password) => API.request('POST', '/api/auth/login', { email, password }),
  register: (data) => API.request('POST', '/api/auth/register', data),
  getCampaigns: () => API.request('GET', '/api/campaigns'),
  getCampaign: (id) => API.request('GET', `/api/campaigns/${id}`),
  createCampaign: (data) => API.request('POST', '/api/campaigns', data),
  updateCampaign: (id, data) => API.request('PUT', `/api/campaigns/${id}`, data),
  deleteCampaign: (id) => API.request('DELETE', `/api/campaigns/${id}`),
  getLinks: () => API.request('GET', '/api/links'),
  createLink: (campaign_id) => API.request('POST', '/api/links', { campaign_id }),
  getLinkStats: (id) => API.request('GET', `/api/links/${id}/stats`),
  getSummary: (start, end) => {
    let q = '/api/reports/summary';
    const params = [];
    if (start) params.push(`start_date=${start}`);
    if (end) params.push(`end_date=${end}`);
    if (params.length) q += '?' + params.join('&');
    return API.request('GET', q);
  },
  getDaily: (days) => API.request('GET', `/api/reports/daily?days=${days || 30}`),
  getCampaignReports: () => API.request('GET', '/api/reports/campaigns'),
  exportCSV: (type) => API.request('GET', `/api/reports/export?type=${type}`),
  updateConversionStatus: (id, status) => API.request('PUT', `/api/reports/conversions/${id}/status`, { status }),
};
