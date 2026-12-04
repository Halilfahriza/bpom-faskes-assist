const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./products.db');

console.log('=== Checking Obat Data ===\n');

db.all('SELECT custom_id, name, registration_date, category FROM products WHERE type=? ORDER BY registration_date DESC LIMIT 10', ['obat'], (err, rows) => {
    if (err) {
        console.error(err);
    } else {
        console.log('Total rows:', rows.length);
        rows.forEach(row => {
            console.log(`${row.custom_id} | ${row.name} | ${row.registration_date} | ${row.category}`);
        });
        
        // Check year distribution
        db.all(`SELECT strftime('%Y', registration_date) as year, COUNT(*) as count FROM products WHERE type='obat' AND registration_date IS NOT NULL GROUP BY year ORDER BY year DESC`, [], (err2, years) => {
            console.log('\n=== Year Distribution ===');
            if (err2) {
                console.error(err2);
            } else {
                years.forEach(y => {
                    console.log(`Year ${y.year}: ${y.count} records`);
                });
            }
            db.close();
        });
    }
});
