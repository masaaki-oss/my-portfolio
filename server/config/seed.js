const db = require('./database');
const bcrypt = require('bcryptjs');

// Initialize tables first
require('./init-db');

const hash = bcrypt.hashSync('password123', 10);

// Create demo users
const insertUser = db.prepare('INSERT OR IGNORE INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)');
insertUser.run('admin@example.com', hash, 'Admin User', 'admin');
insertUser.run('advertiser@example.com', hash, 'Demo Advertiser', 'advertiser');
insertUser.run('affiliate@example.com', hash, 'Demo Affiliate', 'affiliate');

// Create demo campaign
const advertiser = db.prepare('SELECT id FROM users WHERE email = ?').get('advertiser@example.com');
if (advertiser) {
  const insertCampaign = db.prepare(
    'INSERT OR IGNORE INTO campaigns (advertiser_id, name, description, url, commission_type, commission_value) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insertCampaign.run(
    advertiser.id,
    'Demo Campaign',
    'This is a demo affiliate campaign for testing.',
    'https://example.com/landing',
    'percentage',
    10.0
  );
}

console.log('Seed data inserted successfully.');
console.log('Demo accounts:');
console.log('  admin@example.com / password123');
console.log('  advertiser@example.com / password123');
console.log('  affiliate@example.com / password123');
process.exit(0);
