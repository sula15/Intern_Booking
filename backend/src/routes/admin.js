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
