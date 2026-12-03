import { aBase64Url, cifrar, deBase64Url, firmaVapid } from './webPush';

const texto = new TextEncoder();

async function hkdf(salt: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: string | Uint8Array<ArrayBuffer>, bytes: number) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: typeof info === 'string' ? texto.encode(info) : info }, k, bytes * 8));
}

/** Descifra como lo haría el móvil (RFC 8291), para comprobar que lo cifrado es correcto. */
async function descifrarComoMovil(cuerpo: Uint8Array<ArrayBuffer>, privada: CryptoKey, publicaMovil: Uint8Array<ArrayBuffer>, auth: Uint8Array<ArrayBuffer>) {
  const salt = cuerpo.slice(0, 16);
  const rs = new DataView(cuerpo.buffer, cuerpo.byteOffset).getUint32(16);
  const largo = cuerpo[20];
  const publicaServidor = cuerpo.slice(21, 21 + largo);
  const clave = await crypto.subtle.importKey('raw', publicaServidor, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const compartido = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: clave }, privada, 256));
  const info = new Uint8Array([...texto.encode('WebPush: info\0'), ...publicaMovil, ...publicaServidor]);
  const ikm = await hkdf(auth, compartido, info, 32);
  const cek = await hkdf(salt, ikm, 'Content-Encoding: aes128gcm\0', 16);
  const nonce = await hkdf(salt, ikm, 'Content-Encoding: nonce\0', 12);
  const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const claro = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, k, cuerpo.slice(21 + largo)));
  return { rs, delimitador: claro[claro.length - 1], texto: new TextDecoder().decode(claro.slice(0, -1)) };
}

describe('webPush', () => {
  it('base64url ida y vuelta', () => {
    const b = new Uint8Array([0, 251, 255, 62, 63, 1]);
    expect(aBase64Url(b)).not.toMatch(/[+/=]/);
    expect([...deBase64Url(aBase64Url(b))]).toEqual([...b]);
  });

  it('cifra de forma que el móvil lo puede descifrar (aes128gcm)', async () => {
    const movil = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const publica = new Uint8Array((await crypto.subtle.exportKey('raw', movil.publicKey)) as ArrayBuffer);
    const auth = crypto.getRandomValues(new Uint8Array(16));
    const contenido = JSON.stringify({ titulo: 'JR Pass', cuerpo: 'Sale a la venta mañana a las 12:00.' });
    const cuerpo = await cifrar(contenido, { p256dh: aBase64Url(publica), auth: aBase64Url(auth) });
    const r = await descifrarComoMovil(cuerpo, movil.privateKey, publica, auth);
    expect(r).toEqual({ rs: 4096, delimitador: 2, texto: contenido });
  });

  it('firma VAPID verificable con la clave pública, para el origen del endpoint', async () => {
    const par = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const publica = new Uint8Array((await crypto.subtle.exportKey('raw', par.publicKey)) as ArrayBuffer);
    const jwk = await crypto.subtle.exportKey('jwk', par.privateKey);
    const ahora = new Date('2026-12-03T10:00:00Z');
    const jwt = await firmaVapid('https://web.push.apple.com/abc/def', { publica: aBase64Url(publica), privada: jwk.d!, contacto: 'https://albaviajera.pages.dev' }, ahora);
    const [cab, datos, firma] = jwt.split('.');
    expect(JSON.parse(new TextDecoder().decode(deBase64Url(datos)))).toEqual({ aud: 'https://web.push.apple.com', exp: ahora.getTime() / 1000 + 43_200, sub: 'https://albaviajera.pages.dev' });
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, par.publicKey, deBase64Url(firma), texto.encode(`${cab}.${datos}`));
    expect(ok).toBe(true);
  });
});

describe('webPush con el ejemplo del RFC 8291 (apéndice A)', () => {
  it('da exactamente el mismo mensaje cifrado', async () => {
    const asPublica = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
    const raw = deBase64Url(asPublica);
    const jwk = { kty: 'EC', crv: 'P-256', x: aBase64Url(raw.slice(1, 33)), y: aBase64Url(raw.slice(33, 65)) };
    const privateKey = await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const publicKey = await crypto.subtle.importKey('raw', raw, { name: 'ECDH', namedCurve: 'P-256' }, true, []);
    const cuerpo = await cifrar(
      'When I grow up, I want to be a watermelon',
      { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' },
      deBase64Url('DGv6ra1nlYgDCS1FRnbzlw'),
      { privateKey, publicKey },
    );
    expect(aBase64Url(cuerpo)).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    );
  });
});
