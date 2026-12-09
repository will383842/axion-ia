/**
 * LE descriptif unique, en 5 longueurs emboîtées, adapté à la personne, avec TOUJOURS le lien de SA page (plan § 5).
 * Pur, déterministe, sans IA. Vouvoiement du lecteur, « je » pour la personne, aucun « ! ».
 *
 * Emboîtement : `moyen` commence par la 1re phrase de `court` ; `long` commence par `moyen` ; `longSansLien` est
 * `long` sans sa dernière phrase (le lien), SAUF que la variante Google n'a ni « gratuit », ni « sans engagement », ni
 * la phrase « établit le devis » (politique Google : ni promotion ni prix, la fiche ne doit pas faire passer la
 * personne pour un intermédiaire).
 */
import { APPEL_DIAGNOSTIC } from "../../fiches/commun";
import { PHRASE_MISSION, mentionApporteur } from "../../mention";
import type { DescriptifPersonne, PersonneKit } from "../types";
import { ACCROCHE } from "./accroche";

/** [À VALIDER par Will] — phrase de services, constante changeable en une ligne. */
export const PHRASE_SERVICES =
  "Je vous présente nos services : audit, formation et mise en place de l'IA.";
export const PHRASE_STATUT_JE = `J'exerce sous mon propre statut professionnel ; ${PHRASE_MISSION}`;
export const PHRASE_DIAGNOSTIC = `${APPEL_DIAGNOSTIC.titre}${APPEL_DIAGNOSTIC.accent}, ${APPEL_DIAGNOSTIC.texte}`;

/** Variante Google Business : sans « gratuit », sans « sans engagement », sans « établit le devis ». */
export const PHRASE_DIAGNOSTIC_GOOGLE =
  "Première étape : le Diagnostic IA, 45 minutes en visio ou par téléphone.";
export const PHRASE_STATUT_GOOGLE = "J'exerce sous mon propre statut professionnel.";

export const PLAFONDS = {
  titre: 220,
  court: 80,
  moyen: 150,
  long: 1200,
  longSansLien: 750,
} as const;

const propre = (s: string): string => s.replace(/\s+/g, " ").trim();

function listeFrancaise(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

export function descriptifDe(p: PersonneKit): DescriptifPersonne {
  const mention = mentionApporteur(p.accord);
  const lieu = p.lieu ? ` ${p.lieu}` : "";

  // Titre : « {intitulé} · {Mention}{lieu} », sans intitulé si trop long.
  const base = `${mention}${lieu}`;
  const avecIntitule = p.intitule ? `${p.intitule} · ${base}` : base;
  const titre = propre(avecIntitule.length <= PLAFONDS.titre ? avecIntitule : base);

  // Première phrase : avec le lieu tant que `moyen` tient dans 150, sinon sans.
  const candidates = [`${mention}${lieu}.`, `${mention}.`];
  const fin = ` ${ACCROCHE}.`;
  const premiere =
    candidates.find(
      (c) => c.length <= PLAFONDS.court && `${c}${fin} ${PHRASE_SERVICES}`.length <= PLAFONDS.moyen,
    ) ?? candidates[1]!;
  const court = propre(
    `${premiere}${fin}`.length <= PLAFONDS.court ? `${premiere}${fin}` : premiere,
  );
  const moyen = propre(`${premiere}${fin} ${PHRASE_SERVICES}`);

  // Long : secteurs (si 0 secteur : omise), Diagnostic, statut, lien. On rogne par le bas si nécessaire.
  const secteurs = p.secteurs.length
    ? `J'accompagne les entreprises${lieu}. Mes secteurs : ${listeFrancaise(p.secteurs)}.`
    : "";
  const corps = (avecSecteurs: boolean, avecStatut: boolean): string =>
    propre(
      [
        moyen,
        avecSecteurs ? secteurs : "",
        PHRASE_DIAGNOSTIC,
        avecStatut ? PHRASE_STATUT_JE : "",
      ].join(" "),
    );
  const lien = `Ma page : ${p.url}`;
  const essais: [boolean, boolean][] = [
    [true, true],
    [false, true],
    [false, false],
  ];
  const long = (() => {
    for (const [s, st] of essais) {
      const t = `${corps(s, st)} ${lien}`;
      if (t.length <= PLAFONDS.long) return t;
    }
    return `${corps(false, false)} ${lien}`;
  })();

  // Sans lien (Google Business) : variante non promotionnelle ; ni URL ni téléphone. Dernier recours : retirer le statut.
  const corpsGoogle = (avecSecteurs: boolean, avecStatut: boolean): string =>
    propre(
      [
        moyen,
        avecSecteurs ? secteurs : "",
        PHRASE_DIAGNOSTIC_GOOGLE,
        avecStatut ? PHRASE_STATUT_GOOGLE : "",
      ].join(" "),
    );
  const longSansLien = (() => {
    for (const [s, st] of essais) {
      const t = corpsGoogle(s, st);
      if (t.length <= PLAFONDS.longSansLien) return t;
    }
    return corpsGoogle(false, false);
  })();

  return { titre, court, moyen, long, longSansLien };
}
