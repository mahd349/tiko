const crypto = require('crypto');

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
  if (!URL || !TOKEN) return res.status(503).json({ error: 'storage-not-configured' });

  if (req.method === 'DELETE') {
    const id = (req.query && req.query.id) || (req.body && req.body.id);
    if (!id) return res.status(400).json({ error: 'missing-id' });
    try {
      await redis([['SREM', 'tiko:subs', id], ['DEL', 'tiko:sub:' + id]]);
      return res.status(200).json({ ok: true });
    } catch (e) { return res.status(500).json({ error: 'redis-failed' }); }
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'method-not-allowed' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  const sub = body.subscription;
  if (!sub || !sub.endpoint || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) {
    return res.status(400).json({ error: 'invalid-subscription' });
  }

  const id = crypto.createHash('sha256').update(sub.endpoint).digest('hex').slice(0, 32);
  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(body.time || '') ? body.time : '20:00';
  const tz = String(body.tz || 'Asia/Tehran').slice(0, 64);
  const summary = JSON.stringify(body.summary || {});
  const oldId = String(body.oldId || '');

  const cmds = [];
  if (oldId && oldId !== id) cmds.push(['SREM', 'tiko:subs', oldId], ['DEL', 'tiko:sub:' + oldId]);
  cmds.push(
    ['HSET', 'tiko:sub:' + id,
      'endpoint', sub.endpoint,
      'p256dh', sub.keys.p256dh,
      'auth', sub.keys.auth,
      'time', time,
      'tz', tz,
      'onlyIfIncomplete', body.onlyIfIncomplete === false ? '0' : '1',
      'lateNudge', body.lateNudge ? '1' : '0',
      'summary', summary,
      'updatedAt', String(Date.now()),
      'lang', body.lang === 'en' ? 'en' : 'fa'],
    ['EXPIRE', 'tiko:sub:' + id, String(TTL)],
    ['SADD', 'tiko:subs', id]
  );

  try {
    await redis(cmds);
    return res.status(200).json({ ok: true, id });
  } catch (e) {
    return res.status(500).json({ error: 'redis-failed' });
  }
};
