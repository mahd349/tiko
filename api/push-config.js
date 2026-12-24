module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const pub = process.env.VAPID_PUBLIC_KEY || '';
  res.status(200).json({ configured: !!pub, publicKey: pub });
};
