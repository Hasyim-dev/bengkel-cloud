const express = require('express');
const methodOverride = require('method-override');
const db = require('./db');
require('dotenv').config();

const app = express();
app.set('view engine', 'ejs');
app.use(express.urlencoded({ extended: true }));
app.use(methodOverride('_method'));
app.locals.rupiah = (num) => {
  const value = Number(num) || 0;
  return 'Rp ' + value.toLocaleString('id-ID');
};

app.locals.badgeStatus = (status) => {
  if (status === 'Selesai') return 'bg-success';
  if (status === 'Dikerjakan') return 'bg-warning text-dark';
  return 'bg-secondary';
};

// Helper agar route async tidak mematikan server saat error
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

// 1. DASHBOARD & RIWAYAT SERVIS PER PLAT NOMOR
app.get(
  '/',
  asyncHandler(async (req, res) => {
    const plateQuery = (req.query.plate || '').trim();

    const statsRes = await db.query(`
      SELECT
        COUNT(*) AS total_servis,
        COUNT(*) FILTER (WHERE status != 'Selesai') AS servis_aktif,
        COALESCE(SUM(total_cost) FILTER (WHERE status = 'Selesai'), 0) AS pendapatan
      FROM work_orders
    `);

    const lowStockRes = await db.query(`
      SELECT * FROM spareparts
      WHERE stock <= min_stock
      ORDER BY stock ASC, id ASC
    `);

    const recentOrdersRes = await db.query(`
      SELECT wo.*, v.plate_number, v.brand, v.model, c.name AS customer_name, m.name AS mechanic_name
      FROM work_orders wo
      JOIN vehicles v ON wo.vehicle_id = v.id
      JOIN customers c ON v.customer_id = c.id
      LEFT JOIN mechanics m ON wo.mechanic_id = m.id
      ORDER BY wo.id DESC
      LIMIT 6
    `);

    let historyOrders = [];
    if (plateQuery) {
      const histRes = await db.query(
        `
        SELECT wo.*, v.plate_number, v.brand, v.model, c.name AS customer_name, m.name AS mechanic_name
        FROM work_orders wo
        JOIN vehicles v ON wo.vehicle_id = v.id
        JOIN customers c ON v.customer_id = c.id
        LEFT JOIN mechanics m ON wo.mechanic_id = m.id
        WHERE LOWER(v.plate_number) LIKE LOWER($1)
        ORDER BY wo.id DESC
        `,
        [`%${plateQuery}%`]
      );
      historyOrders = histRes.rows;
    }

    res.render('dashboard', {
      page: 'dashboard',
      stats: statsRes.rows[0],
      lowStock: lowStockRes.rows,
      recentOrders: recentOrdersRes.rows,
      plateQuery,
      historyOrders,
    });
  })
);

// 2. PELANGGAN & KENDARAAN (CREATE, READ, UPDATE, DELETE)
app.get(
  '/vehicles',
  asyncHandler(async (req, res) => {
    const vehiclesRes = await db.query(`
      SELECT v.*, c.name AS owner_name, c.phone, c.address
      FROM vehicles v
      JOIN customers c ON v.customer_id = c.id
      ORDER BY v.id DESC
    `);
    res.render('vehicles', {
      page: 'vehicles',
      vehicles: vehiclesRes.rows,
      error: null,
    });
  })
);

app.post(
  '/vehicles',
  asyncHandler(async (req, res) => {
    const { name, phone, address, plate_number, brand, model, year } = req.body;
    const custRes = await db.query(
      'INSERT INTO customers (name, phone, address) VALUES ($1, $2, $3) RETURNING id',
      [name.trim(), phone.trim(), (address || '').trim()]
    );
    await db.query(
      'INSERT INTO vehicles (customer_id, plate_number, brand, model, year) VALUES ($1, $2, $3, $4, $5)',
      [
        custRes.rows[0].id,
        plate_number.trim().toUpperCase(),
        brand.trim(),
        model.trim(),
        parseInt(year, 10),
      ]
    );
    res.redirect('/vehicles');
  })
);

app.put(
  '/vehicles/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { owner_name, phone, plate_number, brand, model, year } = req.body;

    const vehRes = await db.query('SELECT customer_id FROM vehicles WHERE id = $1', [id]);
    if (vehRes.rows.length > 0) {
      await db.query('UPDATE customers SET name = $1, phone = $2 WHERE id = $3', [
        owner_name.trim(),
        phone.trim(),
        vehRes.rows[0].customer_id,
      ]);
      await db.query(
        'UPDATE vehicles SET plate_number = $1, brand = $2, model = $3, year = $4 WHERE id = $5',
        [
          plate_number.trim().toUpperCase(),
          brand.trim(),
          model.trim(),
          parseInt(year, 10),
          id,
        ]
      );
    }
    res.redirect('/vehicles');
  })
);

app.delete(
  '/vehicles/:id',
  asyncHandler(async (req, res) => {
    await db.query('DELETE FROM vehicles WHERE id = $1', [req.params.id]);
    res.redirect('/vehicles');
  })
);

// 3. SPAREPART & MEKANIK (CREATE, READ, UPDATE, DELETE)
app.get(
  '/spareparts',
  asyncHandler(async (req, res) => {
    const partsRes = await db.query('SELECT * FROM spareparts ORDER BY id ASC');
    const mechanicsRes = await db.query('SELECT * FROM mechanics ORDER BY id ASC');
    res.render('spareparts', {
      page: 'spareparts',
      parts: partsRes.rows,
      mechanics: mechanicsRes.rows,
    });
  })
);

app.post(
  '/spareparts',
  asyncHandler(async (req, res) => {
    const { code, name, stock, min_stock, price } = req.body;
    await db.query(
      'INSERT INTO spareparts (code, name, stock, min_stock, price) VALUES ($1, $2, $3, $4, $5)',
      [
        code.trim().toUpperCase(),
        name.trim(),
        parseInt(stock, 10) || 0,
        parseInt(min_stock, 10) || 5,
        parseInt(price, 10) || 0,
      ]
    );
    res.redirect('/spareparts');
  })
);

app.put(
  '/spareparts/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { name, stock, min_stock, price } = req.body;
    await db.query(
      'UPDATE spareparts SET name = $1, stock = $2, min_stock = $3, price = $4 WHERE id = $5',
      [
        name.trim(),
        parseInt(stock, 10) || 0,
        parseInt(min_stock, 10) || 5,
        parseInt(price, 10) || 0,
        id,
      ]
    );
    res.redirect('/spareparts');
  })
);

app.delete(
  '/spareparts/:id',
  asyncHandler(async (req, res) => {
    await db.query('DELETE FROM spareparts WHERE id = $1', [req.params.id]);
    res.redirect('/spareparts');
  })
);

app.post(
  '/mechanics',
  asyncHandler(async (req, res) => {
    const { name, specialty } = req.body;
    await db.query('INSERT INTO mechanics (name, specialty) VALUES ($1, $2)', [
      name.trim(),
      (specialty || 'Umum').trim(),
    ]);
    res.redirect('/spareparts');
  })
);

app.delete(
  '/mechanics/:id',
  asyncHandler(async (req, res) => {
    await db.query('DELETE FROM mechanics WHERE id = $1', [req.params.id]);
    res.redirect('/spareparts');
  })
);

// 4. WORK ORDER / SERVIS & DETAIL BIAYA
app.get(
  '/work-orders',
  asyncHandler(async (req, res) => {
    const ordersRes = await db.query(`
      SELECT wo.*, v.plate_number, v.brand, v.model, c.name AS customer_name, m.name AS mechanic_name
      FROM work_orders wo
      JOIN vehicles v ON wo.vehicle_id = v.id
      JOIN customers c ON v.customer_id = c.id
      LEFT JOIN mechanics m ON wo.mechanic_id = m.id
      ORDER BY wo.id DESC
    `);

    const itemsRes = await db.query(`
      SELECT woi.*, s.name AS part_name, s.code AS part_code
      FROM work_order_items woi
      JOIN spareparts s ON woi.sparepart_id = s.id
      ORDER BY woi.id ASC
    `);

    const itemsByOrder = {};
    for (const item of itemsRes.rows) {
      if (!itemsByOrder[item.work_order_id]) itemsByOrder[item.work_order_id] = [];
      itemsByOrder[item.work_order_id].push(item);
    }

    const vehiclesRes = await db.query(
      'SELECT v.*, c.name AS owner_name FROM vehicles v JOIN customers c ON v.customer_id = c.id ORDER BY v.plate_number ASC'
    );
    const mechanicsRes = await db.query('SELECT * FROM mechanics ORDER BY name ASC');
    const partsRes = await db.query('SELECT * FROM spareparts WHERE stock > 0 ORDER BY name ASC');

    res.render('work_orders', {
      page: 'work-orders',
      orders: ordersRes.rows,
      itemsByOrder,
      vehicles: vehiclesRes.rows,
      mechanics: mechanicsRes.rows,
      parts: partsRes.rows,
      msg: req.query.msg || null,
    });
  })
);

app.post(
  '/work-orders',
  asyncHandler(async (req, res) => {
    const { vehicle_id, mechanic_id, complaint, service_fee } = req.body;
    const fee = parseInt(service_fee, 10) || 0;
    await db.query(
      `INSERT INTO work_orders (vehicle_id, mechanic_id, complaint, status, service_fee, total_cost)
       VALUES ($1, $2, $3, 'Antri', $4, $4)`,
      [
        parseInt(vehicle_id, 10),
        mechanic_id ? parseInt(mechanic_id, 10) : null,
        complaint.trim(),
        fee,
      ]
    );
    res.redirect('/work-orders');
  })
);

app.post(
  '/work-orders/:id/status',
  asyncHandler(async (req, res) => {
    const { status } = req.body;
    await db.query('UPDATE work_orders SET status = $1 WHERE id = $2', [
      status,
      req.params.id,
    ]);
    res.redirect('/work-orders');
  })
);

app.post(
  '/work-orders/:id/add-part',
  asyncHandler(async (req, res) => {
    const orderId = parseInt(req.params.id, 10);
    const partId = parseInt(req.body.sparepart_id, 10);
    const qty = parseInt(req.body.qty, 10) || 1;

    const partRes = await db.query('SELECT price, stock FROM spareparts WHERE id = $1', [
      partId,
    ]);
    if (partRes.rows.length === 0) {
      return res.redirect('/work-orders?msg=Sparepart+tidak+ditemukan');
    }

    const part = partRes.rows[0];
    if (qty <= 0 || part.stock < qty) {
      return res.redirect('/work-orders?msg=Stok+sparepart+tidak+cukup');
    }

    const subtotal = part.price * qty;
    await db.query(
      'INSERT INTO work_order_items (work_order_id, sparepart_id, qty, subtotal) VALUES ($1, $2, $3, $4)',
      [orderId, partId, qty, subtotal]
    );
    await db.query('UPDATE spareparts SET stock = stock - $1 WHERE id = $2', [qty, partId]);
    await db.query('UPDATE work_orders SET total_cost = total_cost + $1 WHERE id = $2', [
      subtotal,
      orderId,
    ]);

    res.redirect('/work-orders');
  })
);

app.delete(
  '/work-orders/:id',
  asyncHandler(async (req, res) => {
    await db.query('DELETE FROM work_orders WHERE id = $1', [req.params.id]);
    res.redirect('/work-orders');
  })
);

// Penanganan error dasar
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send(`Terjadi kesalahan: ${err.message}`);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server bengkel berjalan di http://localhost:${PORT}`);
});