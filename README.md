# Seat Reservation System for Interns

A web-based seat reservation system that allows interns to book office desks/seats with admin management capabilities.

## Features

### For Interns
- Register and login with office email
- View available seats by date
- Book/reserve seats for specific dates
- View current and past reservations
- Cancel or modify future reservations

### For Admins
- Manage seat inventory (add/edit/delete)
- View all reservations by date or intern
- Generate seat usage reports
- Manually assign seats when needed

## Tech Stack

- **Frontend**: React with TypeScript, Tailwind CSS
- **Backend**: Node.js with Express
- **Database**: PostgreSQL
- **Authentication**: JWT-based

## Project Structure

```
seat-reservation-system/
├── backend/                 # Node.js API server
│   ├── src/
│   │   ├── controllers/     # Route handlers
│   │   ├── models/         # Database models
│   │   ├── routes/         # API routes
│   │   ├── middleware/     # Custom middleware
│   │   ├── config/         # Configuration files
│   │   └── utils/          # Utility functions
│   └── tests/              # Backend tests
├── frontend/               # React application
│   ├── src/
│   │   ├── components/     # React components
│   │   ├── pages/          # Page components
│   │   ├── hooks/          # Custom hooks
│   │   ├── services/       # API services
│   │   ├── types/          # TypeScript types
│   │   └── context/        # React context
│   └── public/             # Static assets
├── database/               # Database files
│   ├── migrations/         # SQL migration files
│   ├── seeds/              # Sample data
│   └── scripts/            # Database scripts
└── docs/                   # Documentation
```

## Getting Started

1. **Setup Project Structure**
   ```bash
   chmod +x setup.sh
   ./setup.sh
   ```

2. **Install Dependencies**
   ```bash
   chmod +x install-dependencies.sh
   ./install-dependencies.sh
   ```

3. **Database Setup**
   - Create PostgreSQL database named `seat_reservation`
   - Copy `.env.example` to `.env` in backend directory
   - Update database credentials in `backend/.env`
   - Run migrations: `cd backend && npm run migrate`

4. **Environment Configuration**
   - Backend: Copy `backend/.env.example` to `backend/.env`
   - Frontend: Copy `frontend/.env.example` to `frontend/.env`

5. **Start Development Servers**
   ```bash
   # Backend (Terminal 1)
   cd backend && npm run dev
   
   # Frontend (Terminal 2)
   cd frontend && npm start
   ```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new intern
- `POST /api/auth/login` - Login user
- `GET /api/auth/profile` - Get user profile

### Seats
- `GET /api/seats` - Get available seats
- `GET /api/seats/:date` - Get seats for specific date

### Reservations
- `GET /api/reservations/my` - Get user's reservations
- `POST /api/reservations` - Create new reservation
- `PUT /api/reservations/:id` - Update reservation
- `DELETE /api/reservations/:id` - Cancel reservation

### Admin
- `GET /api/admin/seats` - Manage all seats
- `POST /api/admin/seats` - Add new seat
- `GET /api/admin/reservations` - View all reservations
- `GET /api/admin/reports` - Generate usage reports

## Validation Rules

- Interns can only reserve one seat per day
- Seats cannot be double-booked
- Reservations must be made at least 1 hour in advance
- Past dates cannot be booked
- Only valid office email addresses can register

## Future Enhancements

- QR code check-in system
- Email/SMS notifications
- Calendar app integration
- Social media authentication
- Multi-branch support

## License

MIT License
