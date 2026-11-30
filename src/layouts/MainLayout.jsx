import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import AtmosphereBackground from '../components/AtmosphereBackground.jsx';
import Navbar from '../components/Navbar.jsx';
import Footer from '../components/Footer.jsx';
import { ToastViewport } from '../components/ui/index.js';

export default function MainLayout() {
  const { pathname } = useLocation();
  useEffect(() => {window.scrollTo(0, 0);}, [pathname]);

  return (
    <div className="relative flex min-h-screen flex-col">
      <AtmosphereBackground />
      <Navbar />
      <div className="flex-1">
        <Outlet />
      </div>
      <Footer />
      <ToastViewport />
    </div>
  );
}
