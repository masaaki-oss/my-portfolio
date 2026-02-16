function calculateCommission(campaign, revenue) {
  if (campaign.commission_type === 'percentage') {
    return Math.round(revenue * (campaign.commission_value / 100) * 100) / 100;
  }
  return campaign.commission_value;
}

module.exports = { calculateCommission };
