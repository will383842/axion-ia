// G9-11, plan §4 et §7 : découpage des fiches en lots. L0 = calibration, 10 fiches.

export const NOMS_LOTS = ["L0", "L1", "L2", "L3", "L4", "L5", "L6", "L7", "LP"];
export const TAILLE_CALIBRATION = 10;
export const TAILLE_GROUPE = 30;

/** Les trois exemples du plan §9. */
export const EXEMPLES_DU_PLAN = [
  "axion-ia-audit-ia-analyse-processus-entreprise-consultant-banniere",
  "axion-ia-analyse-contrat-clauses-risque-68-pages-2-minutes-ia-banniere",
  "axion-ia-audit-ia-chaos-ordre-performance-gain-temps-couts-carre",
];

const PROMESSE_SLUG = /garanti|zero-risque|sans-risque|equipe-de-12/;
const PROMESSE_PIXELS = /garanti|z[ée]ro\s+risque|sans\s+risque|[ée]quipe\s+de\s+(?:12|douze)/i;

/** Image dont le slug ou le texte incrusté porte une promesse (lot LP, §7). */
export const portePromesse = (fiche) =>
  PROMESSE_SLUG.test(fiche.slug) || PROMESSE_PIXELS.test(fiche.texteImage ?? "");

export function lotDeBase(fiche) {
  if (portePromesse(fiche)) return "LP";
  if (fiche.module === "ville") return "L5";
  if (fiche.module === "audits") return "L1";
  if (fiche.module === "interventions") return "L2";
  if (fiche.module === "implementations") return "L3";
  if (fiche.module === "un-a-un" || fiche.module === "proposition") return "L4";
  if (fiche.module === "logo" || /citation|affiche|logo/.test(fiche.slug)) return "L7";
  return "L6";
}

/** Dix fiches variées, toujours les mêmes pour un même inventaire. */
export function calibration(fiches) {
  const triees = [...fiches].sort((a, b) => a.slug.localeCompare(b.slug));
  const choisies = new Set(EXEMPLES_DU_PLAN.filter((slug) => triees.some((f) => f.slug === slug)));
  const ordre = ["L2", "L3", "L4", "L5", "L6", "L7", "LP", "L1"];
  let ajoute = true;
  while (choisies.size < TAILLE_CALIBRATION && ajoute) {
    ajoute = false;
    for (const lot of ordre) {
      if (choisies.size >= TAILLE_CALIBRATION) break;
      const fiche = triees.find((f) => lotDeBase(f) === lot && !choisies.has(f.slug));
      if (fiche) {
        choisies.add(fiche.slug);
        ajoute = true;
      }
    }
  }
  return choisies;
}

/** Chaque fiche reçoit un seul lot ; celles de la calibration sont en L0. */
export function repartir(fiches) {
  const l0 = calibration(fiches);
  return fiches.map((f) => ({ ...f, lot: l0.has(f.slug) ? "L0" : lotDeBase(f) }));
}

/** « tous » ou une liste de lots ; tout nom inconnu lève. */
export function lotsDemandes(valeur) {
  const demandes = String(valeur || "L0")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  if (demandes.length === 1 && demandes[0] === "tous") return [...NOMS_LOTS];
  for (const lot of demandes) {
    if (!NOMS_LOTS.includes(lot)) throw new Error(`Lot inconnu : ${lot}`);
  }
  return demandes;
}

/** Des groupes de 30 au plus, voisins par slug (donc par sujet). */
export function groupes(fiches) {
  const resultat = [];
  for (const lot of NOMS_LOTS) {
    const duLot = fiches.filter((f) => f.lot === lot).sort((a, b) => a.slug.localeCompare(b.slug));
    for (let i = 0; i < duLot.length; i += TAILLE_GROUPE) {
      resultat.push({
        nom: `${lot}-${i / TAILLE_GROUPE + 1}`,
        fiches: duLot.slice(i, i + TAILLE_GROUPE),
      });
    }
  }
  return resultat;
}
