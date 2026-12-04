import axios from 'axios';
import api from './api';
import type { ApiResponse, FloorPlanElement, RsvpStatus, WeddingTable } from '../types/domain';

export interface VenueGuest {
  id: string;
  full_name: string;
  table_number: number | null;
  side: 'חתן' | 'כלה' | 'שניהם' | null;
  group_name: string | null;
  plus_count: number;
  rsvp_status: RsvpStatus;
  number_of_guests: number;
  vegetarian_count: number;
  vegan_count: number;
  dish_notes: string | null;
  arrived_count: number;
  version: number;
}

export interface VenueSnapshot {
  info: {
    bride_name: string; groom_name: string; wedding_date: string; venue_name: string | null;
    stage_label: string | null; entrance_position: 'right' | 'bottom' | 'left'; table_scale_factor: number;
    floor_plan_elements?: FloorPlanElement[];
  };
  tables: WeddingTable[];
  guests: VenueGuest[];
}

const venueApi = axios.create({ baseURL: import.meta.env.VITE_API_URL ?? '/api', timeout: 10000 });

export async function createVenueLink(replace = false): Promise<string> {
  const { data } = await api.post<ApiResponse<{ token: string }>>('/venue/link', { replace });
  if (!data.data) throw new Error('לא ניתן ליצור קישור');
  const base = (import.meta.env.VITE_SITE_URL || window.location.origin).replace(/\/$/, '');
  return `${base}/venue#${data.data.token}`;
}

export async function revokeVenueLink(): Promise<void> {
  await api.delete('/venue/link');
}

export async function getVenueSnapshot(token: string): Promise<VenueSnapshot> {
  const { data } = await venueApi.get<ApiResponse<VenueSnapshot>>('/venue/snapshot', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!data.data) throw new Error('לא ניתן לטעון נתונים');
  return data.data;
}

export async function updateVenueCheckin(token: string, guest: VenueGuest, count: number): Promise<void> {
  await venueApi.put(`/venue/guests/${guest.id}/checkin`, { arrived_count: count, version: guest.version }, {
    headers: { Authorization: `Bearer ${token}` },
  });
}