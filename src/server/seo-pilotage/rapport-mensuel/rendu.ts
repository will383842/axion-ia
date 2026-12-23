/**
 * Rapport mensuel d'une page (P-mesure-10). Module PUR : il reçoit des chiffres déjà lus.
 *
 * Règles : français simple ; une donnée absente s'écrit « pas encore mesuré », jamais 0 ; un mois
 * incomplet n'est comparé à rien ; aucune donnée de personne ; une page (listes bornées).
 */
export const NON_MESURE = "pas encore mesuré";
export const NB_HAUSSES_BAISSES = 3;
export const NB_LIGNES_LISTE = 5;

export interface Couverture {
  readonly mesures: number;
  readonly attendus: number;
}

export interface VariationPage {
  readonly chemin: string;
  readonly avant: number;
  readonly apres: number;
}

export interface ObjectifMensuel {
  readonly titre: string;
  readonly etat: string;
  /** Valeur déjà formatée ; `null` = pas encore mesurée. */
  readonly valeur: string | null;
}

export interface DonneesMensuelles {
  /** Mois rapporté et mois de comparaison (AAAA-MM). */
  readonly mois: string;
  readonly compare: string;
  readonly jours: Couverture;
  readonly joursCompare: Couverture;
  readonly totaux: {
    readonly clics: number;
    readonly impressions: number;
    readonly clicsAvant: number | null;
    readonly impressionsAvant: number | null;
  } | null;
  readonly objectifs: ReadonlyArray<ObjectifMensuel> | null;
  /** `null` = comparaison impossible (mois incomplet ou lecture en panne). */
  readonly hausses: ReadonlyArray<VariationPage> | null;
  readonly baisses: ReadonlyArray<VariationPage> | null;
  /** SHA mis en ligne pendant le mois, du plus ancien au plus récent. */
  readonly shas: ReadonlyArray<string> | null;
  readonly corrections: { readonly total: number; readonly lignes: ReadonlyArray<string> } | null;
  readonly alertes: {
    readonly ouvertes: ReadonlyArray<string>;
    readonly fausses: number;
    readonly reglees: number;
  } | null;
  readonly depensesUsd: number | null;
  readonly attendu: ReadonlyArray<string> | null;
}

const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

export function moisFr(mois: string): string {
  const [a, m] = mois.split("-");
  return `${MOIS[Number(m) - 1] ?? mois} ${a}`;
}

const complet = (c: Couverture): boolean => c.mesures >= c.attendus;

const nombre = (n: number): string => n.toLocaleString("fr-FR").replace(/\s/g, " ");

/** Mois de longueurs différentes (28 à 31 jours) : l'évolution porte sur la moyenne par jour. */
function evolution(courant: number, avant: number | null, d: DonneesMensuelles): string {
  if (avant === null || avant <= 0) return "";
  const [jours, joursAvant] = [d.jours.attendus, d.joursCompare.attendus];
  const p = Math.round(((courant * joursAvant) / (avant * jours) - 1) * 100);
  const base = jours === joursAvant ? "" : " par jour en moyenne";
  return ` (${p > 0 ? "+" : ""}${p} %${base} face au mois d'avant)`;
}

function borner(lignes: ReadonlyArray<string>): string[] {
  if (lignes.length <= NB_LIGNES_LISTE) return [...lignes];
  const reste = lignes.length - NB_LIGNES_LISTE;
  return [...lignes.slice(0, NB_LIGNES_LISTE), `et ${reste} autre(s), à voir dans la console`];
}

function lignesMois(d: DonneesMensuelles): string[] {
  if (d.jours.mesures === 0 || d.totaux === null) return [`Clics et affichages : ${NON_MESURE}`];
  if (!complet(d.jours)) {
    return [
      `Mois incomplet : ${d.jours.mesures} jours mesurés sur ${d.jours.attendus}. Aucune comparaison.`,
    ];
  }
  const lignes = [
    `Clics depuis Google : ${nombre(d.totaux.clics)}${evolution(d.totaux.clics, d.totaux.clicsAvant, d)}`,
    `Affichages dans Google : ${nombre(d.totaux.impressions)}${evolution(d.totaux.impressions, d.totaux.impressionsAvant, d)}`,
  ];
  if (!complet(d.joursCompare)) {
    lignes.push(`Pas de comparaison : ${moisFr(d.compare)} n'est pas mesuré en entier.`);
  }
  return lignes;
}

function lignesVariations(
  d: DonneesMensuelles,
  pages: ReadonlyArray<VariationPage> | null,
): string[] {
  if (pages === null) {
    return complet(d.jours) && complet(d.joursCompare)
      ? [NON_MESURE]
      : [`${NON_MESURE} (il faut deux mois entiers pour comparer)`];
  }
  if (pages.length === 0) return ["Aucune."];
  const lignes = pages
    .slice(0, NB_HAUSSES_BAISSES)
    .map((p) => `${p.chemin} : de ${nombre(p.avant)} à ${nombre(p.apres)} clics`);
  if (d.jours.attendus !== d.joursCompare.attendus) {
    lignes.push(
      `Classement à la moyenne par jour (${d.jours.attendus} jours contre ${d.joursCompare.attendus}).`,
    );
  }
  return lignes;
}

function blocs(d: DonneesMensuelles): Array<{ titre: string; lignes: string[] }> {
  const objectifs = d.objectifs?.length
    ? d.objectifs.map((o) =>
        o.valeur === null ? `${o.titre} : ${NON_MESURE}` : `${o.titre} : ${o.valeur}, ${o.etat}`,
      )
    : [NON_MESURE];
  const shas = d.shas?.length
    ? [
        `Mises en ligne du mois : SHA ${d.shas[0]!.slice(0, 7)}..${d.shas[d.shas.length - 1]!.slice(0, 7)}`,
      ]
    : [];
  const corrige: string[] = [];
  if (d.corrections === null) corrige.push(`Corrections de pages : ${NON_MESURE}`);
  else if (d.corrections.total === 0) corrige.push("Aucune correction de page appliquée ce mois.");
  else {
    corrige.push(`Corrections de pages appliquées : ${nombre(d.corrections.total)}`);
    corrige.push(...borner(d.corrections.lignes));
  }
  if (d.alertes === null) corrige.push(`Alertes : ${NON_MESURE}`);
  else {
    corrige.push(
      `Alertes réglées dans le mois : ${d.alertes.reglees} ; fausses alertes depuis le début : ${d.alertes.fausses}`,
    );
  }
  const attendu: string[] = [];
  if (d.attendu === null) attendu.push(NON_MESURE);
  else attendu.push(...(d.attendu.length ? borner(d.attendu) : ["Rien ce mois-ci."]));
  if (d.alertes?.ouvertes.length) {
    attendu.push(`Alertes encore ouvertes : ${d.alertes.ouvertes.length}`);
    attendu.push(...borner(d.alertes.ouvertes));
  }
  return [
    { titre: "Vos objectifs (28 derniers jours mesurés)", lignes: objectifs },
    { titre: "Le mois en chiffres", lignes: lignesMois(d) },
    { titre: "3 hausses (pages)", lignes: lignesVariations(d, d.hausses) },
    { titre: "3 baisses (pages)", lignes: [...lignesVariations(d, d.baisses), ...shas] },
    { titre: "Ce qui a été corrigé", lignes: corrige },
    {
      titre: "Dépenses d'IA du mois",
      lignes: [
        d.depensesUsd === null
          ? NON_MESURE
          : `${d.depensesUsd.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`,
      ],
    },
    { titre: "Ce qui est attendu de vous", lignes: attendu },
  ];
}

function echapper(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function construireRapportMensuel(d: DonneesMensuelles): {
  subject: string;
  html: string;
  text: string;
} {
  const titre = `Axion-IA.com : votre rapport de ${moisFr(d.mois)}`;
  const parties = blocs(d);
  const text = [
    titre,
    ...parties.flatMap((b) => ["", b.titre, ...b.lignes.map((l) => `- ${l}`)]),
  ].join("\n");
  const corps = parties
    .map(
      (b) =>
        `<h3 style="margin:18px 0 6px">${echapper(b.titre)}</h3><ul style="margin:0;padding-left:20px">${b.lignes
          .map((l) => `<li>${echapper(l)}</li>`)
          .join("")}</ul>`,
    )
    .join("");
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"></head><body style="font-family:sans-serif;color:#2a2520;max-width:600px;margin:0 auto;padding:20px"><h2 style="color:#b23f16">${echapper(titre)}</h2>${corps}</body></html>`;
  return { subject: titre, html, text };
}
