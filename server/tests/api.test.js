const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('http');

const app = require('../app');

let server;
let baseUrl;
let advertiserToken;
let affiliateToken;
let campaignId;
let trackingCode;

function req(method, path, body, token) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (token) options.headers['Authorization'] = `Bearer ${token}`;

    const r = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data), headers: res.headers });
        } catch {
          resolve({ status: res.statusCode, body: data, headers: res.headers });
        }
      });
    });
    r.on('error', reject);
    if (body) r.write(JSON.stringify(body));
    r.end();
  });
}

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      baseUrl = `http://localhost:${addr.port}`;
      resolve();
    });
  });
});

after(() => {
  server?.close();
});

describe('Auth API', () => {
  it('registers an advertiser', async () => {
    const res = await req('POST', '/api/auth/register', {
      email: 'test-adv@test.com',
      password: 'testpass123',
      name: 'Test Advertiser',
      role: 'advertiser'
    });
    assert.strictEqual(res.status, 201);
    assert.ok(res.body.token);
    advertiserToken = res.body.token;
  });

  it('registers an affiliate', async () => {
    const res = await req('POST', '/api/auth/register', {
      email: 'test-aff@test.com',
      password: 'testpass123',
      name: 'Test Affiliate',
      role: 'affiliate'
    });
    assert.strictEqual(res.status, 201);
    assert.ok(res.body.token);
    affiliateToken = res.body.token;
  });

  it('rejects duplicate email', async () => {
    const res = await req('POST', '/api/auth/register', {
      email: 'test-adv@test.com',
      password: 'testpass123',
      name: 'Duplicate',
      role: 'advertiser'
    });
    assert.strictEqual(res.status, 409);
  });

  it('logs in with valid credentials', async () => {
    const res = await req('POST', '/api/auth/login', {
      email: 'test-adv@test.com',
      password: 'testpass123'
    });
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.token);
  });

  it('rejects invalid credentials', async () => {
    const res = await req('POST', '/api/auth/login', {
      email: 'test-adv@test.com',
      password: 'wrong'
    });
    assert.strictEqual(res.status, 401);
  });
});

describe('Campaign API', () => {
  it('creates a campaign', async () => {
    const res = await req('POST', '/api/campaigns', {
      name: 'Test Campaign',
      description: 'A test campaign',
      url: 'https://example.com/test',
      commission_type: 'percentage',
      commission_value: 15
    }, advertiserToken);
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.name, 'Test Campaign');
    assert.strictEqual(res.body.commission_value, 15);
    campaignId = res.body.id;
  });

  it('lists campaigns', async () => {
    const res = await req('GET', '/api/campaigns', null, affiliateToken);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));
    assert.ok(res.body.length >= 1);
  });

  it('updates a campaign', async () => {
    const res = await req('PUT', `/api/campaigns/${campaignId}`, {
      commission_value: 20
    }, advertiserToken);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.commission_value, 20);
  });

  it('prevents affiliate from creating campaigns', async () => {
    const res = await req('POST', '/api/campaigns', {
      name: 'Should Fail',
      url: 'https://example.com',
      commission_type: 'fixed',
      commission_value: 100
    }, affiliateToken);
    assert.strictEqual(res.status, 403);
  });
});

describe('Affiliate Links API', () => {
  it('generates an affiliate link', async () => {
    const res = await req('POST', '/api/links', {
      campaign_id: campaignId
    }, affiliateToken);
    assert.strictEqual(res.status, 201);
    assert.ok(res.body.tracking_code);
    assert.ok(res.body.tracking_url);
    trackingCode = res.body.tracking_code;
  });

  it('returns existing link on duplicate', async () => {
    const res = await req('POST', '/api/links', {
      campaign_id: campaignId
    }, affiliateToken);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.tracking_code, trackingCode);
  });

  it('lists affiliate links', async () => {
    const res = await req('GET', '/api/links', null, affiliateToken);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));
    assert.ok(res.body.length >= 1);
  });
});

describe('Tracking', () => {
  it('records a click and redirects', async () => {
    const res = await new Promise((resolve, reject) => {
      const url = new URL(`/t/${trackingCode}?sub_id=test123`, baseUrl);
      http.get(url, (response) => {
        resolve({ status: response.statusCode, headers: response.headers });
      }).on('error', reject);
    });
    assert.strictEqual(res.status, 302);
    assert.ok(res.headers.location.includes('example.com'));
  });

  it('records a conversion via postback', async () => {
    const res = await req('GET', `/api/tracking/conversion?aff_id=${trackingCode}&amount=10000&transaction_id=TXN001`);
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.success);
    assert.strictEqual(res.body.commission, 2000); // 20% of 10000
  });

  it('rejects duplicate transaction', async () => {
    const res = await req('GET', `/api/tracking/conversion?aff_id=${trackingCode}&amount=10000&transaction_id=TXN001`);
    assert.strictEqual(res.status, 409);
  });
});

describe('Reports API', () => {
  it('gets summary report', async () => {
    const res = await req('GET', '/api/reports/summary', null, affiliateToken);
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.total_clicks >= 1);
    assert.ok(res.body.total_conversions >= 1);
  });

  it('gets daily report', async () => {
    const res = await req('GET', '/api/reports/daily?days=7', null, affiliateToken);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));
  });

  it('gets link stats', async () => {
    const links = await req('GET', '/api/links', null, affiliateToken);
    const linkId = links.body[0].id;
    const res = await req('GET', `/api/links/${linkId}/stats`, null, affiliateToken);
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.summary.total_clicks >= 1);
  });
});
