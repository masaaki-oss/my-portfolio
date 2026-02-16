const express = require('express');
const db = require('../config/database');
const { calculateCommission } = require('../utils/commission');

const router = express.Router();

// Click tracking endpoint - redirects to campaign URL
router.get('/t/:trackingCode', (req, res) => {
  const { trackingCode } = req.params;
  const subId = req.query.sub_id || req.query.sid || null;

  const link = db.prepare(
    `SELECT al.*, c.url as campaign_url, c.status as campaign_status
     FROM affiliate_links al
     JOIN campaigns c ON al.campaign_id = c.id
     WHERE al.tracking_code = ?`
  ).get(trackingCode);

  if (!link || link.campaign_status !== 'active') {
    return res.status(404).send('Link not found or campaign inactive');
  }

  // Record click
  const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
  const userAgent = req.headers['user-agent'] || '';
  const referer = req.headers['referer'] || '';

  db.prepare(
    'INSERT INTO clicks (affiliate_link_id, ip_address, user_agent, referer, sub_id) VALUES (?, ?, ?, ?, ?)'
  ).run(link.id, ip, userAgent, referer, subId);

  // Build redirect URL with click reference
  const redirectUrl = new URL(link.campaign_url);
  redirectUrl.searchParams.set('aff_id', trackingCode);
  if (subId) {
    redirectUrl.searchParams.set('sub_id', subId);
  }

  res.redirect(302, redirectUrl.toString());
});

// Conversion postback endpoint
router.get('/api/tracking/conversion', (req, res) => {
  const { aff_id, amount, transaction_id } = req.query;

  if (!aff_id) {
    return res.status(400).json({ error: 'aff_id is required' });
  }

  const link = db.prepare(
    `SELECT al.*, c.commission_type, c.commission_value
     FROM affiliate_links al
     JOIN campaigns c ON al.campaign_id = c.id
     WHERE al.tracking_code = ?`
  ).get(aff_id);

  if (!link) {
    return res.status(404).json({ error: 'Affiliate link not found' });
  }

  // Check for duplicate transaction
  if (transaction_id) {
    const existing = db.prepare('SELECT id FROM conversions WHERE transaction_id = ?').get(transaction_id);
    if (existing) {
      return res.status(409).json({ error: 'Duplicate transaction', conversion_id: existing.id });
    }
  }

  const revenue = parseFloat(amount) || 0;
  const commission = calculateCommission(link, revenue);

  // Find the most recent click for this link
  const latestClick = db.prepare(
    'SELECT id FROM clicks WHERE affiliate_link_id = ? ORDER BY created_at DESC LIMIT 1'
  ).get(link.id);

  const result = db.prepare(
    'INSERT INTO conversions (affiliate_link_id, click_id, revenue, commission, transaction_id) VALUES (?, ?, ?, ?, ?)'
  ).run(link.id, latestClick ? latestClick.id : null, revenue, commission, transaction_id || null);

  res.json({
    success: true,
    conversion_id: result.lastInsertRowid,
    commission
  });
});

// POST version of conversion postback
router.post('/api/tracking/conversion', express.json(), (req, res) => {
  const { aff_id, amount, transaction_id } = req.body;

  if (!aff_id) {
    return res.status(400).json({ error: 'aff_id is required' });
  }

  const link = db.prepare(
    `SELECT al.*, c.commission_type, c.commission_value
     FROM affiliate_links al
     JOIN campaigns c ON al.campaign_id = c.id
     WHERE al.tracking_code = ?`
  ).get(aff_id);

  if (!link) {
    return res.status(404).json({ error: 'Affiliate link not found' });
  }

  if (transaction_id) {
    const existing = db.prepare('SELECT id FROM conversions WHERE transaction_id = ?').get(transaction_id);
    if (existing) {
      return res.status(409).json({ error: 'Duplicate transaction', conversion_id: existing.id });
    }
  }

  const revenue = parseFloat(amount) || 0;
  const commission = calculateCommission(link, revenue);

  const latestClick = db.prepare(
    'SELECT id FROM clicks WHERE affiliate_link_id = ? ORDER BY created_at DESC LIMIT 1'
  ).get(link.id);

  const result = db.prepare(
    'INSERT INTO conversions (affiliate_link_id, click_id, revenue, commission, transaction_id) VALUES (?, ?, ?, ?, ?)'
  ).run(link.id, latestClick ? latestClick.id : null, revenue, commission, transaction_id || null);

  res.json({
    success: true,
    conversion_id: result.lastInsertRowid,
    commission
  });
});

module.exports = router;
