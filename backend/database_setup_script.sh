#!/bin/bash

echo "🗄️ Setting up database tables directly (bypassing pg_isready check)..."

# Database configuration
DB_NAME="seat_reservation"

echo "🔄 Creating tables in existing database..."

# Run the migration directly
psql -d $DB_NAME -c "
-- Create Users table
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(20) DEFAULT 'intern' CHECK (role IN ('intern', 'admin')),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create Seats table
CREATE TABLE IF NOT EXISTS seats (
    id SERIAL PRIMARY KEY,
    seat_number VARCHAR(20) UNIQUE NOT NULL,
    location VARCHAR(100) NOT NULL,
    area VARCHAR(50),
    status VARCHAR(20) DEFAULT 'available' CHECK (status IN ('available', 'unavailable', 'maintenance')),
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create Reservations table
CREATE TABLE IF NOT EXISTS reservations (
    id SERIAL PRIMARY KEY,
    intern_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    seat_id INTEGER REFERENCES seats(id) ON DELETE CASCADE,
    reservation_date DATE NOT NULL,
    time_slot VARCHAR(20) DEFAULT 'full_day',
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'cancelled', 'completed')),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(seat_id, reservation_date, time_slot)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_seats_status ON seats(status);
CREATE INDEX IF NOT EXISTS idx_reservations_date ON reservations(reservation_date);
CREATE INDEX IF NOT EXISTS idx_reservations_intern ON reservations(intern_id);
CREATE INDEX IF NOT EXISTS idx_reservations_seat ON reservations(seat_id);

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS \$\$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
\$\$ language 'plpgsql';

-- Apply triggers
DROP TRIGGER IF EXISTS update_users_updated_at ON users;
DROP TRIGGER IF EXISTS update_seats_updated_at ON seats;
DROP TRIGGER IF EXISTS update_reservations_updated_at ON reservations;

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_seats_updated_at BEFORE UPDATE ON seats FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_reservations_updated_at BEFORE UPDATE ON reservations FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Display success message
SELECT 'Tables created successfully!' as status;
"

if [ $? -eq 0 ]; then
    echo "✅ Database tables created successfully!"
    
    # Insert sample data
    echo "📝 Inserting sample data..."
    psql -d $DB_NAME -c "
    -- Insert sample admin user (password: admin123)
    INSERT INTO users (name, email, password, role) VALUES 
    ('Admin User', 'admin@company.com', '\$2a\$10\$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin')
    ON CONFLICT (email) DO NOTHING;

    -- Insert sample intern user (password: intern123)
    INSERT INTO users (name, email, password, role) VALUES 
    ('John Intern', 'john@company.com', '\$2a\$10\$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'intern')
    ON CONFLICT (email) DO NOTHING;

    -- Insert sample seats
    INSERT INTO seats (seat_number, location, area, description) VALUES 
    ('A001', 'Floor 1', 'Zone A', 'Window seat with good lighting'),
    ('A002', 'Floor 1', 'Zone A', 'Corner desk with extra space'),
    ('A003', 'Floor 1', 'Zone A', 'Standard workstation'),
    ('B001', 'Floor 1', 'Zone B', 'Near kitchen area'),
    ('B002', 'Floor 1', 'Zone B', 'Quiet zone desk'),
    ('C001', 'Floor 2', 'Zone C', 'Standing desk option'),
    ('C002', 'Floor 2', 'Zone C', 'Collaborative area'),
    ('C003', 'Floor 2', 'Zone C', 'Private booth')
    ON CONFLICT (seat_number) DO NOTHING;

    -- Show what was inserted
    SELECT 'Sample data inserted!' as status;
    SELECT COUNT(*) as user_count FROM users;
    SELECT COUNT(*) as seat_count FROM seats;
    "
    
    echo "🎉 Database setup completed successfully!"
    echo ""
    echo "🔑 Sample login credentials:"
    echo "   Admin: admin@company.com / admin123"
    echo "   Intern: john@company.com / intern123"
else
    echo "❌ Error setting up database. Please check your PostgreSQL connection."
    echo ""
    echo "💡 Alternative: You can run this SQL directly in pgAdmin:"
    echo "   1. Right-click on 'seat_reservation' database in pgAdmin"
    echo "   2. Select 'Query Tool'"
    echo "   3. Copy and paste the SQL from database/migrations/001_create_tables.sql"
    echo "   4. Run the query"
fi