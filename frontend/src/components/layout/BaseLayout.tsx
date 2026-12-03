import { useState, useEffect, useCallback } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';

import { useAppSelector } from '../../hooks/reduxHooks';
import Navbar from '../common/Navbar';
import Sidebar from '../common/sidebar/Sidebar';
import HorizontalNav from '../common/sidebar/HorizontalNav';
import Footer from '../common/Footer';
import ShortcutPanel from '../ui/ShortcutPanel/ShortcutPanel';
import Calculator from '../ui/Calculator/Calculator';
import { useGlobalShortcuts } from '../../hooks/useGlobalShortcuts';
import { getImageUrl } from "../../utils/ImageUrls";

const BaseLayout = () => {
  const [showSidebar, setShowSidebar] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAppSelector((state) => state.auth);
  const { data: company } = useAppSelector((state) => state.company);

  // ── Shortcut panel: closed by default, opens only when toggled ──
  const [panelOpen, setPanelOpen] = useState<boolean>(false);

  useEffect(() => {
    try {
      localStorage.removeItem('shortcut_panel_open');
    } catch (_) {}
  }, []);

  const handleTogglePanel = useCallback(() => {
    setPanelOpen((prev) => !prev);
  }, []);

  // ── Calculator ──────────────────────────────────────────────────
  const [calcOpen, setCalcOpen] = useState(false);
  const handleOpenCalculator = useCallback(() => setCalcOpen(true), []);

  // ── Global keyboard shortcuts ───────────────────────────────────
  const handleToggleSidebar = useCallback(() => {
    if (window.innerWidth < 992) {
      setShowSidebar((prev) => !prev);
    } else {
      handleTogglePanel();
    }
  }, [handleTogglePanel]);

  const { activeKey } = useGlobalShortcuts({
    onTogglePanel: handleTogglePanel,
    onToggleSidebar: handleToggleSidebar,
    onOpenCalculator: handleOpenCalculator,
  });

  // ── Company favicon ─────────────────────────────────────────────
  useEffect(() => {
    if (company?.faviconUrl) {
      let link: HTMLLinkElement | null = document.querySelector("link[rel~='icon']");
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = getImageUrl(company.faviconUrl);
    }
  }, [company?.faviconUrl]);

  // Auto-close mobile sidebar drawer and shortcut panel on page navigation
  useEffect(() => {
    setShowSidebar(false);
    setPanelOpen(false);
  }, [location.pathname]);

  return (
    <div className="flex h-screen overflow-hidden">

      {/* Mobile Sidebar Overlay */}
      {showSidebar && (
        <div
          className="fixed inset-0 bg-black/50 z-40 min-[992px]:hidden"
          onClick={() => setShowSidebar(false)}
        />
      )}

      {/* Mobile Sidebar Drawer */}
      <div
        className={`fixed inset-y-0 left-0 z-50 transform transition-transform duration-300 ease-in-out min-[992px]:hidden ${
          showSidebar ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <Sidebar onClose={() => setShowSidebar(false)} />
      </div>

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">

        {/* Top Navbar (Mobile/Tablet only: <= 991px) */}
        <div className="min-[992px]:hidden relative z-30">
          <Navbar
            onMenuClick={() => setShowSidebar(true)}
            user={user}
            onProfileClick={() => navigate('/company/view')}
          />
        </div>

        {/* Horizontal Navigation (Large screens) */}
        <HorizontalNav />

        {/* Content row: main + shortcut panel side by side */}
        <div className="flex flex-1 min-h-0 overflow-hidden">

          {/* Main Content */}
          <main className="flex-1 w-full min-w-0 overflow-y-auto bg-page">
            <div className="layout-content-wrapper w-full max-w-[1920px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 py-4 min-h-full flex flex-col">
              <Outlet />
            </div>
          </main>

          {/* Shortcut Panel — right side */}
          <ShortcutPanel
            activeKey={activeKey}
            isOpen={panelOpen}
            onToggle={handleTogglePanel}
            onOpenCalculator={handleOpenCalculator}
          />
        </div>

        <Footer />
      </div>

      {/* Floating Calculator (F10) */}
      {calcOpen && <Calculator onClose={() => setCalcOpen(false)} />}
    </div>
  );
};

export default BaseLayout;
