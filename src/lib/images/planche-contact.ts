/**
 * Planche de contact du système d'images : UNE page HTML locale avec toutes les fixtures de tous
 * les rôles, en taille réelle ET réduites à 300 px de large (la taille d'une vignette Google), pour
 * que Will valide à l'œil.
 *
 *   pnpm exec tsx src/lib/images/planche-contact.ts [dossier-de-sortie]
 *
 * Sans argument, écrit dans le dossier temporaire du système (`axion-ia-planche-images`) et affiche
 * le chemin de `planche.html`. Les PNG sont écrits à côté de la page. Aucun accès réseau, aucune base.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { BLANC, IVOIRE, SABLE_PROFOND, TEXTE, TEXTE_DOUX } from "./charte";
import { FIXTURES, TOUTES_LES_FIXTURES } from "./fixtures";
import { FORMATS, type NomFormat } from "./formats";
import sharp from "sharp";

import { altImage, rendreImage } from "./index";
import type { Role } from "./regles";

const echapper = (t: string): string =>
  t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

interface Carte {
  fichier: string;
  titre: string;
  alt: string;
  l: number;
  h: number;
}

async function ecrire(
  dossier: string,
  role: Role,
  donnees: Record<string, unknown>,
  format: NomFormat,
  fichier: string,
): Promise<Carte> {
  const reponse = await rendreImage(role, donnees as never, format);
  const octets = Buffer.from(await reponse.arrayBuffer());
  // La borne de poids peut renvoyer un JPEG : la planche garde des fichiers .png.
  const png =
    reponse.headers.get("content-type") === "image/jpeg"
      ? await sharp(octets).png().toBuffer()
      : octets;
  await writeFile(join(dossier, fichier), png);
  return {
    fichier,
    titre: fichier.replace(/\.png$/, ""),
    alt: altImage(role, donnees as never),
    ...FORMATS[format],
  };
}

const figure = (c: Carte, largeur?: number): string =>
  `<figure><img src="${c.fichier}" alt="${echapper(c.alt)}" width="${largeur ?? c.l}" height="${largeur ? Math.round((largeur * c.h) / c.l) : c.h}" loading="lazy"><figcaption>${echapper(c.titre)}${largeur ? "" : ` · ${c.l} × ${c.h}`}</figcaption></figure>`;

async function main(): Promise<void> {
  const dossier = process.argv[2] ?? join(tmpdir(), "axion-ia-planche-images");
  await mkdir(dossier, { recursive: true });

  const partage: Carte[] = [];
  for (const f of TOUTES_LES_FIXTURES)
    partage.push(await ecrire(dossier, f.role, f.donnees, "partage", `${f.role}-${f.nom}.png`));

  const reseaux: Carte[] = [];
  const modeles = [
    TOUTES_LES_FIXTURES.find((f) => f.role === "article")!,
    TOUTES_LES_FIXTURES.find((f) => f.role === "collaborateur")!,
  ];
  for (const format of ["carre", "portrait45", "story", "epingle", "miniature"] as NomFormat[]) {
    for (const m of modeles)
      reseaux.push(
        await ecrire(dossier, m.role, m.donnees, format, `${m.role}-${m.nom}-${format}.png`),
      );
  }

  const parRole = (Object.keys(FIXTURES) as Role[])
    .map(
      (role) =>
        `<h3>${role}</h3><div class="ligne">${partage
          .filter((c) => c.titre.startsWith(`${role}-`))
          .map((c) => figure(c))
          .join("")}</div>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Planche de contact des images</title>
<style>
  body { font-family: Manrope, system-ui, sans-serif; margin: 0; padding: 24px; background: ${IVOIRE}; color: ${TEXTE}; }
  h1 { font-size: 28px; margin: 0 0 4px; } h2 { margin: 40px 0 8px; font-size: 22px; } h3 { margin: 24px 0 8px; font-size: 16px; }
  p { max-width: 70ch; color: ${TEXTE_DOUX}; }
  .ligne { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
  figure { margin: 0; } img { display: block; max-width: 100%; height: auto; border: 1px solid ${SABLE_PROFOND}; background: ${BLANC}; }
  figcaption { font-size: 13px; color: ${TEXTE_DOUX}; margin-top: 4px; }
  .vignettes { display: flex; flex-wrap: wrap; gap: 12px; }
</style></head><body>
<h1>Planche de contact : images publiques Axion-IA.com</h1>
<p>Lot 0. Chaque image est montrée en taille réelle (par rôle), puis réduite à 300 px de large, comme dans les résultats Google et Bing. Rien n'est branché sur le site.</p>
<h2>1. Taille réelle, par rôle (1200 × 675)</h2>
${parRole}
<h2>2. Vignettes de 300 px, tous rôles confondus</h2>
<div class="vignettes">${partage.map((c) => figure(c, 300)).join("")}</div>
<h2>3. Formats réseaux (article et collaborateur)</h2>
<div class="ligne">${reseaux.map((c) => figure(c, c.l > c.h ? 420 : 240)).join("")}</div>
</body></html>`;
  await writeFile(join(dossier, "planche.html"), html);
  // eslint-disable-next-line no-console -- script de planche, sortie voulue
  console.log(
    `Planche écrite : ${join(dossier, "planche.html")} (${partage.length + reseaux.length} images)`,
  );
}

main().catch((erreur) => {
  console.error(erreur);
  process.exit(1);
});
