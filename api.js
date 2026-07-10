const BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8011').replace(/\/$/, '')

function token() {
  return localStorage.getItem('token')
}

async function request(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  }

  if (token()) {
    headers.Authorization = `Bearer ${token()}`
  }

  let response
  try {
    response = await fetch(`${BASE}${path}`, {
      ...options,
      headers,
    })
  } catch {
    throw new Error(`Cannot connect to WorkLog API at ${BASE}`)
  }

  if (response.status === 401) {
    localStorage.removeItem('token')
    window.location.href = '/login'
    throw new Error('Session expired')
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.detail || `Request failed (${response.status})`)
  }

  if (response.status === 204) return null
  return response.json()
}

export const api = {
  login: (email, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => request('/users/me'),
  subtree: () => request('/users/subtree'),
  createUser: (data) =>
    request('/users', { method: 'POST', body: JSON.stringify(data) }),
  changeManager: (id, reports_to) =>
    request(`/users/${id}/reports_to`, {
      method: 'PATCH',
      body: JSON.stringify({ reports_to }),
    }),

  myTasks: (status) =>
    request(`/tasks/me${status ? `?status=${status}` : ''}`),
  assignedByMe: () => request('/tasks/assigned-by-me'),
  createTask: (data) =>
    request('/tasks', { method: 'POST', body: JSON.stringify(data) }),
  acceptTask: (id) => request(`/tasks/${id}/accept`, { method: 'PATCH' }),
  rejectTask: (id, reason) =>
    request(`/tasks/${id}/reject`, {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    }),
  updateTaskStatus: (id, status) =>
    request(`/tasks/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  holdTask: (id, reason) =>
    request(`/tasks/${id}/hold`, {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    }),
  resumeTask: (id) => request(`/tasks/${id}/resume`, { method: 'PATCH' }),

  createUpdate: (data) =>
    request('/updates', { method: 'POST', body: JSON.stringify(data) }),
  myUpdates: () => request('/updates/me'),
  teamOverview: () => request('/team/overview'),
  memberDetail: (id) => request(`/team/${id}/detail`),

  notifications: () => request('/notifications'),
  markRead: (id) => request(`/notifications/${id}/read`, { method: 'PATCH' }),
}
