// Planche avant | après. node planche.cjs <captures> <sortie.jpg> <hauteur> <cle>...
const sharp = require(process.env.SHARP); const [, , D, S, H, ...K] = process.argv; const h = Number(H);
(async () => {
  const cases = []; let x = 0;
  for (const k of K) for (const v of ["avant", "apres"]) { const b = await sharp(`${D}/${v}/${k}.jpg`).resize({ height: h }).toBuffer({ resolveWithObject: true });
    cases.push({ input: b.data, left: x, top: 26 }); cases.push({ input: Buffer.from(`<svg width="${b.info.width}" height="26"><text x="2" y="18" font-size="13" font-family="sans-serif" fill="${v === "avant" ? "#a00" : "#060"}">${v} ${k}</text></svg>`), left: x, top: 0 }); x += b.info.width + (v === "avant" ? 6 : 20); }
  await sharp({ create: { width: x, height: h + 26, channels: 3, background: "#fff" } }).composite(cases).jpeg({ quality: 80 }).toFile(S);
})();
