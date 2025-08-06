import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import apiService from '../../services/api';
import { Seat, Reservation } from '../../types';

const InternDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [showReservationsModal, setShowReservationsModal] = useState(false);
  const [availableSeats, setAvailableSeats] = useState<Seat[]>([]);
  const [myReservations, setMyReservations] = useState<Reservation[]>([]);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedSeat, setSelectedSeat] = useState<Seat | null>(null);
  const [timeSlot, setTimeSlot] = useState('full_day');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [validationWarnings, setValidationWarnings] = useState<string[]>([]);

  // Load user's reservations on component mount
  useEffect(() => {
    loadMyReservations();
  }, []);

  // Validate selected date whenever it changes
  useEffect(() => {
    validateSelectedDate(selectedDate);
  }, [selectedDate]);

  const validateSelectedDate = (date: string) => {
    const warnings: string[] = [];
    const selectedDateTime = new Date(date);
    const now = new Date();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Rule 1: Past dates cannot be booked
    if (selectedDateTime < today) {
      warnings.push('❌ Past dates cannot be booked');
    }

    // Rule 2: 1 hour advance booking for today
    if (selectedDateTime.toDateString() === today.toDateString()) {
      const oneHourFromNow = new Date(now.getTime() + 60 * 60 * 1000);
      const currentHour = now.getHours();
      
      if (currentHour >= 23) { // After 11 PM, too late for same-day booking
        warnings.push('⚠️ Same-day bookings must be made at least 1 hour in advance');
      } else {
        warnings.push('ℹ️ Same-day booking: Ensure it\'s at least 1 hour from now');
      }
    }

    // Rule 3: Check if user already has booking for this date
    const existingBooking = myReservations.find(
      (r: Reservation) => r.reservation_date === date && r.status === 'active'
    );
    
    if (existingBooking) {
      warnings.push(`❌ You already have seat ${existingBooking.seat_number} booked for this date (One seat per day limit)`);
    }

    setValidationWarnings(warnings);
  };

  const loadMyReservations = async () => {
    try {
      const response = await apiService.getMyReservations();
      setMyReservations(response.reservations || []);
    } catch (err) {
      console.error('Error loading reservations:', err);
    }
  };

  const loadAvailableSeats = async (date: string) => {
    setLoading(true);
    try {
      const response = await apiService.getAvailableSeats(date);
      setAvailableSeats(response.seats || []);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error loading seats');
      setAvailableSeats([]);
    } finally {
      setLoading(false);
    }
  };

  const handleBookNow = () => {
    // Pre-validate before opening modal
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const selectedDateTime = new Date(selectedDate);

    if (selectedDateTime < today) {
      setError('Cannot book seats for past dates. Please select today or a future date.');
      return;
    }

    // Check if user already has a booking for selected date
    const existingBooking = myReservations.find(
      (r: Reservation) => r.reservation_date === selectedDate && r.status === 'active'
    );

    if (existingBooking) {
      setError(`You already have seat ${existingBooking.seat_number} booked for ${formatDate(selectedDate)}. Only one seat per day is allowed.`);
      return;
    }

    setShowBookingModal(true);
    loadAvailableSeats(selectedDate);
  };

  const handleBookSeat = async () => {
    if (!selectedSeat) {
      setError('Please select a seat');
      return;
    }

    // Final client-side validation before API call
    const selectedDateTime = new Date(selectedDate);
    const now = new Date();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Rule validation with user-friendly messages
    if (selectedDateTime < today) {
      setError('❌ Cannot book seats for past dates');
      return;
    }

    if (selectedDateTime.toDateString() === today.toDateString()) {
      const oneHourFromNow = new Date(now.getTime() + 60 * 60 * 1000);
      const currentHour = now.getHours();
      
      if (currentHour >= 23) {
        setError('❌ Too late for same-day booking. Reservations must be made at least 1 hour in advance.');
        return;
      }
    }

    const existingBooking = myReservations.find(
      (r: Reservation) => r.reservation_date === selectedDate && r.status === 'active'
    );

    if (existingBooking) {
      setError(`❌ You already have seat ${existingBooking.seat_number} booked for this date. Only one seat per day is allowed.`);
      return;
    }

    setLoading(true);
    try {
      const response = await apiService.createReservation(selectedSeat.id, selectedDate, timeSlot, notes);
      
      // Show success with validation info
      setSuccess(`✅ Seat ${selectedSeat.seat_number} booked successfully for ${formatDate(selectedDate)}!`);
      
      if (response.validationsPassed) {
        console.log('✅ All validation rules passed:', response.validationsPassed);
      }
      
      setShowBookingModal(false);
      setSelectedSeat(null);
      setNotes('');
      setValidationWarnings([]);
      loadMyReservations(); // Refresh reservations
      setTimeout(() => setSuccess(''), 5000);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Error booking seat';
      setError(`❌ ${errorMessage}`);
      
      // Keep modal open so user can fix the issue
    } finally {
      setLoading(false);
    }
  };

  const handleCancelReservation = async (reservationId: number) => {
    const reservation = myReservations.find(r => r.id === reservationId);
    
    if (!reservation) return;

    // Check if it's too late to cancel (within 2 hours)
    const reservationDate = new Date(reservation.reservation_date);
    const now = new Date();
    const timeDiff = reservationDate.getTime() - now.getTime();
    const hoursDiff = timeDiff / (1000 * 3600);

    let confirmMessage = `Are you sure you want to cancel your reservation for seat ${reservation.seat_number} on ${formatDate(reservation.reservation_date)}?`;
    
    if (hoursDiff < 2 && hoursDiff > 0) {
      confirmMessage += '\n\nNote: This reservation is within 2 hours of the scheduled time.';
    }

    if (!window.confirm(confirmMessage)) return;

    try {
      await apiService.cancelReservation(reservationId);
      setSuccess(`✅ Reservation for seat ${reservation.seat_number} cancelled successfully!`);
      loadMyReservations(); // Refresh reservations
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Error cancelling reservation';
      setError(`❌ ${errorMessage}`);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'text-green-600 bg-green-100';
      case 'cancelled': return 'text-red-600 bg-red-100';
      case 'completed': return 'text-gray-600 bg-gray-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  const isDateDisabled = (date: string) => {
    const selectedDateTime = new Date(date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    return selectedDateTime < today;
  };

  const hasExistingBookingForDate = (date: string) => {
    return myReservations.some(
      (r: Reservation) => r.reservation_date === date && r.status === 'active'
    );
  };

  const activeReservations = myReservations.filter((r: Reservation) => r.status === 'active');
  const thisMonthReservations = myReservations.filter((r: Reservation) => {
    const reservationMonth = new Date(r.reservation_date).getMonth();
    const currentMonth = new Date().getMonth();
    return reservationMonth === currentMonth;
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-6">
            <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-700">Welcome, {user?.name}</span>
              <button
                onClick={logout}
                className="text-sm text-gray-500 hover:text-gray-700"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 py-6 sm:px-0">
          {/* Success/Error Messages */}
          {success && (
            <div className="mb-4 rounded-md bg-green-50 p-4 border border-green-200">
              <div className="text-sm text-green-700">{success}</div>
            </div>
          )}
          {error && (
            <div className="mb-4 rounded-md bg-red-50 p-4 border border-red-200">
              <div className="text-sm text-red-700">{error}</div>
            </div>
          )}

          {/* Validation Rules Info Box */}
          <div className="mb-6 rounded-md bg-blue-50 p-4 border border-blue-200">
            <h4 className="text-sm font-medium text-blue-900 mb-2">📋 Booking Rules</h4>
            <ul className="text-xs text-blue-800 space-y-1">
              <li>• Only one seat can be reserved per day</li>
              <li>• Reservations must be made at least 1 hour in advance</li>
              <li>• Past dates cannot be booked</li>
              <li>• Seats cannot be double-booked</li>
            </ul>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="card">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Book a Seat</h3>
              <p className="text-gray-600 mb-4">Reserve your desk for today or upcoming days</p>
              
              {/* Quick date picker in card */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Select Date
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                />
                
                {/* Validation warnings */}
                {validationWarnings.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {validationWarnings.map((warning, index) => (
                      <p key={index} className="text-xs text-amber-600">{warning}</p>
                    ))}
                  </div>
                )}
              </div>
              
              <button 
                onClick={handleBookNow}
                disabled={isDateDisabled(selectedDate) || hasExistingBookingForDate(selectedDate)}
                className="btn-primary w-full disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {hasExistingBookingForDate(selectedDate) ? 'Already Booked' : 'Book Now'}
              </button>
            </div>
            
            <div className="card">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">My Reservations</h3>
              <p className="text-gray-600 mb-4">View and manage your current bookings</p>
              <button 
                onClick={() => setShowReservationsModal(true)}
                className="btn-secondary w-full"
              >
                View Reservations ({activeReservations.length})
              </button>
            </div>
            
            <div className="card">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Quick Stats</h3>
              <div className="space-y-2">
                <p className="text-sm text-gray-600">
                  Active Reservations: <span className="font-semibold text-green-600">{activeReservations.length}</span>
                </p>
                <p className="text-sm text-gray-600">
                  This Month: <span className="font-semibold text-blue-600">{thisMonthReservations.length}</span>
                </p>
                <p className="text-sm text-gray-600">
                  Total Bookings: <span className="font-semibold text-purple-600">{myReservations.length}</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Booking Modal */}
      {showBookingModal && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-11/12 md:w-3/4 lg:w-1/2 shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Book a Seat</h3>
              
              {/* Validation Status */}
              {validationWarnings.length > 0 && (
                <div className="mb-4 rounded-md bg-amber-50 p-3 border border-amber-200">
                  <h4 className="text-sm font-medium text-amber-800 mb-1">Validation Checks:</h4>
                  {validationWarnings.map((warning, index) => (
                    <p key={index} className="text-xs text-amber-700">{warning}</p>
                  ))}
                </div>
              )}
              
              {/* Date Selection */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Select Date
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={(e) => {
                    setSelectedDate(e.target.value);
                    loadAvailableSeats(e.target.value);
                  }}
                  className="input-field"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Must be today or future date, at least 1 hour in advance
                </p>
              </div>

              {/* Time Slot Selection */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Time Slot
                </label>
                <select 
                  value={timeSlot} 
                  onChange={(e) => setTimeSlot(e.target.value)}
                  className="input-field"
                >
                  <option value="full_day">Full Day (Recommended)</option>
                  <option value="morning">Morning (9 AM - 1 PM)</option>
                  <option value="afternoon">Afternoon (1 PM - 6 PM)</option>
                </select>
              </div>

              {/* Available Seats */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Available Seats for {formatDate(selectedDate)}
                </label>
                {loading ? (
                  <div className="text-center py-4">
                    <div className="loading-spinner"></div>
                    <p className="text-sm text-gray-600 mt-2">Checking seat availability...</p>
                  </div>
                ) : availableSeats.length > 0 ? (
                  <div className="seat-grid max-h-60 overflow-y-auto border rounded-lg p-3">
                    {availableSeats.map((seat) => (
                      <div
                        key={seat.id}
                        onClick={() => setSelectedSeat(seat)}
                        className={`seat-card ${
                          selectedSeat?.id === seat.id ? 'seat-selected' : 'seat-available'
                        }`}
                      >
                        <div className="font-medium">{seat.seat_number}</div>
                        <div className="text-sm text-gray-600">{seat.location}</div>
                        {seat.area && (
                          <div className="text-xs text-gray-500">{seat.area}</div>
                        )}
                        {seat.description && (
                          <div className="text-xs text-gray-400 mt-1">{seat.description}</div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-6 bg-gray-50 rounded-lg">
                    <p className="text-gray-500">No seats available for this date</p>
                    <p className="text-xs text-gray-400 mt-1">
                      All seats may be booked or you may have an existing reservation
                    </p>
                  </div>
                )}
              </div>

              {/* Selected Seat Info */}
              {selectedSeat && (
                <div className="mb-4 p-3 bg-blue-50 rounded-lg border border-blue-200">
                  <h4 className="text-sm font-medium text-blue-900">Selected Seat:</h4>
                  <p className="text-sm text-blue-800">
                    {selectedSeat.seat_number} - {selectedSeat.location}
                    {selectedSeat.area && ` (${selectedSeat.area})`}
                  </p>
                  {selectedSeat.description && (
                    <p className="text-xs text-blue-700 mt-1">{selectedSeat.description}</p>
                  )}
                </div>
              )}

              {/* Notes */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Notes (optional)
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  className="input-field"
                  placeholder="Any special requirements or notes..."
                  maxLength={200}
                />
                <p className="text-xs text-gray-500 mt-1">{notes.length}/200 characters</p>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => {
                    setShowBookingModal(false);
                    setSelectedSeat(null);
                    setNotes('');
                    setError('');
                    setValidationWarnings([]);
                  }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  onClick={handleBookSeat}
                  disabled={!selectedSeat || loading || validationWarnings.some(w => w.includes('❌'))}
                  className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? 'Booking...' : `Book ${selectedSeat?.seat_number || 'Seat'}`}
                </button>
              </div>
              
              {/* Validation Rules Reminder */}
              <div className="mt-4 p-3 bg-gray-50 rounded-lg">
                <p className="text-xs text-gray-600 font-medium mb-1">Booking Rules:</p>
                <ul className="text-xs text-gray-500 space-y-1">
                  <li>✓ One seat per day limit</li>
                  <li>✓ Minimum 1 hour advance booking</li>
                  <li>✓ No past date bookings</li>
                  <li>✓ No double booking prevention</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reservations Modal */}
      {showReservationsModal && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-11/12 md:w-4/5 lg:w-3/4 shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <h3 className="text-lg font-medium text-gray-900 mb-4">My Reservations</h3>
              
              {myReservations.length > 0 ? (
                <div className="space-y-4 max-h-96 overflow-y-auto">
                  {myReservations.map((reservation) => (
                    <div key={reservation.id} className="reservation-card">
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <div className="flex items-center space-x-2 mb-2">
                            <h4 className="font-medium text-gray-900">
                              {reservation.seat_number}
                            </h4>
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(reservation.status)}`}>
                              {reservation.status}
                            </span>
                            {reservation.status === 'active' && new Date(reservation.reservation_date) < new Date() && (
                              <span className="px-2 py-1 rounded-full text-xs font-medium bg-orange-100 text-orange-600">
                                Overdue
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-gray-600">
                            📍 {reservation.location} {reservation.area && `• ${reservation.area}`}
                          </p>
                          <p className="text-sm text-gray-600">
                            📅 {formatDate(reservation.reservation_date)} • ⏰ {reservation.time_slot.replace('_', ' ')}
                          </p>
                          {reservation.notes && (
                            <p className="text-sm text-gray-500 mt-1">
                              📝 Notes: {reservation.notes}
                            </p>
                          )}
                          <p className="text-xs text-gray-400 mt-1">
                            Booked on {formatDate(reservation.created_at)}
                          </p>
                        </div>
                        {reservation.status === 'active' && (
                          <div className="flex flex-col space-y-2">
                            <button
                              onClick={() => handleCancelReservation(reservation.id)}
                              className="btn-danger text-sm px-3 py-1"
                            >
                              Cancel
                            </button>
                            {/* Show warning if within 2 hours */}
                            {(() => {
                              const reservationDate = new Date(reservation.reservation_date);
                              const now = new Date();
                              const timeDiff = reservationDate.getTime() - now.getTime();
                              const hoursDiff = timeDiff / (1000 * 3600);
                              
                              if (hoursDiff < 2 && hoursDiff > 0) {
                                return (
                                  <span className="text-xs text-amber-600">
                                    ⚠️ &lt;2hrs notice
                                  </span>
                                );
                              }
                              return null;
                            })()}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <p className="text-gray-500 mb-4">No reservations found.</p>
                  <button
                    onClick={() => {
                      setShowReservationsModal(false);
                      setShowBookingModal(true);
                      loadAvailableSeats(selectedDate);
                    }}
                    className="btn-primary"
                  >
                    Book Your First Seat!
                  </button>
                </div>
              )}

              <div className="flex justify-between items-center mt-6">
                <div className="text-sm text-gray-600">
                  Total: {myReservations.length} | Active: {activeReservations.length} | 
                  This Month: {thisMonthReservations.length}
                </div>
                <button
                  onClick={() => setShowReservationsModal(false)}
                  className="btn-secondary"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InternDashboard;