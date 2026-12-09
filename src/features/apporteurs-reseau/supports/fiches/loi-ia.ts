import type { FicheTextes } from "../types";
import { APPEL_DIAGNOSTIC } from "./commun";

/**
 * Le jour où les faits de S04 ont été vérifiés sur les sources officielles (`VERIFICATION-LOI-IA.md`). Ce n'est
 * PAS la date d'impression : à chaque nouvelle publication de la Commission, on revérifie, puis on change cette
 * constante (et au plus tard en juin 2027). Pas de conseil juridique personnalisé : information générale.
 */
export const DATE_VERIFICATION_LOI_IA = "09/12/2026";

/** La mention en petit de S04 (8 pt, fond clair) : information générale, date, sources. */
export const MENTION_LOI_IA = `Information générale, à jour au ${DATE_VERIFICATION_LOI_IA}, ne remplace pas un conseil juridique. Sources : règlement (UE) 2024/1689 modifié par le règlement (UE) 2026/1744 ; Commission européenne, 26/11/2026.`;

/**
 * S04 : les textes de `TEXTES-CLIENTS-CLARTE.md` § S04 (faits vérifiés le 09/12/2026, sources officielles).
 * Aucun prix, aucune garantie : la garantie reste dans S03 seule ; la Journée IA n'est citée que comme
 * moyen de lancer les quatre gestes.
 */
export function ficheLoiIa(): FicheTextes {
  return {
    cle: "loi-ia",
    titreDocument: "La loi européenne sur l’IA · Axion-IA.com",
    carteStyle: "frise",
    hauteurHero: 60,
    hauteurCarte: 46,
    hero: {
      avant: "Vos équipes utilisent ChatGPT ? La loi européenne ",
      accent: "vous concerne déjà",
      apres: "",
      chapo:
        "Depuis le 2 février 2025, toute entreprise dont les salariés utilisent l’IA au travail doit agir pour qu’ils sachent s’en servir. Quelle que soit sa taille.",
      pastilles: ["Déjà en vigueur", "Toutes les tailles", "Aucun certificat imposé"],
      arche: "",
    },
    avant: [
      {
        type: "test",
        titre: "Êtes-vous ",
        accent: "concerné ?",
        sous: "Une seule case suffit.",
        items: [
          "Vos salariés utilisent ChatGPT ou Copilot",
          "Un assistant automatique répond à vos clients",
          "Un logiciel trie vos CV",
        ],
      },
    ],
    cartes: [
      {
        numero: "1",
        etiquette: "2 février 2025",
        titre: "Former vos équipes",
        texte: "Chacun doit savoir se servir de l’IA et en connaître les risques.",
        pastille: "En vigueur",
      },
      {
        numero: "2",
        etiquette: "2 août 2026",
        titre: "Dire quand c’est une IA",
        texte:
          "Signaler une image, une vidéo ou un son truqués par IA. Pour un assistant qui répond à vos clients, le plus sûr est de l’afficher.",
        pastille: "En vigueur",
      },
      {
        numero: "3",
        etiquette: "2 décembre 2027",
        titre: "Décisions sur des personnes",
        texte:
          "Tri de CV, évaluation des salariés, crédit aux particuliers : un humain contrôle, les personnes sont informées.",
        pastille: "À venir",
      },
      {
        numero: "4",
        etiquette: "2 août 2028",
        titre: "Pour les fabricants",
        texte:
          "IA intégrée à des machines ou à des dispositifs médicaux : surtout pour les fabricants.",
        pastille: "À venir",
      },
    ],
    apres: [
      {
        type: "vrai-faux",
        titre: "Ce qu’on entend, ",
        accent: "et ce qui est vrai",
        items: [
          {
            affirmation: "« Il faut un certificat. »",
            reponse:
              "Faux : ni certificat, ni organisme agréé, ni durée imposée. Garder une trace interne est conseillé.",
          },
          {
            affirmation: "« C’est pour les grandes entreprises. »",
            reponse:
              "Faux : la règle vaut pour toutes. Les PME ont des allègements, pas une dispense.",
          },
          {
            affirmation: "« La règle a été supprimée. »",
            reponse:
              "Faux : elle a été réécrite en 2026. Vous devez agir, sans avoir à garantir le niveau de chaque salarié.",
          },
        ],
      },
      {
        type: "duo",
        clair: {
          titre: "Les sanctions",
          texte:
            "Les plus lourdes visent les usages interdits. Pour une PME, c’est toujours le plus faible des deux plafonds.",
          detail:
            "Usages interdits, jusqu’à 35 M€ ou 7 % du chiffre d’affaires mondial ; transparence et décisions sur des personnes, jusqu’à 15 M€ ou 3 %.",
        },
        sombre: {
          titre: "Par où commencer",
          texte:
            "Lister vos outils, fixer les règles, former, garder une trace. La Journée IA lance ces quatre gestes dans vos locaux : vos équipes sont formées l’après-midi, chaque participant reçoit une attestation. Ce n’est ni une obligation ni une certification.",
        },
      },
    ],
    appel: APPEL_DIAGNOSTIC,
    bonus: MENTION_LOI_IA,
  };
}
