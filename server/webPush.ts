/**
 * Web Push sin librerías, solo WebCrypto (vale en Workers, Pages Functions y Node):
 * cifrado aes128gcm (RFC 8291) y firma VAPID ES256 (RFC 8292). Apple, Google y Mozilla aceptan lo mismo.
 */

export interface DestinoPush {
  endpoint: string;
  /** Clave pública del móvil (base64url, 65 bytes). */
  p256dh: string;
  /** Secreto del móvil (base64url, 16 bytes). */
  auth: string;
}

export interface ClavesVapid {
  /** Pública sin comprimir (base64url, 65 bytes): la misma que usa el móvil al suscribirse. */
  publica: string;
  /** Privada (base64url, 32 bytes: la `d` del JWK). */
  privada: string;
  /** "mailto:…" o "https://…": a quién avisar si hay problemas (lo pide el estándar). */
  contacto: string;
}

export type ResultadoPush = 'enviado' | 'caducada' | 'error';

const codificador = new TextEncoder();
/** Texto a bytes (copiado, para que valga igual con los tipos del navegador y los de Workers). */
const bytesDe = (t: string): Uint8Array<ArrayBuffer> => new Uint8Array(codificador.encode(t));

export function aBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function deBase64Url(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return bytes;
}

function unir(...partes: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const res = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of partes) {
    res.set(p, i);
    i += p.length;
  }
  return res;
}

async function hkdf(salt: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, bytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const clave = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, clave, bytes * 8));
}

/** Cifra el contenido para un móvil (un solo registro aes128gcm). */
export async function cifrar(
  contenido: string,
  destino: Pick<DestinoPush, 'p256dh' | 'auth'>,
  salt = crypto.getRandomValues(new Uint8Array(16)),
  /** Solo para comprobar con el ejemplo del RFC: normalmente se crea una clave nueva en cada aviso. */
  claveLocal?: CryptoKeyPair,
): Promise<Uint8Array<ArrayBuffer>> {
  const publicaMovil = deBase64Url(destino.p256dh);
  const secreto = deBase64Url(destino.auth);
  const local = claveLocal ?? ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair);
  const publicaLocal = new Uint8Array((await crypto.subtle.exportKey('raw', local.publicKey)) as ArrayBuffer);
  const claveMovil = await crypto.subtle.importKey('raw', publicaMovil, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  // Sin tipo a propósito: los tipos de Workers llaman `$public` a lo que el estándar (y el runtime) llama `public`.
  const ecdh = { name: 'ECDH', public: claveMovil };
  const compartido = new Uint8Array(await crypto.subtle.deriveBits(ecdh, local.privateKey, 256));

  const ikm = await hkdf(secreto, compartido, unir(bytesDe('WebPush: info\0'), publicaMovil, publicaLocal), 32);
  const cek = await hkdf(salt, ikm, bytesDe('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, bytesDe('Content-Encoding: nonce\0'), 12);

  const clave = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, clave, unir(bytesDe(contenido), new Uint8Array([2]))));

  const cabecera = new Uint8Array(21);
  cabecera.set(salt, 0);
  new DataView(cabecera.buffer).setUint32(16, 4096);
  cabecera[20] = publicaLocal.length;
  return unir(cabecera, publicaLocal, cifrado);
}

/** JWT ES256 de VAPID para el servidor de avisos de `endpoint` (válido 12 h). */
export async function firmaVapid(endpoint: string, claves: ClavesVapid, ahora = new Date()): Promise<string> {
  const publica = deBase64Url(claves.publica);
  const privada = await crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x: aBase64Url(publica.slice(1, 33)), y: aBase64Url(publica.slice(33, 65)), d: claves.privada, ext: true },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const json = (o: object) => aBase64Url(bytesDe(JSON.stringify(o)));
  const datos = `${json({ typ: 'JWT', alg: 'ES256' })}.${json({ aud: new URL(endpoint).origin, exp: Math.floor(ahora.getTime() / 1000) + 12 * 3600, sub: claves.contacto })}`;
  const firma = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privada, bytesDe(datos)));
  return `${datos}.${aBase64Url(firma)}`;
}

/** Manda un aviso. 'caducada' = el móvil ya no lo quiere (permiso quitado, app borrada): hay que olvidar la suscripción. */
export async function enviarPush(destino: DestinoPush, contenido: object, claves: ClavesVapid): Promise<ResultadoPush> {
  const cuerpo = await cifrar(JSON.stringify(contenido), destino);
  const r = await fetch(destino.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${await firmaVapid(destino.endpoint, claves)}, k=${claves.publica}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(24 * 3600),
      Urgency: 'high',
    },
    body: cuerpo,
  });
  if (r.ok) return 'enviado';
  if (r.status === 404 || r.status === 410) return 'caducada';
  console.error('Web Push', r.status, await r.text().catch(() => ''));
  return 'error';
}
