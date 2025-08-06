// Enhanced reservations route with stricter validation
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

// Create new reservation with enhanced validation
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

    // VALIDATION RULE 1: Past dates cannot be booked
    const reservationDate = new Date(reservation_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    if (reservationDate < today) {
      return res.status(400).json({ 
        message: 'Cannot book seats for past dates',
        rule: 'Past dates cannot be booked'
      });
    }

    // VALIDATION RULE 2: Seats must be reserved at least 1 hour in advance
    const now = new Date();
    const reservationDateTime = new Date(reservation_date);
    
    // If booking for today, check if it's at least 1 hour in advance
    if (reservationDateTime.toDateString() === today.toDateString()) {
      const oneHourFromNow = new Date(now.getTime() + 60 * 60 * 1000);
      
      // For same-day bookings, we need to check against current time
      if (now >= oneHourFromNow.setHours(oneHourFromNow.getHours() - 1)) {
        return res.status(400).json({ 
          message: 'Reservations must be made at least 1 hour in advance',
          rule: 'Minimum 1 hour advance booking required'
        });
      }
    }

    // VALIDATION RULE 3: An intern can only reserve one seat per day
    const existingReservation = await db.query(
      'SELECT id FROM reservations WHERE intern_id = $1 AND reservation_date = $2 AND status = $3',
      [intern_id, reservation_date, 'active']
    );

    if (existingReservation.rows.length > 0) {
      return res.status(400).json({ 
        message: 'You already have a reservation for this date. Only one seat per day is allowed.',
        rule: 'One seat per intern per day'
      });
    }

    // Check if seat exists and is available
    const seatCheck = await db.query(
      'SELECT status FROM seats WHERE id = $1',
      [seat_id]
    );

    if (seatCheck.rows.length === 0) {
      return res.status(404).json({ message: 'Seat not found' });
    }

    if (seatCheck.rows[0].status !== 'available') {
      return res.status(400).json({ 
        message: 'Seat is not available for booking',
        rule: 'Seat must be in available status'
      });
    }

    // VALIDATION RULE 4: Seats cannot be reserved if already booked
    const conflictCheck = await db.query(
      'SELECT id, intern_id FROM reservations WHERE seat_id = $1 AND reservation_date = $2 AND time_slot = $3 AND status = $4',
      [seat_id, reservation_date, time_slot, 'active']
    );

    if (conflictCheck.rows.length > 0) {
      // Check if it's the same user trying to book the same seat (shouldn't happen due to rule 3, but extra safety)
      if (conflictCheck.rows[0].intern_id === intern_id) {
        return res.status(400).json({ 
          message: 'You already have this seat reserved for this date and time slot',
          rule: 'Duplicate booking prevention'
        });
      }
      
      return res.status(400).json({ 
        message: 'Seat is already booked for this date and time slot',
        rule: 'No double booking allowed'
      });
    }

    // Additional validation: Check if user has too many future reservations (optional business rule)
    const futureReservationsCount = await db.query(
      'SELECT COUNT(*) as count FROM reservations WHERE intern_id = $1 AND reservation_date > $2 AND status = $3',
      [intern_id, today.toISOString().split('T')[0], 'active']
    );

    const maxFutureReservations = 5; // Business rule: max 5 future reservations
    if (parseInt(futureReservationsCount.rows[0].count) >= maxFutureReservations) {
      return res.status(400).json({ 
        message: `You can have a maximum of ${maxFutureReservations} future reservations`,
        rule: 'Maximum future reservations limit'
      });
    }

    // All validations passed - create the reservation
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

    // Log the successful reservation for audit
    console.log(`✅ Reservation created: User ${intern_id}, Seat ${seat_id}, Date ${reservation_date}`);

    res.status(201).json({
      message: 'Reservation created successfully',
      reservation: {
        ...result.rows[0],
        seat: seatDetails.rows[0]
      },
      validationsPassed: [
        'Past date check',
        'Advance booking time check', 
        'One seat per day check',
        'Double booking prevention',
        'Seat availability check'
      ]
    });
  } catch (error) {
    console.error('Reservation creation error:', error);
    res.status(500).json({ message: 'Server error during reservation' });
  }
});

// Update reservation with validation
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
      return res.status(400).json({ 
        message: 'Cannot modify cancelled or completed reservations',
        rule: 'Only active reservations can be modified'
      });
    }

    // Apply same validation rules if date is being changed
    if (reservation_date) {
      const newDate = new Date(reservation_date);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      // Past date check
      if (newDate < today) {
        return res.status(400).json({ 
          message: 'Cannot change to past dates',
          rule: 'Past dates cannot be booked'
        });
      }

      // 1 hour advance check for same day
      if (newDate.toDateString() === today.toDateString()) {
        const now = new Date();
        const oneHourFromNow = new Date(now.getTime() + 60 * 60 * 1000);
        
        if (now >= oneHourFromNow.setHours(oneHourFromNow.getHours() - 1)) {
          return res.status(400).json({ 
            message: 'Changes must be made at least 1 hour in advance',
            rule: 'Minimum 1 hour advance modification'
          });
        }
      }

      // Check for conflicts with new date (only if date is actually changing)
      if (reservation_date !== reservation.reservation_date) {
        const conflictCheck = await db.query(
          'SELECT id FROM reservations WHERE seat_id = $1 AND reservation_date = $2 AND time_slot = $3 AND status = $4 AND id != $5',
          [reservation.seat_id, reservation_date, time_slot || reservation.time_slot, 'active', id]
        );

        if (conflictCheck.rows.length > 0) {
          return res.status(400).json({ 
            message: 'Seat is already booked for the new date and time slot',
            rule: 'No double booking allowed'
          });
        }

        // Check one seat per day rule for new date
        const userConflictCheck = await db.query(
          'SELECT id FROM reservations WHERE intern_id = $1 AND reservation_date = $2 AND status = $3 AND id != $4',
          [intern_id, reservation_date, 'active', id]
        );

        if (userConflictCheck.rows.length > 0) {
          return res.status(400).json({ 
            message: 'You already have a reservation for this date',
            rule: 'One seat per intern per day'
          });
        }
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

    console.log(`✅ Reservation updated: ID ${id}, User ${intern_id}`);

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

    // Get reservation details first
    const reservationCheck = await db.query(
      'SELECT * FROM reservations WHERE id = $1 AND intern_id = $2',
      [id, intern_id]
    );

    if (reservationCheck.rows.length === 0) {
      return res.status(404).json({ message: 'Reservation not found' });
    }

    const reservation = reservationCheck.rows[0];

    if (reservation.status !== 'active') {
      return res.status(400).json({ 
        message: 'Only active reservations can be cancelled',
        rule: 'Cannot cancel non-active reservations'
      });
    }

    // Optional: Prevent cancellation too close to the reservation date
    const reservationDate = new Date(reservation.reservation_date);
    const now = new Date();
    const timeDiff = reservationDate.getTime() - now.getTime();
    const hoursDiff = timeDiff / (1000 * 3600);

    // Business rule: Can't cancel within 2 hours of reservation (optional)
    if (hoursDiff < 2 && hoursDiff > 0) {
      return res.status(400).json({ 
        message: 'Cannot cancel reservation within 2 hours of scheduled time',
        rule: 'Minimum cancellation notice required'
      });
    }

    const result = await db.query(
      'UPDATE reservations SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND intern_id = $3 RETURNING *',
      ['cancelled', id, intern_id]
    );

    console.log(`✅ Reservation cancelled: ID ${id}, User ${intern_id}`);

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