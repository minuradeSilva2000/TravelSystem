import axios from 'axios';

const ADMIN_TOKEN_KEY = 'adminToken';
const ADMIN_USER_KEY = 'adminUser';

const dataFixClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

dataFixClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(ADMIN_TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function getAdminToken() {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function getStoredAdmin() {
  try {
    const raw = localStorage.getItem(ADMIN_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveAdminSession(token, admin) {
  localStorage.setItem('auth', 'true');
  localStorage.setItem(ADMIN_TOKEN_KEY, token);
  localStorage.setItem(ADMIN_USER_KEY, JSON.stringify(admin));
}

export function clearAdminSession() {
  localStorage.removeItem('auth');
  localStorage.removeItem(ADMIN_TOKEN_KEY);
  localStorage.removeItem(ADMIN_USER_KEY);
}

export function extractApiError(error) {
  const resData = error?.response?.data;
  if (resData) {
    return {
      status: error.response.status,
      message: resData.message || 'Operation failed',
      errors: Array.isArray(resData.errors) ? resData.errors : [],
      data: resData.data || null,
    };
  }
  return {
    status: 0,
    message: error?.message || 'Unable to connect to the backend server.',
    errors: [],
    data: null,
  };
}

export const dataFixAPI = {
  async adminLogin(email, password) {
    const res = await dataFixClient.post('/auth/admin-login', { email, password });
    return res.data;
  },

  async verifyAdminSession() {
    const res = await dataFixClient.get('/auth/me');
    return res.data;
  },

  async scanDatabase() {
    const res = await dataFixClient.get('/data-fix/scan');
    return res.data;
  },

  async validateRecord(recordId, payload) {
    const res = await dataFixClient.post('/data-fix/validate', { recordId, payload });
    return res.data;
  },

  async getRecordReferences(recordId) {
    const res = await dataFixClient.get(`/data-fix/records/${recordId}/references`);
    return res.data;
  },

  async addMissingRecord(payload) {
    const res = await dataFixClient.post('/data-fix/records', payload);
    return res.data;
  },

  async fixRecord(recordId, payload) {
    const res = await dataFixClient.put(`/data-fix/records/${recordId}`, payload);
    return res.data;
  },

  async deleteInvalidRecord(recordId, { confirmed = true, reason = '', issueCategory = 'duplicate' }) {
    const res = await dataFixClient.delete(`/data-fix/records/${recordId}`, {
      data: { confirmed, reason, issueCategory },
    });
    return res.data;
  },

  async applyBulkFix({ confirmed = true, fixes = [], reason = '' }) {
    const res = await dataFixClient.post('/data-fix/bulk-fix', { confirmed, fixes, reason });
    return res.data;
  },

  async getAuditLogs(params = {}) {
    const res = await dataFixClient.get('/data-fix/audit-logs', { params });
    return res.data;
  },
};

export default dataFixAPI;
