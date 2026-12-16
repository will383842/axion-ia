// G9-11, plan §4 : la chaîne d'UNE fiche. Au plus 3 tours de rédaction (à partir du
// 2e, seuls les champs cités sont réécrits), puis
// l'arbitre Opus une seule fois ; encore un défaut BLOQUANT = fiche refusée (textes
// actuels gardés). Les autres reproches sont corrigés tant qu'il reste des tours,
// puis gardés en « avertissements » d'une fiche validée.
// L'état est écrit après chaque tour : une reprise ne repaie rien.

import {
  controlerFiche,
  estBloquant,
} from "../../../src/server/image-bank/reecriture/controles-fiche.ts";
import { controlerUnicite } from "../../../src/server/image-bank/reecriture/unicite.ts";

import { MODELE_OPUS, MODELE_SONNET } from "./client-api.mjs";
import { chevrons } from "./controler.mjs";
import { CRITERES_TOUJOURS_BLOQUANTS } from "./roles/commun.mjs";
import { controler } from "./roles/controleurs.mjs";
import { aRelire, relire } from "./roles/pilote.mjs";
import { CHAMPS_FICHE, extraitPresent, racineChamp } from "./roles/preuve.mjs";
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
  texteImage: page.texteImage,
  statut: "en_correction",
  tours: 0,
  arbitre: false,
  rates: [],
  retours: [],
  historique: [],
  fiche: null,
});

const contexte = (page) => ({
  slug: page.slug,
  module: page.module,
  villeSlug: page.villeSlug,
  texteImage: page.texteImage,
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
  ...(m.extrait ? { extrait: m.extrait } : {}),
  bloquant: estBloquant(m),
  raison: m.proche
    ? `${m.message} : trop proche de ${m.proche} (score ${m.score.toFixed(2)}) ; changez d'angle, de situation et de secteur d'exemple`
    : `${m.message}${m.extrait ? ` : « ${m.extrait} »` : ""}`,
});

const numeros = (retours) => [...new Set(retours.map((r) => r.critere))].sort((a, b) => a - b);

/**
 * Les champs à rouvrir. `null` : la fiche entière (un retour prouvé ne désigne pas de
 * champ). Un retour sans preuve est écarté, sauf pour l'arbitre qui peut toucher au
 * champ nommé ; si aucun champ n'est connu, l'arbitre reprend la fiche entière.
 */
export function champsFautifs(retours, fiche, arbitre = false) {
  const champs = new Set();
  for (const r of retours) {
    if (r.non_prouve) {
      if (arbitre && racineChamp(r.champ)) champs.add(racineChamp(r.champ));
      continue;
    }
    // La Journée IA proposée à une ETI se corrige dans l'angle, les liens et les textes.
    if (/à une ETI/.test(r.raison)) return null;
    const cites = r.champs ?? String(r.champ ?? "").split("/");
    const racines = cites.map(racineChamp);
    if (racines.length === 0 || racines.includes(null)) return null;
    for (const champ of racines) champs.add(champ);
    // Un lien refusé peut être écrit dans un texte ; une offre changée change les liens.
    if (racines.includes("liens") && r.extrait) {
      for (const champ of CHAMPS_FICHE) {
        if (extraitPresent(fiche, champ, r.extrait)) champs.add(champ);
      }
    }
    if (racines.includes("angle")) champs.add("liens");
  }
  return arbitre && champs.size === 0 ? null : [...champs];
}

/** Scripts, puis les trois agents, puis le pilote. Renvoie les reproches des deux niveaux. */
async function evaluer({ appel, fiche, page, image, acceptees, compter }) {
  const script = controlesGratuits(fiche, page, acceptees).map(retourScript);
  // Un défaut bloquant vu par script : aucun agent n'est payé.
  if (script.some(estBloquant)) return script;

  const verdicts = await Promise.all(
    NOMS_AGENTS.map((agent) => controler({ appel, agent, fiche, page, image, compter })),
  );
  const retours = [...script, ...verdicts.flatMap((v) => v.retours)];

  if (!retours.some(estBloquant) && aRelire(page, fiche)) {
    const relecture = await relire({ appel, fiche, page, image, compter });
    if (!relecture.validee) {
      retours.push({
        critere: relecture.criteres[0] ?? 23,
        pilote: true,
        bloquant:
          relecture.bloquant ||
          relecture.criteres.some((n) => CRITERES_TOUJOURS_BLOQUANTS.includes(n)),
        ...(relecture.champs.length ? { champs: relecture.champs } : {}),
        raison: `pilote : ${relecture.raisons.join(" ; ") || "refus"}`,
      });
    }
  }
  return retours;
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
    // Le coût ne s'écrit nulle part dans l'état (artefact public) : la dépense est au compteur.
    void cout;
  };
  etat.historique ??= [];
  while (!etat.arbitre) {
    const arbitrage = Boolean(etat.vers_arbitre) || etat.tours >= TOURS_MAX;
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
        champs:
          etat.fiche && etat.retours.length
            ? champsFautifs(etat.retours, etat.fiche, arbitrage)
            : null,
        historique: etat.historique.slice(0, -1),
        arbitre: arbitrage,
      });
      etat.fiche = fiche;
      etat.a_evaluer = true;
      sauver(etat);
    }
    const retours = await evaluer({ appel, fiche, page, image, acceptees, compter });
    // Une autre fiche a pu être validée pendant les appels : unicité revérifiée ici,
    // sans aucune attente entre le contrôle et l'inscription.
    if (!retours.some(estBloquant)) {
      retours.push(...controlerUnicite({ ...fiche, slug: page.slug }, acceptees).map(retourScript));
    }
    if (arbitrage) etat.arbitre = true;
    else etat.tours++;
    delete etat.a_evaluer;
    etat.historique.push({ tour: arbitrage ? "arbitre" : etat.tours, retours: [...retours] });
    // Un avis resté sans preuve : ni « ok », ni correction à l'aveugle, l'arbitre tranche.
    if (retours.some((r) => r.non_prouve && estBloquant(r))) etat.vers_arbitre = true;
    etat.retours = retours;
    etat.rates = numeros(retours);
    const dernierTour = arbitrage || etat.tours >= TOURS_MAX;
    // Un avertissement sans preuve ne se corrige pas : inutile d'attendre pour lui.
    const aCorriger = retours.some((r) => !r.non_prouve);
    if (!retours.some(estBloquant) && (dernierTour || !aCorriger)) {
      etat.statut = "validee";
      etat.avertissements = retours.map(({ critere, champ, champs, raison }) => ({
        critere,
        champ: champ ?? champs?.join("/") ?? "",
        raison,
      }));
      etat.retours = [];
      etat.rates = [];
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
