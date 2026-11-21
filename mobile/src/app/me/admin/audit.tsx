// Admin audit log route (shows plain "Administrators only" state for non-admins)
import { AdminAuditView } from '@/lib/ag-admin';

export default function AdminAuditRoute() {
  return <AdminAuditView />;
}
