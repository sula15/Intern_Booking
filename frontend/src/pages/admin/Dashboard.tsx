import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import apiService from '../../services/api';
import { Seat, Reservation } from '../../types';

interface AdminSeat extends Seat {
  total_reservations?: number;
  active_reservations?: number;
}

interface ReportData {
  seatUtilization: any[];
  topUsers: any[];
  dailyStats: any[];
}

const AdminDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [seats, setSeats] = useState<AdminSeat[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [reports, setReports] = useState<ReportData | null>(null);
  const [showAddSeatModal, setShowAddSeatModal] = useState(false);
  const [showSeatsModal, setShowSeatsModal] = useState(false);
  const [showReservationsModal, setShowReservationsModal] = useState(false);
  const [showReportsModal, setShowReportsModal] = useState(false);
  
  // New seat form
  const [newSeat, setNewSeat] = useState({
    seat_number: '',
    location: '',
    area: '',
    description: ''
  });
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Stats
  const [stats, setStats] = useState({
    totalSeats: 0,
    activeReservations: 0,
    todayBookings: 0,
    utilizationRate: 0
  });

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      // Load seats
      const seatsResponse = await apiService.getAdminSeats();
      setSeats(seatsResponse.seats || []);
      
      // Load reservations
      const reservationsResponse = await apiService.getAdminReservations();
      setReservations(reservationsResponse.reservations || []);
      
      // Calculate stats
      const totalSeats = seatsResponse.seats?.length || 0;
      const activeReservations = reservationsResponse.reservations?.filter((r: Reservation) => r.status === 'active').length || 0;
      const today = new Date().toISOString().split('T')[0];
      const todayBookings = reservationsResponse.reservations?.filter((r: Reservation) => 
        r.reservation_date === today && r.status === 'active'
      ).length || 0;
      const utilizationRate = totalSeats > 0 ? Math.round((todayBookings / totalSeats) * 100) : 0;
      
      setStats({
        totalSeats,
        activeReservations,
        todayBookings,
        utilizationRate
      });
      
    } catch (err) {
      setError('Error loading dashboard data');
      console.error(err);
    }
  };

  const handleAddSeat = async () => {
    if (!newSeat.seat_number || !newSeat.location) {
      setError('Seat number and location are required');
      return;
    }

    setLoading(true);
    try {
      await apiService.addSeat(newSeat);
      setSuccess('Seat added successfully!');
      setShowAddSeatModal(false);
      setNewSeat({ seat_number: '', location: '', area: '', description: '' });
      loadDashboardData();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error adding seat');
    } finally {
      setLoading(false);
    }
  };

  const loadReports = async () => {
    setLoading(true);
    try {
      const response = await apiService.getReports('month');
      setReports(response.reports);
    } catch (err) {
      setError('Error loading reports');
    } finally {
      setLoading(false);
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
      case 'available': return 'text-green-600 bg-green-100';
      case 'unavailable': return 'text-red-600 bg-red-100';
      case 'maintenance': return 'text-yellow-600 bg-yellow-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-6">
            <h1 className="text-3xl font-bold text-gray-900">Admin Dashboard</h1>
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
            <div className="mb-4 rounded-md bg-green-50 p-4">
              <div className="text-sm text-green-700">{success}</div>
            </div>
          )}
          {error && (
            <div className="mb-4 rounded-md bg-red-50 p-4">
              <div className="text-sm text-red-700">{error}</div>
            </div>
          )}

          {/* Stats Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <div className="card">
              <h3 className="text-sm font-medium text-gray-500">Total Seats</h3>
              <p className="text-2xl font-bold text-gray-900">{stats.totalSeats}</p>
            </div>
            
            <div className="card">
              <h3 className="text-sm font-medium text-gray-500">Active Reservations</h3>
              <p className="text-2xl font-bold text-blue-600">{stats.activeReservations}</p>
            </div>
            
            <div className="card">
              <h3 className="text-sm font-medium text-gray-500">Today's Bookings</h3>
              <p className="text-2xl font-bold text-green-600">{stats.todayBookings}</p>
            </div>
            
            <div className="card">
              <h3 className="text-sm font-medium text-gray-500">Utilization Rate</h3>
              <p className="text-2xl font-bold text-purple-600">{stats.utilizationRate}%</p>
            </div>
          </div>

          {/* Action Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Seat Management</h3>
              <div className="space-y-3">
                <button 
                  onClick={() => setShowAddSeatModal(true)}
                  className="btn-primary w-full"
                >
                  Add New Seat
                </button>
                <button 
                  onClick={() => setShowSeatsModal(true)}
                  className="btn-secondary w-full"
                >
                  Manage Existing Seats ({stats.totalSeats})
                </button>
              </div>
            </div>
            
            <div className="card">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Reservations & Reports</h3>
              <div className="space-y-3">
                <button 
                  onClick={() => setShowReservationsModal(true)}
                  className="btn-secondary w-full"
                >
                  View All Reservations ({stats.activeReservations})
                </button>
                <button 
                  onClick={() => {
                    setShowReportsModal(true);
                    loadReports();
                  }}
                  className="btn-secondary w-full"
                >
                  Generate Reports
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Add Seat Modal */}
      {showAddSeatModal && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-11/12 md:w-1/2 shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Add New Seat</h3>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Seat Number *
                  </label>
                  <input
                    type="text"
                    value={newSeat.seat_number}
                    onChange={(e) => setNewSeat({...newSeat, seat_number: e.target.value})}
                    className="input-field"
                    placeholder="e.g., A001"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Location *
                  </label>
                  <input
                    type="text"
                    value={newSeat.location}
                    onChange={(e) => setNewSeat({...newSeat, location: e.target.value})}
                    className="input-field"
                    placeholder="e.g., Floor 1"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Area
                  </label>
                  <input
                    type="text"
                    value={newSeat.area}
                    onChange={(e) => setNewSeat({...newSeat, area: e.target.value})}
                    className="input-field"
                    placeholder="e.g., Zone A"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Description
                  </label>
                  <textarea
                    value={newSeat.description}
                    onChange={(e) => setNewSeat({...newSeat, description: e.target.value})}
                    rows={3}
                    className="input-field"
                    placeholder="e.g., Window seat with good lighting"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={() => {
                    setShowAddSeatModal(false);
                    setNewSeat({ seat_number: '', location: '', area: '', description: '' });
                    setError('');
                  }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddSeat}
                  disabled={loading}
                  className="btn-primary disabled:opacity-50"
                >
                  {loading ? 'Adding...' : 'Add Seat'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manage Seats Modal */}
      {showSeatsModal && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-11/12 md:w-4/5 shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Manage Seats</h3>
              
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Seat
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Location
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Reservations
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {seats.map((seat) => (
                      <tr key={seat.id}>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">{seat.seat_number}</div>
                          {seat.area && <div className="text-sm text-gray-500">{seat.area}</div>}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {seat.location}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(seat.status)}`}>
                            {seat.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          Total: {seat.total_reservations || 0}, Active: {seat.active_reservations || 0}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end mt-6">
                <button
                  onClick={() => setShowSeatsModal(false)}
                  className="btn-secondary"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reservations Modal */}
      {showReservationsModal && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-11/12 md:w-4/5 shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <h3 className="text-lg font-medium text-gray-900 mb-4">All Reservations</h3>
              
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Intern
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Seat
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Date
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Time Slot
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {reservations.map((reservation) => (
                      <tr key={reservation.id}>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">{reservation.intern_name}</div>
                          <div className="text-sm text-gray-500">{reservation.intern_email}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">{reservation.seat_number}</div>
                          <div className="text-sm text-gray-500">{reservation.location}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {formatDate(reservation.reservation_date)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {reservation.time_slot.replace('_', ' ')}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(reservation.status)}`}>
                            {reservation.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end mt-6">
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

      {/* Reports Modal */}
      {showReportsModal && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-11/12 md:w-4/5 shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Usage Reports</h3>
              
              {loading ? (
                <div className="text-center py-8">
                  <div className="loading-spinner"></div>
                  <p className="mt-2 text-gray-600">Loading reports...</p>
                </div>
              ) : reports ? (
                <div className="space-y-6">
                  {/* Seat Utilization */}
                  <div>
                    <h4 className="text-md font-semibold text-gray-800 mb-3">Seat Utilization (Last 30 Days)</h4>
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Seat</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Location</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Total Bookings</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Active</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Completed</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {reports.seatUtilization.slice(0, 10).map((seat, index) => (
                            <tr key={index}>
                              <td className="px-4 py-3 text-sm font-medium text-gray-900">{seat.seat_number}</td>
                              <td className="px-4 py-3 text-sm text-gray-500">{seat.location}</td>
                              <td className="px-4 py-3 text-sm text-gray-500">{seat.total_bookings}</td>
                              <td className="px-4 py-3 text-sm text-green-600">{seat.active_bookings}</td>
                              <td className="px-4 py-3 text-sm text-blue-600">{seat.completed_bookings}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Top Users */}
                  <div>
                    <h4 className="text-md font-semibold text-gray-800 mb-3">Top Users (Last 30 Days)</h4>
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">User</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Email</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Total Reservations</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Active</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {reports.topUsers.slice(0, 10).map((user, index) => (
                            <tr key={index}>
                              <td className="px-4 py-3 text-sm font-medium text-gray-900">{user.name}</td>
                              <td className="px-4 py-3 text-sm text-gray-500">{user.email}</td>
                              <td className="px-4 py-3 text-sm text-gray-500">{user.total_reservations}</td>
                              <td className="px-4 py-3 text-sm text-green-600">{user.active_reservations}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Daily Stats */}
                  <div>
                    <h4 className="text-md font-semibold text-gray-800 mb-3">Daily Usage (Last 10 Days)</h4>
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Reservations</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Seats Used</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Unique Users</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {reports.dailyStats.slice(0, 10).map((day, index) => (
                            <tr key={index}>
                              <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                {formatDate(day.reservation_date)}
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-500">{day.total_reservations}</td>
                              <td className="px-4 py-3 text-sm text-blue-600">{day.seats_used}</td>
                              <td className="px-4 py-3 text-sm text-green-600">{day.unique_interns}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-gray-500 text-center py-8">No report data available</p>
              )}

              <div className="flex justify-end mt-6">
                <button
                  onClick={() => setShowReportsModal(false)}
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

export default AdminDashboard;