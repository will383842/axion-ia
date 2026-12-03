// Rôles 3, 4 et 5 : FIDÉLITÉ (vision), SEO/GEO, COMPRÉHENSION ET ACCROCHE.
// Chacun juge les critères que la grille lui confie. Un avis manquant = échec.

import { GRILLE } from "../../../../src/server/image-bank/reecriture/grille.ts";
import { MODELE_SONNET } from "../client-api.mjs";
import { texteImageDe } from "../commun.mjs";

import { EXEMPLE_ANNONCE, appelerJson, donnees, notesFiche, systemeCommun } from "./commun.mjs";

export const AGENTS = {
  fidelite: {
    vision: true,
    role:
      "Rôle : vérificateur de fidélité. Chaque affirmation doit être visible dans l'image ; rien d'inventé (personnes, nombres, lieux) ; l'alt décrit ce qu'on voit. Soyez sévère : au moindre doute, le critère est raté. " +
      EXEMPLE_ANNONCE,
  },
  seo: {
    vision: true,
    role:
      "Rôle : relecteur SEO et citation par les moteurs. Jugez l'utilité propre de la fiche et la qualité de chaque champ demandé, image sous les yeux. La méta cite un élément visible de l'image ; la légende dit ce que l'image apporte au lecteur ; le résumé répond en une ou deux phrases. " +
      EXEMPLE_ANNONCE,
  },
  comprehension: {
    vision: false,
    role: "Rôle : compréhension et accroche. Lisez la fiche comme une dirigeante d'une boulangerie de 6 salariés qui n'a jamais utilisé l'IA, puis comme un dirigeant du secteur indiqué dans l'angle (s'il y en a un). En dix secondes de lecture, reformulez en une phrase ce qu'on vous apporte (clé \"reformulation\") ; une reformulation fausse ou vague rate le critère 29.",
  },
};

export const criteresDe = (agent) => GRILLE.filter((c) => c.controles.includes(agent));

/** `{ "avis": { "8": { "ok": true, "raison": "" } } }` → avis et raisons. */
export function validerAvis(agent, brut) {
  if (!brut?.avis || typeof brut.avis !== "object") throw new Error("clé « avis » absente");
  const avis = {};
  const retours = [];
  for (const { numero, libelle } of criteresDe(agent)) {
    const jugement = brut.avis[String(numero)];
    avis[numero] = jugement?.ok === true;
    if (!avis[numero]) {
      retours.push({ critere: numero, libelle, raison: String(jugement?.raison ?? "non jugé") });
    }
  }
  return { avis, retours, reformulation: String(brut.reformulation ?? "") };
}

export function controler({ appel, agent, fiche, page, image, compter }) {
  const { role, vision } = AGENTS[agent];
  const texte = [
    role,
    ...notesFiche(page),
    `Fiche proposée : ${donnees(fiche)}`,
    // Sans l'image, un agent ne juge pas son texte : on ne le lui transmet pas.
    ...(vision ? [`Texte lu dans l'image : ${donnees(texteImageDe(page))}`] : []),
    `Critères à juger : ${criteresDe(agent)
      .map((c) => `${c.numero}. ${c.libelle}`)
      .join(" ; ")}`,
    'Format : {"avis":{"<numéro>":{"ok":true,"raison":""}},"reformulation":""}. Une raison précise pour chaque critère raté.',
  ].join("\n\n");
  return appelerJson(
    appel,
    {
      modele: MODELE_SONNET,
      effort: "low",
      maxTokens: 4000,
      system: systemeCommun(),
      contenu: vision ? [image, { type: "text", text: texte }] : [{ type: "text", text: texte }],
    },
    (brut) => validerAvis(agent, brut),
    compter,
  );
}
