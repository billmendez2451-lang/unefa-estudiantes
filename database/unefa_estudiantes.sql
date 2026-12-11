-- ============================================================================
-- Base de Datos: unefa_estudiantes
-- Tema: Registro y control de estudiantes de la UNEFA (7ma Etapa de Diseño)
-- Motor: MySQL / MariaDB (XAMPP)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS unefa_estudiantes
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE unefa_estudiantes;

-- ----------------------------------------------------------------------------
-- 1. Tabla de profesores (acceso exclusivo al sistema)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS profesores (
  id_profesor INT AUTO_INCREMENT PRIMARY KEY,
  usuario VARCHAR(50) NOT NULL UNIQUE,
  contrasena VARCHAR(255) NOT NULL,
  nombre_completo VARCHAR(120) NOT NULL,
  fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 2. Tabla de carreras de la UNEFA
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS carreras (
  id_carrera INT AUTO_INCREMENT PRIMARY KEY,
  nombre_carrera VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB;

INSERT IGNORE INTO carreras (nombre_carrera) VALUES
  ('Ingeniería'),
  ('Enfermería'),
  ('Administración'),
  ('ADC de Diseño de Sistemas');

-- ----------------------------------------------------------------------------
-- 3. Tabla de estudiantes (Datos solicitados: Carrera, Cédula, Nombre)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS estudiantes (
  id_estudiante INT AUTO_INCREMENT PRIMARY KEY,
  cedula VARCHAR(20) NOT NULL UNIQUE,
  nombre VARCHAR(120) NOT NULL,
  id_carrera INT NOT NULL,
  estado ENUM('Activo', 'Inactivo') NOT NULL DEFAULT 'Activo',
  fecha_registro TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_estudiantes_carrera
    FOREIGN KEY (id_carrera) REFERENCES carreras(id_carrera)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 4. Tabla histórico (para el requerimiento: "Consultar el histórico")
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS historico (
  id_historico INT AUTO_INCREMENT PRIMARY KEY,
  id_estudiante INT NULL,
  cedula VARCHAR(20) NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  carrera VARCHAR(100) NOT NULL,
  accion ENUM('REGISTRO', 'MODIFICACION', 'ELIMINACION', 'CONSULTA', 'IMPRESION') NOT NULL,
  realizado_por VARCHAR(50) NOT NULL,
  observacion VARCHAR(255) NULL,
  fecha_hora DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_historico_estudiante
    FOREIGN KEY (id_estudiante) REFERENCES estudiantes(id_estudiante)
    ON UPDATE CASCADE
    ON DELETE SET NULL
) ENGINE=InnoDB;
