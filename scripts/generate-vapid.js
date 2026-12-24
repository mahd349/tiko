const webpush = require('web-push');
const keys = webpush.generateVAPIDKeys();
console.log('\n=== TikoChi VAPID keys ===');
console.log('Add these to Vercel → Project → Settings → Environment Variables:\n');
console.log('VAPID_PUBLIC_KEY=' + keys.publicKey);
console.log('VAPID_PRIVATE_KEY=' + keys.privateKey);
console.log('VAPID_SUBJECT=mailto:hello.routine@outlook.com');
console.log('\nKeep the private key secret. The public key is served to browsers via /api/push-config.\n');
