const URL = process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const TTL = 90 * 24 * 3600;

async function redis(commands) {
  const r = await fetch(URL + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands)
  });
  if (!r.ok) throw new Error('redis ' + r.status);
  return r.json();
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method-not-allowed' });
  if (!URL || !TOKEN) return res.status(503).json({ error: 'storage-not-configured' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  const id = String(body.id || '');
  if (!id) return res.status(400).json({ error: 'missing-id' });

  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(body.time || '') ? body.time : '20:00';
  const cmds = [
    ['HSET', 'tiko:sub:' + id,
      'summary', JSON.stringify(body.summary || {}),
      'time', time,
      'tz', String(body.tz || 'Asia/Tehran').slice(0, 64),
      'onlyIfIncomplete', body.onlyIfIncomplete === false ? '0' : '1',
      'lateNudge', body.lateNudge ? '1' : '0',
      'updatedAt', String(Date.now()),
      'lang', body.lang === 'en' ? 'en' : 'fa'],
    ['EXPIRE', 'tiko:sub:' + id, String(TTL)]
  ];

  try {
    const out = await redis(cmds);
    const exists = await redis([['EXISTS', 'tiko:sub:' + id]]);
    if (!exists[0] || !exists[0].result) return res.status(404).json({ error: 'not-found' });
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: 'redis-failed' });
  }
};
