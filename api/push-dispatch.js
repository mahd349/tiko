const admin = require('firebase-admin');
const webpush = require('web-push');

function clean(v) {
  return String(v == null ? '' : v).trim().replace(/^["']|["']$/g, '').trim();
}

const CRON_SECRET = clean(process.env.CRON_SECRET);
const PUB = clean(process.env.VAPID_PUBLIC_KEY);
const PRIV = clean(process.env.VAPID_PRIVATE_KEY);
const SUBJECT = clean(process.env.VAPID_SUBJECT) || 'mailto:hello.routine@outlook.com';
const MAX_CATCHUP_MIN = 120;
const STALE_MS = 36 * 3600 * 1000;

if (PUB && PRIV) webpush.setVapidDetails(SUBJECT, PUB, PRIV);

function normalizeCred(obj) {
  const out = {};
  Object.keys(obj || {}).forEach(k => {
    const v = obj[k];
    out[String(k).trim()] = typeof v === 'string' ? v.trim() : v;
  });
  if (out.private_key) out.private_key = String(out.private_key).replace(/\\n/g, '\n');
  return out;
}

function parseServiceAccount() {
  const raw = clean(process.env.FIREBASE_SERVICE_ACCOUNT);
  if (!raw) throw new Error('no-service-account');
  let obj;
  try { obj = JSON.parse(raw); }
  catch (e) {
    try { obj = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')); }
    catch (e2) { throw new Error('service-account-parse-failed'); }
  }
  const cred = normalizeCred(obj);
  if (!cred.private_key || !cred.client_email) throw new Error('service-account-incomplete');
  return cred;
}

function getApp() {
  if (admin.apps.length) return admin.app();
  return admin.initializeApp({ credential: admin.credential.cert(parseServiceAccount()) });
}
function store() { getApp(); return admin.firestore(); }

function pad(n) { return String(n).padStart(2, '0'); }
function hhmm(min) { min = ((min % 1440) + 1440) % 1440; return pad(Math.floor(min / 60)) + ':' + pad(min % 60); }
function fa(n) { return String(n).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]); }

function localDate(tz) {
  try {
    const p = {};
    new Intl.DateTimeFormat('en-GB', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date()).forEach(x => { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day;
  } catch (e) {
    const d = new Date();
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
}

function compose(d, kind) {
  const s = d.summary || {};
  const remaining = Number(s.remaining) || 0;
  const streak = Number(s.currentStreak) || 0;
  const en = d.lang === 'en';
  let body;
  if (en) {
    body = kind === 'late'
      ? 'It is late and ' + remaining + ' things are still open. Close one and rest.'
      : remaining + ' things left for today. Take one small step now.';
    if (streak > 0 && remaining <= 2) body = 'Your ' + streak + '-day streak is at risk! Only ' + remaining + ' left.';
  } else {
    body = kind === 'late'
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
  res.setHeader('Cache-Control', 'no-store');

  if (!CRON_SECRET) return res.status(503).json({ error: 'cron-secret-not-configured' });

  const header = String(req.headers.authorization || '').trim();
  const queryKey = clean(req.query && req.query.key);
  const ok = header === 'Bearer ' + CRON_SECRET || queryKey === CRON_SECRET;
  if (!ok) return res.status(401).json({ error: 'unauthorized', hint: 'key in URL does not match CRON_SECRET' });

  if (!PUB || !PRIV) return res.status(503).json({ error: 'vapid-not-configured' });

  try {
    const db = store();
    const metaRef = db.collection('pushMeta').doc('cron');
    const metaSnap = await metaRef.get();
    const now = Date.now();
    const last = metaSnap.exists && Number(metaSnap.data().lastRunAt) ? Number(metaSnap.data().lastRunAt) : now - 10 * 60000;
    const span = Math.min(MAX_CATCHUP_MIN, Math.max(1, Math.ceil((now - last) / 60000)));

    const nowMin = new Date().getUTCHours() * 60 + new Date().getUTCMinutes();
    const windowList = [];
    for (let i = span - 1; i >= 0; i--) windowList.push(hhmm(nowMin - i));
    const wanted = new Set(windowList);

    const found = new Map();
    for (let i = 0; i < windowList.length; i += 10) {
      const chunk = windowList.slice(i, i + 10);
      const snap = await db.collection('pushSubs').where('dueUtc', 'array-contains-any', chunk).get();
      snap.forEach(doc => { if (!found.has(doc.id)) found.set(doc.id, doc.data()); });
    }

    let sent = 0, removed = 0, skipped = 0;

    for (const [id, d] of found) {
      if (!d || d.enabled === false || !d.endpoint || !d.p256dh || !d.auth) { skipped++; continue; }
      const today = localDate(d.tz || 'Asia/Tehran');
      let kind = null;
      if (d.mainUtc && wanted.has(d.mainUtc) && d.lastSentMain !== today) kind = 'main';
      else if (d.lateNudge && d.lateUtc && wanted.has(d.lateUtc) && d.lastSentLate !== today) kind = 'late';
      if (!kind) { skipped++; continue; }

      const s = d.summary || {};
      const remaining = Number(s.remaining) || 0;
      const stale = !d.updatedAt || (now - Number(d.updatedAt)) > STALE_MS;
      if (kind === 'late' && remaining <= 0) { skipped++; continue; }
      if (kind === 'main' && d.onlyIfIncomplete !== false && !stale && remaining <= 0) { skipped++; continue; }

      try {
        await webpush.sendNotification(
          { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
          JSON.stringify(compose(d, kind)),
          { TTL: 3600, urgency: 'normal' }
        );
        sent++;
        const patch = { lastSentAt: now };
        if (kind === 'main') patch.lastSentMain = today; else patch.lastSentLate = today;
        await db.collection('pushSubs').doc(id).set(patch, { merge: true });
      } catch (err) {
        const code = err && err.statusCode;
        if (code === 404 || code === 410) {
          await db.collection('pushSubs').doc(id).delete().catch(() => {});
          removed++;
        }
      }
    }

    await metaRef.set({ lastRunAt: now }, { merge: true });
    return res.status(200).json({ ok: true, span, candidates: found.size, sent, removed, skipped });
  } catch (e) {
    const msg = String((e && e.message) || e);
    if (msg === 'no-service-account') return res.status(503).json({ error: 'no-service-account' });
    if (msg === 'service-account-parse-failed') return res.status(503).json({ error: 'service-account-parse-failed' });
    if (msg === 'service-account-incomplete') return res.status(503).json({ error: 'service-account-incomplete' });
    return res.status(500).json({ error: 'dispatch-failed', detail: msg });
  }
};
