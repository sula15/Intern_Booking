#!/bin/bash

echo "📦 Installing backend dependencies..."
cd backend && npm install

echo "📦 Installing frontend dependencies..."
cd ../frontend && npm install

echo "🎨 Setting up Tailwind CSS..."
npx tailwindcss init -p

echo "✅ All dependencies installed!"
echo "📝 Next steps:"
echo "1. Copy .env.example to .env in both backend and frontend directories"
echo "2. Update database credentials in backend/.env"
echo "3. Create PostgreSQL database: 'seat_reservation'"
echo "4. Run database migrations: cd backend && npm run migrate"
echo "5. Start backend: cd backend && npm run dev"
echo "6. Start frontend: cd frontend && npm start"
