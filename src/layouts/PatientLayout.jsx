import { useLocation } from 'react-router-dom';
import { CalendarCheck, CalendarClock, LayoutDashboard /* , Stethoscope */ } from 'lucide-react';
import SidebarLayout from '../components/SidebarLayout';

const PATIENT_NAV = [
  { to: '/patient', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/patient/appointments', label: 'Book Appointment', icon: CalendarCheck },
  // { to: '/patient/doctor', label: 'My Doctor', icon: Stethoscope },
  { to: '/patient/classes', label: 'My Classes', icon: CalendarClock }
];

const ROUTE_HEADERS = {
  '/patient': {
    title: 'Dashboard',
    subtitle: 'Assigned sessions, daily schedule and upcoming classes.'
  },
  '/patient/appointments': {
    title: 'Book Appointment',
    subtitle: 'Select slots from your assigned session plan.'
  },
  // '/patient/doctor': {
  //   title: 'My Doctor',
  //   subtitle: 'Your treating specialists and therapies.'
  // },
  '/patient/classes': {
    title: 'My Classes',
    subtitle: 'Scheduled and completed 45-minute sessions.'
  }
};

export default function PatientLayout() {
  const { pathname } = useLocation();
  const header = ROUTE_HEADERS[pathname] || ROUTE_HEADERS['/patient'];

  return (
    <SidebarLayout
      roleLabel="Patient Portal"
      navItems={PATIENT_NAV}
      pageTitle={header.title}
      pageSubtitle={header.subtitle}
      fixedViewport
    />
  );
}
