const express = require('express');
const { nanoid } = require('nanoid');
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

// List affiliate links for the authenticated user
router.get('/', authenticate, (req, res) => {
  let links;
  if (req.user.role === 'affiliate') {
    links = db.prepare(
      `SELECT al.*, c.name as campaign_name, c.commission_type, c.commission_value, c.status as campaign_status
       FROM affiliate_links al
       JOIN campaigns c ON al.campaign_id = c.id
       WHERE al.affiliate_id = ?
       ORDER BY al.created_at DESC`
    ).all(req.user.id);
  } else if (req.user.role === 'advertiser') {
    links = db.prepare(
      `SELECT al.*, c.name as campaign_name, u.name as affiliate_name, c.commission_type, c.commission_value
       FROM affiliate_links al
       JOIN campaigns c ON al.campaign_id = c.id
       JOIN users u ON al.affiliate_id = u.id
       WHERE c.advertiser_id = ?
       ORDER BY al.created_at DESC`
    ).all(req.user.id);
  } else {
    links = db.prepare(
      `SELECT al.*, c.name as campaign_name, u.name as affiliate_name, c.commission_type, c.commission_value
       FROM affiliate_links al
       JOIN campaigns c ON al.campaign_id = c.id
       JOIN users u ON al.affiliate_id = u.id
       ORDER BY al.created_at DESC`
    ).all();
  }

  links = links.map(link => ({
    ...link,
    tracking_url: `${BASE_URL}/t/${link.tracking_code}`
  }));

  res.json(links);
});

// Generate a new affiliate link
router.post('/', authenticate, authorize('affiliate', 'admin'), (req, res) => {
  const { campaign_id } = req.body;

  if (!campaign_id) {
    return res.status(400).json({ error: 'campaign_id is required' });
  }

  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ? AND status = ?').get(campaign_id, 'active');
  if (!campaign) {
    return res.status(404).json({ error: 'Active campaign not found' });
  }

  // Check if affiliate already has a link for this campaign
  const existing = db.prepare(
    'SELECT * FROM affiliate_links WHERE campaign_id = ? AND affiliate_id = ?'
  ).get(campaign_id, req.user.id);

  if (existing) {
    return res.json({
      ...existing,
      tracking_url: `${BASE_URL}/t/${existing.tracking_code}`,
      message: 'Link already exists for this campaign'
    });
  }

  const trackingCode = nanoid(12);
  const result = db.prepare(
    'INSERT INTO affiliate_links (campaign_id, affiliate_id, tracking_code) VALUES (?, ?, ?)'
  ).run(campaign_id, req.user.id, trackingCode);

  const link = db.prepare('SELECT * FROM affiliate_links WHERE id = ?').get(result.lastInsertRowid);

  res.status(201).json({
    ...link,
    tracking_url: `${BASE_URL}/t/${trackingCode}`
  });
});

// Get stats for a specific link
router.get('/:id/stats', authenticate, (req, res) => {
  const link = db.prepare('SELECT * FROM affiliate_links WHERE id = ?').get(req.params.id);
  if (!link) {
    return res.status(404).json({ error: 'Link not found' });
  }

  if (req.user.role === 'affiliate' && link.affiliate_id !== req.user.id) {
    return res.status(403).json({ error: 'Not authorized' });
  }

  const clicks = db.prepare('SELECT COUNT(*) as count FROM clicks WHERE affiliate_link_id = ?').get(link.id);
  const conversions = db.prepare(
    "SELECT COUNT(*) as count, SUM(revenue) as total_revenue, SUM(commission) as total_commission FROM conversions WHERE affiliate_link_id = ? AND status != 'rejected'"
  ).get(link.id);

  const dailyClicks = db.prepare(
    `SELECT DATE(created_at) as date, COUNT(*) as clicks
     FROM clicks WHERE affiliate_link_id = ?
     GROUP BY DATE(created_at) ORDER BY date DESC LIMIT 30`
  ).all(link.id);

  const dailyConversions = db.prepare(
    `SELECT DATE(created_at) as date, COUNT(*) as conversions, SUM(commission) as commission
     FROM conversions WHERE affiliate_link_id = ? AND status != 'rejected'
     GROUP BY DATE(created_at) ORDER BY date DESC LIMIT 30`
  ).all(link.id);

  res.json({
    link: { ...link, tracking_url: `${BASE_URL}/t/${link.tracking_code}` },
    summary: {
      total_clicks: clicks.count,
      total_conversions: conversions.count,
      total_revenue: conversions.total_revenue || 0,
      total_commission: conversions.total_commission || 0,
      cvr: clicks.count > 0 ? ((conversions.count / clicks.count) * 100).toFixed(2) : '0.00'
    },
    daily_clicks: dailyClicks,
    daily_conversions: dailyConversions
  });
});

module.exports = router;
