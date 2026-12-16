/**
 * HMAC-SHA256 synchrone, en JavaScript pur : `url.ts` est importé par `seo.ts`, lui-même importé
 * par des routes `runtime = "edge"` (ex. `/ai.txt`), où `node:crypto` n'est pas disponible et fait
 * échouer le build webpack. Vérifié contre `node:crypto` dans `__tests__/hmac.spec.ts`.
 */
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const rotd = (x: number, n: number): number => (x >>> n) | (x << (32 - n));

export function sha256(donnees: Uint8Array): Uint8Array {
  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const longueur = donnees.length;
  const total = (((longueur + 9 + 63) >> 6) << 6) >>> 0;
  const m = new Uint8Array(total);
  m.set(donnees);
  m[longueur] = 0x80;
  const vue = new DataView(m.buffer);
  vue.setUint32(total - 8, Math.floor((longueur * 8) / 0x100000000), false);
  vue.setUint32(total - 4, (longueur * 8) >>> 0, false);
  const w = new Uint32Array(64);
  for (let bloc = 0; bloc < total; bloc += 64) {
    for (let i = 0; i < 16; i++) w[i] = vue.getUint32(bloc + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const w15 = w[i - 15]!;
      const w2 = w[i - 2]!;
      const s0 = rotd(w15, 7) ^ rotd(w15, 18) ^ (w15 >>> 3);
      const s1 = rotd(w2, 17) ^ rotd(w2, 19) ^ (w2 >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h as unknown as number[] as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    for (let i = 0; i < 64; i++) {
      const S1 = rotd(e, 6) ^ rotd(e, 11) ^ rotd(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i]! + w[i]!) >>> 0;
      const S0 = rotd(a, 2) ^ rotd(a, 13) ^ rotd(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    const sortie = [a, b, c, d, e, f, g, hh];
    for (let i = 0; i < 8; i++) h[i] = (h[i]! + sortie[i]!) >>> 0;
  }
  const res = new Uint8Array(32);
  const v = new DataView(res.buffer);
  for (let i = 0; i < 8; i++) v.setUint32(i * 4, h[i]!, false);
  return res;
}

export function hmacSha256(cle: Uint8Array, message: Uint8Array): Uint8Array {
  const kk = cle.length > 64 ? sha256(cle) : cle;
  const ipad = new Uint8Array(64).fill(0x36);
  const opad = new Uint8Array(64).fill(0x5c);
  for (let i = 0; i < kk.length; i++) {
    ipad[i] = ipad[i]! ^ kk[i]!;
    opad[i] = opad[i]! ^ kk[i]!;
  }
  const interne = new Uint8Array(64 + message.length);
  interne.set(ipad);
  interne.set(message, 64);
  const externe = new Uint8Array(64 + 32);
  externe.set(opad);
  externe.set(sha256(interne), 64);
  return sha256(externe);
}

/** Comparaison à durée constante de deux chaînes. */
export function egalesDureeConstante(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
