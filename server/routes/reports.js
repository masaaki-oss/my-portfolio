const express = require('express');
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// Summary report
router.get('/summary', authenticate, (req, res) => {
  const { start_date, end_date } = req.query;
  const start = start_date || '2000-01-01';
  const end = end_date || '2099-12-31';

  let clicksQuery, conversionsQuery;

  if (req.user.role === 'affiliate') {
    clicksQuery = db.prepare(
      `SELECT COUNT(*) as total_clicks
       FROM clicks cl
       JOIN affiliate_links al ON cl.affiliate_link_id = al.id
       WHERE al.affiliate_id = ? AND cl.created_at BETWEEN ? AND ?`
    ).get(req.user.id, start, end + ' 23:59:59');

    conversionsQuery = db.prepare(
      `SELECT COUNT(*) as total_conversions, COALESCE(SUM(cv.revenue), 0) as total_revenue, COALESCE(SUM(cv.commission), 0) as total_commission
       FROM conversions cv
       JOIN affiliate_links al ON cv.affiliate_link_id = al.id
       WHERE al.affiliate_id = ? AND cv.status != 'rejected' AND cv.created_at BETWEEN ? AND ?`
    ).get(req.user.id, start, end + ' 23:59:59');
  } else if (req.user.role === 'advertiser') {
    clicksQuery = db.prepare(
      `SELECT COUNT(*) as total_clicks
       FROM clicks cl
       JOIN affiliate_links al ON cl.affiliate_link_id = al.id
       JOIN campaigns c ON al.campaign_id = c.id
       WHERE c.advertiser_id = ? AND cl.created_at BETWEEN ? AND ?`
    ).get(req.user.id, start, end + ' 23:59:59');

    conversionsQuery = db.prepare(
      `SELECT COUNT(*) as total_conversions, COALESCE(SUM(cv.revenue), 0) as total_revenue, COALESCE(SUM(cv.commission), 0) as total_commission
       FROM conversions cv
       JOIN affiliate_links al ON cv.affiliate_link_id = al.id
       JOIN campaigns c ON al.campaign_id = c.id
       WHERE c.advertiser_id = ? AND cv.status != 'rejected' AND cv.created_at BETWEEN ? AND ?`
    ).get(req.user.id, start, end + ' 23:59:59');
  } else {
    // Admin sees all
    clicksQuery = db.prepare(
      'SELECT COUNT(*) as total_clicks FROM clicks WHERE created_at BETWEEN ? AND ?'
    ).get(start, end + ' 23:59:59');

    conversionsQuery = db.prepare(
      "SELECT COUNT(*) as total_conversions, COALESCE(SUM(revenue), 0) as total_revenue, COALESCE(SUM(commission), 0) as total_commission FROM conversions WHERE status != 'rejected' AND created_at BETWEEN ? AND ?"
    ).get(start, end + ' 23:59:59');
  }

  const cvr = clicksQuery.total_clicks > 0
    ? ((conversionsQuery.total_conversions / clicksQuery.total_clicks) * 100).toFixed(2)
    : '0.00';

  res.json({
    total_clicks: clicksQuery.total_clicks,
    total_conversions: conversionsQuery.total_conversions,
    total_revenue: conversionsQuery.total_revenue,
    total_commission: conversionsQuery.total_commission,
    cvr
  });
});

// Daily report
router.get('/daily', authenticate, (req, res) => {
  const days = parseInt(req.query.days) || 30;

  let rows;
  if (req.user.role === 'affiliate') {
    rows = db.prepare(
      `SELECT
         DATE(cl.created_at) as date,
         COUNT(DISTINCT cl.id) as clicks,
         COUNT(DISTINCT cv.id) as conversions,
         COALESCE(SUM(cv.commission), 0) as commission
       FROM clicks cl
       JOIN affiliate_links al ON cl.affiliate_link_id = al.id
       LEFT JOIN conversions cv ON cv.affiliate_link_id = al.id AND DATE(cv.created_at) = DATE(cl.created_at) AND cv.status != 'rejected'
       WHERE al.affiliate_id = ?
       GROUP BY DATE(cl.created_at)
       ORDER BY date DESC
       LIMIT ?`
    ).all(req.user.id, days);
  } else if (req.user.role === 'advertiser') {
    rows = db.prepare(
      `SELECT
         DATE(cl.created_at) as date,
         COUNT(DISTINCT cl.id) as clicks,
         COUNT(DISTINCT cv.id) as conversions,
         COALESCE(SUM(cv.revenue), 0) as revenue,
         COALESCE(SUM(cv.commission), 0) as commission
       FROM clicks cl
       JOIN affiliate_links al ON cl.affiliate_link_id = al.id
       JOIN campaigns c ON al.campaign_id = c.id
       LEFT JOIN conversions cv ON cv.affiliate_link_id = al.id AND DATE(cv.created_at) = DATE(cl.created_at) AND cv.status != 'rejected'
       WHERE c.advertiser_id = ?
       GROUP BY DATE(cl.created_at)
       ORDER BY date DESC
       LIMIT ?`
    ).all(req.user.id, days);
  } else {
    rows = db.prepare(
      `SELECT
         DATE(cl.created_at) as date,
         COUNT(DISTINCT cl.id) as clicks,
         COUNT(DISTINCT cv.id) as conversions,
         COALESCE(SUM(cv.revenue), 0) as revenue,
         COALESCE(SUM(cv.commission), 0) as commission
       FROM clicks cl
       LEFT JOIN conversions cv ON cv.click_id = cl.id AND cv.status != 'rejected'
       GROUP BY DATE(cl.created_at)
       ORDER BY date DESC
       LIMIT ?`
    ).all(days);
  }

  res.json(rows);
});

// Campaign-level report (for advertisers)
router.get('/campaigns', authenticate, authorize('advertiser', 'admin'), (req, res) => {
  let rows;
  if (req.user.role === 'advertiser') {
    rows = db.prepare(
      `SELECT
         c.id, c.name, c.commission_type, c.commission_value, c.status,
         COUNT(DISTINCT cl.id) as clicks,
         COUNT(DISTINCT cv.id) as conversions,
         COALESCE(SUM(cv.revenue), 0) as revenue,
         COALESCE(SUM(cv.commission), 0) as commission
       FROM campaigns c
       LEFT JOIN affiliate_links al ON al.campaign_id = c.id
       LEFT JOIN clicks cl ON cl.affiliate_link_id = al.id
       LEFT JOIN conversions cv ON cv.affiliate_link_id = al.id AND cv.status != 'rejected'
       WHERE c.advertiser_id = ?
       GROUP BY c.id
       ORDER BY c.created_at DESC`
    ).all(req.user.id);
  } else {
    rows = db.prepare(
      `SELECT
         c.id, c.name, c.commission_type, c.commission_value, c.status,
         u.name as advertiser_name,
         COUNT(DISTINCT cl.id) as clicks,
         COUNT(DISTINCT cv.id) as conversions,
         COALESCE(SUM(cv.revenue), 0) as revenue,
         COALESCE(SUM(cv.commission), 0) as commission
       FROM campaigns c
       JOIN users u ON c.advertiser_id = u.id
       LEFT JOIN affiliate_links al ON al.campaign_id = c.id
       LEFT JOIN clicks cl ON cl.affiliate_link_id = al.id
       LEFT JOIN conversions cv ON cv.affiliate_link_id = al.id AND cv.status != 'rejected'
       GROUP BY c.id
       ORDER BY c.created_at DESC`
    ).all();
  }

  res.json(rows);
});

// CSV export
router.get('/export', authenticate, (req, res) => {
  const { type } = req.query; // 'clicks' or 'conversions'

  let rows;
  let headers;

  if (type === 'clicks') {
    headers = 'Date,Campaign,Tracking Code,IP,Referer,Sub ID\n';
    if (req.user.role === 'affiliate') {
      rows = db.prepare(
        `SELECT cl.created_at, c.name as campaign_name, al.tracking_code, cl.ip_address, cl.referer, cl.sub_id
         FROM clicks cl
         JOIN affiliate_links al ON cl.affiliate_link_id = al.id
         JOIN campaigns c ON al.campaign_id = c.id
         WHERE al.affiliate_id = ?
         ORDER BY cl.created_at DESC`
      ).all(req.user.id);
    } else if (req.user.role === 'advertiser') {
      rows = db.prepare(
        `SELECT cl.created_at, c.name as campaign_name, al.tracking_code, cl.ip_address, cl.referer, cl.sub_id
         FROM clicks cl
         JOIN affiliate_links al ON cl.affiliate_link_id = al.id
         JOIN campaigns c ON al.campaign_id = c.id
         WHERE c.advertiser_id = ?
         ORDER BY cl.created_at DESC`
      ).all(req.user.id);
    } else {
      rows = db.prepare(
        `SELECT cl.created_at, c.name as campaign_name, al.tracking_code, cl.ip_address, cl.referer, cl.sub_id
         FROM clicks cl
         JOIN affiliate_links al ON cl.affiliate_link_id = al.id
         JOIN campaigns c ON al.campaign_id = c.id
         ORDER BY cl.created_at DESC`
      ).all();
    }

    const csv = headers + rows.map(r =>
      `"${r.created_at}","${r.campaign_name}","${r.tracking_code}","${r.ip_address || ''}","${r.referer || ''}","${r.sub_id || ''}"`
    ).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=clicks_report.csv');
    return res.send(csv);
  }

  // Default: conversions
  headers = 'Date,Campaign,Tracking Code,Revenue,Commission,Status,Transaction ID\n';
  if (req.user.role === 'affiliate') {
    rows = db.prepare(
      `SELECT cv.created_at, c.name as campaign_name, al.tracking_code, cv.revenue, cv.commission, cv.status, cv.transaction_id
       FROM conversions cv
       JOIN affiliate_links al ON cv.affiliate_link_id = al.id
       JOIN campaigns c ON al.campaign_id = c.id
       WHERE al.affiliate_id = ?
       ORDER BY cv.created_at DESC`
    ).all(req.user.id);
  } else if (req.user.role === 'advertiser') {
    rows = db.prepare(
      `SELECT cv.created_at, c.name as campaign_name, al.tracking_code, cv.revenue, cv.commission, cv.status, cv.transaction_id
       FROM conversions cv
       JOIN affiliate_links al ON cv.affiliate_link_id = al.id
       JOIN campaigns c ON al.campaign_id = c.id
       WHERE c.advertiser_id = ?
       ORDER BY cv.created_at DESC`
    ).all(req.user.id);
  } else {
    rows = db.prepare(
      `SELECT cv.created_at, c.name as campaign_name, al.tracking_code, cv.revenue, cv.commission, cv.status, cv.transaction_id
       FROM conversions cv
       JOIN affiliate_links al ON cv.affiliate_link_id = al.id
       JOIN campaigns c ON al.campaign_id = c.id
       ORDER BY cv.created_at DESC`
    ).all();
  }

  const csv = headers + rows.map(r =>
    `"${r.created_at}","${r.campaign_name}","${r.tracking_code}",${r.revenue},${r.commission},"${r.status}","${r.transaction_id || ''}"`
  ).join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=conversions_report.csv');
  res.send(csv);
});

// Admin: Update conversion status
router.put('/conversions/:id/status', authenticate, authorize('advertiser', 'admin'), (req, res) => {
  const { status } = req.body;
  if (!['pending', 'approved', 'rejected', 'paid'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const conversion = db.prepare(
    `SELECT cv.*, c.advertiser_id
     FROM conversions cv
     JOIN affiliate_links al ON cv.affiliate_link_id = al.id
     JOIN campaigns c ON al.campaign_id = c.id
     WHERE cv.id = ?`
  ).get(req.params.id);

  if (!conversion) {
    return res.status(404).json({ error: 'Conversion not found' });
  }

  if (req.user.role !== 'admin' && conversion.advertiser_id !== req.user.id) {
    return res.status(403).json({ error: 'Not authorized' });
  }

  db.prepare('UPDATE conversions SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ message: 'Status updated', id: parseInt(req.params.id), status });
});

module.exports = router;
