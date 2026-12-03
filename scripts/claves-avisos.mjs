// Genera las claves VAPID de los avisos y las deja puestas:
//  - la pública en wrangler.toml y avisos/wrangler.toml ([vars] VAPID_PUBLICA),
//  - la privada como secreto en el Worker de avisos y en el proyecto de Pages (nunca se enseña ni se guarda).
// Uso: npm run avisos:claves   (una sola vez; si se repite, hay que volver a activar los avisos en los móviles)
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { webcrypto } from 'node:crypto';

const b64url = (b) => Buffer.from(b).toString('base64url');

const par = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const publica = b64url(await webcrypto.subtle.exportKey('raw', par.publicKey));
const privada = (await webcrypto.subtle.exportKey('jwk', par.privateKey)).d;

function secreto(args) {
  console.log(`\n> npx wrangler ${args.join(' ')}`);
  const r = spawnSync('npx', ['wrangler', ...args], { input: privada + '\n', stdio: ['pipe', 'inherit', 'inherit'], shell: true });
  if (r.status !== 0) {
    console.error('\nNo se ha podido guardar el secreto. No se ha cambiado nada: vuelve a lanzar el script.');
    process.exit(1);
  }
}

secreto(['secret', 'put', 'VAPID_PRIVADA', '--config', 'avisos/wrangler.toml']);
secreto(['pages', 'secret', 'put', 'VAPID_PRIVADA', '--project-name', 'albaviajera']);

for (const f of ['wrangler.toml', 'avisos/wrangler.toml']) {
  const t = readFileSync(f, 'utf8');
  if (!/^VAPID_PUBLICA = ".*"$/m.test(t)) throw new Error(`No encuentro VAPID_PUBLICA en ${f}`);
  writeFileSync(f, t.replace(/^VAPID_PUBLICA = ".*"$/m, `VAPID_PUBLICA = "${publica}"`));
}
console.log(`\nListo. Clave pública puesta en wrangler.toml y avisos/wrangler.toml:\n${publica}`);
console.log('Ahora: npm run deploy:avisos  y  npm run deploy');
