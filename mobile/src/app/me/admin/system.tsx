// Admin system & platform controls route (shows plain "Administrators only" state for non-admins)
import { AdminSystemView } from '@/lib/ag-admin';

export default function AdminSystemRoute() {
  return <AdminSystemView />;
}
