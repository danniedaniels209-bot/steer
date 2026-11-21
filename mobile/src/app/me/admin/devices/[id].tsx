// Admin device detail route (shows plain "Administrators only" state for non-admins)
import { useLocalSearchParams } from 'expo-router';
import { AdminDeviceDetailView } from '@/lib/ag-admin';

export default function AdminDeviceDetailRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <AdminDeviceDetailView id={id} />;
}
