import api from './api';
import type { ApiResponse } from '../types/domain';

export interface MessageDeliveryHistory {
  guests: Array<{ id: string; full_name: string }>;
  customMessages: Array<{ id: string; message_body: string; scheduled_at: string }>;
  deliveries: Array<{ guest_id: string; message_key: string; sent_at: string; estimated: boolean }>;
}

export async function getMessageDeliveryHistory(weddingId: number): Promise<MessageDeliveryHistory> {
  const { data } = await api.get<ApiResponse<MessageDeliveryHistory>>(`/weddings/${weddingId}/message-delivery-history`);
  if (!data.success || !data.data) throw new Error(data.message ?? 'לא ניתן לטעון את מעקב ההודעות');
  return data.data;
}