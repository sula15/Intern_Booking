-- Insert sample admin user (password: admin123)
INSERT INTO users (name, email, password, role) VALUES 
('Admin User', 'admin@company.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin');

-- Insert sample seats
INSERT INTO seats (seat_number, location, area, description) VALUES 
('A001', 'Floor 1', 'Zone A', 'Window seat with good lighting'),
('A002', 'Floor 1', 'Zone A', 'Corner desk with extra space'),
('A003', 'Floor 1', 'Zone A', 'Standard workstation'),
('B001', 'Floor 1', 'Zone B', 'Near kitchen area'),
('B002', 'Floor 1', 'Zone B', 'Quiet zone desk'),
('C001', 'Floor 2', 'Zone C', 'Standing desk option'),
('C002', 'Floor 2', 'Zone C', 'Collaborative area'),
('C003', 'Floor 2', 'Zone C', 'Private booth');
