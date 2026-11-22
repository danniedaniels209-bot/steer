import { useLocalSearchParams } from 'expo-router';
import { DeviceDetailScreen } from '../../../me/screens';

export default function Route() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <DeviceDetailScreen id={typeof id === 'string' ? id : undefined} />;
}

