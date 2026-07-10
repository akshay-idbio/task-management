// const API_BASE = 'http://localhost:8003'
const API_BASE = '/api'

function token() { return localStorage.getItem('token') }

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers }
  if (token()) headers['Authorization'] = `Bearer ${token()}`
  // const res = await fetch(BASE + path, { ...options, headers })
  const res = await fetch(API_BASE + path, { ...options, headers })
  if (res.status === 401) {
    localStorage.removeItem('token')
    window.location.href = '/login'
    throw new Error('Session expired')
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.detail || `Request failed (${res.status})`)
  }
  return res.json()
}

export const api = {
  login: (email, password) => request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: () => request('/users/me'),
  subtree: () => request('/users/subtree'),
  createUser: (data) => request('/users', { method: 'POST', body: JSON.stringify(data) }),
  changeManager: (id, reports_to) => request(`/users/${id}/reports_to`, { method: 'PATCH', body: JSON.stringify({ reports_to }) }),
  myTasks: (status) => request(`/tasks/me${status ? `?status=${status}` : ''}`),
  assignedByMe: () => request('/tasks/assigned-by-me'),
  createTask: (data) => request('/tasks', { method: 'POST', body: JSON.stringify(data) }),
  acceptTask: (id) => request(`/tasks/${id}/accept`, { method: 'PATCH' }),
  rejectTask: (id, reason) => request(`/tasks/${id}/reject`, { method: 'PATCH', body: JSON.stringify({ reason }) }),
  updateTaskStatus: (id, status) => request(`/tasks/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  createUpdate: (data) => request('/updates', { method: 'POST', body: JSON.stringify(data) }),
  myUpdates: () => request('/updates/me'),
  teamOverview: () => request('/team/overview'),
  memberDetail: (id) => request(`/team/${id}/detail`),
  notifications: () => request('/notifications'),
  markRead: (id) => request(`/notifications/${id}/read`, { method: 'PATCH' }),
}
