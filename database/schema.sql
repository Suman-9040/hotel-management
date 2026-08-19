-- ============================================================================
-- Hotel Management System - Database Schema (MySQL)
-- Run with:  mysql -u <user> -p < schema.sql
-- ============================================================================

CREATE DATABASE IF NOT EXISTS hotel_management
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE hotel_management;

-- ---------------------------------------------------------------------------
-- users: system users (customers + admins)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  user_id     INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(100)  NOT NULL,
  email       VARCHAR(255)  NOT NULL UNIQUE,
  password    VARCHAR(255)  NOT NULL COMMENT 'bcrypt hash',
  phone       VARCHAR(20)   NULL,
  role        ENUM('customer','admin') NOT NULL DEFAULT 'customer',
  is_active   TINYINT(1)    NOT NULL DEFAULT 1 COMMENT '1=active, 0=deactivated',
  created_at  TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_email (email),
  INDEX idx_users_role (role)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- hotels
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS hotels (
  hotel_id     INT AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(150) NOT NULL,
  city         VARCHAR(100) NOT NULL,
  address      VARCHAR(255) NULL,
  description  TEXT         NULL,
  star_rating  TINYINT      NOT NULL DEFAULT 3 COMMENT '1-5 stars',
  image_url    VARCHAR(500) NULL,
  created_by   INT          NULL COMMENT 'admin user who created the hotel',
  created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_hotels_created_by FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE SET NULL,
  INDEX idx_hotels_city (city),
  INDEX idx_hotels_star_rating (star_rating)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- rooms
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rooms (
  room_id         INT AUTO_INCREMENT PRIMARY KEY,
  hotel_id        INT NOT NULL,
  room_number     VARCHAR(20) NOT NULL,
  room_type       ENUM('Single','Double','Deluxe','Suite') NOT NULL DEFAULT 'Single',
  price_per_night DECIMAL(10,2) NOT NULL,
  capacity        TINYINT      NOT NULL DEFAULT 1,
  status          ENUM('Available','Booked','Maintenance') NOT NULL DEFAULT 'Available',
  image_url       VARCHAR(500) NULL,
  CONSTRAINT fk_rooms_hotel FOREIGN KEY (hotel_id) REFERENCES hotels(hotel_id) ON DELETE CASCADE,
  INDEX idx_rooms_hotel (hotel_id),
  INDEX idx_rooms_type (room_type),
  INDEX idx_rooms_status (status),
  UNIQUE KEY uq_rooms_hotel_number (hotel_id, room_number)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- bookings
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bookings (
  booking_id     INT AUTO_INCREMENT PRIMARY KEY,
  user_id        INT NOT NULL,
  room_id        INT NOT NULL,
  check_in_date  DATE NOT NULL,
  check_out_date DATE NOT NULL,
  status         ENUM('Pending','Confirmed','CheckedIn','CheckedOut','Cancelled') NOT NULL DEFAULT 'Pending',
  total_amount   DECIMAL(10,2) NOT NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_bookings_room FOREIGN KEY (room_id) REFERENCES rooms(room_id),
  CONSTRAINT chk_bookings_dates CHECK (check_out_date > check_in_date),
  INDEX idx_bookings_user (user_id),
  INDEX idx_bookings_room (room_id),
  INDEX idx_bookings_status (status),
  INDEX idx_bookings_dates (check_in_date, check_out_date)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- payments
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
  payment_id      INT AUTO_INCREMENT PRIMARY KEY,
  booking_id      INT NOT NULL,
  amount          DECIMAL(10,2) NOT NULL,
  payment_method  ENUM('Card','UPI','NetBanking') NOT NULL,
  payment_status  ENUM('Pending','Success','Failed') NOT NULL DEFAULT 'Pending',
  transaction_ref VARCHAR(100) UNIQUE NULL,
  paid_at         TIMESTAMP NULL,
  CONSTRAINT fk_payments_booking FOREIGN KEY (booking_id) REFERENCES bookings(booking_id) ON DELETE CASCADE,
  INDEX idx_payments_booking (booking_id),
  INDEX idx_payments_status (payment_status)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- reviews
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reviews (
  review_id  INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  hotel_id   INT NOT NULL,
  rating     TINYINT NOT NULL COMMENT '1-5',
  comment    TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_reviews_user  FOREIGN KEY (user_id)  REFERENCES users(user_id)  ON DELETE CASCADE,
  CONSTRAINT fk_reviews_hotel FOREIGN KEY (hotel_id) REFERENCES hotels(hotel_id) ON DELETE CASCADE,
  CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5),
  UNIQUE KEY uq_reviews_user_hotel (user_id, hotel_id),
  INDEX idx_reviews_user (user_id),
  INDEX idx_reviews_hotel (hotel_id)
) ENGINE=InnoDB;
