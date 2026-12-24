import { useLocation } from 'react-router-dom';
import { CalendarClock, CalendarOff, ClipboardList, LayoutDashboard, Users } from 'lucide-react';
import SidebarLayout from '../components/SidebarLayout';

const DOCTOR_NAV = [
  { to: '/doctor', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/doctor/patients', label: 'My Patients', icon: Users },
  { to: '/doctor/schedule', label: 'My Schedule', icon: CalendarClock },
  { to: '/doctor/opd', label: 'OPD', icon: ClipboardList },
  { to: '/doctor/leave', label: 'Apply Leave', icon: CalendarOff }
];

const ROUTE_HEADERS = {
  '/doctor': {
    title: 'Doctor Dashboard',
    subtitle: 'Daily schedule calendar and visit attendance.'
  },
  '/doctor/patients': {
    title: 'My Patients',
    subtitle: 'Assigned therapy patients and clinical reports.'
  },
  '/doctor/schedule': {
    title: 'My Schedule',
    subtitle: 'Scheduled sessions and attendance history.'
  },
  '/doctor/opd': {
    title: 'OPD',
    subtitle: "Today's pending scheduled sessions."
  },
  '/doctor/leave': {
    title: 'Apply Leave',
    subtitle: 'Manage your leave dates and schedule availability.'
  }
};

export default function DoctorLayout() {
  const { pathname } = useLocation();
  const header =
    ROUTE_HEADERS[pathname] ||
    (pathname.startsWith('/doctor/opd/')
      ? {
          title: 'Therapy Assessment',
          subtitle: 'Session details and therapy rating questions.'
        }
      : pathname.startsWith('/doctor/schedule/')
        ? {
            title: 'Assessment Answers',
            subtitle: 'Submitted therapy ratings, notes, and recording.'
          }
        : ROUTE_HEADERS['/doctor']);

  return (
    <SidebarLayout
      roleLabel="Doctor Portal"
      navItems={DOCTOR_NAV}
      pageTitle={header.title}
      pageSubtitle={header.subtitle}
      fixedViewport
    />
  );
}
