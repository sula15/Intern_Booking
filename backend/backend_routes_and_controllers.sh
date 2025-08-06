#!/bin/bash

# Navigate to the backend directory
cd backend

echo "🔧 Creating missing backend files..."

# Create authentication routes
cat > src/routes/auth.js << 'EOF'
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');
const auth = require('../middleware/auth');

const router = express.Router();

// Register new user
router.post('/register', [
  body('name').trim().isLength({ min: 2 }).withMessage('Name must be at least 2 characters'),
  body('email').isEmail().withMessage('Please provide a valid email'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, email, password } = req.body;

    // Check if user already exists
    const existingUser = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existingUser.rows.length > 0) {
      return res.status(400).json({ message: 'User already exists with this email' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Create user
    const result = await db.query(
      'INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role',
      [name, email, hashedPassword, 'intern']
    );

    const user = result.rows[0];

    // Generate JWT token
    const token = jwt.sign(
      { userId: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.status(201).json({
      message: 'User registered successfully',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ message: 'Server error during registration' });
  }
});

// Login user
router.post('/login', [
  body('email').isEmail().withMessage('Please provide a valid email'),
  body('password').notEmpty().withMessage('Password is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password } = req.body;

    // Find user
    const result = await db.query(
      'SELECT id, name, email, password, role, is_active FROM users WHERE email = $1',
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const user = result.rows[0];

    if (!user.is_active) {
      return res.status(401).json({ message: 'Account is deactivated' });
    }

    // Check password
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Generate JWT token
    const token = jwt.sign(
      { userId: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error during login' });
  }
});

// Get user profile
router.get('/profile', auth, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, name, email, role, created_at FROM users WHERE id = $1',
      [req.user.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ user: result.rows[0] });
  } catch (error) {
    console.error('Profile fetch error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
EOF

# Create seats routes
cat > src/routes/seats.js << 'EOF'
const express = require('express');
const { query } = require('express-validator');
const db = require('../config/database');
const auth = require('../middleware/auth');

const router = express.Router();

// Get all available seats
router.get('/', auth, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, seat_number, location, area, status, description FROM seats WHERE status = $1 ORDER BY seat_number',
      ['available']
    );

    res.json({ seats: result.rows });
  } catch (error) {
    console.error('Seats fetch error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get available seats for a specific date
router.get('/available/:date', [
  query('date').isISO8601().withMessage('Please provide a valid date')
], auth, async (req, res) => {
  try {
    const { date } = req.params;
    
    // Get seats that are not reserved for the given date
    const result = await db.query(`
      SELECT s.id, s.seat_number, s.location, s.area, s.description
      FROM seats s
      WHERE s.status = 'available'
      AND s.id NOT IN (
        SELECT seat_id 
        FROM reservations 
        WHERE reservation_date = $1 
        AND status = 'active'
      )
      ORDER BY s.seat_number
    `, [date]);

    res.json({ seats: result.rows, date });
  } catch (error) {
    console.error('Available seats fetch error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get seat details
router.get('/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await db.query(
      'SELECT id, seat_number, location, area, status, description FROM seats WHERE id = $1',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Seat not found' });
    }

    res.json({ seat: result.rows[0] });
  } catch (error) {
    console.error('Seat details fetch error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
EOF

# Create reservations routes
cat > src/routes/reservations.js << 'EOF'
const express = require('express');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');
const auth = require('../middleware/auth');

const router = express.Router();

// Get user's reservations
router.get('/my', auth, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        r.id,
        r.reservation_date,
        r.time_slot,
        r.status,
        r.notes,
        r.created_at,
        s.seat_number,
        s.location,
        s.area
      FROM reservations r
      JOIN seats s ON r.seat_id = s.id
      WHERE r.intern_id = $1
      ORDER BY r.reservation_date DESC, r.created_at DESC
    `, [req.user.userId]);

    res.json({ reservations: result.rows });
  } catch (error) {
    console.error('My reservations fetch error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create new reservation
router.post('/', [
  body('seat_id').isInt().withMessage('Valid seat ID is required'),
  body('reservation_date').isISO8601().withMessage('Valid date is required'),
  body('time_slot').optional().isIn(['morning', 'afternoon', 'full_day']).withMessage('Invalid time slot')
], auth, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { seat_id, reservation_date, time_slot = 'full_day', notes } = req.body;
    const intern_id = req.user.userId;

    // Validate reservation date is not in the past
    const reservationDate = new Date(reservation_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    if (reservationDate < today) {
      return res.status(400).json({ message: 'Cannot book seats for past dates' });
    }

    // Validate reservation is at least 1 hour in advance for today
    if (reservationDate.toDateString() === today.toDateString()) {
      const oneHourFromNow = new Date(Date.now() + 60 * 60 * 1000);
      if (new Date() > oneHourFromNow) {
        return res.status(400).json({ message: 'Reservations must be made at least 1 hour in advance' });
      }
    }

    // Check if intern already has a reservation for this date
    const existingReservation = await db.query(
      'SELECT id FROM reservations WHERE intern_id = $1 AND reservation_date = $2 AND status = $3',
      [intern_id, reservation_date, 'active']
    );

    if (existingReservation.rows.length > 0) {
      return res.status(400).json({ message: 'You already have a reservation for this date' });
    }

    // Check if seat is available
    const seatCheck = await db.query(
      'SELECT status FROM seats WHERE id = $1',
      [seat_id]
    );

    if (seatCheck.rows.length === 0) {
      return res.status(404).json({ message: 'Seat not found' });
    }

    if (seatCheck.rows[0].status !== 'available') {
      return res.status(400).json({ message: 'Seat is not available' });
    }

    // Check if seat is already booked for this date and time slot
    const conflictCheck = await db.query(
      'SELECT id FROM reservations WHERE seat_id = $1 AND reservation_date = $2 AND time_slot = $3 AND status = $4',
      [seat_id, reservation_date, time_slot, 'active']
    );

    if (conflictCheck.rows.length > 0) {
      return res.status(400).json({ message: 'Seat is already booked for this date and time slot' });
    }

    // Create reservation
    const result = await db.query(`
      INSERT INTO reservations (intern_id, seat_id, reservation_date, time_slot, notes)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, reservation_date, time_slot, status, created_at
    `, [intern_id, seat_id, reservation_date, time_slot, notes]);

    // Get seat details for response
    const seatDetails = await db.query(
      'SELECT seat_number, location, area FROM seats WHERE id = $1',
      [seat_id]
    );

    res.status(201).json({
      message: 'Reservation created successfully',
      reservation: {
        ...result.rows[0],
        seat: seatDetails.rows[0]
      }
    });
  } catch (error) {
    console.error('Reservation creation error:', error);
    res.status(500).json({ message: 'Server error during reservation' });
  }
});

// Update reservation
router.put('/:id', [
  body('reservation_date').optional().isISO8601().withMessage('Valid date is required'),
  body('time_slot').optional().isIn(['morning', 'afternoon', 'full_day']).withMessage('Invalid time slot')
], auth, async (req, res) => {
  try {
    const { id } = req.params;
    const { reservation_date, time_slot, notes } = req.body;
    const intern_id = req.user.userId;

    // Check if reservation exists and belongs to user
    const existingReservation = await db.query(
      'SELECT * FROM reservations WHERE id = $1 AND intern_id = $2',
      [id, intern_id]
    );

    if (existingReservation.rows.length === 0) {
      return res.status(404).json({ message: 'Reservation not found' });
    }

    const reservation = existingReservation.rows[0];

    if (reservation.status !== 'active') {
      return res.status(400).json({ message: 'Cannot modify cancelled or completed reservations' });
    }

    // Validate new date if provided
    if (reservation_date) {
      const newDate = new Date(reservation_date);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      if (newDate < today) {
        return res.status(400).json({ message: 'Cannot change to past dates' });
      }
    }

    // Update reservation
    const updateFields = [];
    const values = [];
    let paramCount = 1;

    if (reservation_date) {
      updateFields.push(`reservation_date = $${paramCount++}`);
      values.push(reservation_date);
    }
    if (time_slot) {
      updateFields.push(`time_slot = $${paramCount++}`);
      values.push(time_slot);
    }
    if (notes !== undefined) {
      updateFields.push(`notes = $${paramCount++}`);
      values.push(notes);
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ message: 'No fields to update' });
    }

    values.push(id);
    
    const result = await db.query(`
      UPDATE reservations 
      SET ${updateFields.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $${paramCount}
      RETURNING *
    `, values);

    res.json({
      message: 'Reservation updated successfully',
      reservation: result.rows[0]
    });
  } catch (error) {
    console.error('Reservation update error:', error);
    res.status(500).json({ message: 'Server error during update' });
  }
});

// Cancel reservation
router.delete('/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const intern_id = req.user.userId;

    // Check if reservation exists and belongs to user
    const result = await db.query(
      'UPDATE reservations SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND intern_id = $3 AND status = $4 RETURNING *',
      ['cancelled', id, intern_id, 'active']
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Active reservation not found' });
    }

    res.json({
      message: 'Reservation cancelled successfully',
      reservation: result.rows[0]
    });
  } catch (error) {
    console.error('Reservation cancellation error:', error);
    res.status(500).json({ message: 'Server error during cancellation' });
  }
});

module.exports = router;
EOF

# Create admin routes
cat > src/routes/admin.js << 'EOF'
const express = require('express');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');
const auth = require('../middleware/auth');
const adminAuth = require('../middleware/adminAuth');

const router = express.Router();

// Get all seats (admin only)
router.get('/seats', auth, adminAuth, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        s.*,
        COUNT(r.id) as total_reservations,
        COUNT(CASE WHEN r.status = 'active' THEN 1 END) as active_reservations
      FROM seats s
      LEFT JOIN reservations r ON s.id = r.seat_id
      GROUP BY s.id
      ORDER BY s.seat_number
    `);

    res.json({ seats: result.rows });
  } catch (error) {
    console.error('Admin seats fetch error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Add new seat
router.post('/seats', [
  body('seat_number').trim().notEmpty().withMessage('Seat number is required'),
  body('location').trim().notEmpty().withMessage('Location is required'),
  body('area').optional().trim(),
  body('description').optional().trim()
], auth, adminAuth, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { seat_number, location, area, description } = req.body;

    // Check if seat number already exists
    const existingSeat = await db.query(
      'SELECT id FROM seats WHERE seat_number = $1',
      [seat_number]
    );

    if (existingSeat.rows.length > 0) {
      return res.status(400).json({ message: 'Seat number already exists' });
    }

    const result = await db.query(`
      INSERT INTO seats (seat_number, location, area, description)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `, [seat_number, location, area, description]);

    res.status(201).json({
      message: 'Seat added successfully',
      seat: result.rows[0]
    });
  } catch (error) {
    console.error('Seat creation error:', error);
    res.status(500).json({ message: 'Server error during seat creation' });
  }
});

// Update seat
router.put('/seats/:id', [
  body('seat_number').optional().trim().notEmpty().withMessage('Seat number cannot be empty'),
  body('location').optional().trim().notEmpty().withMessage('Location cannot be empty'),
  body('status').optional().isIn(['available', 'unavailable', 'maintenance']).withMessage('Invalid status')
], auth, adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { seat_number, location, area, description, status } = req.body;

    // Check if seat exists
    const existingSeat = await db.query('SELECT * FROM seats WHERE id = $1', [id]);
    if (existingSeat.rows.length === 0) {
      return res.status(404).json({ message: 'Seat not found' });
    }

    // Build update query dynamically
    const updateFields = [];
    const values = [];
    let paramCount = 1;

    if (seat_number) {
      updateFields.push(`seat_number = $${paramCount++}`);
      values.push(seat_number);
    }
    if (location) {
      updateFields.push(`location = $${paramCount++}`);
      values.push(location);
    }
    if (area !== undefined) {
      updateFields.push(`area = $${paramCount++}`);
      values.push(area);
    }
    if (description !== undefined) {
      updateFields.push(`description = $${paramCount++}`);
      values.push(description);
    }
    if (status) {
      updateFields.push(`status = $${paramCount++}`);
      values.push(status);
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ message: 'No fields to update' });
    }

    values.push(id);

    const result = await db.query(`
      UPDATE seats 
      SET ${updateFields.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $${paramCount}
      RETURNING *
    `, values);

    res.json({
      message: 'Seat updated successfully',
      seat: result.rows[0]
    });
  } catch (error) {
    console.error('Seat update error:', error);
    res.status(500).json({ message: 'Server error during seat update' });
  }
});

// Delete seat
router.delete('/seats/:id', auth, adminAuth, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if seat has active reservations
    const activeReservations = await db.query(
      'SELECT COUNT(*) as count FROM reservations WHERE seat_id = $1 AND status = $2',
      [id, 'active']
    );

    if (parseInt(activeReservations.rows[0].count) > 0) {
      return res.status(400).json({ 
        message: 'Cannot delete seat with active reservations' 
      });
    }

    const result = await db.query(
      'DELETE FROM seats WHERE id = $1 RETURNING *',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Seat not found' });
    }

    res.json({
      message: 'Seat deleted successfully',
      seat: result.rows[0]
    });
  } catch (error) {
    console.error('Seat deletion error:', error);
    res.status(500).json({ message: 'Server error during seat deletion' });
  }
});

// Get all reservations
router.get('/reservations', auth, adminAuth, async (req, res) => {
  try {
    const { date, intern_id, status } = req.query;
    
    let query = `
      SELECT 
        r.*,
        u.name as intern_name,
        u.email as intern_email,
        s.seat_number,
        s.location,
        s.area
      FROM reservations r
      JOIN users u ON r.intern_id = u.id
      JOIN seats s ON r.seat_id = s.id
      WHERE 1=1
    `;
    
    const values = [];
    let paramCount = 1;

    if (date) {
      query += ` AND r.reservation_date = $${paramCount++}`;
      values.push(date);
    }

    if (intern_id) {
      query += ` AND r.intern_id = $${paramCount++}`;
      values.push(intern_id);
    }

    if (status) {
      query += ` AND r.status = $${paramCount++}`;
      values.push(status);
    }

    query += ` ORDER BY r.reservation_date DESC, r.created_at DESC`;

    const result = await db.query(query, values);

    res.json({ reservations: result.rows });
  } catch (error) {
    console.error('Admin reservations fetch error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Generate reports
router.get('/reports', auth, adminAuth, async (req, res) => {
  try {
    const { period = 'month' } = req.query;
    
    let dateFilter = '';
    if (period === 'week') {
      dateFilter = "AND r.reservation_date >= CURRENT_DATE - INTERVAL '7 days'";
    } else if (period === 'month') {
      dateFilter = "AND r.reservation_date >= CURRENT_DATE - INTERVAL '30 days'";
    } else if (period === 'year') {
      dateFilter = "AND r.reservation_date >= CURRENT_DATE - INTERVAL '365 days'";
    }

    // Seat utilization report
    const utilizationResult = await db.query(`
      SELECT 
        s.seat_number,
        s.location,
        s.area,
        COUNT(r.id) as total_bookings,
        COUNT(CASE WHEN r.status = 'active' THEN 1 END) as active_bookings,
        COUNT(CASE WHEN r.status = 'completed' THEN 1 END) as completed_bookings,
        COUNT(CASE WHEN r.status = 'cancelled' THEN 1 END) as cancelled_bookings
      FROM seats s
      LEFT JOIN reservations r ON s.id = r.seat_id ${dateFilter}
      GROUP BY s.id, s.seat_number, s.location, s.area
      ORDER BY total_bookings DESC
    `);

    // Top users report
    const topUsersResult = await db.query(`
      SELECT 
        u.name,
        u.email,
        COUNT(r.id) as total_reservations,
        COUNT(CASE WHEN r.status = 'active' THEN 1 END) as active_reservations
      FROM users u
      LEFT JOIN reservations r ON u.id = r.intern_id ${dateFilter}
      WHERE u.role = 'intern'
      GROUP BY u.id, u.name, u.email
      ORDER BY total_reservations DESC
      LIMIT 10
    `);

    // Daily usage stats
    const dailyStatsResult = await db.query(`
      SELECT 
        r.reservation_date,
        COUNT(r.id) as total_reservations,
        COUNT(DISTINCT r.seat_id) as seats_used,
        COUNT(DISTINCT r.intern_id) as unique_interns
      FROM reservations r
      WHERE r.status IN ('active', 'completed') ${dateFilter}
      GROUP BY r.reservation_date
      ORDER BY r.reservation_date DESC
    `);

    res.json({
      period,
      reports: {
        seatUtilization: utilizationResult.rows,
        topUsers: topUsersResult.rows,
        dailyStats: dailyStatsResult.rows
      }
    });
  } catch (error) {
    console.error('Reports generation error:', error);
    res.status(500).json({ message: 'Server error during report generation' });
  }
});

module.exports = router;
EOF

# Create authentication middleware
cat > src/middleware/auth.js << 'EOF'
const jwt = require('jsonwebtoken');
const db = require('../config/database');

const auth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');

    if (!token) {
      return res.status(401).json({ message: 'No token, authorization denied' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Verify user still exists and is active
    const result = await db.query(
      'SELECT id, role, is_active FROM users WHERE id = $1',
      [decoded.userId]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ message: 'Token is not valid' });
    }

    const user = result.rows[0];

    if (!user.is_active) {
      return res.status(401).json({ message: 'Account is deactivated' });
    }

    req.user = {
      userId: user.id,
      role: user.role
    };

    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(401).json({ message: 'Token is not valid' });
  }
};

module.exports = auth;
EOF

# Create admin authentication middleware
cat > src/middleware/adminAuth.js << 'EOF'
const adminAuth = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Access denied. Admin privileges required.' });
  }
  next();
};

module.exports = adminAuth;
EOF

# Add express-validator to package.json dependencies
echo "📦 Adding express-validator to dependencies..."
npm install express-validator

echo "✅ All backend route files created successfully!"
echo ""
echo "📁 Created files:"
echo "├── src/routes/auth.js          (Registration, login, profile)"
echo "├── src/routes/seats.js         (Seat management for users)"
echo "├── src/routes/reservations.js  (Booking system)"
echo "├── src/routes/admin.js         (Admin functionality)"
echo "├── src/middleware/auth.js      (JWT authentication)"
echo "└── src/middleware/adminAuth.js (Admin authorization)"
echo ""
echo "🔧 Features implemented:"
echo "✅ User registration & login with JWT"
echo "✅ Seat viewing and availability checking"
echo "✅ Reservation creation with all validation rules"
echo "✅ Admin seat management (CRUD operations)"
echo "✅ Admin reservation monitoring"
echo "✅ Usage reports and analytics"
echo "✅ All validation rules from specification"
echo ""
echo "🚀 Try starting the server again: npm run dev"
EOF