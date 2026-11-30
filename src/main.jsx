import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import App from './App.jsx';
import { AppProvider } from './context/AppContext.jsx';
import { AuditProvider } from './context/AuditContext.jsx';
import { SettingsProvider } from './context/SettingsContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { RoomProvider } from './context/RoomContext.jsx';
import { AcademicProvider } from './context/AcademicContext.jsx';
import { BookingProvider } from './context/BookingContext.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <MotionConfig reducedMotion="user">
        <AppProvider>
          <AuditProvider>
            <SettingsProvider>
              <AuthProvider>
                <RoomProvider>
                  <AcademicProvider>
                    <BookingProvider>
                      <App />
                    </BookingProvider>
                  </AcademicProvider>
                </RoomProvider>
              </AuthProvider>
            </SettingsProvider>
          </AuditProvider>
        </AppProvider>
      </MotionConfig>
    </BrowserRouter>
  </React.StrictMode>
);
