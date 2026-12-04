const sqlite3 = require('sqlite3').verbose();
const xlsx = require('xlsx');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const DB_FILE = 'products.db';
const db = new sqlite3.Database(DB_FILE);
const runQuery = (sql, params = []) => {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function(err) {
            if (err) {
                console.error('Error running sql ' + sql);
                console.error(err);
                reject(err);
            } else {
                resolve({ id: this.lastID, changes: this.changes });
            }
        });
    });
};
const getQuery = (sql, params = []) => {
     return new Promise((resolve, reject) => {
        db.get(sql, params, (err, result) => {
            if (err) {
                console.error('Error running sql ' + sql);
                console.error(err);
                reject(err);
            } else {
                resolve(result);
            }
        });
    });
};
const allQuery = (sql, params = []) => {
     return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) {
                console.error('Error running sql: ' + sql);
                console.error(err);
                reject(err);
            } else {
                resolve(rows);
            }
        });
    });
};
const populateObatData = () => {
    const insertStmt = db.prepare(`
        INSERT INTO products (type, name, registration_number, manufacturer, status, expiry_date, registration_date, category, packaging, custom_id, country_of_origin)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    try {
        const obatCsvPath = path.join(__dirname, 'data_obat_bpom.csv');
        
        // Check if file exists first
        if (!fs.existsSync(obatCsvPath)) {
            console.log('data_obat_bpom.csv not found. Skipping...');
            insertStmt.finalize();
            return;
        }
        
        // Read with streaming options to handle large files
        const obatWorkbook = xlsx.readFile(obatCsvPath, { 
            cellDates: true,
            sheetRows: 10000 // Limit rows to prevent memory issues
        });
        const obatSheet = obatWorkbook.Sheets[obatWorkbook.SheetNames[0]];
        const obatData = xlsx.utils.sheet_to_json(obatSheet);
        
        let count = 0;
        let skipped = 0;
        obatData.forEach(row => {
            try {
                // Skip rows with missing required fields (name)
                if (!row['Nama_Produk'] || !row['Nama_Produk'].trim()) {
                    skipped++;
                    return;
                }
                
                // Parse date properly - handle both string and date object
                let dateReg = null;
                if (row['Tanggal_Registrasi']) {
                    const rawDate = row['Tanggal_Registrasi'];
                    if (rawDate instanceof Date) {
                        // If it's already a Date object, format it to YYYY-MM-DD
                        dateReg = rawDate.toISOString().split('T')[0];
                    } else {
                        // If it's a string, keep only the date part (YYYY-MM-DD)
                        dateReg = String(rawDate).split('T')[0].split(' ')[0];
                    }
                }

                insertStmt.run(
                    'obat',
                    row['Nama_Produk'],
                    row['Nomor_Registrasi'],
                    row['Produsen'],
                    row['Status'],
                    null, // expiry_date - not in new CSV
                    dateReg,
                    row['Kategori'],
                    row['Jenis'], // packaging column
                    row['ID_Produk'],
                    row['Negara_Asal']
                );
                count++;
            } catch (rowErr) {
                // Skip problematic rows
                skipped++;
            }
        });
        console.log(`Successfully populated ${count} records from data_obat_bpom.csv`);
        if (skipped > 0) {
            console.log(`Skipped ${skipped} rows with missing or invalid data`);
        }
    } catch(err) {
        console.error('Error reading or processing data_obat_bpom.csv:', err.message);
    } finally {
        insertStmt.finalize();
    }
};
const populateAlkesData = () => {
    const insertStmt = db.prepare(`
        INSERT OR IGNORE INTO products (type, name, registration_number, manufacturer, status, expiry_date, registration_date, category, packaging, custom_id, country_of_origin)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    try {
        const alkesCsvPath = path.join(__dirname, 'data_alat_kesehatan.csv');
        const alkesCsv = fs.readFileSync(alkesCsvPath, 'utf8');
        const alkesWorkbook = xlsx.read(alkesCsv, { type: 'string', raw: true });
        const alkesSheet = alkesWorkbook.Sheets[alkesWorkbook.SheetNames[0]];
        const alkesData = xlsx.utils.sheet_to_json(alkesSheet);
        
        const seenRegNumbers = new Set();
        const uniqueData = [];
        
        alkesData.forEach(row => {
            if (!seenRegNumbers.has(row['Nomor_Registrasi'])) {
                seenRegNumbers.add(row['Nomor_Registrasi']);
                uniqueData.push(row);
            }
        });
        
        uniqueData.forEach(row => {
            const dateReg = row['Tanggal_Registrasi'] ? String(row['Tanggal_Registrasi']).split(' ')[0] : null;
            
            insertStmt.run(
                'alkes',
                row['Nama_Produk'],
                row['Nomor_Registrasi'],
                row['Produsen'],
                row['Status'],
                null,
                dateReg,
                row['Kategori'],
                null,
                row['ID_Produk'],
                row['Negara_Asal']
            );
        });
        console.log(`Successfully populated ${uniqueData.length} unique records from data_alat_kesehatan.csv`);
    } catch(err) {
        console.error('Error reading or processing data_alat_kesehatan.csv. Make sure the file exists and is in the correct format.', err.message);
    } finally {
        insertStmt.finalize();
    }
};
const init = () => {
    db.serialize(() => {
        // Create products table
        const createTableSql = `
            CREATE TABLE IF NOT EXISTS products (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                custom_id TEXT,
                type TEXT NOT NULL,
                name TEXT NOT NULL,
                registration_number TEXT UNIQUE,
                manufacturer TEXT,
                status TEXT,
                expiry_date DATE,
                registration_date DATE,
                category TEXT,
                packaging TEXT,
                country_of_origin TEXT
            )
        `;
        
        // Create admins table
        const createAdminsTableSql = `
            CREATE TABLE IF NOT EXISTS admins (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                full_name TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `;
        
        db.run(createTableSql, (err) => {
            if(err) {
                console.error("Error creating products table", err);
                return;
            }
        });
        
        db.run(createAdminsTableSql, async (err) => {
            if(err) {
                console.error("Error creating admins table", err);
                return;
            }
            
            // Create default admin if not exists
            const defaultEmail = 'admin@assist.id';
            const defaultPassword = 'admin123'; // Default password
            const defaultName = 'Administrator assist.id';
            
            getQuery('SELECT * FROM admins WHERE email = ?', [defaultEmail])
                .then(async (admin) => {
                    if (!admin) {
                        console.log('Creating default admin account...');
                        const hashedPassword = await bcrypt.hash(defaultPassword, 10);
                        await runQuery(
                            'INSERT INTO admins (email, password, full_name) VALUES (?, ?, ?)',
                            [defaultEmail, hashedPassword, defaultName]
                        );
                        console.log('='.repeat(50));
                        console.log('DEFAULT ADMIN CREATED:');
                        console.log('Email: admin@assist.id');
                        console.log('Password: admin123');
                        console.log('='.repeat(50));
                    } else {
                        console.log('Default admin already exists: admin@assist.id');
                    }
                })
                .catch(err => console.error('Error checking/creating default admin:', err));
            
            // Check and populate products data
            const checkSql = `SELECT 
                                SUM(CASE WHEN type = 'obat' THEN 1 ELSE 0 END) as obatCount,
                                SUM(CASE WHEN type = 'alkes' THEN 1 ELSE 0 END) as alkesCount
                              FROM products`;
            
            getQuery(checkSql)
                .then(counts => {
                    const hasObat = counts && counts.obatCount > 0;
                    const hasAlkes = counts && counts.alkesCount > 0;

                    if (!hasObat) {
                        console.log('Obat data is missing. Populating from CSV...');
                        populateObatData();
                    } else {
                        console.log('Obat data already exists.');
                    }

                    if (!hasAlkes) {
                        console.log('Alkes data is missing. Populating from CSV...');
                        populateAlkesData();
                    } else {
                        console.log('Alkes data already exists.');
                    }
                })
                .catch(queryErr => {
                     console.error('FATAL: Could not check product counts in database.', queryErr);
                });
        });
    });
};

const getRegistrationDataByType = async (type, year) => {
    const monthlyQuery = `
        SELECT strftime('%m', registration_date) as month, category, COUNT(id) as count 
        FROM products 
        WHERE registration_date IS NOT NULL AND strftime('%Y', registration_date) = ? AND type = ?
        GROUP BY month, category ORDER BY month, category
    `;
    const summaryQuery = `
        SELECT category, COUNT(id) as total 
        FROM products 
        WHERE strftime('%Y', registration_date) = ? AND type = ?
        GROUP BY category ORDER BY total DESC
    `;

    const monthlyData = await allQuery(monthlyQuery, [year, type]);
    const summaryData = await allQuery(summaryQuery, [year, type]);
    
    const summary = summaryData.reduce((acc, item) => {
        if (item.category) acc[item.category] = item.total;
        return acc;
    }, {});

    const labels = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const categories = [...new Set(monthlyData.map(item => item.category))].filter(Boolean);
    
    const datasets = categories.map(category => {
        const data = Array(12).fill(0);
        monthlyData.forEach(row => {
            if (row.category === category) {
                const monthIndex = parseInt(row.month, 10) - 1;
                data[monthIndex] = row.count;
            }
        });
        return { label: category, data: data };
    });

    return { summary, chartData: { labels, datasets } };
};

const getMonthlyRegistrationData = async (year) => {
    const obatData = await getRegistrationDataByType('obat', year);
    const alkesData = await getRegistrationDataByType('alkes', year);
    return {
        obat: obatData,
        alkes: alkesData,
    };
};

const getCategoryStats = async () => {
    const obatQuery = `
        SELECT category, COUNT(id) as total 
        FROM products 
        WHERE type = 'obat' AND category IS NOT NULL
        GROUP BY category 
        ORDER BY total DESC
    `;
    const alkesQuery = `
        SELECT category, COUNT(id) as total 
        FROM products 
        WHERE type = 'alkes' AND category IS NOT NULL
        GROUP BY category 
        ORDER BY total DESC
    `;

    const obatData = await allQuery(obatQuery);
    const alkesData = await allQuery(alkesQuery);
    
    return {
        obat: obatData,
        alkes: alkesData
    };
};


const getAllProducts = () => allQuery('SELECT id, custom_id, name, type, registration_number, manufacturer, status, registration_date, category FROM products ORDER BY type, name ASC');
const getProductById = (id) => getQuery('SELECT * FROM products WHERE id = ?', [id]);
const getAllObat = () => allQuery(`SELECT id, custom_id, name, type, registration_number, manufacturer, status, registration_date, category FROM products WHERE type = 'obat' ORDER BY name ASC`);
const getAllAlkes = () => allQuery(`SELECT id, custom_id, name, type, registration_number, manufacturer, status, registration_date, category FROM products WHERE type = 'alkes' ORDER BY name ASC`);

const createProduct = async (product) => {
    const sql = `
        INSERT INTO products (
            type, name, registration_number, manufacturer, status, registration_date, 
            expiry_date, category, packaging, country_of_origin
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const params = [
        product.type, product.name, product.registration_number, product.manufacturer, product.status, product.registration_date,
        product.expiry_date, product.category, product.packaging, product.country_of_origin
    ];
    const result = await runQuery(sql, params);
    return getProductById(result.id);
};

const updateProduct = async (id, product) => {
    const sql = `
        UPDATE products SET 
            type = ?, name = ?, registration_number = ?, manufacturer = ?, status = ?, registration_date = ?, 
            expiry_date = ?, category = ?, packaging = ?, country_of_origin = ? 
        WHERE id = ?
    `;
    const params = [
        product.type, product.name, product.registration_number, product.manufacturer, product.status, product.registration_date,
        product.expiry_date, product.category, product.packaging, product.country_of_origin, 
        id
    ];
    const result = await runQuery(sql, params);
    if (result.changes === 0) return null; // No row was updated
    return getProductById(id);
};

const deleteProduct = (id) => runQuery('DELETE FROM products WHERE id = ?', [id]);

// Admin authentication functions
const getAdminByEmail = (email) => {
    return getQuery('SELECT * FROM admins WHERE email = ?', [email]);
};

const verifyAdminPassword = async (password, hashedPassword) => {
    return await bcrypt.compare(password, hashedPassword);
};

module.exports = {
    init,
    getMonthlyRegistrationData,
    getCategoryStats,
    getAllProducts,
    getProductById,
    getAllObat,
    getAllAlkes,
    createProduct,
    updateProduct,
    deleteProduct,
    getAdminByEmail,
    verifyAdminPassword,
};