import { Badge } from '../ui/index.js';
import { OCC_STATUS, SCHEDULE_STATUS, SEMESTER_STATUS } from '../../utils/academic.js';

export const OccStatusBadge = ({ status }) => <Badge tone={OCC_STATUS[status]?.tone}>{OCC_STATUS[status]?.label ?? status}</Badge>;
export const ScheduleStatusBadge = ({ status }) => <Badge tone={SCHEDULE_STATUS[status]?.tone}>{SCHEDULE_STATUS[status]?.label ?? status}</Badge>;
export const SemesterStatusBadge = ({ status }) => <Badge tone={SEMESTER_STATUS[status]?.tone}>{SEMESTER_STATUS[status]?.label ?? status}</Badge>;
