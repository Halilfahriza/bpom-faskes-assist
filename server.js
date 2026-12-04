const express = require('express');
const cors = require('cors');
const path = require('path');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

db.init();

app.use(cors({
    origin: true,
    credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
    store: new SQLiteStore({ db: 'sessions.db', dir: __dirname }),
    name: 'sid',
    secret: 'bpom-kawe-secret-key-2024',
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
        secure: false,
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000,
        sameSite: 'lax',
        path: '/'
    }
}));

// Debug middleware to log session id on each request (remove in production)
app.use((req, _res, next) => {
    if (req.path.startsWith('/api')) {
        console.log('[REQ]', req.method, req.path, 'sid=', req.sessionID, 'adminId=', req.session.adminId);
    }
    next();
});

// Authentication middleware
const requireAuth = (req, res, next) => {
    if (req.session && req.session.adminId) {
        return next();
    }
    return res.status(401).json({ error: 'Unauthorized. Please login.' });
};

// Authentication routes
app.post('/api/auth/login', async (req, res) => {
    console.log('[LOGIN_ATTEMPT] body=', req.body, 'sid=', req.sessionID);
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            console.log('[LOGIN_FAIL] missing email/password');
            return res.status(400).json({ error: 'Email dan password wajib diisi.' });
        }
        const admin = await db.getAdminByEmail(email);
        if (!admin) {
            console.log('[LOGIN_FAIL] admin not found for email', email);
            return res.status(401).json({ error: 'Email atau password salah.' });
        }
        const isValidPassword = await db.verifyAdminPassword(password, admin.password);
        if (!isValidPassword) {
            console.log('[LOGIN_FAIL] invalid password for email', email);
            return res.status(401).json({ error: 'Email atau password salah.' });
        }
        // Set session
        req.session.adminId = admin.id;
        req.session.email = admin.email;
        req.session.fullName = admin.full_name;
        console.log('[LOGIN_SUCCESS] set session fields', { sid: req.sessionID, adminId: admin.id });
        req.session.save(err => {
            if (err) {
                console.error('[LOGIN_ERROR] session save failed', err);
                return res.status(500).json({ error: 'Gagal menyimpan session.' });
            }
            console.log('[LOGIN_PERSISTED] sid=', req.sessionID);
            res.json({
                message: 'Login berhasil.',
                admin: { id: admin.id, email: admin.email, fullName: admin.full_name }
            });
        });
    } catch (err) {
        console.error('[LOGIN_EXCEPTION]', err);
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/auth/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ error: 'Gagal logout.' });
        }
        res.json({ message: 'Logout berhasil.' });
    });
});

app.get('/api/auth/check', (req, res) => {
    console.log('[AUTH_CHECK] sid=', req.sessionID, 'adminId=', req.session.adminId);
    if (req.session && req.session.adminId) {
        return res.json({
            authenticated: true,
            admin: { id: req.session.adminId, email: req.session.email, fullName: req.session.fullName }
        });
    }
    res.json({ authenticated: false });
});

// Debug endpoints
app.get('/api/debug/session', (req, res) => {
    res.json({ sid: req.sessionID, session: req.session });
});
app.get('/api/debug/ping', (_req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// Test endpoint to verify admin exists
app.get('/api/test-admin', async (req, res) => {
    try {
        const admin = await db.getAdminByEmail('admin@assist.id');
        res.json({ exists: !!admin, admin: admin ? { email: admin.email, name: admin.full_name } : null });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/dashboard-data/:year', requireAuth, async (req, res) => {
    try {
        const { year } = req.params;
        if (!/^\d{4}$/.test(year)) {
            return res.status(400).json({ error: 'Format tahun tidak valid.' });
        }
        const data = await db.getMonthlyRegistrationData(year);
        res.json(data);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/stats/category', requireAuth, async (req, res) => {
    try {
        const data = await db.getCategoryStats();
        res.json(data);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
app.get('/api/products', requireAuth, async (req, res) => {
    try {
        const products = await db.getAllProducts();
        res.json(products);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
app.get('/api/products/obat', requireAuth, async (req, res) => {
    try {
        const obat = await db.getAllObat();
        res.json(obat);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
app.get('/api/products/alkes', requireAuth, async (req, res) => {
    try {
        const alkes = await db.getAllAlkes();
        res.json(alkes);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
app.get('/api/products/:id', requireAuth, async (req, res) => {
    try {
        const product = await db.getProductById(req.params.id);
        if (product) {
            res.json(product);
        } else {
            res.status(404).json({ message: 'Product not found' });
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
app.post('/api/products', requireAuth, async (req, res) => {
    try {
        const newProduct = await db.createProduct(req.body);
        res.status(201).json(newProduct);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
app.put('/api/products/:id', requireAuth, async (req, res) => {
    try {
        const updatedProduct = await db.updateProduct(req.params.id, req.body);
        if (updatedProduct) {
             res.json(updatedProduct);
        } else {
             res.status(404).json({ message: 'Product not found' });
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
app.delete('/api/products/:id', requireAuth, async (req, res) => {
    try {
        await db.deleteProduct(req.params.id);
        res.status(204).send();
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Public routes - login page only
app.get('/login.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'login.html'));
});

// Root route - redirect to dashboard if authenticated, otherwise to login
app.get('/', (req, res) => {
    console.log('Root route accessed. Session:', req.session);
    console.log('AdminId:', req.session?.adminId);
    
    if (req.session && req.session.adminId) {
        console.log('Serving index.html to authenticated user');
        res.sendFile(path.join(__dirname, 'index.html'));
    } else {
        console.log('Redirecting to login - not authenticated');
        res.redirect('/login.html');
    }
});

// Serve static files (CSS, JS, images, etc.)
app.use(express.static(path.join(__dirname), {
    index: false // Don't serve index.html automatically
}));
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
    console.log('Pastikan file data_obat_bpom.csv dan data_alat_kesehatan.csv ada di direktori yang sama.');
});