const express = require('express');
const db = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// List campaigns
router.get('/', authenticate, (req, res) => {
  let campaigns;
  if (req.user.role === 'advertiser') {
    campaigns = db.prepare(
      'SELECT c.*, u.name as advertiser_name FROM campaigns c JOIN users u ON c.advertiser_id = u.id WHERE c.advertiser_id = ? ORDER BY c.created_at DESC'
    ).all(req.user.id);
  } else {
    campaigns = db.prepare(
      'SELECT c.*, u.name as advertiser_name FROM campaigns c JOIN users u ON c.advertiser_id = u.id WHERE c.status = ? ORDER BY c.created_at DESC'
    ).all('active');
  }
  res.json(campaigns);
});

// Get single campaign
router.get('/:id', authenticate, (req, res) => {
  const campaign = db.prepare(
    'SELECT c.*, u.name as advertiser_name FROM campaigns c JOIN users u ON c.advertiser_id = u.id WHERE c.id = ?'
  ).get(req.params.id);

  if (!campaign) {
    return res.status(404).json({ error: 'Campaign not found' });
  }
  res.json(campaign);
});

// Create campaign
router.post('/', authenticate, authorize('advertiser', 'admin'), (req, res) => {
  const { name, description, url, commission_type, commission_value } = req.body;

  if (!name || !url || !commission_type || commission_value == null) {
    return res.status(400).json({ error: 'name, url, commission_type, commission_value are required' });
  }

  if (!['percentage', 'fixed'].includes(commission_type)) {
    return res.status(400).json({ error: 'commission_type must be "percentage" or "fixed"' });
  }

  if (commission_type === 'percentage' && (commission_value < 0 || commission_value > 100)) {
    return res.status(400).json({ error: 'Percentage must be between 0 and 100' });
  }

  const result = db.prepare(
    'INSERT INTO campaigns (advertiser_id, name, description, url, commission_type, commission_value) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(req.user.id, name, description || '', url, commission_type, commission_value);

  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(campaign);
});

// Update campaign
router.put('/:id', authenticate, authorize('advertiser', 'admin'), (req, res) => {
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
  if (!campaign) {
    return res.status(404).json({ error: 'Campaign not found' });
  }
  if (req.user.role !== 'admin' && campaign.advertiser_id !== req.user.id) {
    return res.status(403).json({ error: 'Not authorized to update this campaign' });
  }

  const { name, description, url, commission_type, commission_value, status } = req.body;

  db.prepare(
    `UPDATE campaigns SET
      name = COALESCE(?, name),
      description = COALESCE(?, description),
      url = COALESCE(?, url),
      commission_type = COALESCE(?, commission_type),
      commission_value = COALESCE(?, commission_value),
      status = COALESCE(?, status)
    WHERE id = ?`
  ).run(
    name || null,
    description !== undefined ? description : null,
    url || null,
    commission_type || null,
    commission_value != null ? commission_value : null,
    status || null,
    req.params.id
  );

  const updated = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
  res.json(updated);
});

// Delete campaign
router.delete('/:id', authenticate, authorize('advertiser', 'admin'), (req, res) => {
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
  if (!campaign) {
    return res.status(404).json({ error: 'Campaign not found' });
  }
  if (req.user.role !== 'admin' && campaign.advertiser_id !== req.user.id) {
    return res.status(403).json({ error: 'Not authorized to delete this campaign' });
  }

  db.prepare('DELETE FROM campaigns WHERE id = ?').run(req.params.id);
  res.json({ message: 'Campaign deleted' });
});

module.exports = router;
