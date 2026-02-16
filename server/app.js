const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');

// Initialize database tables
const db = require('./config/database');
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'advertiser', 'affiliate')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    url TEXT NOT NULL,
    commission_type TEXT NOT NULL CHECK(commission_type IN ('percentage', 'fixed')),
    commission_value REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'paused', 'closed')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (advertiser_id) REFERENCES users(id)
  );
  CREATE TABLE IF NOT EXISTS affiliate_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL,
    affiliate_id INTEGER NOT NULL,
    tracking_code TEXT UNIQUE NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (campaign_id) REFERENCES campaigns(id),
    FOREIGN KEY (affiliate_id) REFERENCES users(id)
  );
  CREATE TABLE IF NOT EXISTS clicks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    affiliate_link_id INTEGER NOT NULL,
    ip_address TEXT,
    user_agent TEXT,
    referer TEXT,
    sub_id TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (affiliate_link_id) REFERENCES affiliate_links(id)
  );
  CREATE TABLE IF NOT EXISTS conversions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    affiliate_link_id INTEGER NOT NULL,
    click_id INTEGER,
    revenue REAL NOT NULL DEFAULT 0,
    commission REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected', 'paid')),
    transaction_id TEXT UNIQUE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (affiliate_link_id) REFERENCES affiliate_links(id),
    FOREIGN KEY (click_id) REFERENCES clicks(id)
  );
  CREATE INDEX IF NOT EXISTS idx_clicks_link_id ON clicks(affiliate_link_id);
  CREATE INDEX IF NOT EXISTS idx_clicks_created ON clicks(created_at);
  CREATE INDEX IF NOT EXISTS idx_conversions_link_id ON conversions(affiliate_link_id);
  CREATE INDEX IF NOT EXISTS idx_conversions_created ON conversions(created_at);
  CREATE INDEX IF NOT EXISTS idx_affiliate_links_tracking ON affiliate_links(tracking_code);
`);

const authRoutes = require('./routes/auth');
const campaignRoutes = require('./routes/campaigns');
const linkRoutes = require('./routes/links');
const trackingRoutes = require('./routes/tracking');
const reportRoutes = require('./routes/reports');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, '..', 'public')));

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/links', linkRoutes);
app.use('/', trackingRoutes);
app.use('/api/reports', reportRoutes);

// SPA fallback
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api') && !req.path.startsWith('/t/')) {
    res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
  }
});

app.listen(PORT, () => {
  console.log(`ASP System running on http://localhost:${PORT}`);
});

module.exports = app;
