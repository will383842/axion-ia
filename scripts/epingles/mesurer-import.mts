/**
 * Mesure de la durée de `imageImportService.importImage` sur une image d'épingle synthétique
 * (plan infographies § 2.2 : « porte AVANT S-2 », seuil 6 s au 95ᵉ centile face au délai de 10 s
 * du client du Studio).
 *
 * PNG 1000×1500 BRUITÉ et infographie réaliste, chacun sans profil (avant) puis avec le profil
 * épingle (après), `MESURE_IMPORTS` imports (10 par défaut), dossier jetable.
 * Usage : `pnpm exec tsx scripts/epingles/mesurer-import.mts` — rien n'est écrit hors du dossier
 * temporaire créé ici, qui est supprimé en sortie. Aucun secret, aucune vraie image.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir, cpus } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import sharp from "sharp";

const dossier = mkdtempSync(join(tmpdir(), "mesure-import-"));
process.env.IMAGE_BANK_STORAGE_PATH = dossier;
(process.env as Record<string, string>).NODE_ENV = "production";

const { imageImportService } =
  await import("../../src/server/image-bank/services/image-import.service");

const L = 1000;
const H = 1500;
const N = Number(process.env.MESURE_IMPORTS ?? 10);

// 1) Pire cas : PNG BRUITÉ (le bruit empêche la compression de tricher).
const bruit = randomBytes(L * H * 3);
const png = await sharp(bruit, { raw: { width: L, height: H, channels: 3 } })
  .png()
  .toBuffer();

// 2) Cas réaliste : infographie verticale (aplats, dégradé, blocs, icônes, texte), rendue par SVG.
const blocs = Array.from({ length: 5 }, (_, i) => {
  const y = 260 + i * 230;
  return `<rect x="70" y="${y}" width="860" height="190" rx="14" fill="${["#faf8f3", "#ffffff"][i % 2]}" stroke="#c24a1b" stroke-width="3"/>
  <circle cx="160" cy="${y + 95}" r="48" fill="#1a4dd9"/>
  <text x="250" y="${y + 85}" font-family="sans-serif" font-size="40" font-weight="700" fill="#2a2520">Étape ${i + 1} du chiffrage</text>
  <text x="250" y="${y + 135}" font-family="sans-serif" font-size="28" fill="#2a2520">Relever, chiffrer puis valider avec l'équipe</text>`;
}).join("");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${H}">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#faf8f3"/><stop offset="1" stop-color="#f0dccf"/></linearGradient></defs>
<rect width="100%" height="100%" fill="url(#g)"/>
<text x="70" y="150" font-family="sans-serif" font-size="64" font-weight="700" fill="#c24a1b">Chiffrer un chantier</text>
<text x="70" y="210" font-family="sans-serif" font-size="34" fill="#2a2520">en cinq étapes simples</text>${blocs}</svg>`;
const infographie = await sharp(Buffer.from(svg)).png().toBuffer();

const scenarios = [
  { nom: `PNG ${L}x${H} bruité`, buffer: png },
  { nom: `infographie réaliste ${L}x${H}`, buffer: infographie },
] as const;
const profils = [
  { nom: "avant (banque, sans profil)", profil: undefined },
  { nom: "après (profil épingle)", profil: "epingle" as const },
] as const;

const centileDe = (tri: number[], p: number) =>
  tri[Math.min(tri.length - 1, Math.ceil((p / 100) * tri.length) - 1)]!;
const ms = (x: number) => `${Math.round(x)} ms`;

const resultats: Array<Record<string, unknown>> = [];
try {
  for (const sc of scenarios) {
    for (const pr of profils) {
      const durees: number[] = [];
      for (let i = 0; i < N; i++) {
        const t = performance.now();
        await imageImportService.importImage({
          buffer: sc.buffer,
          mimetype: "image/png",
          originalFilename: "synthetique.png",
          ...(pr.profil ? { profil: pr.profil } : {}),
        });
        durees.push(performance.now() - t);
      }
      const tri = [...durees].sort((a, b) => a - b);
      resultats.push({
        image: `${sc.nom}, ${(sc.buffer.byteLength / 1024).toFixed(0)} Kio`,
        profil: pr.nom,
        imports: N,
        p50: ms(centileDe(tri, 50)),
        p95: ms(centileDe(tri, 95)),
        min: ms(tri[0]!),
        max: ms(tri[tri.length - 1]!),
        sousLeSeuil6s: centileDe(tri, 95) < 6000,
      });
    }
  }
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
console.log(
  JSON.stringify({ cpus: cpus().length, seuilPlan: "6000 ms au p95", resultats }, null, 2),
);
