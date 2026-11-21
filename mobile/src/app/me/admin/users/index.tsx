// Admin users list route (shows plain "Administrators only" state for non-admins)
import { AdminUsersView } from '@/lib/ag-admin';

export default function AdminUsersRoute() {
  return <AdminUsersView />;
}
