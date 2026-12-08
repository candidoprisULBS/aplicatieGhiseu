CREATE DATABASE IF NOT EXISTS queue_management
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_romanian_ci;

USE queue_management;

CREATE TABLE servicii (
  id INT NOT NULL AUTO_INCREMENT,
  nume VARCHAR(100) NOT NULL,
  prefix VARCHAR(5) NOT NULL,
  descriere TEXT NULL,
  activ BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (id),
  UNIQUE KEY uq_servicii_nume (nume),
  UNIQUE KEY uq_servicii_prefix (prefix)
) ENGINE=InnoDB;

CREATE TABLE ghisee (
  id INT NOT NULL AUTO_INCREMENT,
  numar_ghiseu VARCHAR(20) NOT NULL,
  serviciu_id INT NOT NULL,
  status ENUM('deschis', 'inchis') NOT NULL DEFAULT 'deschis',
  PRIMARY KEY (id),
  UNIQUE KEY uq_ghisee_numar (numar_ghiseu),
  KEY idx_ghisee_serviciu (serviciu_id),
  CONSTRAINT fk_ghisee_serviciu FOREIGN KEY (serviciu_id)
    REFERENCES servicii (id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE utilizatori (
  id INT NOT NULL AUTO_INCREMENT,
  username VARCHAR(50) NOT NULL UNIQUE,
  parola_hash VARCHAR(255) NOT NULL,
  rol ENUM('admin', 'operator') NOT NULL,
  ghiseu_id INT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_utilizatori_username (username),
  KEY idx_utilizatori_ghiseu (ghiseu_id),
  CONSTRAINT fk_utilizatori_ghiseu FOREIGN KEY (ghiseu_id)
    REFERENCES ghisee (id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE bonuri (
  id INT NOT NULL AUTO_INCREMENT,
  cod_bon VARCHAR(15) NOT NULL,
  serviciu_id INT NOT NULL,
  ghiseu_id INT NULL,
  status ENUM('in_asteptare', 'in_desfasurare', 'finalizat', 'anulat')
    NOT NULL DEFAULT 'in_asteptare',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  chemat_la TIMESTAMP NULL DEFAULT NULL,
  finalizat_la TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_bonuri_serviciu_data (serviciu_id, created_at),
  KEY idx_bonuri_coada (serviciu_id, status, created_at),
  KEY idx_bonuri_ghiseu_status (ghiseu_id, status),
  CONSTRAINT fk_bonuri_serviciu FOREIGN KEY (serviciu_id)
    REFERENCES servicii (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_bonuri_ghiseu FOREIGN KEY (ghiseu_id)
    REFERENCES ghisee (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

INSERT INTO servicii (nume, prefix, descriere, activ) VALUES
  ('Înmatriculări Auto', 'A', 'Înmatriculări și acte auto.', TRUE),
  ('Taxe și Impozite', 'B', 'Plata taxelor și consultanță fiscală.', TRUE),
  ('Eliberare Acte', 'C', 'Eliberarea documentelor și adeverințelor.', TRUE);

INSERT INTO ghisee (numar_ghiseu, serviciu_id, status) VALUES
  ('Ghișeul 1', 1, 'deschis'),
  ('Ghișeul 2', 2, 'deschis'),
  ('Ghișeul 3', 3, 'deschis');

-- Hash-urile bcrypt corespund credentialelor de test descrise în README.md.
INSERT INTO utilizatori (username, parola_hash, rol, ghiseu_id) VALUES
  ('admin', '$2a$10$G/65WqqY6G7N0XeMLNfbOeiMWXDaPZvLS2zpbEEQeDyQGzhPm3x.C', 'admin', NULL),
  ('operator1', '$2a$10$u/6O3alKzWFVCNcBrDfidO97H18pZVG48hDsX8CmVIhELzY8ZD8R6', 'operator', 1),
  ('operator2', '$2a$10$u/6O3alKzWFVCNcBrDfidO97H18pZVG48hDsX8CmVIhELzY8ZD8R6', 'operator', 2),
  ('operator3', '$2a$10$u/6O3alKzWFVCNcBrDfidO97H18pZVG48hDsX8CmVIhELzY8ZD8R6', 'operator', 3);
