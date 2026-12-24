const webpush = require('web-push');

module.exports = (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  const secret = process.env.CRON_SECRET || '';
  const given = (req.query && req.query.key) || '';
  if (!secret || given !== secret) return res.status(401).json({ error: 'unauthorized' });

  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return res.status(200).json({ ok: true, alreadyConfigured: true, publicKey: process.env.VAPID_PUBLIC_KEY });
  }

  const keys = webpush.generateVAPIDKeys();
  return res.status(200).json({
    ok: true,
    alreadyConfigured: false,
    copyTheseIntoVercelEnv: {
      VAPID_PUBLIC_KEY: keys.publicKey,
      VAPID_PRIVATE_KEY: keys.privateKey,
      VAPID_SUBJECT: 'mailto:hello.routine@outlook.com'
    },
    next: 'Add the three values above in Vercel → Settings → Environment Variables, then redeploy and delete this file.'
  });
};
