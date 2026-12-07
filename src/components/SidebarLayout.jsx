import { useEffect, useId, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Activity, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function SidebarLayout({
  roleLabel,
  navItems,
  pageTitle,
  pageSubtitle = 'Clinic Management · Doctors, Patients & Appointments',
  fixedViewport = false
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const drawerId = useId();
  const drawerRef = useRef(null);
  const scrollerRef = useRef(null);
  const sheetRef = useRef(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const openDrawer = async () => {
    const drawer = drawerRef.current;
    const scroller = scrollerRef.current;
    if (!drawer || !scroller) return;

    drawer.showModal();
    if (!CSS.supports?.('scroll-initial-target', 'nearest')) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    scroller.scrollTo({ left: 0, behavior: 'auto' });
  };

  const closeDrawer = () => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });
  };

  useEffect(() => {
    const drawer = drawerRef.current;
    const sheet = sheetRef.current;
    const scroller = scrollerRef.current;
    if (!drawer || !sheet || !scroller) return;

    const visibleThreshold = 1 / Math.max(window.innerWidth, 1);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry) return;
        if (entry.intersectionRatio < visibleThreshold && drawer.open) {
          drawer.close();
          setDrawerOpen(false);
        }
        if (entry.intersectionRatio >= 0.99) {
          setDrawerOpen(true);
        }
      },
      { root: drawer, threshold: [visibleThreshold, 1] }
    );
    observer.observe(sheet);

    const onScrollFallback = () => {
      if (!CSS.supports?.('animation-timeline: scroll()') && sheet.offsetWidth > 0) {
        const ratio = Math.max(0, Math.min(1, 1 - scroller.scrollLeft / sheet.offsetWidth));
        drawer.style.setProperty('--drawer-backdrop', String(ratio));
      }
    };
    scroller.addEventListener('scroll', onScrollFallback, { passive: true });

    const onCancel = (e) => {
      if (e.cancelable) {
        e.preventDefault();
        closeDrawer();
      }
    };
    drawer.addEventListener('cancel', onCancel);

    return () => {
      observer.disconnect();
      scroller.removeEventListener('scroll', onScrollFallback);
      drawer.removeEventListener('cancel', onCancel);
    };
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const initials = (user?.name || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const renderSidebarBody = (onNavClick) => (
    <>
      <div className="sidebar-brand">
        <div className="brand-mark">
          <Activity size={20} aria-hidden="true" />
        </div>
        <div>
          <div className="brand-title">MedCare HMS</div>
          <div className="brand-sub">{roleLabel}</div>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label={`${roleLabel} navigation`}>
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onNavClick}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="user-chip">
          <div className="user-avatar" aria-hidden="true">
            {initials}
          </div>
          <div style={{ minInlineSize: 0 }}>
            <div style={{ fontSize: '0.86rem', fontWeight: 600, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user?.name}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#94a3b8', textTransform: 'capitalize' }}>
              {user?.role}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ justifyContent: 'flex-start', color: '#cbd5e1', paddingInline: '0.5rem' }}
          onClick={handleLogout}
        >
          <LogOut size={16} aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </>
  );

  return (
    <div className={`app-shell${fixedViewport ? ' app-shell--fixed' : ''}`}>
      <aside className="sidebar-desktop" aria-label="Sidebar">
        {renderSidebarBody()}
      </aside>

      {/* Mobile Swipeable Navigation Drawer */}
      <dialog
        ref={drawerRef}
        id={drawerId}
        className="Drawer"
        aria-label="Navigation drawer"
        onClick={(e) => {
          if (sheetRef.current && !sheetRef.current.contains(e.target)) {
            closeDrawer();
          }
        }}
      >
        <div ref={scrollerRef} className="Drawer-scroller">
          <nav ref={sheetRef} className="Drawer-sheet" aria-label="Mobile navigation">
            <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '0.75rem 0.75rem 0' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: '#e2e8f0' }}
                onClick={closeDrawer}
                aria-label="Close navigation menu"
                autoFocus
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            {renderSidebarBody(closeDrawer)}
          </nav>
        </div>
      </dialog>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={openDrawer}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls={drawerId}
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <div>
              <h1 style={{ fontSize: '1.16rem', lineHeight: 1.2 }}>{pageTitle}</h1>
              {pageSubtitle && (
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBlockStart: '0.12rem' }}>
                  {pageSubtitle}
                </p>
              )}
            </div>
          </div>

          <div className="topbar-right" />
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
