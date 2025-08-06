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
