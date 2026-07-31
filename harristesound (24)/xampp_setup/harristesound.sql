-- ===================================================
-- DATABASE CREATION: harristesound
-- ===================================================
CREATE DATABASE IF NOT EXISTS `harristesound` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `harristesound`;

-- ---------------------------------------------------
-- 1. Table: users
-- ---------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(100) UNIQUE,
  `password` VARCHAR(255),
  `type` ENUM('fidele', 'chorale', 'admin') DEFAULT 'fidele',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Insert Default Admin User
INSERT IGNORE INTO `users` (`id`, `name`, `email`, `password`, `type`) VALUES
(1, 'Administrateur HarristeSound', 'admin@harristesound.ci', 'admin123', 'admin');

-- ---------------------------------------------------
-- 2. Table: chorales
-- ---------------------------------------------------
CREATE TABLE IF NOT EXISTS `chorales` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nomChorale` VARCHAR(150) NOT NULL UNIQUE,
  `nomEglise` VARCHAR(150) NOT NULL,
  `ville` VARCHAR(100) DEFAULT 'Abidjan',
  `maitreChoeur` VARCHAR(100),
  `presidentEglise` VARCHAR(100),
  `telephone` VARCHAR(30) NOT NULL,
  `email` VARCHAR(100),
  `description` TEXT,
  `creationYear` INT DEFAULT 2024,
  `membersCount` INT DEFAULT 30,
  `status` ENUM('pending', 'active', 'rejected') DEFAULT 'pending',
  `paid` TINYINT(1) DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------
-- 3. Table: cantiques
-- ---------------------------------------------------
CREATE TABLE IF NOT EXISTS `cantiques` (
  `id` VARCHAR(100) PRIMARY KEY,
  `title` VARCHAR(255) NOT NULL,
  `artist` VARCHAR(150) NOT NULL,
  `album` VARCHAR(150) DEFAULT 'Cantiques Harristes',
  `category` VARCHAR(100) DEFAULT 'Cantique',
  `audioUrl` TEXT NOT NULL,
  `coverUrl` TEXT,
  `duration` INT DEFAULT 180,
  `lyrics` TEXT,
  `downloadsCount` INT DEFAULT 0,
  `likesCount` INT DEFAULT 0,
  `isPremium` TINYINT(1) DEFAULT 0,
  `choraleName` VARCHAR(150),
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
