-- ============================================================================
-- Hotel Management System - Seed Data
-- Run AFTER schema.sql:  mysql -u <user> -p < seed.sql
--
-- Default credentials (passwords are bcrypt-hashed):
--   Admin user:    admin@hms.com   / Admin@123
--   Sample customer: customer@hms.com / Customer@123
--   Second customer: rahul@hms.com    / Customer@123
-- ============================================================================

USE hotel_management;

SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE reviews;
TRUNCATE TABLE payments;
TRUNCATE TABLE bookings;
TRUNCATE TABLE rooms;
TRUNCATE TABLE hotels;
TRUNCATE TABLE users;
SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------------------
-- Users (1 admin + 2 customers)
-- ---------------------------------------------------------------------------
INSERT INTO users (user_id, name, email, password, phone, role, is_active) VALUES
(1, 'Anita Verma', 'admin@hms.com', '$2a$10$NPgsX2mmjdv/5g7oLc0oNusOfqzqLnnRjZ7RJZ3yGeDWBNNGAzMQO', '+919876001001', 'admin', 1),
(2, 'Rohan Mehta', 'customer@hms.com', '$2a$10$EPg3leef42Du8OJZB4zbAO5Vr8vYA8Zo.utOuTvBut6wSAQuYy0R6', '+919876002002', 'customer', 1),
(3, 'Priya Sharma', 'rahul@hms.com', '$2a$10$aNB4m5t59iCvjzSKaZfXxOwhS/AymP05VUD1v7YMPjkBzlo9Tb4MC', '+919876003003', 'customer', 1);

-- ---------------------------------------------------------------------------
-- Hotels (3)
-- ---------------------------------------------------------------------------
INSERT INTO hotels (hotel_id, name, city, address, description, star_rating, image_url, created_by) VALUES
(1, 'Grand Horizon', 'Mumbai', 'Marine Drive, Mumbai, Maharashtra', 'Luxury 5-star property overlooking the Arabian Sea with rooftop infinity pool, spa and fine-dining restaurants.', 5, 'https://picsum.photos/seed/hotel1/900/600', 1),
(2, 'Azure Bay Resort', 'Goa', 'Baga Beach Road, North Goa', 'Beachfront resort with private cabanas, water sports and an all-day beach club.', 4, 'https://picsum.photos/seed/hotel2/900/600', 1),
(3, 'Royal Heritage Palace', 'Udaipur', 'City Palace Road, Udaipur, Rajasthan', 'Heritage palace hotel offering regal suites, courtyard gardens and traditional Rajasthani hospitality.', 4, 'https://picsum.photos/seed/hotel3/900/600', 1);

-- ---------------------------------------------------------------------------
-- Rooms (8)
-- ---------------------------------------------------------------------------
INSERT INTO rooms (room_id, hotel_id, room_number, room_type, price_per_night, capacity, status, image_url) VALUES
(1, 1, '101', 'Single',  2500.00, 1, 'Available',   'https://picsum.photos/seed/room101/600/400'),
(2, 1, '102', 'Double',  4000.00, 2, 'Available',   'https://picsum.photos/seed/room102/600/400'),
(3, 1, '103', 'Deluxe',  6500.00, 3, 'Available',   'https://picsum.photos/seed/room103/600/400'),
(4, 1, '104', 'Suite',   9500.00, 4, 'Available',   'https://picsum.photos/seed/room104/600/400'),
(5, 2, '201', 'Single',  3000.00, 1, 'Available',   'https://picsum.photos/seed/room201/600/400'),
(6, 2, '202', 'Deluxe',  7200.00, 3, 'Maintenance', 'https://picsum.photos/seed/room202/600/400'),
(7, 3, '301', 'Double',  4500.00, 2, 'Available',   'https://picsum.photos/seed/room301/600/400'),
(8, 3, '302', 'Suite',  11000.00, 4, 'Available',   'https://picsum.photos/seed/room302/600/400');

-- ---------------------------------------------------------------------------
-- Sample historical booking + payment + review (so reports show data)
-- ---------------------------------------------------------------------------
INSERT INTO bookings (booking_id, user_id, room_id, check_in_date, check_out_date, status, total_amount, created_at) VALUES
(1, 2, 1, DATE_SUB(CURDATE(), INTERVAL 45 DAY), DATE_SUB(CURDATE(), INTERVAL 42 DAY), 'CheckedOut', 7500.00, DATE_SUB(NOW(), INTERVAL 50 DAY)),
(2, 3, 7, DATE_SUB(CURDATE(), INTERVAL 20 DAY), DATE_SUB(CURDATE(), INTERVAL 17 DAY), 'CheckedOut', 13500.00, DATE_SUB(NOW(), INTERVAL 25 DAY));

INSERT INTO payments (booking_id, amount, payment_method, payment_status, transaction_ref, paid_at) VALUES
(1, 7500.00,  'Card',       'Success', 'TXN-SEED-000001', DATE_SUB(NOW(), INTERVAL 49 DAY)),
(2, 13500.00, 'NetBanking', 'Success', 'TXN-SEED-000002', DATE_SUB(NOW(), INTERVAL 24 DAY));

INSERT INTO reviews (user_id, hotel_id, rating, comment, created_at) VALUES
(2, 1, 5, 'Amazing ocean views and exceptional service. The rooftop pool is a must!', DATE_SUB(NOW(), INTERVAL 40 DAY)),
(3, 3, 4, 'Beautiful heritage property. Rooms are spacious and the courtyard is lovely.', DATE_SUB(NOW(), INTERVAL 15 DAY));

-- Quick sanity check
SELECT (SELECT COUNT(*) FROM users)    AS users_count,
       (SELECT COUNT(*) FROM hotels)   AS hotels_count,
       (SELECT COUNT(*) FROM rooms)    AS rooms_count,
       (SELECT COUNT(*) FROM bookings) AS bookings_count;
