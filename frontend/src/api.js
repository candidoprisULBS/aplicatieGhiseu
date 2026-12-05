const API_BASE = 'http://localhost:3000/api';

export async function request(path, options = {}) {
  const { headers = {}, ...rest } = options;
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      credentials: 'include',
      ...rest,
      headers: {
        ...(rest.body ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
    });
  } catch {
    throw new Error('Nu ne-am putut conecta la server. Verificați conexiunea și încercați din nou.');
  }

  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { mesaj: text };
    }
  }
  if (!response.ok) {
    const message = payload?.mesaj || payload?.message || payload?.error;
    throw new Error(message || `Cererea a eșuat (${response.status}). Încercați din nou.`);
  }
  return payload;
}

export const api = {
  login: (username, password) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  me: () => request('/auth/me'),
  servicii: () => request('/servicii'),
  createServiciu: (data) => request('/servicii', { method: 'POST', body: JSON.stringify(data) }),
  updateServiciu: (id, data) =>
    request(`/servicii/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteServiciu: (id) => request(`/servicii/${id}`, { method: 'DELETE' }),
  ghisee: () => request('/ghisee'),
  createGhiseu: (data) => request('/ghisee', { method: 'POST', body: JSON.stringify(data) }),
  updateGhiseu: (id, data) => request(`/ghisee/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateGhiseuStatus: (id, status) =>
    request(`/ghisee/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  deleteGhiseu: (id) => request(`/ghisee/${id}`, { method: 'DELETE' }),
  bonuri: () => request('/bonuri'),
  createBon: (serviciu_id) =>
    request('/bonuri', { method: 'POST', body: JSON.stringify({ serviciu_id }) }),
  callNext: () => request('/bonuri/cheama-urmatorul', { method: 'PATCH' }),
  updateBonStatus: (id, status) =>
    request(`/bonuri/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  history: (filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    const query = params.toString();
    return request(`/bonuri${query ? `?${query}` : ''}`);
  },
  deleteBon: (id) => request(`/bonuri/${id}`, { method: 'DELETE' }),
};
