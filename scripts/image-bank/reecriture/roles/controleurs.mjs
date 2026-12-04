// Rôles 3, 4 et 5 : FIDÉLITÉ (vision), SEO/GEO, COMPRÉHENSION ET ACCROCHE.
// Chacun juge les critères que la grille lui confie. Un avis manquant = échec.

import { GRILLE } from "../../../../src/server/image-bank/reecriture/grille.ts";
import { MODELE_SONNET } from "../client-api.mjs";
import { texteImageDe } from "../commun.mjs";

import {
  CRITERES_TOUJOURS_BLOQUANTS,
  EXEMPLE_ANNONCE,
  NIVEAUX,
  HORS_IMAGE,
  appelerJson,
  donnees,
  notesFiche,
  systemeCommun,
} from "./commun.mjs";
import { extraitPresent, racineChamp } from "./preuve.mjs";

/** Les critères dont l'échec peut être un MANQUE : extrait vide admis, champ nommé. */
export const CRITERES_ABSENCE = new Set([12, 13, 14, 22, 23, 24, 29, 30, 31]);

const PREUVE = [
  "Pour chaque critère, écrivez d'abord le constat, puis le champ de la fiche, l'extrait, la correction, et seulement ensuite le verdict \"ok\".",
  "Un critère est raté si vous citez la phrase fautive (extrait recopié mot pour mot du champ nommé) et dites ce qui, dans l'image ou les faits autorisés, la contredit, ou quelle exigence du critère elle ne tient pas.",
  `Critères ${[...CRITERES_ABSENCE].join(", ")} : quand quelque chose MANQUE, l'extrait peut rester vide, le champ étant nommé.`,
  "Les longueurs (caractères, mots, nombre de phrases et de questions) sont déjà vérifiées par script : ne les rejugez pas.",
].join(" ");

export const AGENTS = {
  fidelite: {
    vision: true,
    role:
      "Rôle : vérificateur de fidélité. Chaque affirmation sur l'image doit être visible dans l'image ; rien d'inventé (personnes, nombres, lieux) ; l'alt décrit ce qu'on voit. Soyez sévère. " +
      `${EXEMPLE_ANNONCE} ${HORS_IMAGE}`,
  },
  seo: {
    vision: true,
    role:
      "Rôle : relecteur SEO et citation par les moteurs. Jugez l'utilité propre de la fiche et la qualité de chaque champ demandé, image sous les yeux. La méta cite un élément visible de l'image ; la légende dit ce que l'image apporte au lecteur ; le résumé répond en une ou deux phrases. " +
      `${EXEMPLE_ANNONCE} ${HORS_IMAGE}`,
  },
  comprehension: {
    vision: false,
    role: "Rôle : compréhension et accroche. Lisez la fiche comme une dirigeante d'une boulangerie de 6 salariés qui n'a jamais utilisé l'IA, puis comme un dirigeant du secteur indiqué dans l'angle (s'il y en a un). En dix secondes de lecture, reformulez en une phrase ce qu'on vous apporte (clé \"reformulation\") ; une reformulation fausse ou vague rate le critère 29.",
  },
};

export const criteresDe = (agent) => GRILLE.filter((c) => c.controles.includes(agent));

/**
 * `{ "avis": { "8": { constat, champ, extrait, correction, ok } } }` → avis et retours.
 * Un avis négatif sans preuve retrouvée dans le champ cité est marqué `non_prouve` ;
 * il reste un échec : jamais un « ok ».
 */
export function validerAvis(agent, brut, fiche, numeros = null) {
  if (!brut?.avis || typeof brut.avis !== "object") throw new Error("clé « avis » absente");
  const avis = {};
  const retours = [];
  for (const { numero, libelle } of criteresDe(agent)) {
    if (numeros && !numeros.includes(numero)) continue;
    const jugement = brut.avis[String(numero)];
    avis[numero] = jugement?.ok === true;
    if (avis[numero]) continue;
    const champ = racineChamp(jugement?.champ);
    const extrait = String(jugement?.extrait ?? "").trim();
    const prouve =
      champ !== null &&
      (extrait ? extraitPresent(fiche, champ, extrait) : CRITERES_ABSENCE.has(numero));
    const constat = String(jugement?.constat || jugement?.raison || "non jugé");
    const correction = String(jugement?.correction ?? "");
    retours.push({
      critere: numero,
      libelle,
      champ,
      extrait,
      raison: correction ? `${constat} Correction : ${correction}` : constat,
      // Non classé = bloquant.
      bloquant: CRITERES_TOUJOURS_BLOQUANTS.includes(numero) || jugement?.bloquant !== false,
      ...(prouve ? {} : { non_prouve: true }),
    });
  }
  return { avis, retours, reformulation: String(brut.reformulation ?? "") };
}

/**
 * Un avis négatif sans preuve : la preuve est redemandée UNE fois, pour ces seuls
 * critères. Un « ok » de ce second appel est ignoré : seul l'arbitre peut trancher.
 */
export async function controler({ appel, agent, fiche, page, image, compter }) {
  const { role, vision } = AGENTS[agent];
  const demander = (numeros, rappel) => {
    const texte = [
      role,
      ...notesFiche(page),
      `Fiche proposée : ${donnees(fiche)}`,
      // Sans l'image, un agent ne juge pas son texte : on ne le lui transmet pas.
      ...(vision ? [`Texte lu dans l'image : ${donnees(texteImageDe(page))}`] : []),
      `Critères à juger : ${criteresDe(agent)
        .filter((c) => !numeros || numeros.includes(c.numero))
        .map((c) => `${c.numero}. ${c.libelle}`)
        .join(" ; ")}`,
      PREUVE,
      NIVEAUX,
      ...rappel,
      'Format : {"avis":{"<numéro>":{"constat":"","champ":"","extrait":"","correction":"","ok":true,"bloquant":true}},"reformulation":""}.',
    ].join("\n\n");
    return appelerJson(
      appel,
      {
        modele: MODELE_SONNET,
        effort: "low",
        maxTokens: 8000,
        system: systemeCommun(),
        contenu: vision ? [image, { type: "text", text: texte }] : [{ type: "text", text: texte }],
      },
      (brut) => validerAvis(agent, brut, fiche, numeros),
      compter,
    );
  };

  const premier = await demander(null, []);
  const douteux = premier.retours.filter((r) => r.non_prouve).map((r) => r.critere);
  if (douteux.length === 0) return premier;
  const second = await demander(douteux, [
    "Votre premier avis sur ces critères était négatif sans extrait retrouvé dans le champ cité. Il ne s'agit pas de changer de verdict : nommez le champ de la fiche et recopiez l'extrait fautif mot pour mot.",
  ]);
  // Seul un échec du second appel remplace le premier retour ; les avis restent ceux du premier.
  return {
    ...premier,
    retours: premier.retours.map((r) => {
      const repris = r.non_prouve && second.retours.find((s) => s.critere === r.critere);
      // La redemande cherche une preuve : elle ne déclasse jamais un reproche bloquant.
      return repris ? { ...repris, bloquant: r.bloquant || repris.bloquant } : r;
    }),
  };
}
