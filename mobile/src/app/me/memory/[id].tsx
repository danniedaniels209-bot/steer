import { useLocalSearchParams } from 'expo-router';
import { MemoryDetailScreen } from '../../../me/screens';

export default function Route() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <MemoryDetailScreen id={typeof id === 'string' ? id : undefined} />;
}

