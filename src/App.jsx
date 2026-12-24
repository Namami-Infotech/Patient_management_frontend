import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/auth/LoginPage';
import RegisterPatientPage from './pages/auth/RegisterPatientPage';
import AdminLayout from './layouts/AdminLayout';
import DoctorLayout from './layouts/DoctorLayout';
import PatientLayout from './layouts/PatientLayout';

import AdminDashboard from './pages/admin/Dashboard';
import DoctorsPage from './pages/admin/Doctors';
import PatientsPage from './pages/admin/Patients';
import LeavesPage from './pages/admin/Leaves';
import ReportsPage from './pages/admin/Reports';
import SettingsPage from './pages/admin/Settings';

import DoctorDashboard from './pages/doctor/Dashboard';
import DoctorPatientsPage from './pages/doctor/MyPatients';
import DoctorSchedulePage from './pages/doctor/MySchedule';
import DoctorLeavePage from './pages/doctor/ApplyLeave';
import SessionAssessmentPage from './pages/doctor/SessionAssessment';
import SessionAnswersPage from './pages/doctor/SessionAnswers';

import PatientDashboard from './pages/patient/Dashboard';
// import PatientDoctorPage from './pages/patient/MyDoctor';
import PatientClassesPage from './pages/patient/MyClasses';
import BookAppointmentPage from './pages/shared/BookAppointment';

function ProtectedRoute({ role, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) {
    return <Navigate to={`/${user.role}`} replace />;
  }
  return children;
}

function HomeRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={`/${user.role}`} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPatientPage />} />

          <Route
            path="/admin"
            element={
              <ProtectedRoute role="admin">
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<AdminDashboard />} />
            <Route path="doctors" element={<DoctorsPage />} />
            <Route path="patients" element={<PatientsPage />} />
            <Route path="appointments" element={<BookAppointmentPage />} />
            <Route path="leaves" element={<LeavesPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="reports/:sessionId" element={<SessionAnswersPage backTo="/admin/reports" />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          <Route
            path="/doctor"
            element={
              <ProtectedRoute role="doctor">
                <DoctorLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DoctorDashboard />} />
            <Route path="patients" element={<DoctorPatientsPage />} />
            <Route path="schedule" element={<DoctorSchedulePage />} />
            <Route path="schedule/:sessionId" element={<SessionAnswersPage />} />
            <Route path="opd" element={<DoctorSchedulePage opdOnly />} />
            <Route path="opd/:sessionId" element={<SessionAssessmentPage backTo="/doctor/opd" />} />
            <Route path="leave" element={<DoctorLeavePage />} />
          </Route>

          <Route
            path="/patient"
            element={
              <ProtectedRoute role="patient">
                <PatientLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<PatientDashboard />} />
            <Route path="appointments" element={<BookAppointmentPage />} />
            {/* <Route path="doctor" element={<PatientDoctorPage />} /> */}
            <Route path="classes" element={<PatientClassesPage />} />
          </Route>

          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
