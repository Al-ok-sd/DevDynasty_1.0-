import { GraduationCap } from 'lucide-react';
import Shell from './Shell.jsx';
import { DASH_ITEMS } from '../components/dashboard/Sidebar.jsx';
import { DASH_TITLES } from '../components/dashboard/TopBar.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const TEACHER_ITEM = { to: '/dashboard/academic', label: 'My Academic Schedule', icon: GraduationCap };

export default function DashboardLayout() {
  const { user } = useAuth();
  // Teachers also get their academic timetable; other roles keep the standard menu.
  const items = user?.role === 'teacher' ? [DASH_ITEMS[0], TEACHER_ITEM, ...DASH_ITEMS.slice(1)] : DASH_ITEMS;
  return <Shell items={items} titles={DASH_TITLES} section="COMMAND CENTER" />;
}
