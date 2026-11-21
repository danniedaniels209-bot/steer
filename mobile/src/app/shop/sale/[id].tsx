// matches screens-final/N31-Sale-history-receipt.jpg
import { useLocalSearchParams } from 'expo-router';
import { ReceiptView } from '@/lib/ag-receipt';

export default function SaleReceiptByIdScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <ReceiptView saleId={id} />;
}
