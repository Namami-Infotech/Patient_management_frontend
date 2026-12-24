import { useLocation } from 'react-router-dom';
import {
  BarChart3,
  CalendarCheck,
  CalendarOff,
  LayoutDashboard,
  Settings,
  Stethoscope,
  Users
} from 'lucide-react';
import SidebarLayout from '../components/SidebarLayout';

const ADMIN_NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/doctors', label: 'Doctors', icon: Stethoscope },
  { to: '/admin/patients', label: 'Patients', icon: Users },
  { to: '/admin/appointments', label: 'Book Appointment', icon: CalendarCheck },
  { to: '/admin/leaves', label: 'Leave Management', icon: CalendarOff },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
  { to: '/admin/settings', label: 'Settings', icon: Settings }
];

const ROUTE_HEADERS = {
  '/admin': {
    title: 'Dashboard',
    subtitle: 'Daily schedule and overview.'
  },
  '/admin/doctors': {
    title: 'Doctor Management',
    subtitle: 'Create and manage therapy doctors.'
  },
  '/admin/patients': {
    title: 'Patients',
    subtitle: 'Manage patients and assign sessions.'
  },
  '/admin/appointments': {
    title: 'Book Appointment',
    subtitle: 'Book slots from assigned session plans.'
  },
  '/admin/leaves': {
    title: 'Leave Management',
    subtitle: 'Manage doctor leave schedules.'
  },
  '/admin/reports': {
    title: 'Reports',
    subtitle: 'All doctors schedule, attendance history, and assessment answers.'
  },
  '/admin/settings': {
    title: 'Settings',
    subtitle: 'Scheduling rules and account details.'
  }
};

export default function AdminLayout() {
  const { pathname } = useLocation();
  const header =
    ROUTE_HEADERS[pathname] ||
    (pathname.startsWith('/admin/reports/')
      ? {
          title: 'Assessment Answers',
          subtitle: 'Submitted therapy ratings, notes, and recording.'
        }
      : ROUTE_HEADERS['/admin']);

  return (
    <SidebarLayout
      roleLabel="Admin Panel"
      navItems={ADMIN_NAV}
      pageTitle={header.title}
      pageSubtitle={header.subtitle}
      fixedViewport
    />
  );
}
