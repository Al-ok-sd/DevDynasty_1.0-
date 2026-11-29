import { Badge } from '../ui/index.js';
import { STATUS_META } from '../../utils/bookings.js';
import { ROLE_LABELS } from '../../data/authData.js';

const ROOM = {
  available: { label: 'Available', tone: 'success' },
  unavailable: { label: 'Unavailable', tone: 'danger' },
  maintenance: { label: 'Maintenance', tone: 'warning' },
};
const ROLE_TONE = { admin: 'danger', moderator: 'warning', teacher: 'success', student: 'neutral' };
const SEVERITY = { info: 'neutral', warning: 'warning', critical: 'danger' };

export const RoomStatusBadge = ({ status }) => <Badge tone={ROOM[status]?.tone}>{ROOM[status]?.label ?? status}</Badge>;
export const UserStatusBadge = ({ status }) => <Badge tone={status === 'active' ? 'success' : 'danger'}>{status === 'active' ? 'Active' : 'Suspended'}</Badge>;
export const RoleBadge = ({ role }) => <Badge tone={ROLE_TONE[role] ?? 'neutral'}>{ROLE_LABELS[role] ?? role}</Badge>;
export const BookingStatusBadge = ({ status }) => <Badge tone={STATUS_META[status].tone}>{STATUS_META[status].label}</Badge>;
export const SeverityBadge = ({ severity }) => <Badge tone={SEVERITY[severity] ?? 'neutral'}>{severity}</Badge>;
