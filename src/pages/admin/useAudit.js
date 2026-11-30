import { useAudit } from '../../context/AuditContext.jsx';

// Convenience: just the log function.
export const useAuditSafe = () => useAudit().log;
