/**
 * Dernière vérification CIBLÉE, après l'éditeur : seules les phrases qu'il a touchées (ou qu'il
 * devait toucher) sont rejugées, sans outil web, sur le dossier. « Le modèle propose, le code
 * vérifie » : au moindre doute, la phrase reste à relire. Aucune entrée-sortie ici.
 */

import { z } from "zod";
import {
  CONSIGNE_DONNEES,
  appelerRole,
  encadrerDonnees,
  lireJsonAvecUneCorrection,
  listeFermee,
  type AppelModele,
  type CompteurCout,
  type Correction,
} from "./commun";
import type { FaitSource } from "./collecteur-faits";
import { dossierDePreuves } from "./dossier-de-preuves";
import { marquerBlocsExemple } from "./chiffres-admis";
import { CODE_A_NUANCER, porteFamilleSensible } from "./nuance-sans-risque";
import { exemptionsDuVerificateur, sansNumeroDActeProuve } from "./lecture-verification";
import { CODE_NON_EXAMINEE, naturesSensibles } from "./natures-sensibles";
import { nombresDe } from "./nombres";
import { nombresSansEquivalent } from "./nombres-equivalents";
import { schemaJsonDe } from "./schema-json";
import { normaliserTitre } from "./structure-hn";
import { estOffre, estVerifiable, phrases } from "./phrases-verifiables";
import {
  conditionsAbsentes,
  contredit,
  estRegle,
  estSourceOfficielle,
  porteeConnue,
} from "../../fact-check/regles-en-vigueur";

const MAX_TOKENS_CIBLEE = 3000;
/** Un extrait plus court n'est pas une phrase ni une proposition : il ne confirme rien. */
const MOTS_MIN_EXTRAIT = 6;
/** Part des mots porteurs de la phrase que l'extrait doit reprendre. */
const PART_MOTS_PORTEURS = 0.7;
export const VERDICTS_CIBLEE = ["confirme", "sans_fait", "douteuse"] as const;

export interface TexteCible {
  readonly directAnswer: string;
  readonly bodyHtml: string;
  readonly faq: ReadonlyArray<{ readonly question: string; readonly answer: string }>;
}

export interface CiblePhrase {
  readonly phrase: string;
  readonly section: Correction["section"];
  /** Remarque du vérificateur sur la phrase que celle-ci remplace. */
  readonly remarque?: string;
}

const sortieSchema = z
  .object({
    phrases: z
      .array(
        z
          .object({
            phrase: z.string().trim().min(1),
            verdict: listeFermee(VERDICTS_CIBLEE, {
              confirmee: "confirme",
              "sans fait": "sans_fait",
              douteux: "douteuse",
            }),
            sourceUrl: z.string().nullable().optional(),
            extrait: z.string().nullable().optional(),
          })
          .strict(),
      )
      .max(80),
  })
  .strict();

const SYSTEM_CIBLEE = [
  "Tu es le vérificateur de faits d'une équipe éditoriale. On te donne quelques phrases d'un article, leur paragraphe et le dossier de preuves. Juge CHAQUE phrase, sur le dossier seul.",
  "Une « remarque » dit ce qui était reproché à la phrase remplacée : ne confirme que si le reproche ne vaut plus.",
  "confirme : le dossier soutient la phrase entière, avec ses conditions ; donne sourceUrl (adresse du dossier) et extrait (copie exacte d'un extrait du dossier). sans_fait : la phrase n'affirme aucun fait (conseil, question, transition). douteuse : tout le reste. En cas de doute : douteuse.",
  CONSIGNE_DONNEES,
  'Réponds uniquement par un objet JSON : {"phrases":[{"phrase":"copie exacte","verdict":"douteuse"}]}.',
].join("\n\n");

const INTERDITS_SANS_FAIT =
  /(?<![\p{L}])(?:nous|notre|nos|clients?|certifi\p{L}*|label\p{L}*|ia|opco|cpf|qualiopi|subvention\p{L}*|aides?|publi\p{L}*|état|région\p{L}*|gratuit\p{L}*|formations?|(?:prise?|prend) en charge|rembours\p{L}*|gains?|économi\p{L}*|rentab\p{L}*|résultats?|divis\p{L}*|doubl\p{L}*|tripl\p{L}*|moitié|tiers|quarts?|selon|d['’]après|études?|grâce)(?![\p{L}])/iu;

/** Conseil adressé au lecteur : « Relisez… », « Ne signez pas… », « Faites… ». */
const IMPERATIF =
  /^[«"“(\s]*(?:(?:puis|ensuite|enfin),?\s+)?(?:(?:ne\s+|n['’]))?(?!(?:assez|chez|sachez|saviez)(?![\p{L}]))(?:\p{L}+ez|faites|dites)(?![\p{L}])/iu;
const ANNONCE =
  /^[«"“(\s]*(?:voici|voyons|passons|commençons|(?:cet article|ce guide) (?:détaille|présente|passe en revue|fait le point))(?![\p{L}])/iu;
/** « Pourquoi… ? » et « Saviez-vous… ? » tiennent un fait pour acquis. */
const QUESTION = /^(?![«"“(\s]*(?:pourquoi|saviez)(?![\p{L}])).*\?[»"”)\s]*$/iu;
/** Deux-points suivis d'un texte, ou justification : la suite affirme. */
const AFFIRME = /[:;].*\p{L}|(?<![\p{L}])(?:car|puisque|parce)(?![\p{L}])/iu;
/** L'objet d'un conseil (« relisez le contrat ») n'est pas une allégation de droit. */
const OBJET_DU_CONSEIL = /(?<![\p{L}])(?:le|la|votre|vos|ce|chaque)\s+contrats?(?![\p{L}])/giu;

/** Seules formes sûres : impératif au lecteur, question, annonce de plan. */
function formeSure(t: string): boolean {
  if (AFFIRME.test(t)) return false;
  const imperatif = IMPERATIF.test(t);
  if (!imperatif && !ANNONCE.test(t) && !QUESTION.test(t)) return false;
  if ((imperatif || ANNONCE.test(t)) && /(?<![\p{L}])qu(?:e(?![\p{L}])|['’])/iu.test(t))
    return false;
  return !porteFamilleSensible(imperatif ? t.replace(OBJET_DU_CONSEIL, " ") : t);
}

/** Le code confirme qu'une phrase ne porte rien à vérifier : le modèle seul n'est pas cru. */
export function peutEtreSansFait(phrase: string): boolean {
  const t = phrase.trim().normalize("NFC");
  return (
    formeSure(t) &&
    !estVerifiable(t) &&
    naturesSensibles(t).every((n) => n === "financement" || n === "resultat") &&
    nombresDe(t).every((n) => !n.notable && !n.annee) &&
    !/\p{Nd}|.\p{Lu}/u.test(t) &&
    !INTERDITS_SANS_FAIT.test(t)
  );
}

const sansBalises = (h: string) =>
  h
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const MOTS_OUTILS: ReadonlySet<string> = new Set(
  (
    "les des une aux dans pour par sur sous avec que qui quoi dont est sont ont elle elles ils lui " +
    "leur leurs son ses ces cet cette vos nos votre notre mais donc car ainsi aussi plus moins tres " +
    "bien vous nous"
  ).split(" "),
);
/** Mots porteurs (trois lettres ou plus, hors mots-outils), réduits à leurs cinq premières lettres. */
export const porteurs = (t: string): Set<string> =>
  new Set(
    normaliserTitre(t)
      .split(/[\s-]+/)
      .filter((m) => m.length >= 3 && !MOTS_OUTILS.has(m))
      .map((m) => m.slice(0, 5)),
  );

/** Une phrase inédite reprend la phrase d'origine : ces deux seuils de mots porteurs communs. */
const MOTS_COMMUNS_MIN = 2;
const PART_COMMUNE_MIN = 1 / 3;

/** Seule une phrase vérifiable, sensible ou de droit peut recevoir un doute « non examinée ». */
export const aSignaler = (phrase: string): boolean =>
  estVerifiable(phrase) || estRegle(phrase) || naturesSensibles(phrase).length > 0;

interface PhraseSituee extends CiblePhrase {
  readonly paragraphe: string;
  /** Exemple étiqueté ou offre maison : jamais une phrase neuve à vérifier. */
  readonly horsChamp: boolean;
}

/** Toutes les phrases du texte, bloc par bloc, avec leur section et leur paragraphe. */
export function situer(a: TexteCible, editeurs: ReadonlyArray<string | null>): PhraseSituee[] {
  const sortie: PhraseSituee[] = [];
  const ajouter = (bloc: string, section: Correction["section"], exemple = false) => {
    const paragraphe = sansBalises(bloc);
    for (const phrase of phrases(paragraphe))
      sortie.push({ phrase, section, paragraphe, horsChamp: exemple || estOffre(phrase) });
  };
  ajouter(a.directAnswer, "directAnswer");
  const debuts = [...a.bodyHtml.matchAll(/<h2[\s>]/gi)].map((m) => m.index ?? 0);
  const zones = [0, ...debuts].map((d, i) => a.bodyHtml.slice(d, debuts[i] ?? a.bodyHtml.length));
  zones.forEach((zone, i) => {
    const segs = zone.split(/(?=<(?:p|li|td|h2|h3)[\s>])/i).filter((x) => x.trim() !== "");
    const hyp = marquerBlocsExemple(segs, editeurs);
    segs.forEach((seg, k) => ajouter(seg, i === 0 ? "global" : i - 1, hyp[k] === true));
  });
  for (const f of a.faq) {
    ajouter(f.question, "faq");
    ajouter(f.answer, "faq");
  }
  return sortie;
}

export interface AvisSuivi {
  readonly avis: Correction;
  /** Phrases (normalisées) qui doivent TOUTES être validées pour lever l'avis ; vide : disparu. */
  readonly requises: ReadonlyArray<string>;
}

/**
 * Ce qu'il faut rejuger après l'éditeur : les phrases visées par un avis et encore présentes, leurs
 * remplaçantes (à sa place, ou reconnues ailleurs), et toute phrase neuve vérifiable ou sensible. Sont laissés tels quels (absents de
 * `suivis`) : un avis dont UNE phrase n'est pas retrouvée AVANT l'édition, et un avis « à nuancer »
 * dont une phrase visée est encore là à l'identique.
 */
export function ciblesApresEdition(
  avant: TexteCible,
  apres: TexteCible,
  avis: ReadonlyArray<Correction>,
  faits: ReadonlyArray<FaitSource>,
  intertitresDuPlan: ReadonlyArray<string> = [],
): { cibles: CiblePhrase[]; neuves: CiblePhrase[]; suivis: AvisSuivi[] } {
  const editeurs = faits.map((f) => f.editeur);
  const anciennes = situer(avant, editeurs);
  const nouvelles = situer(apres, editeurs);
  const cle = (p: CiblePhrase) => normaliserTitre(p.phrase);
  const clesAvant = new Set(anciennes.map(cle));
  const clesApres = new Set(nouvelles.map(cle));
  const neuve = (p: PhraseSituee) => !clesAvant.has(cle(p)) && !p.horsChamp;
  /** Chaque phrase de l'affirmation doit être retrouvée : sinon on ne vise rien. */
  const viser = (liste: PhraseSituee[], affirmation: string) => {
    const trouvees = phrases(affirmation)
      .map(normaliserTitre)
      .filter(Boolean)
      .map((m) => liste.filter((p) => ` ${cle(p)} `.includes(` ${m} `)));
    if (trouvees.some((t) => t.length === 0)) return [];
    return liste.filter((p) => trouvees.some((t) => t.includes(p)));
  };
  /** Toute phrase absente d'avant, exemple et offre compris. */
  const inedites = nouvelles.filter((p) => !clesAvant.has(cle(p)));
  /** Ce qui a pris la place d'une phrase : entre les mêmes voisines inchangées de sa section. */
  const remplacantes = (ancienne: PhraseSituee) => {
    const zone = anciennes.filter((p) => p.section === ancienne.section);
    const cible = nouvelles.filter((p) => p.section === ancienne.section);
    const i = zone.indexOf(ancienne);
    const stable = (p: PhraseSituee) => clesApres.has(cle(p));
    const precedente = zone.slice(0, i).reverse().find(stable);
    const suivante = zone.slice(i + 1).find(stable);
    const debut = precedente ? cible.findIndex((p) => cle(p) === cle(precedente)) + 1 : 0;
    const fin = suivante ? cible.findIndex((p) => cle(p) === cle(suivante)) : cible.length;
    return cible.slice(debut, fin).filter((p) => !clesAvant.has(cle(p)));
  };

  const exempte = exemptionsDuVerificateur({ ...apres, faits, intertitresDuPlan });
  const choisies = new Map<string, PhraseSituee>();
  const choisir = (p: PhraseSituee) => void (choisies.has(cle(p)) || choisies.set(cle(p), p));
  const suivis: AvisSuivi[] = [];
  const remarques = new Map<string, string>();
  for (const a of avis) {
    const vises = viser(anciennes, a.verification?.affirmation ?? "");
    if (vises.length === 0) continue;
    const requises = vises.flatMap((p) => {
      const la = nouvelles.find((n) => cle(n) === cle(p));
      if (la !== undefined) return [la];
      const origine = porteurs(p.phrase);
      const communs = (n: PhraseSituee) =>
        [...porteurs(n.phrase)].filter((m) => origine.has(m)).length;
      // À sa place : sauf une phrase sans rapport qui n'a rien à vérifier.
      const surPlace = remplacantes(p).filter((n) => communs(n) > 0 || aSignaler(n.phrase));
      // Ailleurs : déplacée ou reformulée, reconnue à ses mots porteurs.
      const proches = inedites.filter((n) => {
        const c = communs(n);
        return c >= MOTS_COMMUNS_MIN && c >= origine.size * PART_COMMUNE_MIN;
      });
      // Neuve que le vérificateur complet n'exige pas de sourcer : tenue pour validée.
      return [...new Set([...surPlace, ...proches])].filter(
        (n) => clesAvant.has(cle(n)) || !(estOffre(n.phrase) || exempte(n.phrase, n.section)),
      );
    });
    requises.forEach(choisir);
    const remarque = a.verification?.nuance?.remarque;
    if (remarque)
      for (const r of requises) if (!clesAvant.has(cle(r))) remarques.set(cle(r), remarque);
    // Le reproche vaut toujours pour une phrase inchangée : « confirme » ne suffit pas.
    const intacte =
      a.probleme.startsWith(`${CODE_A_NUANCER} :`) && vises.some((p) => clesApres.has(cle(p)));
    if (!intacte) suivis.push({ avis: a, requises: requises.map(cle) });
  }
  const neuves = nouvelles.filter(
    (p) => neuve(p) && aSignaler(p.phrase) && !exempte(p.phrase, p.section),
  );
  neuves.forEach(choisir);
  const nue = (p: PhraseSituee): CiblePhrase => {
    const remarque = remarques.get(cle(p));
    return { phrase: p.phrase, section: p.section, ...(remarque ? { remarque } : {}) };
  };
  const cibles = [...choisies.values()];
  // Neuves ciblées : les vérifiables ou sensibles ET les remplaçantes d'une nuance.
  return {
    cibles: cibles.map(nue),
    neuves: cibles.filter((p) => !clesAvant.has(cle(p))).map(nue),
    suivis,
  };
}

/** Le doute posé sur une phrase que la dernière vérification n'a pas confirmée. */
export const douteCible = (c: CiblePhrase): Correction => ({
  section: c.section,
  probleme: `${CODE_NON_EXAMINEE} : « ${c.phrase} »`,
  attendu: "Phrase non confirmée après l'édition : à contrôler avant publication",
  verification: { affirmation: c.phrase, motif: "non_examinee" },
});

/** L'extrait est assez long pour dire quelque chose et reprend les mots porteurs de la phrase. */
function soutient(phrase: string, extrait: string): boolean {
  if (normaliserTitre(extrait).split(" ").length < MOTS_MIN_EXTRAIT) return false;
  const attendus = [...porteurs(phrase)];
  const dits = porteurs(extrait);
  return (
    attendus.length > 0 &&
    attendus.filter((m) => dits.has(m)).length >= attendus.length * PART_MOTS_PORTEURS
  );
}

/** Lève si la réponse reste illisible : l'appelant garde alors tous les avis. */
export async function verifierPhrasesCiblees(
  e: TexteCible & { readonly faits: ReadonlyArray<FaitSource> },
  cibles: ReadonlyArray<CiblePhrase>,
  appel: AppelModele,
  compteur: CompteurCout,
  /** Reçoit chaque phrase confirmée par une source du dossier, avec son adresse. */
  surPreuve?: (preuve: { phrase: string; url: string }) => void,
): Promise<{ validees: string[]; doutes: Correction[] }> {
  const situees = situer(
    e,
    e.faits.map((f) => f.editeur),
  );
  const reponse = await appelerRole(appel, compteur, "verificateur", {
    system: SYSTEM_CIBLEE,
    user: [
      encadrerDonnees(
        "phrases-a-juger",
        cibles
          .map((c) => {
            const p =
              situees.find((s) => s.phrase === c.phrase) ??
              situees.find((s) => normaliserTitre(s.phrase) === normaliserTitre(c.phrase));
            const remarque = c.remarque ? `\nRemarque : ${c.remarque}` : "";
            return `Phrase : ${c.phrase}\nParagraphe : ${p?.paragraphe ?? c.phrase}${remarque}`;
          })
          .join("\n\n"),
      ),
      encadrerDonnees("dossier-de-preuves", dossierDePreuves(e.faits)),
    ].join("\n\n"),
    maxTokens: MAX_TOKENS_CIBLEE,
    schemaJson: schemaJsonDe(sortieSchema),
  });
  const lu = await lireJsonAvecUneCorrection(
    appel,
    compteur,
    "verificateur",
    reponse,
    sortieSchema,
    MAX_TOKENS_CIBLEE,
    { tableauxIntacts: ["phrases"] },
  );
  if (!lu.ok) throw new Error(`Vérification ciblée illisible (${lu.raison})`);

  const confirmee = (phrase: string, url: string, extrait: string): boolean => {
    const duDossier = e.faits.filter((f) => f.url === url);
    const textes = duDossier.map((f) => f.extrait);
    const cherche = normaliserTitre(extrait);
    if (cherche.length < 15 || !normaliserTitre(textes.join(" ")).includes(cherche)) return false;
    // Une règle de droit : source officielle, et conditions de la source dites dans la phrase.
    if (
      estRegle(phrase) &&
      (!estSourceOfficielle(url) ||
        contredit(phrase, extrait) ||
        conditionsAbsentes(phrase, porteeConnue(extrait, url, e.faits)).length > 0)
    )
      return false;
    const aProuver = sansNumeroDActeProuve(phrase, e.faits, [url]);
    if (!soutient(aProuver, extrait)) return false;
    const annees = new Set(
      duDossier.map((f) => Number(f.datePublication.slice(0, 4))).filter(Number.isInteger),
    );
    return nombresSansEquivalent(aProuver, [extrait], annees, textes).length === 0;
  };

  const validees: string[] = [];
  const doutes: Correction[] = [];
  for (const c of cibles) {
    const lignes = lu.valeur.phrases.filter(
      (l) => normaliserTitre(l.phrase) === normaliserTitre(c.phrase),
    );
    // Deux lignes qui se contredisent sur la même phrase : doute.
    const ok =
      lignes.length > 0 &&
      lignes.every((l) =>
        l.verdict === "confirme"
          ? confirmee(c.phrase, l.sourceUrl ?? "", l.extrait ?? "")
          : l.verdict === "sans_fait" && peutEtreSansFait(c.phrase),
      );
    if (ok) {
      validees.push(c.phrase);
      for (const l of lignes)
        if (l.verdict === "confirme" && l.sourceUrl)
          surPreuve?.({ phrase: c.phrase, url: l.sourceUrl });
    } else doutes.push(douteCible(c));
  }
  return { validees, doutes };
}
