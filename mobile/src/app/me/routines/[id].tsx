import { useLocalSearchParams } from 'expo-router';
import { RoutineDetailScreen } from '../../../me/screens';

export default function Route() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <RoutineDetailScreen id={typeof id === 'string' ? id : undefined} />;
}

