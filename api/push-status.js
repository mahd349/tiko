function clean(v) {
  return String(v == null ? '' : v).trim().replace(/^["']|["']$/g, '').trim();
}

function inspectServiceAccount() {
  const raw = clean(process.env.FIREBASE_SERVICE_ACCOUNT);
  if (!raw) return { present: false };
  let obj = null, viaBase64 = false;
  try { obj = JSON.parse(raw); }
  catch (e) {
    try { obj = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')); viaBase64 = true; }
    catch (e2) { return { present: true, parsed: false, problem: 'متن داخل متغیر JSON معتبر نیست؛ کل فایل را دوباره کپی کن.' }; }
  }
  const keys = Object.keys(obj);
  const spacedKeys = keys.filter(k => k !== k.trim());
  const norm = {};
  keys.forEach(k => { norm[k.trim()] = typeof obj[k] === 'string' ? obj[k].trim() : obj[k]; });
  return {
    present: true,
    parsed: true,
    viaBase64,
    projectId: norm.project_id || null,
    clientEmail: norm.client_email || null,
    hasPrivateKey: !!norm.private_key,
    keyId: norm.private_key_id ? String(norm.private_key_id).slice(0, 8) : null,
    fieldNamesHadSpaces: spacedKeys.length > 0
  };
}

module.exports = (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  const secret = clean(process.env.CRON_SECRET);
  const given = clean(req.query && req.query.key);
  const pub = clean(process.env.VAPID_PUBLIC_KEY);
  const priv = clean(process.env.VAPID_PRIVATE_KEY);
  const sa = inspectServiceAccount();

  const ready = !!secret && !!pub && !!priv && sa.present && sa.parsed && sa.hasPrivateKey;
  let nextStep = 'همه‌چیز آماده است؛ سایت را باز کن و از تنظیمات، اعلان را روشن کن.';
  if (!secret) nextStep = 'در ورسل متغیر CRON_SECRET را بساز و بعد Redeploy کن.';
  else if (given && given !== secret) nextStep = 'رشته‌ای که در آدرس نوشتی با CRON_SECRET یکی نیست؛ دقیقاً همان مقدار را کپی کن.';
  else if (!pub || !priv) nextStep = 'آدرس api/vapid-init?key=… را باز کن و سه مقدار VAPID را در ورسل اضافه کن، بعد Redeploy.';
  else if (!sa.present) nextStep = 'کلید تازهٔ فایربیس را در متغیر FIREBASE_SERVICE_ACCOUNT بچسبان، بعد Redeploy.';
  else if (!sa.parsed || !sa.hasPrivateKey) nextStep = 'متن متغیر FIREBASE_SERVICE_ACCOUNT ناقص است؛ کل فایل JSON را از اول تا آخر کپی کن.';

  res.status(200).json({
    ready,
    cronSecretSet: !!secret,
    cronSecretLength: secret.length,
    keyInUrlMatches: given ? given === secret : null,
    vapidPublicKeySet: !!pub,
    vapidPrivateKeySet: !!priv,
    serviceAccount: sa,
    nextStep
  });
};
