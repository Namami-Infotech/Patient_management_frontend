const LOCAL_API_BASE = '/api';
// const LIVE_API_BASE = 'https://namami-infotech.com/vqura/api';
const LIVE_API_BASE = 'http://localhost:5013/api';

const PRIVATE_HOST_REGEX =
  /^(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})$/;

const isLocalRuntime =
  typeof window !== 'undefined' && PRIVATE_HOST_REGEX.test(window.location.hostname);

//const API_BASE = import.meta.env.VITE_API_URL || (isLocalRuntime ? LOCAL_API_BASE : LIVE_API_BASE);
const API_BASE = import.meta.env.VITE_API_URL || (isLocalRuntime ? LOCAL_API_BASE : LOCAL_API_BASE);
let refreshPromise = null;

function clearStoredSession() {
  localStorage.removeItem('hms_token');
  localStorage.removeItem('hms_refresh_token');
  localStorage.removeItem('hms_user');
  window.dispatchEvent(new Event('hms:auth-expired'));
}

async function refreshSessionToken() {
  const refreshToken = localStorage.getItem('hms_refresh_token');
  if (!refreshToken) return null;

  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken })
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !(data.accessToken || data.token)) {
          throw new Error(data.message || 'Session expired');
        }
        const nextAccess = data.accessToken || data.token;
        localStorage.setItem('hms_token', nextAccess);
        if (data.refreshToken) {
          localStorage.setItem('hms_refresh_token', data.refreshToken);
        }
        if (data.user) {
          localStorage.setItem('hms_user', JSON.stringify(data.user));
        }
        return nextAccess;
      })
      .catch((err) => {
        clearStoredSession();
        throw err;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

async function request(path, options = {}, hasRetried = false) {
  const token = localStorage.getItem('hms_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  const isAuthEndpoint =
    path.startsWith('/auth/login') ||
    path.startsWith('/auth/register-patient') ||
    path.startsWith('/auth/refresh') ||
    path.startsWith('/auth/logout');

  if (res.status === 401 && !hasRetried && !isAuthEndpoint && localStorage.getItem('hms_refresh_token')) {
    try {
      await refreshSessionToken();
      return request(path, options, true);
    } catch (refreshErr) {
      throw refreshErr;
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  // Auth
  login: (payload) => request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  registerPatient: (payload) =>
    request('/auth/register-patient', { method: 'POST', body: JSON.stringify(payload) }),
  refreshToken: (refreshToken) =>
    request('/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken }) }),
  logout: (refreshToken) =>
    request('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken }) }),

  // Admin Dashboard & Entities
  getAdminDashboard: (date) =>
    request(`/admin/dashboard${date ? `?date=${encodeURIComponent(date)}` : ''}`),

  listDoctors: (params = {}) => {
    const q = new URLSearchParams();
    if (params.search && String(params.search).trim()) q.set('search', String(params.search).trim());
    if (params.status && params.status !== 'all') q.set('status', params.status);
    if (params.specialization && params.specialization !== 'all') q.set('specialization', params.specialization);
    const qs = q.toString();
    return request(`/admin/doctors${qs ? `?${qs}` : ''}`);
  },
  createDoctor: (payload) =>
    request('/admin/doctors', { method: 'POST', body: JSON.stringify(payload) }),
  updateDoctor: (id, payload) =>
    request(`/admin/doctors/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  listPatients: (params = {}) => {
    const q = new URLSearchParams();
    if (params.search && String(params.search).trim()) q.set('search', String(params.search).trim());
    if (params.status && params.status !== 'all') q.set('status', params.status);
    const qs = q.toString();
    return request(`/admin/patients${qs ? `?${qs}` : ''}`);
  },
  updatePatientStatus: (id, status) =>
    request(`/admin/patients/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  // Appointments
  listSessionTypes: () => request('/appointments/session-types'),
  createSessionType: (payload) =>
    request('/appointments/session-types', { method: 'POST', body: JSON.stringify(payload) }),
  deleteSessionType: (id) =>
    request(`/appointments/session-types/${id}`, { method: 'DELETE' }),
  listBookingPatients: () => request('/appointments/patients'),
  listDoctorsBySpecialization: (sessionTypeId) =>
    request(`/appointments/doctors${sessionTypeId ? `?session_type_id=${encodeURIComponent(sessionTypeId)}` : ''}`),
  getAppointmentPlanner: ({ session_type_id, session_type_ids, show_all, patient_id, date }) => {
    const q = new URLSearchParams({ date });
    if (session_type_id) q.set('session_type_id', session_type_id);
    if (Array.isArray(session_type_ids) && session_type_ids.length) {
      q.set('session_type_ids', session_type_ids.join(','));
    }
    if (show_all) q.set('show_all', '1');
    if (patient_id) q.set('patient_id', patient_id);
    return request(`/appointments/planner?${q.toString()}`);
  },
  getAppointmentSlots: ({ doctor_id, patient_id, date }) => {
    const q = new URLSearchParams({ doctor_id, date });
    if (patient_id) q.set('patient_id', patient_id);
    return request(`/appointments/slots?${q.toString()}`);
  },
  listAppointmentPackages: (patientId) =>
    request(`/appointments/packages${patientId ? `?patient_id=${encodeURIComponent(patientId)}` : ''}`),
  createAppointmentPackage: (payload) =>
    request('/appointments/packages', { method: 'POST', body: JSON.stringify(payload) }),
  bookAppointmentSlot: (payload) =>
    request('/appointments/book', { method: 'POST', body: JSON.stringify(payload) }),
  bookAppointmentBatch: (payload) =>
    request('/appointments/book-batch', { method: 'POST', body: JSON.stringify(payload) }),
  listAppointments: (patientId) =>
    request(`/appointments${patientId ? `?patient_id=${encodeURIComponent(patientId)}` : ''}`),
  cancelAppointment: (id) =>
    request(`/appointments/${id}/cancel`, { method: 'PATCH' }),

  // Leaves (Doctor only)
  listLeaves: () => request('/leaves'),
  applyLeave: (payload) =>
    request('/leaves', { method: 'POST', body: JSON.stringify(payload) }),

  // Reports
  getAttendanceReport: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/admin/reports/attendance${q ? `?${q}` : ''}`);
  },

  // Doctor & Patient Portals
  getDoctorOverview: () => request('/portal/doctor/overview'),
  markDoctorAttendance: (id, status) =>
    request(`/portal/doctor/sessions/${id}/attendance`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  getTherapyQuestions: (therapy) =>
    request(`/questions?therapy=${encodeURIComponent(therapy)}`),
  submitTherapyRatings: (payload) =>
    request('/questions/submit', { method: 'POST', body: JSON.stringify(payload) }),
  getSessionAnswers: (appointmentId) =>
    request(`/questions/answers/${encodeURIComponent(appointmentId)}`),
  getPatientOverview: (params = {}) => {
    const q = new URLSearchParams();
    if (params.search && String(params.search).trim()) q.set('search', String(params.search).trim());
    if (params.status && params.status !== 'all') q.set('status', params.status);
    if (params.date) q.set('date', params.date);
    const qs = q.toString();
    return request(`/portal/patient/overview${qs ? `?${qs}` : ''}`);
  }
};
