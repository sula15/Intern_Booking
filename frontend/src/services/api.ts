const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

class ApiService {
  private getAuthHeaders() {
    const token = localStorage.getItem('token');
    return {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    };
  }

  private async handleResponse(response: Response) {
    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'An error occurred' }));
      throw new Error(error.message || `HTTP ${response.status}`);
    }
    return response.json();
  }

  // Auth endpoints
  async login(email: string, password: string) {
    const response = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    return this.handleResponse(response);
  }

  async register(name: string, email: string, password: string) {
    const response = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    return this.handleResponse(response);
  }

  // Seats endpoints
  async getSeats() {
    const response = await fetch(`${API_URL}/seats`, {
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(response);
  }

  async getAvailableSeats(date: string) {
    const response = await fetch(`${API_URL}/seats/available/${date}`, {
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(response);
  }

  // Reservations endpoints
  async getMyReservations() {
    const response = await fetch(`${API_URL}/reservations/my`, {
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(response);
  }

  async createReservation(seatId: number, date: string, timeSlot: string, notes?: string) {
    const response = await fetch(`${API_URL}/reservations`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify({
        seat_id: seatId,
        reservation_date: date,
        time_slot: timeSlot,
        notes,
      }),
    });
    return this.handleResponse(response);
  }

  async cancelReservation(reservationId: number) {
    const response = await fetch(`${API_URL}/reservations/${reservationId}`, {
      method: 'DELETE',
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(response);
  }

  // Admin endpoints
  async getAdminSeats() {
    const response = await fetch(`${API_URL}/admin/seats`, {
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(response);
  }

  async addSeat(seatData: any) {
    const response = await fetch(`${API_URL}/admin/seats`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify(seatData),
    });
    return this.handleResponse(response);
  }

  async getAdminReservations(filters?: any) {
    const queryParams = filters ? `?${new URLSearchParams(filters)}` : '';
    const response = await fetch(`${API_URL}/admin/reservations${queryParams}`, {
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(response);
  }

  async getReports(period: string = 'month') {
    const response = await fetch(`${API_URL}/admin/reports?period=${period}`, {
      headers: this.getAuthHeaders(),
    });
    return this.handleResponse(response);
  }
}

export default new ApiService();
