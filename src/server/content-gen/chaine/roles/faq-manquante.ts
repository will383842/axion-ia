/**
 * FAQ jetée faute de trois réponses reconnues : UN appel court redemande les questions du brief restées
 * sans réponse, et elles seules. Rien n'est inventé : une question hors du brief est écartée, une réponse
 * qui ajoute un défaut grave (chiffre hors dossier, lien, marque) aussi. Sous trois réponses, l'article
 * reste tel quel. Aucune entrée-sortie ici.
 */
import { z } from "zod";
import { estRegle } from "./regles-de-droit";
import {
  CONSIGNE_DONNEES,
  REGLES_MARQUE_PROMPT,
  appelerRole,
  encadrerDonnees,
  estCorrectionGrave,
  lireJson,
  type AppelModele,
  type CompteurCout,
} from "./commun";
import { dossierDePreuves } from "./dossier-de-preuves";
import {
  FAQ_MINIMUM,
  analyserArticle,
  questionsPrevues,
  reconnaitreQuestion,
  sansBalises,
  type ArticleRedige,
  type EntreeRedaction,
} from "./redacteur";
import { schemaJsonDe } from "./schema-json";
import { compterMotsContenu } from "./structure-hn";

const MAX_TOKENS_FAQ = 2500;
/** Questions de la FAQ après complément. */
const FAQ_VISEE = 5;
const ARTICLE_MAX = 9000;
const DOSSIER_MAX = 7000;

const sortieSchema = z
  .object({
    faq: z.array(z.object({ question: z.string(), answer: z.string() }).strict()).max(10),
  })
  .strict();

const SYSTEM_FAQ = [
  "Tu écris les réponses de la FAQ d'un article déjà rédigé, pour un dirigeant : phrases courtes, aucun jargon.",
  "Réponds à CHACUNE des questions données, recopiée mot pour mot ; n'en ajoute aucune. 40 à 80 mots par réponse, la première phrase répond tout de suite. Dis autre chose que l'article, sans le contredire.",
  "Aucun chiffre, aucune date, aucune étude hors du dossier de preuves ; un chiffre du dossier se donne avec le nom de sa source et son année. Aucun lien.",
  "Règle de droit, fiscale ou sociale : seulement celles du dossier, avec leurs conditions dans la même phrase ; sinon dis quoi vérifier et auprès de qui. Ne parle jamais du dossier au lecteur.",
  "Règles de marque :\n- " + REGLES_MARQUE_PROMPT,
  CONSIGNE_DONNEES,
  'Réponds uniquement par un objet JSON : {"faq":[{"question":"...","answer":"..."}]}.',
].join("\n\n");

export async function completerFaqManquante(
  e: EntreeRedaction,
  article: ArticleRedige,
  reconnues: ArticleRedige["faq"],
  appel: AppelModele,
  compteur: CompteurCout,
): Promise<{ article: ArticleRedige; motif: string }> {
  if (article.faq.length > 0) return { article, motif: "FAQ déjà présente" };
  const prevues = questionsPrevues(e);
  if (prevues.length < FAQ_MINIMUM)
    return { article, motif: `le brief ne fournit que ${prevues.length} question(s)` };
  const dejaLa = new Set(reconnues.map((f) => f.question));
  const manquantes = prevues
    .filter((q) => !dejaLa.has(q))
    .slice(0, Math.max(FAQ_VISEE - dejaLa.size, 0));
  const reponse = await appelerRole(appel, compteur, "redacteur", {
    system: SYSTEM_FAQ,
    user: [
      `Titre de l'article : ${e.structure.h1}`,
      `Date du jour : ${e.maintenant.toISOString().slice(0, 10)}.`,
      encadrerDonnees("questions-faq", manquantes.join("\n")),
      encadrerDonnees("dossier-de-preuves", dossierDePreuves(e.faits).slice(0, DOSSIER_MAX)),
      encadrerDonnees("article", sansBalises(article.bodyHtml).slice(0, ARTICLE_MAX)),
    ].join("\n\n"),
    maxTokens: MAX_TOKENS_FAQ,
    schemaJson: schemaJsonDe(sortieSchema),
  });
  const lu = lireJson(reponse.texte, sortieSchema, { tableauxIntacts: ["faq"] });
  if (!lu.ok) return { article, motif: `réponse illisible (${lu.raison.slice(0, 120)})` };
  const graves = (a: ArticleRedige) =>
    analyserArticle(e, a).filter((c) => estCorrectionGrave(c)).length;
  const avant = graves(article);
  const neuves = new Map(reconnues.map((f) => [f.question, f]));
  for (const f of lu.valeur.faq) {
    const question = reconnaitreQuestion(f.question, manquantes);
    if (question === null || neuves.has(question)) continue;
    const answer = sansBalises(f.answer);
    const n = compterMotsContenu(answer);
    if (n < 25 || n > 200) continue;
    if (graves({ ...article, faq: [{ question, answer }] }) > avant) continue;
    neuves.set(question, { question, answer });
  }
  if (neuves.size < FAQ_MINIMUM)
    return { article, motif: `${neuves.size} réponse(s) recevable(s), ${FAQ_MINIMUM} exigées` };
  const faq = prevues.flatMap((q) => neuves.get(q) ?? []);
  const regles = faq.filter((f) => estRegle(f.answer)).length;
  return {
    article: { ...article, faq },
    motif: `${faq.length} question(s) du brief${regles > 0 ? `, dont ${regles} sur une règle de droit` : ""}`,
  };
}
