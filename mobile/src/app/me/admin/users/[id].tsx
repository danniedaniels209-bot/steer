// Admin user detail route (shows plain "Administrators only" state for non-admins)
import { useLocalSearchParams } from 'expo-router';
import { AdminUserDetailView } from '@/lib/ag-admin';

export default function AdminUserDetailRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <AdminUserDetailView id={id} />;
}
