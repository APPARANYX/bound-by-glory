// Run once from either the extracted package or braid/multiplayer in a checkout.
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createSecureContext } from 'node:tls';

const [address, cert, key] = process.argv.slice(2);
if (!address || !!cert !== !!key || process.argv.length > 5) {
  throw new Error(
    'Usage: npm run setup -- https://host:8787 /path/fullchain.pem /path/privkey.pem (omit both files behind a local HTTPS proxy)'
  );
}
const url = new URL(address);
if (url.protocol !== 'https:' || url.origin !== address.replace(/\/$/, '')) {
  throw new Error('Use an HTTPS origin with no path or credentials');
}
const entries = {
  BRAID_HOST: cert ? '0.0.0.0' : '127.0.0.1',
  PORT: cert ? url.port || 443 : 8787,
  BRAID_ORIGIN: url.origin,
  BRAID_CODE: randomBytes(18).toString('base64url')
};
if (cert) {
  createSecureContext({ cert: readFileSync(cert), key: readFileSync(key) });
  entries.BRAID_CERT = resolve(cert);
  entries.BRAID_KEY = resolve(key);
}
const body = Object.entries(entries)
  .map(([k, v]) => {
    if (/['\r\n]/.test(v)) throw new Error('Do not use quotes or newlines in certificate paths');
    return k + "='" + v + "'\n";
  })
  .join('');
writeFileSync('.env', body, { flag: 'wx', mode: 0o600 });
console.log('Created .env. Share the BRAID_CODE value privately with invited players. Start with npm start.');
if (!cert) console.log('Proxy', url.origin, 'to http://127.0.0.1:8787 with WebSocket upgrades enabled.');
