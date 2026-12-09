// ─── Domain Types ────────────────────────────────────────────

export type RsvpStatus = 'PENDING' | 'COMING' | 'NOT_COMING';

export interface FloorPlanElement {
  id: string;
  name: string;
  shape: 'square' | 'rect';
  angle: number;
  pos_x: number;
  pos_y: number;
}

export interface Guest {
  id: string;
  full_name: string;
  first_name?: string | null;
  last_name?: string | null;
  phone: string;
  table_number: number | null;
  side: 'חתן' | 'כלה' | 'שניהם' | null;
  guest_group_id?: string | null;
  role: 'guest' | 'couple';
  rsvp_status: RsvpStatus;
  number_of_guests: number;
  rsvp_updated_at: string | null;
  created_at: string;
  gift_amount: number | null;
  gift_kind: string | null;
  is_toured: boolean;
  wedding_id: number;
}

export interface GuestGroup {
  id: string;
  name: string;
  created_at: string;
  wedding_id: number;
}

export interface ManagedGuest {
  id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string;
  side: 'חתן' | 'כלה' | 'שניהם' | null;
  table_number: number | null;
  guest_group_id: string | null;
  group_name: string | null;
  plus_count: number;
  rsvp_status: RsvpStatus;
  number_of_guests: number;
  rsvp_updated_at: string | null;
  second_reminder_sent_at?: string | null;
  vegetarian_count: number;
  vegan_count: number;
  regular_count: number;
  created_at: string;
  gift_amount: number | null;
  gift_kind: string | null;
  gift_notes: string | null;
  requested_dish_type: string | null;
  dish_notes: string | null;
  wedding_id?: number;
}

export interface Photo {
  id: string;
  uploader_id: string;
  uploader_name?: string; // joined from guests
  url: string | null;
  caption: string | null;
  uploaded_at: string;
  // Binary storage (new photos)
  thumbnail_data?: Buffer | null;
  full_data?: Buffer | null;
  mime_type?: string;
}

export interface FaceBoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PhotoFaceRecord {
  id: string;
  wedding_id: number;
  photo_id: string;
  cluster_id: string | null;
  bounding_box: FaceBoundingBox;
  embedding: number[];
  confidence: number | null;
  source_width: number;
  source_height: number;
  scan_version: string;
  model_version: string;
  created_at?: string;
}

export interface FaceClusterRecord {
  id: string;
  wedding_id: number;
  representative_photo_id: string;
  representative_face_id: string | null;
  face_count: number;
  photo_count: number;
  centroid_embedding: number[];
  confidence: number;
  scan_version: string;
  model_version: string;
  created_at?: string;
  updated_at?: string;
}

export interface PersistFaceScanPayload {
  weddingId: number;
  scanVersion: string;
  modelVersion: string;
  faces: PhotoFaceRecord[];
  clusters: FaceClusterRecord[];
}

export interface WeddingInfo {
  id: number;
  bride_name: string;
  groom_name: string;
  wedding_date: string;
  wedding_time: string;
  wedding_canpoy_time: string;
  venue_name: string;
  venue_address: string;
  venue_lat: number | null;
  venue_lng: number | null;
  dress_code: string | null;
  notes: string | null;
  message: string | null;
  hero_image_url: string | null;
  stage_label: string | null;
  entrance_position: 'right' | 'bottom' | 'left' | null;
  table_scale_factor: number;
  floor_plan_elements: FloorPlanElement[];
  whatsapp_owner_confirmed: boolean;
  updated_at: string;
  is_tables_published: boolean;
  bride_bit_url: string | null;
  groom_bit_url: string | null;
  bride_paybox_url: string | null;
  groom_paybox_url: string | null;
}

// ─── API Response Types ───────────────────────────────────────

export interface ApiResponse<T = undefined> {
  success: boolean;
  data?: T;
  message?: string;
}

export interface AuthResponse {
  guest: Pick<Guest, 'id' | 'full_name' | 'table_number' | 'side' | 'role' | 'rsvp_status' | 'number_of_guests' | 'rsvp_updated_at'>;
}

// ─── Seating ──────────────────────────────────────────────────

export interface WeddingTable {
  id: string;
  table_number: number;
  label: string | null;
  capacity: number;
  pos_x: number;
  pos_y: number;
  shape: 'round' | 'square' | 'rect' | 'joined';
  orientation: 'h' | 'v' | null;
  is_closed: boolean;
  created_at: string;
}

export interface WeddingTableWithGuests extends WeddingTable {
  guests: Array<{
    id: string;
    full_name: string;
    side: 'חתן' | 'כלה' | 'שניהם' | null;
    plus_count: number;
    rsvp_status: RsvpStatus;
    number_of_guests: number;
    effective_plus_count: number;
    effective_party_size: number;
  }>;
}

export interface WeddingRequest {
  id: number;
  bride_name: string;
  groom_name: string;
  wedding_date: string;
  status: 'new' | 'confirmed' | 'cancelled';
  updated_at: string;
  phone_number: string;
  email: string;
  first_contact_sent_at: string | null;
  opened_at: string | null;
  opened_by: string | null;
  open_notes: string | null;
}

export interface FirstContactMailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface CoupleCredentials {
  full_name: string;
  side: 'חתן' | 'כלה';
  code: string;
}

export interface OpenWeddingResult {
  request: WeddingRequest;
  credentials: CoupleCredentials[];
  mailLog: {
    messageId: string;
    to: string;
    subject: string;
  };
}

// ─── Tasks ───────────────────────────────────────────────────

export type TaskStatus = 'not_started' | 'in_progress' | 'waiting' | 'completed' | 'cancelled';

export type TaskCategory =
  | 'venue' | 'photographer' | 'dj' | 'dress' | 'suit' | 'rings'
  | 'decorations' | 'invitations' | 'transportation' | 'makeup'
  | 'hair' | 'rabbi' | 'flowers' | 'food' | 'alcohol' | 'gifts'
  | 'design' | 'side_event' | 'hotel' | 'attire' | 'lighting' | 'other';

export interface WeddingTask {
  id: string;
  task_name: string;
  supplier_name: string | null;
  category: TaskCategory;
  status: TaskStatus;
  deposit: number;
  paid_amount: number;
  total_amount: number;
  /** Venue-only: price per guest plate (₪) */
  price_per_plate: number | null;
  /** Venue-only: minimum guest commitment */
  min_commitment: number | null;
  actual_guest_count: number | null;
  actual_child_count: number | null;
  price_per_child: number | null;
  due_date: string | null;
  phone: string | null;
  website: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}
