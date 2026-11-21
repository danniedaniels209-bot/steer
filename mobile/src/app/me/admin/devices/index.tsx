// Admin devices list route (shows plain "Administrators only" state for non-admins)
import { AdminDevicesView } from '@/lib/ag-admin';

export default function AdminDevicesRoute() {
  return <AdminDevicesView />;
}
