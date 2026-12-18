/**
 * Définition d'un questionnaire pré-audit en JSON (PR 1a, 2026-12-18) — module PUR.
 *
 * ⚠️ CE FORMAT EST UN CONTRAT. Le moteur HTML (`moteur.ts`, `fabriquer-html.ts`) le lit, et le
 * futur générateur de définitions (Claude) produira exactement ce JSON. Toute évolution se fait
 * en ajoutant des champs OPTIONNELS : jamais en changeant le sens d'un champ existant.
 *
 * Ce que la définition ne dit PAS (c'est le moteur qui le fixe, identique pour tous les clients) :
 *   · la porte « décideur » (texte exact, obligatoire, en tête du lien dirigeant) ;
 *   · l'écran d'identité (prénom, nom, fonction, e-mail) du dirigeant et du collaborateur ;
 *   · la réponse « Je ne sais pas », acceptée partout, y compris pour une question obligatoire ;
 *   · le consentement et le brouillon serveur.
 */

import { z } from "zod";

export const PARTIES = ["A", "B", "C"] as const;
export type Partie = (typeof PARTIES)[number];

/**
 * Identifiants que le moteur écrit lui-même dans `donnees` : une question ne peut pas les porter,
 * sinon sa réponse écraserait l'identité, la porte décideur ou l'équipe.
 */
export const IDENTIFIANTS_RESERVES: ReadonlySet<string> = new Set([
  "decideur",
  "decideur_nom",
  "decideur_email",
  "equipe",
  "equipe_prevenue",
  "id_prenom",
  "id_nom",
  "id_role",
  "id_email",
  "id_email_emp",
]);

const identifiant = z
  .string()
  .regex(
    /^[a-z][a-z0-9_]{0,40}$/,
    "identifiant : minuscules, chiffres et _ (41 caractères au plus)",
  );

const texteCourt = (max: number) => z.string().trim().min(1).max(max);

const partiesChamp = z
  .array(z.enum(PARTIES))
  .min(1)
  .max(3)
  .refine((l) => new Set(l).size === l.length, "parties en double");

const condition = z
  .object({
    /** Identifiant de la question dont dépend celle-ci. */
    question: identifiant,
    /** La question n'est montrée que si la réponse À `question` est DIFFÉRENTE de cette valeur. */
    different: z.string().min(1).max(200),
  })
  .strict();

const base = {
  id: identifiant,
  libelle: texteCourt(300),
  aide: z.string().trim().min(1).max(500).optional(),
  obligatoire: z.boolean().default(false),
  parties: partiesChamp.default(["A"]),
  condition: condition.optional(),
  /** Vrai : la question s'affiche sur le même écran que la question qui la précède. */
  memeEcran: z.boolean().default(false),
};

const options = z.array(texteCourt(200)).min(2).max(40);

const choixUnique = z
  .object({
    ...base,
    type: z.literal("choix_unique"),
    options: options.optional(),
    optionsDepuis: identifiant.optional(),
  })
  .strict();

const choixMultiple = z
  .object({
    ...base,
    type: z.literal("choix_multiple"),
    options: options.optional(),
    optionsDepuis: identifiant.optional(),
    /** Nombre maximal de cases cochées (le moteur grise les autres une fois atteint). */
    max: z.number().int().min(1).max(40).optional(),
    /** Ajoute « Autre » avec un champ de texte. */
    autreTexte: z.boolean().default(false),
  })
  .strict();

const tranche = z.object({ ...base, type: z.literal("tranche"), options: options }).strict();

const texteCourtQ = z.object({ ...base, type: z.literal("texte_court") }).strict();
const texteLongQ = z.object({ ...base, type: z.literal("texte_long") }).strict();

const grille = z
  .object({
    ...base,
    type: z.literal("grille_par_choix"),
    /** Identifiant d'une question `choix_multiple` : une ligne par case cochée. */
    source: identifiant,
    /** Les colonnes : le choix à faire pour chaque ligne. */
    choix: z.array(texteCourt(100)).min(2).max(8),
  })
  .strict();

export const questionSchema = z.discriminatedUnion("type", [
  choixUnique,
  choixMultiple,
  tranche,
  texteCourtQ,
  texteLongQ,
  grille,
]);
export type Question = z.infer<typeof questionSchema>;

export const definitionSchema = z
  .object({
    /** Version du FORMAT (pas du contenu). */
    version: z.literal(1),
    titre: texteCourt(120),
    /** Phrase d'accueil, sous le titre. */
    intro: z.string().trim().min(1).max(600).optional(),
    /** Titres des parties, affichés en tête d'écran ; le moteur a un texte par défaut. */
    libellesParties: z
      .object({
        A: texteCourt(120).optional(),
        B: texteCourt(120).optional(),
        C: texteCourt(120).optional(),
      })
      .strict()
      .optional(),
    /** Mention sous chaque texte libre (ex. « aucun nom de patient ni information de santé »). */
    mentionTexteLibre: z.string().trim().min(1).max(300).optional(),
    /**
     * Position de l'écran « Votre équipe » : juste APRÈS la dernière question de cette partie.
     * Défaut : après la partie A (parcours : A, équipe, B).
     */
    equipe: z
      .object({ apresPartie: z.enum(["A", "B"]).default("A") })
      .strict()
      .default({ apresPartie: "A" }),
    /**
     * Faux (défaut) : le dirigeant reçoit un lien par collaborateur, qu'il copie ou envoie
     * lui-même (`mailto`). Vrai (PR 1b, pas encore branché côté serveur) : la page POSTe la liste
     * à `./equipe` et écrit les codes renvoyés.
     */
    equipeEnvoiAuto: z.boolean().default(false),
    questions: z.array(questionSchema).min(1).max(200),
  })
  .strict()
  .superRefine((d, ctx) => {
    const parId = new Map<string, Question>();
    d.questions.forEach((q, i) => {
      if (IDENTIFIANTS_RESERVES.has(q.id) || q.id.startsWith("id_")) {
        ctx.addIssue({
          code: "custom",
          path: ["questions", i, "id"],
          message: `identifiant réservé au moteur : « ${q.id} »`,
        });
      }
      if (parId.has(q.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["questions", i, "id"],
          message: `identifiant en double : « ${q.id} »`,
        });
      }
      parId.set(q.id, q);
    });

    d.questions.forEach((q, i) => {
      if (q.condition !== undefined) {
        const cible = parId.get(q.condition.question);
        if (cible === undefined) {
          ctx.addIssue({
            code: "custom",
            path: ["questions", i, "condition", "question"],
            message: `condition orpheline : la question « ${q.condition.question} » n'existe pas`,
          });
        } else if (cible.id === q.id) {
          ctx.addIssue({
            code: "custom",
            path: ["questions", i, "condition", "question"],
            message: "une question ne peut pas dépendre d'elle-même",
          });
        } else if (d.questions.indexOf(cible) > i) {
          ctx.addIssue({
            code: "custom",
            path: ["questions", i, "condition", "question"],
            message: `condition tournée vers l'avant : « ${cible.id} » doit venir AVANT « ${q.id} »`,
          });
        }
      }

      if (q.type === "choix_unique" || q.type === "choix_multiple") {
        const aOptions = q.options !== undefined;
        const aSource = q.optionsDepuis !== undefined;
        if (aOptions === aSource) {
          ctx.addIssue({
            code: "custom",
            path: ["questions", i],
            message: "donnez soit `options`, soit `optionsDepuis` (l'un des deux, pas les deux)",
          });
        }
        if (q.optionsDepuis !== undefined) verifierSource(q.optionsDepuis, i, "optionsDepuis");
        if (q.type === "choix_multiple" && q.max !== undefined && q.options !== undefined) {
          if (q.max > q.options.length) {
            ctx.addIssue({
              code: "custom",
              path: ["questions", i, "max"],
              message: "`max` dépasse le nombre d'options",
            });
          }
        }
      }
      if (q.type === "grille_par_choix") verifierSource(q.source, i, "source");
    });

    function verifierSource(id: string, i: number, champ: string): void {
      const cible = parId.get(id);
      const chemin = ["questions", i, champ];
      if (cible === undefined) {
        ctx.addIssue({
          code: "custom",
          path: chemin,
          message: `source orpheline : la question « ${id} » n'existe pas`,
        });
        return;
      }
      if (cible.type !== "choix_multiple" || cible.options === undefined) {
        ctx.addIssue({
          code: "custom",
          path: chemin,
          message: `la source « ${id} » doit être un choix_multiple à options fixes`,
        });
        return;
      }
      if (d.questions.indexOf(cible) > i) {
        ctx.addIssue({
          code: "custom",
          path: chemin,
          message: `la source « ${id} » doit venir AVANT la question qui la lit`,
        });
      }
    }

    const parties = new Set<string>(d.questions.flatMap((q) => q.parties));
    if (!parties.has(d.equipe.apresPartie)) {
      ctx.addIssue({
        code: "custom",
        path: ["equipe", "apresPartie"],
        message: `l'écran équipe suit la partie ${d.equipe.apresPartie}, qui n'a aucune question`,
      });
    }
    if (!parties.has("C")) {
      ctx.addIssue({
        code: "custom",
        path: ["questions"],
        message: "aucune question pour la partie C : le collaborateur n'aurait rien à remplir",
      });
    }
  });

export type Definition = z.infer<typeof definitionSchema>;
/** Ce que l'on écrit dans le fichier (avant application des défauts). */
export type DefinitionEntree = z.input<typeof definitionSchema>;

export type ResultatDefinition =
  | { readonly ok: true; readonly definition: Definition }
  | { readonly ok: false; readonly erreurs: ReadonlyArray<string> };

/** Lit une définition (objet déjà parsé) : la définition complète, ou la liste des fautes. */
export function lireDefinition(brut: unknown): ResultatDefinition {
  const r = definitionSchema.safeParse(brut);
  if (r.success) return { ok: true, definition: r.data };
  return {
    ok: false,
    erreurs: r.error.issues.map((e) => `${e.path.join(".") || "(racine)"} : ${e.message}`),
  };
}
