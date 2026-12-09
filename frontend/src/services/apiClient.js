import { appConfig } from '../utils/config.js';

/**
 * Lightweight REST API client for communicating with the Findora AI Express backend.
 */
export async function apiRequest(endpoint, options = {}) {
  const url = `${appConfig.apiBaseUrl}${endpoint}`;
  const { token, headers: customHeaders = {}, body, ...restOptions } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...customHeaders,
  };

  const response = await fetch(url, {
    ...restOptions,
    body,
    headers,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const message = payload?.error?.message || `Request failed with status ${response.status}`;
    const error = new Error(message);
    error.code = payload?.error?.code || 'API_ERROR';
    error.status = response.status;
    throw error;
  }

  return payload;
}

export function fetchSystemHealth() {
  return apiRequest('/health');
}

export function fetchPlatformStats() {
  return apiRequest('/platform/stats');
}

export function geocodePlace(address) {
  return apiRequest(`/platform/geocode?address=${encodeURIComponent(address)}`);
}

export function registerUserWithToken(token, profileData) {
  return apiRequest('/auth/register', {
    method: 'POST',
    token,
    body: JSON.stringify(profileData),
  });
}

export function registerUserAccount(profileData) {
  return apiRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify(profileData),
  });
}

export function loginWithToken(token) {
  return apiRequest('/auth/login', {
    method: 'POST',
    token,
  });
}

export function fetchCurrentUserProfile(token) {
  return apiRequest('/auth/me', {
    method: 'GET',
    token,
  });
}

export function updateCurrentUserProfile(token, updates) {
  return apiRequest('/auth/me', {
    method: 'PATCH',
    token,
    body: JSON.stringify(updates),
  });
}

export function submitLostReport(token, formData) {
  return apiRequest('/reports/lost', {
    method: 'POST',
    token,
    body: formData,
  });
}

export function submitFoundReport(token, formData) {
  return apiRequest('/reports/found', {
    method: 'POST',
    token,
    body: formData,
  });
}

export function fetchReports(params = {}, token = null) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      search.set(key, String(val));
    }
  });
  const query = search.toString();
  return apiRequest(`/reports${query ? `?${query}` : ''}`, { token });
}

export function fetchReportById(id, token = null) {
  return apiRequest(`/reports/${id}`, { token });
}

export function updateReportById(id, updates, token) {
  return apiRequest(`/reports/${id}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(updates),
  });
}

export function cancelReportById(id, token) {
  return apiRequest(`/reports/${id}`, {
    method: 'DELETE',
    token,
  });
}

export function analyzeReportImage(reportId, token) {
  return apiRequest('/agents/vision/analyze', {
    method: 'POST',
    token,
    body: JSON.stringify({ reportId }),
  });
}

export function fetchMatches(params = {}, token) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      search.set(key, String(val));
    }
  });
  const query = search.toString();
  return apiRequest(`/matches${query ? `?${query}` : ''}`, { token });
}

export function fetchMatchById(id, token) {
  return apiRequest(`/matches/${id}`, { token });
}

export function runMatchingForReport(reportId, token) {
  return apiRequest('/agents/matching/find', {
    method: 'POST',
    token,
    body: JSON.stringify({ reportId }),
  });
}

export function createClaim(payload, token) {
  return apiRequest('/claims', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
}

export function fetchClaims(token) {
  return apiRequest('/claims', {
    method: 'GET',
    token,
  });
}

export function fetchClaimById(id, token) {
  return apiRequest(`/claims/${id}`, {
    method: 'GET',
    token,
  });
}

export function verifyClaimAnswers(claimId, answers, token) {
  return apiRequest(`/claims/${claimId}/verify`, {
    method: 'POST',
    token,
    body: JSON.stringify({ answers }),
  });
}

export function reviewClaimByFinder(claimId, payload, token) {
  return apiRequest(`/claims/${claimId}/review`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(payload),
  });
}

export function fetchNotifications(params = {}, token) {
  const search = new URLSearchParams();
  if (params.unreadOnly) search.set('unreadOnly', 'true');
  if (params.limit) search.set('limit', String(params.limit));
  const query = search.toString();
  return apiRequest(`/notifications${query ? `?${query}` : ''}`, { token });
}

export function markNotificationRead(id, token) {
  return apiRequest(`/notifications/${id}/read`, {
    method: 'PATCH',
    token,
  });
}

export function markAllNotificationsRead(token) {
  return apiRequest('/notifications/read-all', {
    method: 'PATCH',
    token,
  });
}

export function fetchRecoveries(token) {
  return apiRequest('/recoveries', {
    method: 'GET',
    token,
  });
}

export function initiateRecoveryRecord(payload, token) {
  return apiRequest('/recoveries', {
    method: 'POST',
    token,
    body: JSON.stringify(payload),
  });
}

export function updateRecoveryStatus(id, payload, token) {
  return apiRequest(`/recoveries/${id}/status`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(payload),
  });
}

export function confirmRecoveryCompletion(id, note, token) {
  return apiRequest(`/recoveries/${id}/confirm`, {
    method: 'POST',
    token,
    body: JSON.stringify({ note }),
  });
}

export function fetchAdminDashboard(token) {
  return apiRequest('/admin/dashboard', { token });
}

export function fetchAdminReports(params = {}, token) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v) search.set(k, String(v));
  });
  const q = search.toString();
  return apiRequest(`/admin/reports${q ? `?${q}` : ''}`, { token });
}

export function moderateAdminReport(id, payload, token) {
  return apiRequest(`/admin/reports/${id}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(payload),
  });
}

export function fetchAdminClaims(status = '', token) {
  const q = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest(`/admin/claims${q}`, { token });
}

export function reviewAdminClaim(id, payload, token) {
  return apiRequest(`/admin/claims/${id}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(payload),
  });
}

export function fetchAdminUsers(token) {
  return apiRequest('/admin/users', { token });
}

export function updateAdminUserStatus(id, payload, token) {
  return apiRequest(`/admin/users/${id}/status`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(payload),
  });
}

export function fetchAdminAuditLogs(token) {
  return apiRequest('/admin/audit-logs', { token });
}
