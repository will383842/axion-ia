/**
 * Fiche formation v2027 : questions de l'ancienne fiche, remises en bas de page (bloc « Autres questions »).
 *
 * L'ancienne fiche (`src/components/formations/FormationDetailPage.tsx`) affichait 11 questions : celles du catalogue,
 * plus six questions de gabarit dérivées des faits de la formation. La fiche 2027 n'en garde que 2 à 4 en haut.
 * Ici reviennent : les questions du catalogue non reprises en haut, et les questions de gabarit, avec les mêmes filtres
 * que le reste de la fiche (`phraseOk`, `epurer` : aucune durée, aucun prix, aucune forme écartée du registre).
 *
 * Chaque question nomme la formation : aucune question n'est la même sur deux fiches (norme N3 d).
 * Non remises (à trancher par Will) : la question sur l'AI Act (positionnement du 22/12), les questions de durée
 * (« 4 heures suffisent-elles ? », « scinder les 2 jours »), de prix et de financement.
 */
import { getFormationV2, type FormationV2 } from "@/content/formations/catalog-v2";
import { getFormationOutils, getFormationPrerequis } from "@/content/formations/catalog-v2-facts";
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";

import { epurer, phraseOk, type FicheDonnees } from "./fiche-donnees";

/** Jamais remis en bas, dans l'intitulé comme dans la réponse : prix, financement, durée, AI Act, mentions de certification. */
const HORS_BLOC =
  /prix|tarif|co[uû]t|financement|finan[cç]able|financée?s?\b|dur[ée]e|combien de temps|\d\s*heures?\b|\bjours?\b|qualiopi|certifi|opco|cpf|ai act|article 4/i;

const MOTS_MIN = 15;

/** Apostrophes typographiques, pas de tiret long, espaces simples. */
function typo(t: string): string {
  return t
    .replace(/'/g, "\u2019")
    .replace(/\s+[—–]\s+/g, ", ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Question prête à afficher, ou `null` si l'intitulé ou la réponse porte un sujet écarté (`HORS_BLOC`). */
export function propre(q: string, r: string): QuestionFaq | null {
  if (!phraseOk(q)) return null;
  const brute = typo(epurer(r));
  const reponse = brute && !/[.!?…]$/.test(brute) ? `${brute}.` : brute;
  if (HORS_BLOC.test(`${q} ${reponse}`) || reponse.split(/\s+/).length < MOTS_MIN) return null;
  return { q: typo(q), r: reponse };
}

function gabarit(f: FormationV2, d: FicheDonnees): Array<QuestionFaq | null> {
  const nom = d.nomFil;
  // Le matériel du catalogue détaille « en présentiel ; en distanciel » : la réponse garde le premier cas, le second
  // est déjà dans le bloc « En pratique » de la fiche.
  const materiel = (d.pratique.materiel.split(/\s*;\s*/)[0] ?? "").replace(/[.\s]+$/, "");
  const adaptee =
    f.categorie === "metier" || f.categorie === "secteur"
      ? `Oui, la formation « ${nom} » s’adapte à votre entreprise : le programme est celui ${f.categorie === "metier" ? "du métier" : "du secteur"}, et les ateliers travaillent sur les documents et les cas réels apportés par vos participants, préparés avec vous avant la session.`
      : `Oui, la formation « ${nom} » s’adapte à votre entreprise : les cas travaillés valent dans tout secteur, et vos équipes appliquent la méthode à leurs propres situations pendant les exercices. Pour une fonction ou un secteur précis, il existe des formations par métier et par secteur d’activité.`;
  return [
    propre(
      `Quelle différence entre la formation « ${nom} » et la Journée IA ?`,
      `La formation « ${nom} » répond à un besoin de formation défini avec vous, sur devis écrit. La Journée IA, elle, réunit dans vos locaux l’audit de vos tâches et la formation de vos équipes, puis un rapport chiffré. Pour la plupart des organisations, la Journée IA est le point de départ.`,
    ),
    d.publicVise ? propre(`À qui s’adresse la formation « ${nom} » ?`, d.publicVise) : null,
    propre(
      `Quel est le format de la formation « ${nom} » ?`,
      `La formation « ${nom} » est intra-entreprise : le groupe ne réunit que vos équipes. ${d.pratique.format}`,
    ),
    propre(
      `Faut-il des prérequis ou du matériel pour la formation « ${nom} » ?`,
      `${getFormationPrerequis(f)} Côté matériel : ${materiel.charAt(0).toLowerCase()}${materiel.slice(1)}`,
    ),
    propre(
      `Quels outils d’IA utilise-t-on pendant la formation « ${nom} » ?`,
      getFormationOutils(f),
    ),
    propre(`La formation « ${nom} » est-elle adaptée à notre entreprise ?`, adaptee),
    propre(
      `Que se passe-t-il après la formation « ${nom} » ?`,
      `Après la formation « ${nom} », vos équipes repartent avec des acquis qu’elles appliquent à leurs propres dossiers. Le savoir-faire est structuré et reste dans l’entreprise, même en cas de départ.`,
    ),
  ];
}

/** Un même sujet n'est demandé qu'une fois : la question du haut (propre à la fiche) écarte la question de gabarit. */
const MEMES_SUJETS: ReadonlyArray<{ haut: RegExp; gabarit: RegExp }> = [
  { haut: /présentiel ou distanciel/i, gabarit: /^Quel est le format/ },
  {
    haut: /niveau en informatique|quel niveau technique|déjà utilis|savoir coder/i,
    gabarit: /^Faut-il des prérequis/,
  },
  { haut: /quels outils/i, gabarit: /^Quels outils/ },
  { haut: /à qui s.adresse/i, gabarit: /^À qui s.adresse/ },
];

/** Questions du bas d'une fiche : jamais une question déjà affichée en haut, 8 au plus. */
export function faqRetrouveeFiche(d: FicheDonnees): ReadonlyArray<QuestionFaq> {
  const f = getFormationV2(d.slug);
  if (!f || d.faq.length === 0) return [];
  const enHaut = new Set(d.faq.map((x) => typo(x.q)));
  const duCatalogue = f.faqs
    .filter((x) => !/journ[ée]e ia/i.test(x.question))
    .map((x) => propre(x.question, x.reponse));
  const dejaTraites = MEMES_SUJETS.filter((s) => d.faq.some((x) => s.haut.test(x.q)));
  const duGabarit = gabarit(f, d).filter(
    (x) => x !== null && !dejaTraites.some((s) => s.gabarit.test(x.q)),
  );
  const vues = new Set<string>();
  return [...duGabarit, ...duCatalogue]
    .filter((x): x is QuestionFaq => x !== null)
    .filter((x) => {
      if (enHaut.has(x.q) || vues.has(x.q)) return false;
      vues.add(x.q);
      return true;
    })
    .slice(0, 8);
}
