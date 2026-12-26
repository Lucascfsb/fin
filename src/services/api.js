const API_BASE =
  (typeof window !== 'undefined' && window.financasApp?.apiBaseUrl) ||
  (import.meta.env.DEV ? '/api' : 'http://127.0.0.1:3001/api');

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    let message = `Erro HTTP ${response.status}`;
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }

  return response.json();
}

export const api = {
  health: () => request('/health'),
  getDashboard: (month) => {
    const query = month ? `?month=${encodeURIComponent(month)}` : '';
    return request(`/dashboard${query}`);
  },
  // Accounts & Credit Cards
  getAccounts: (month) => {
    const query = month ? `?month=${encodeURIComponent(month)}` : '';
    return request(`/accounts${query}`);
  },
  createAccount: (payload) =>
    request('/accounts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAccount: (id, payload) =>
    request(`/accounts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteAccount: (id) =>
    request(`/accounts/${id}`, {
      method: 'DELETE',
    }),
  getCardInvoices: (id, month) => {
    const query = month ? `?month=${encodeURIComponent(month)}` : '';
    return request(`/accounts/${id}/invoices${query}`);
  },
  payCardInvoice: (id, payload) =>
    request(`/accounts/${id}/pay-invoice`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  // Categories
  getCategories: (month) => {
    const query = month ? `?month=${encodeURIComponent(month)}` : '';
    return request(`/categories${query}`);
  },
  createCategory: (payload) =>
    request('/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCategory: (id, payload) =>
    request(`/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteCategory: (id) =>
    request(`/categories/${id}`, {
      method: 'DELETE',
    }),
  // Transactions
  getTransactions: (filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.set(key, String(value));
      }
    });
    const qs = params.toString();
    return request(`/transactions${qs ? `?${qs}` : ''}`);
  },
  createTransaction: (payload) =>
    request('/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTransaction: (id, payload) =>
    request(`/transactions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  toggleTransactionStatus: (id, status) =>
    request(`/transactions/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(status ? { status } : {}),
    }),
  deleteTransaction: (id, scope = 'single') =>
    request(`/transactions/${id}?scope=${encodeURIComponent(scope)}`, {
      method: 'DELETE',
    }),
  // Import rules & OFX/CSV
  getImportRules: () => request('/backup/rules'),
  createImportRule: (payload) =>
    request('/backup/rules', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateImportRule: (id, payload) =>
    request(`/backup/rules/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteImportRule: (id) =>
    request(`/backup/rules/${id}`, {
      method: 'DELETE',
    }),
  previewImport: (payload) =>
    request('/backup/import/preview', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  commitImport: (payload) =>
    request('/backup/import/commit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  // Backup & Info
  getBackupInfo: () => request('/backup/info'),
  getDownloadDbUrl: () => `${API_BASE}/backup/download-db`,
  getExportCsvUrl: () => `${API_BASE}/backup/export-csv`,
};
