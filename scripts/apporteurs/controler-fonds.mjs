// Contrôle des fonds de flyers et du catalogue, et fabrication des aperçus, AVANT tout dépôt.
// Sans dépendance du projet : Node, poppler-utils (pdfinfo, pdftoppm, pdftotext) et webp (cwebp).
//   node scripts/apporteurs/controler-fonds.mjs liste <flyers|catalogue|tout>
//   node scripts/apporteurs/controler-fonds.mjs controler <flyers|catalogue|tout> <dossier des PDF>
// `controler` écrit dans le même dossier les aperçus, `manifeste.txt` et `empreinte.txt`.
// 🔒 La sortie va dans un journal PUBLIC : noms de fichiers et tailles seulement, jamais un chemin ni un texte lu.
// Les cotes recopient `supports/flyers-a5/modele.ts` et `supports/catalogue-2027/modele.ts` ; un essai l'exige.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const FOND_PERDU_MM = 3;
const TOLERANCE_MM = 0.1;
const POIDS_MIN = 500;
const POIDS_MAX_FLYER = 20 * 1_048_576;
const POIDS_MAX_CATALOGUE = 90 * 1_048_576;
export const POIDS_MAX_APERCU = 200 * 1024;

export const CLES_FLYERS = [
  "journee-ia",
  "formations",
  "automatisations",
  "audit",
  "dirigeants",
  "offres",
  "apports-ia",
  "loi-ia",
  "prochaine-etape",
  "depliant-offres",
  "tresorerie",
  "masse-salariale",
  "chiffre-affaires",
  "marges",
  "recrutement",
  "organisation",
  "rentabilite",
  "clients-perdus",
];

const zone = (x, base, largeur, corpsPt) => ({ x, base, largeur, corpsPt });
/** Par page : les zones nom et téléphone, qui doivent être vides dans le fond. */
export const GABARITS = {
  a5: {
    page: { largeur: 154, hauteur: 216 },
    apercu: { largeur: 640, hauteur: 908 },
    zones: [
      [zone(11, 199.06, 105.01, 10.5), zone(11, 193.89, 105.01, 21)],
      [zone(11, 194.59, 106.07, 9.5), zone(11, 190.11, 106.07, 17)],
    ],
  },
  depliant: {
    page: { largeur: 303, hauteur: 216 },
    apercu: { largeur: 1280, hauteur: 905 },
    zones: [[zone(109, 158.96, 49.08, 11.5), zone(109, 153.7, 49.08, 18.4)], []],
  },
};

export const PAGES_CATALOGUE = 16;
const zonesCatalogue = (d) => [
  zone(85.99 + d, 155.41 + d, 108.01, 14),
  zone(85.99 + d, 165.91 + d, 108.01, 27),
];
export const CATALOGUE = [
  {
    nom: "catalogue-2027-apporteur-fond.pdf",
    page: { largeur: 210, hauteur: 297 },
    zones: zonesCatalogue(0),
    option: "",
  },
  {
    nom: "catalogue-2027-apporteur-imprimeur.pdf",
    page: { largeur: 216, hauteur: 303 },
    zones: zonesCatalogue(3),
    option: "--imprimeur",
  },
];

const gabaritDe = (cle) => (cle === "depliant-offres" ? GABARITS.depliant : GABARITS.a5);

/** Les PDF attendus pour un choix. `zones` : une liste par page. */
export function attendus(choix) {
  if (!["flyers", "catalogue", "tout"].includes(choix)) throw new Error("choix inconnu");
  const flyers = CLES_FLYERS.map((cle) => {
    const g = gabaritDe(cle);
    return {
      groupe: "flyers",
      cle,
      nom: `${cle}-fond.pdf`,
      pages: 2,
      page: g.page,
      zones: g.zones,
      apercu: g.apercu,
      poidsMax: POIDS_MAX_FLYER,
    };
  });
  const catalogue = CATALOGUE.map((c) => ({
    groupe: "catalogue",
    nom: c.nom,
    option: c.option,
    pages: PAGES_CATALOGUE,
    page: c.page,
    zones: Array.from({ length: PAGES_CATALOGUE }, (_v, i) =>
      i === PAGES_CATALOGUE - 1 ? c.zones : [],
    ),
    poidsMax: POIDS_MAX_CATALOGUE,
  }));
  return [...(choix === "catalogue" ? [] : flyers), ...(choix === "flyers" ? [] : catalogue)];
}

const lancer = (outil, args) =>
  execFileSync(outil, args, { stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1_048_576 });

const pt = (mm) => (mm * 72) / 25.4;

/** `true` : tous les pixels (gris) sont à peu près identiques. */
function uniforme(pgm) {
  // En-tête « P5\n<l> <h>\n255\n » puis les octets.
  let debut = 0;
  for (let lignes = 0; lignes < 3; debut++) if (pgm[debut] === 10) lignes++;
  let min = 255;
  let max = 0;
  for (let i = debut; i < pgm.length; i++) {
    if (pgm[i] < min) min = pgm[i];
    if (pgm[i] > max) max = pgm[i];
  }
  return max - min < 8;
}

/** Les défauts d'un PDF ; liste vide : bon. Aucun texte lu n'est rendu. */
export function controler(chemin, attendu) {
  let octets;
  try {
    octets = readFileSync(chemin);
  } catch {
    return ["absent"];
  }
  if (octets.subarray(0, 5).toString("latin1") !== "%PDF-") return ["pas un PDF"];
  if (octets.length < POIDS_MIN || octets.length > attendu.poidsMax) {
    return [`poids anormal (${octets.length} octets)`];
  }
  let info;
  let pages;
  try {
    pages = Number(/^Pages:\s+(\d+)/m.exec(lancer("pdfinfo", [chemin]).toString())?.[1]);
    if (pages !== attendu.pages) return [`${pages} pages au lieu de ${attendu.pages}`];
    info = lancer("pdfinfo", ["-box", "-f", "1", "-l", String(pages), chemin]).toString();
  } catch {
    return ["PDF illisible"];
  }

  const defauts = [];
  const boites = [...info.matchAll(/^Page\s+\d+\s+MediaBox:\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)/gm)];
  const rotations = [...info.matchAll(/^Page\s+\d+\s+rot:\s+(\d+)/gm)];
  const { largeur, hauteur } = attendu.page;
  const auFormat =
    boites.length === pages &&
    boites.every((b) => {
      const l = ((Number(b[3]) - Number(b[1])) * 25.4) / 72;
      const h = ((Number(b[4]) - Number(b[2])) * 25.4) / 72;
      return Math.abs(l - largeur) <= TOLERANCE_MM && Math.abs(h - hauteur) <= TOLERANCE_MM;
    }) &&
    rotations.every((r) => Number(r[1]) % 360 === 0);
  if (!auFormat) return [`format différent de ${largeur} × ${hauteur} mm (ou page tournée)`];

  try {
    for (let page = 1; page <= pages; page++) {
      const p = ["-f", String(page), "-l", String(page)];
      if (uniforme(lancer("pdftoppm", [...p, "-r", "20", "-gray", chemin]))) {
        defauts.push(`page ${page} blanche ou unie`);
      }
      // La zone : de la ligne de base au haut des capitales. À 72 points par pouce, un pixel vaut un point.
      const remplie = (attendu.zones[page - 1] ?? []).some((z) => {
        const haut = pt(z.base) - 0.7 * z.corpsPt;
        const args = [
          ...p,
          "-r",
          "72",
          "-x",
          String(Math.round(pt(z.x))),
          "-y",
          String(Math.round(haut)),
          "-W",
          String(Math.round(pt(z.largeur))),
          "-H",
          String(Math.round(pt(z.base) - haut)),
          chemin,
          "-",
        ];
        return lancer("pdftotext", args).toString().trim() !== "";
      });
      if (remplie) defauts.push(`page ${page} : zone nom et téléphone déjà remplie`);
    }
  } catch {
    return ["PDF illisible"];
  }
  return defauts;
}

/** Les aperçus d'un fond (recto, verso) : fond perdu rogné, WebP de 200 Ko au plus. */
export function apercus(chemin, attendu, dossier) {
  const { largeur, hauteur } = attendu.apercu;
  const finiMm = attendu.page.largeur - 2 * FOND_PERDU_MM;
  // Rendu au double de la taille voulue, puis réduit : le texte reste lisible.
  const dpi = (2 * largeur * 25.4) / finiMm;
  const coupe = Math.round((FOND_PERDU_MM * dpi) / 25.4);
  const temp = mkdtempSync(join(tmpdir(), "apercu-"));
  try {
    return ["recto", "verso"].map((face, i) => {
      const base = join(temp, face);
      const p = ["-f", String(i + 1), "-l", String(i + 1)];
      lancer("pdftoppm", [...p, "-r", String(dpi), "-png", "-singlefile", chemin, base]);
      const png = `${base}.png`;
      const entete = readFileSync(png).subarray(16, 24);
      const l = entete.readUInt32BE(0) - 2 * coupe;
      const h = entete.readUInt32BE(4) - 2 * coupe;
      const nom = `${attendu.cle}-${face}.webp`;
      const sortie = join(dossier, nom);
      for (const qualite of [86, 78, 70, 62, 55]) {
        lancer("cwebp", [
          "-quiet",
          "-q",
          String(qualite),
          "-crop",
          ...[coupe, coupe, l, h].map(String),
          "-resize",
          String(largeur),
          String(hauteur),
          png,
          "-o",
          sortie,
        ]);
        if (statSync(sortie).size <= POIDS_MAX_APERCU) return { nom, face };
      }
      throw new Error(`${nom} : plus de 200 Ko même en qualité réduite`);
    });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

/** Empreinte globale des PDF sources (nom et contenu), sur 16 caractères. */
export function empreinte(dossier, liste) {
  const lignes = liste
    .map((a) => {
      const sha = createHash("sha256")
        .update(readFileSync(join(dossier, a.nom)))
        .digest("hex");
      return `${sha}  ${a.nom}`;
    })
    .sort();
  return createHash("sha256").update(lignes.join("\n")).digest("hex").slice(0, 16);
}

function main([commande, choix, dossier]) {
  const liste = attendus(choix);
  if (commande === "liste") {
    for (const a of liste) console.log(`${a.groupe} ${a.nom}`);
    return;
  }
  if (commande !== "controler" || !dossier) throw new Error("commande inconnue");

  let refus = 0;
  for (const a of liste) {
    const chemin = join(dossier, a.nom);
    const defauts = controler(chemin, a);
    if (defauts.length > 0) refus++;
    const taille = defauts.includes("absent") ? "" : ` (${statSync(chemin).size} octets)`;
    console.log(
      `${a.nom}${taille} : ${defauts.length > 0 ? `REFUSÉ, ${defauts.join(" ; ")}` : "bon"}`,
    );
  }
  if (refus > 0) throw new Error(`${refus} fichier(s) refusé(s) : rien n'est déposé`);

  const manifeste = [];
  for (const a of liste) {
    if (a.groupe === "catalogue") {
      manifeste.push(`catalogue-2027 ${a.nom} ${a.option}`.trim());
      continue;
    }
    manifeste.push(`flyer-a5 ${a.cle} ${a.nom}`);
    for (const { nom, face } of apercus(join(dossier, a.nom), a, dossier)) {
      console.log(`${nom} (${statSync(join(dossier, nom)).size} octets) : fabriqué`);
      manifeste.push(`flyer-a5 ${a.cle} ${nom} --${face}`);
    }
  }
  writeFileSync(join(dossier, "manifeste.txt"), `${manifeste.join("\n")}\n`);
  const valeur = empreinte(dossier, liste);
  writeFileSync(join(dossier, "empreinte.txt"), `${valeur}\n`);
  console.log(`EMPREINTE GLOBALE (${liste.length} PDF) : ${valeur}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    // Les messages d'erreur du système portent des chemins : on ne recopie que les nôtres.
    console.log(`::error::${err.code ? `erreur ${err.code}` : err.message}`);
    process.exit(1);
  }
}
