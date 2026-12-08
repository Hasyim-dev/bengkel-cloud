-- 1. Tabel Pelanggan
CREATE TABLE IF NOT EXISTS customers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    address TEXT
);

-- 2. Tabel Kendaraan
CREATE TABLE IF NOT EXISTS vehicles (
    id SERIAL PRIMARY KEY,
    customer_id INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    plate_number VARCHAR(20) UNIQUE NOT NULL,
    brand VARCHAR(50) NOT NULL,
    model VARCHAR(50) NOT NULL,
    year INT NOT NULL
);

-- 3. Tabel Mekanik
CREATE TABLE IF NOT EXISTS mechanics (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    specialty VARCHAR(100),
    is_active BOOLEAN DEFAULT TRUE
);

-- 4. Tabel Sparepart
CREATE TABLE IF NOT EXISTS spareparts (
    id SERIAL PRIMARY KEY,
    code VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    stock INT NOT NULL DEFAULT 0,
    min_stock INT NOT NULL DEFAULT 5,
    price INT NOT NULL
);

-- 5. Tabel Work Order (Servis)
CREATE TABLE IF NOT EXISTS work_orders (
    id SERIAL PRIMARY KEY,
    vehicle_id INT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    mechanic_id INT REFERENCES mechanics(id) ON DELETE SET NULL,
    complaint TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Antri', -- Antri, Dikerjakan, Selesai
    service_fee INT NOT NULL DEFAULT 0,
    total_cost INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. Tabel Detail Sparepart per Servis
CREATE TABLE IF NOT EXISTS work_order_items (
    id SERIAL PRIMARY KEY,
    work_order_id INT NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
    sparepart_id INT NOT NULL REFERENCES spareparts(id),
    qty INT NOT NULL,
    subtotal INT NOT NULL
);

-- ================= DATA DUMMY =================
INSERT INTO customers (name, phone, address) VALUES
('Budi Santoso', '081234567890', 'Jl. Merdeka No. 12'),
('Siti Aminah', '085678901234', 'Jl. Melati No. 5'),
('Andi Pratama', '081987654321', 'Jl. Kenanga No. 28')
ON CONFLICT DO NOTHING;

INSERT INTO vehicles (customer_id, plate_number, brand, model, year) VALUES
(1, 'A 1234 XY', 'Honda', 'Vario 150', 2021),
(2, 'B 5678 ZZ', 'Yamaha', 'NMAX', 2022),
(3, 'A 9988 KL', 'Honda', 'Beat Street', 2020)
ON CONFLICT (plate_number) DO NOTHING;

INSERT INTO mechanics (name, specialty, is_active) VALUES
('Kang Dedi', 'Mesin & Injeksi', TRUE),
('Mas Rian', 'Kelistrikan & CVT', TRUE)
ON CONFLICT DO NOTHING;

INSERT INTO spareparts (code, name, stock, min_stock, price) VALUES
('SP-01', 'Oli MPX2 0.8L', 15, 5, 55000),
('SP-02', 'Kampas Rem Depan', 3, 5, 45000),
('SP-03', 'Busi NGK', 2, 4, 25000),
('SP-04', 'V-Belt Set', 8, 3, 135000)
ON CONFLICT (code) DO NOTHING;

INSERT INTO work_orders (vehicle_id, mechanic_id, complaint, status, service_fee, total_cost) VALUES
(1, 1, 'Ganti oli rutin & cek rem depan', 'Selesai', 25000, 125000),
(2, 2, 'Tarikan berat, cek CVT', 'Dikerjakan', 50000, 50000)
ON CONFLICT DO NOTHING;

INSERT INTO work_order_items (work_order_id, sparepart_id, qty, subtotal) VALUES
(1, 1, 1, 55000),
(1, 2, 1, 45000)
ON CONFLICT DO NOTHING;