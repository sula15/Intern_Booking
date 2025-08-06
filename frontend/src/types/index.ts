export interface User {
  id: number;
  name: string;
  email: string;
  role: 'intern' | 'admin';
  created_at: string;
}

export interface Seat {
  id: number;
  seat_number: string;
  location: string;
  area?: string;
  status: 'available' | 'unavailable' | 'maintenance';
  description?: string;
}

export interface Reservation {
  id: number;
  intern_id: number;
  seat_id: number;
  reservation_date: string;
  time_slot: 'morning' | 'afternoon' | 'full_day';
  status: 'active' | 'cancelled' | 'completed';
  notes?: string;
  created_at: string;
  seat_number?: string;
  location?: string;
  area?: string;
  intern_name?: string;
  intern_email?: string;
}

export interface ApiResponse<T> {
  message: string;
  data?: T;
  error?: string;
}
