const webpush = require('web-push');

const URL = process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const CRON_SECRET = process.env.CRON_SECRET || '';
const PUB = process.env.VAPID_PUBLIC_KEY || '';
const PRIV = process.env.VAPID_PRIVATE_KEY || '';
const SUBJECT = process.env.VAPID_SUBJECT || 'mailto:hello.routine@outlook.com';
const WINDOW_MS = 10 * 60 * 1000;
const STALE_MS = 36 * 3600 * 1000;

if (PUB && PRIV) webpush.setVapidDetails(SUBJECT, PUB, PRIV);

async function redis(commands) {
  const r = await fetch(URL + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands)
  });
  if (!r.ok) throw new Error('redis ' + r.status);
  return r.json();
}

function zonedParts(tz) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, hour: '2-digit', minute: '2-digit',
    year: 'numeric', month: '2-digit', day: '2-digit', hour12: false
  });
  const p = {};
  fmt.formatToParts(new Date()).forEach(x => { p[x.type] = x.value; });
  let hour = parseInt(p.hour, 10);
  if (hour === 24) hour = 0;
  return { hour, minute: parseInt(p.minute, 10), date: p.year + '-' + p.month + '-' + p.day };
}

function isDue(timeStr, now) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(timeStr || '');
  if (!m) return false;
  const target = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  const cur = now.hour * 60 + now.minute;
  const diff = cur - target;
  return diff >= 0 && diff < WINDOW_MS / 60000;
}

function fa(n) { return String(n).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]); }

function compose(sub, kind) {
  let s = {};
  try { s = JSON.parse(sub.summary || '{}'); } catch (e) {}
  const remaining = Number(s.remaining) || 0;
  const streak = Number(s.currentStreak) || 0;
  const en = sub.lang === 'en';
  const late = kind === 'late';
  let body;
  if (en) {
    body = late
      ? 'It is late and ' + remaining + ' things are still open. Close one and rest.'
      : remaining + ' things left for today. Take one small step now.';
    if (streak > 0 && remaining <= 2) body = 'Your ' + streak + '-day streak is at risk! Only ' + remaining + ' left.';
  } else {
    body = late
      ? 'شب شده و هنوز ' + fa(remaining) + ' کار مونده. یکیش رو ببند و بخواب.'
      : 'هنوز ' + fa(remaining) + ' کار تا پایان امروز مونده. همین حالا یک قدم کوچک بردار.';
    if (streak > 0 && remaining <= 2) body = 'استریک ' + fa(streak) + ' روزه در خطره! فقط ' + fa(remaining) + ' تا مونده.';
  }
  if (s.nextName) body += '\n' + (en ? 'Next: ' : 'بعدی: ') + s.nextName;
  return {
    title: en ? 'TikoChi reminder' : 'یادآوری تیکوچی',
    body,
    icon: '/assets/icons/icon-192.png',
    badge: '/assets/icons/icon-192.png',
    tag: 'tiko-widget-reminder',
    renotify: true,
    data: { url: '/', kind, remaining, nextName: s.nextName || '' },
    actions: [
      { action: 'done', title: en ? 'Done ✓' : 'انجام دادم ✓' },
      { action: 'snooze', title: en ? 'Later' : 'بعداً' }
    ]
  };
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (CRON_SECRET) {
    const auth = req.headers.authorization || '';
    if (auth !== 'Bearer ' + CRON_SECRET) return res.status(401).json({ error: 'unauthorized' });
  }
  if (!URL || !TOKEN || !PUB || !PRIV) return res.status(503).json({ error: 'not-configured' });

  try {
    const idsRes = await redis([['SMEMBERS', 'tiko:subs']]);
    const ids = (idsRes[0] && idsRes[0].result) || [];
    if (!ids.length) return res.status(200).json({ ok: true, sent: 0, total: 0 });

    const gets = await redis(ids.map(id => ['HGETALL', 'tiko:sub:' + id]));
    const subs = [];
    ids.forEach((id, i) => {
      const arr = (gets[i] && gets[i].result) || [];
      if (!arr.length) return;
      const o = { id };
      for (let k = 0; k < arr.length; k += 2) o[arr[k]] = arr[k + 1];
      if (o.endpoint && o.p256dh && o.auth) subs.push(o);
    });

    const due = [];
    for (const sub of subs) {
      let now;
      try { now = zonedParts(sub.tz || 'Asia/Tehran'); } catch (e) { now = zonedParts('Asia/Tehran'); }
      let s = {};
      try { s = JSON.parse(sub.summary || '{}'); } catch (e) {}
      const remaining = Number(s.remaining) || 0;
      const onlyInc = sub.onlyIfIncomplete !== '0';
      const stale = !sub.updatedAt || (Date.now() - Number(sub.updatedAt)) > STALE_MS;

      let kind = null;
      if (isDue(sub.time || '20:00', now)) kind = 'main';
      else if (sub.lateNudge === '1' && now.hour === 22 && now.minute < WINDOW_MS / 60000 && remaining > 0) kind = 'late';
      if (!kind) continue;
      if (kind === 'main' && onlyInc && !stale && remaining <= 0) continue;
      due.push({ sub, kind, date: now.date });
    }

    if (!due.length) return res.status(200).json({ ok: true, sent: 0, total: subs.length });

    const marks = await redis(due.map(d => ['SET', 'tiko:sent:' + d.sub.id + ':' + d.date + ':' + d.kind, '1', 'NX', 'EX', '93600']));

    let sent = 0, removed = 0;
    for (let i = 0; i < due.length; i++) {
      if (!marks[i] || marks[i].result !== 'OK') continue;
      const { sub, kind } = due[i];
      const payload = JSON.stringify(compose(sub, kind));
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
          { TTL: 3600, urgency: 'normal' }
        );
        sent++;
        await redis([
          ['HSET', 'tiko:sub:' + sub.id, 'lastSentAt', String(Date.now())],
          ['EXPIRE', 'tiko:sub:' + sub.id, String(90 * 24 * 3600)]
        ]);
      } catch (err) {
        const code = err && err.statusCode;
        if (code === 404 || code === 410) {
          await redis([['SREM', 'tiko:subs', sub.id], ['DEL', 'tiko:sub:' + sub.id]]);
          removed++;
        }
      }
    }
    return res.status(200).json({ ok: true, sent, removed, total: subs.length });
  } catch (e) {
    return res.status(500).json({ error: 'dispatch-failed', detail: String(e && e.message || e) });
  }
};
