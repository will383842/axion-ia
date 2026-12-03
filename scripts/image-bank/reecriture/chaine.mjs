// G9-11, plan §4 : la chaîne d'UNE fiche. Au plus 3 tours de rédaction, puis
// l'arbitre Opus une seule fois ; encore un échec = fiche refusée (textes actuels
// gardés). L'état est écrit après chaque tour : une reprise ne repaie rien.

import { controlerFiche } from "../../../src/server/image-bank/reecriture/controles-fiche.ts";
import { noterFiche } from "../../../src/server/image-bank/reecriture/grille.ts";
import { controlerUnicite } from "../../../src/server/image-bank/reecriture/unicite.ts";

import { MODELE_OPUS, MODELE_SONNET } from "./client-api.mjs";
import { chevrons } from "./controler.mjs";
import { controler } from "./roles/controleurs.mjs";
import { aRelire, relire } from "./roles/pilote.mjs";
import { rediger } from "./roles/redacteur.mjs";

export const TOURS_MAX = 3;
const NOMS_AGENTS = ["fidelite", "seo", "comprehension"];

/** Les statuts qu'une reprise ne recalcule pas (sauf `--refaire`). */
export const STATUTS_DEFINITIFS = ["validee", "refusee"];

export const etatNeuf = (page) => ({
  slug: page.slug,
  lot: page.lot,
  module: page.module,
  villeSlug: page.villeSlug,
  statut: "en_correction",
  tours: 0,
  arbitre: false,
  cout_usd: 0,
  rates: [],
  retours: [],
  fiche: null,
});

const contexte = (page) => ({
  slug: page.slug,
  module: page.module,
  villeSlug: page.villeSlug,
});

/** Les contrôles à 0 $ : règles de la fiche, puis unicité contre les fiches validées. */
export function controlesGratuits(fiche, page, acceptees) {
  return [
    ...chevrons(fiche),
    ...controlerFiche(fiche, contexte(page)),
    ...controlerUnicite({ ...fiche, slug: page.slug }, acceptees),
  ];
}

const retourScript = (m) => ({
  critere: m.critere,
  champ: m.champ,
  raison: m.proche
    ? `${m.message} : trop proche de ${m.proche} (score ${m.score.toFixed(2)}) ; changez d'angle, de situation et de secteur d'exemple`
    : `${m.message}${m.extrait ? ` : « ${m.extrait} »` : ""}`,
});

const numeros = (retours) => [...new Set(retours.map((r) => r.critere))].sort((a, b) => a - b);

/** Scripts, puis les trois agents, puis le pilote. Renvoie la liste des ratés. */
async function evaluer({ appel, fiche, page, image, acceptees, compter }) {
  const manquements = controlesGratuits(fiche, page, acceptees);
  if (manquements.length > 0) return manquements.map(retourScript);

  const verdicts = await Promise.all(
    NOMS_AGENTS.map((agent) => controler({ appel, agent, fiche, page, image, compter })),
  );
  const avis = Object.fromEntries(NOMS_AGENTS.map((agent, i) => [agent, verdicts[i].avis]));
  const note = noterFiche({ manquements: [], uniciteMesuree: true, avis });
  if (!note.validee) return verdicts.flatMap((v) => v.retours);

  if (aRelire(page, fiche)) {
    const relecture = await relire({ appel, fiche, page, image, compter });
    if (!relecture.validee) {
      return [{ critere: 23, raison: `pilote : ${relecture.raisons.join(" ; ") || "refus"}` }];
    }
  }
  return [];
}

/**
 * `acceptees` : les fiches validées (partagé entre les fiches traitées en même
 * temps) ; `sauver(etat)` écrit l'état sur disque.
 */
export async function traiterFiche({
  appel,
  page,
  image,
  etat,
  acceptees,
  anglesPris,
  consignePilote,
  sauver,
}) {
  const compter = (cout) => {
    etat.cout_usd += cout;
  };
  while (etat.tours < TOURS_MAX || !etat.arbitre) {
    const arbitrage = etat.tours >= TOURS_MAX;
    // Une rédaction déjà payée mais pas encore contrôlée est reprise telle quelle.
    let fiche = etat.a_evaluer ? etat.fiche : null;
    if (!fiche) {
      fiche = await rediger({
        appel,
        modele: arbitrage ? MODELE_OPUS : MODELE_SONNET,
        image,
        compter,
        page,
        consignePilote,
        anglesPris,
        retours: etat.retours,
        precedente: etat.fiche,
      });
      etat.fiche = fiche;
      etat.a_evaluer = true;
      sauver(etat);
    }
    const retours = await evaluer({ appel, fiche, page, image, acceptees, compter });
    // Une autre fiche a pu être validée pendant les appels : unicité revérifiée ici,
    // sans aucune attente entre le contrôle et l'inscription.
    if (retours.length === 0) {
      retours.push(...controlerUnicite({ ...fiche, slug: page.slug }, acceptees).map(retourScript));
    }
    if (arbitrage) etat.arbitre = true;
    else etat.tours++;
    delete etat.a_evaluer;
    etat.retours = retours;
    etat.rates = numeros(retours);
    if (retours.length === 0) {
      etat.statut = "validee";
      acceptees.push({ ...fiche, slug: page.slug });
      sauver(etat);
      return etat;
    }
    sauver(etat);
  }
  etat.statut = "refusee";
  sauver(etat);
  return etat;
}
