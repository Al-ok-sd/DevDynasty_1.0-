import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from './layouts/MainLayout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import RouteLoader from './components/RouteLoader.jsx';
import Home from './pages/Home.jsx';
import Rooms from './pages/Rooms.jsx';
import RoomDetails from './pages/RoomDetails.jsx';
import About from './pages/About.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import DesignSystem from './pages/DesignSystem.jsx';
import NotFound from './pages/NotFound.jsx';

// Dashboards pull in the charting library, so they are loaded on demand.
const DashboardLayout = lazy(() => import('./layouts/DashboardLayout.jsx'));
const Overview = lazy(() => import('./pages/dashboard/Overview.jsx'));
const MyBookings = lazy(() => import('./pages/dashboard/MyBookings.jsx'));
const BookingHistory = lazy(() => import('./pages/dashboard/BookingHistory.jsx'));
const QRAccess = lazy(() => import('./pages/dashboard/QRAccess.jsx'));
const Profile = lazy(() => import('./pages/dashboard/Profile.jsx'));
const CheckIn = lazy(() => import('./pages/dashboard/CheckIn.jsx'));
const TeacherSchedule = lazy(() => import('./pages/dashboard/TeacherSchedule.jsx'));

const AdminLayout = lazy(() => import('./layouts/AdminLayout.jsx'));
const AdminOverview = lazy(() => import('./pages/admin/Overview.jsx'));
const ManageRooms = lazy(() => import('./pages/admin/ManageRooms.jsx'));
const AllBookings = lazy(() => import('./pages/admin/AllBookings.jsx'));
const Approvals = lazy(() => import('./pages/admin/Approvals.jsx'));
const Academic = lazy(() => import('./pages/admin/Academic.jsx'));
const Users = lazy(() => import('./pages/admin/Users.jsx'));
const Analytics = lazy(() => import('./pages/admin/Analytics.jsx'));
const SecurityLogs = lazy(() => import('./pages/admin/SecurityLogs.jsx'));
const AdminSettings = lazy(() => import('./pages/admin/Settings.jsx'));

export default function App() {
  return (
    <Suspense fallback={<RouteLoader />}>
      <Routes>
        {/* Command-center shell: sidebar + top bar, no marketing navbar/footer */}
        <Route
          path="dashboard"
          element={
            <ProtectedRoute roles={['student', 'teacher', 'moderator']}>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Overview />} />
          <Route path="bookings" element={<MyBookings />} />
          <Route path="history" element={<BookingHistory />} />
          <Route path="qr" element={<QRAccess />} />
          <Route path="profile" element={<Profile />} />
          <Route path="academic" element={<ProtectedRoute roles={['teacher']}><TeacherSchedule /></ProtectedRoute>} />
        </Route>

        {/* Door QR landing page: opened by scanning the fixed QR on a room's door */}
        <Route
          path="check-in"
          element={
            <ProtectedRoute roles={['student', 'teacher', 'moderator']}>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<CheckIn />} />
        </Route>

        {/* Admin console */}
        <Route
          path="admin"
          element={
            <ProtectedRoute roles={['admin']}>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminOverview />} />
          <Route path="rooms" element={<ManageRooms />} />
          <Route path="bookings" element={<AllBookings />} />
          <Route path="approvals" element={<Approvals />} />
          <Route path="academic" element={<Academic />} />
          <Route path="users" element={<Users />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="logs" element={<SecurityLogs />} />
          <Route path="settings" element={<AdminSettings />} />
        </Route>

        <Route element={<MainLayout />}>
          <Route index element={<Home />} />
          <Route path="rooms" element={<Rooms />} />
          <Route path="rooms/:roomId" element={<RoomDetails />} />
          <Route path="about" element={<About />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="reset-password" element={<ResetPassword />} />
          <Route path="design-system" element={<DesignSystem />} />
          <Route path="booking" element={<Navigate to="/rooms" replace />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
