/**
 * Appel réel au modèle pour les rôles de la chaîne éditoriale (lot L1, conception § 3.2, port « appel »).
 *
 * `creerAppelModeleChaine(jobId, contentType)` rend un `AppelModele` : l'implémentation réelle du
 * port que les rôles reçoivent par injection. Pour chaque appel :
 *  1. refuse un modèle différent de `MODELES_ROLES[role]` (et tout modèle hors Sonnet 5.5 / Opus 5.5 :
 *     jamais Haiku, jamais Fable) AVANT toute réservation ;
 *  2. RÉSERVE le coût maximal par `assertPlafondsClaude` (interrupteur du blog Claude, plafonds jour
 *     et mois, réserve Qualiopi, suspension, plafond du job), frais fixes des outils compris
 *     (recherches à 0,01 $ + lectures de pages) ; le rôle est écrit dans `CostLedger.role` ;
 *  3. appelle l'API Messages avec `web_search` et `web_fetch` si le rôle en demande ;
 *  4. SOLDE au coût réel (jetons + recherches) et rend `{ texte, coutUsd, sources }`.
 *
 * Éteint par défaut : rien ne l'appelle en production (le branchement est le lot L4). Sous l'URL
 * stub de build (`stub.invalid`), il lève « éteint » sans aucune requête, ni base ni réseau.
 *
 * Une réservation refusée lève (`BlogClaudeRefusError`) SANS appeler l'API. Un appel qui échoue
 * laisse la réservation au maximum (on compte trop, jamais trop peu), sauf clé absente (rien parti).
 * `opus` n'incrémente pas `jugeMaxJour` : seul le rôle `relecture` du blog le fait.
 */

import { computeCost } from "../../providers/anthropic";
import {
  assertPlafondsClaude,
  BlogClaudeRefusError,
  type AccordBlogClaude,
  type RoleChaineBlogClaude,
} from "../../providers/blog-claude";
import { solderReservation } from "../../providers/blog-claude-ledger";
import type { GenerationRequest } from "../../providers/IProvider";
import { verifierPlafondJob } from "../../providers/plafond-job";
import {
  appelerMessagesApi,
  FactCheckClaudeError,
  PRIX_RECHERCHE_USD,
  recherchesFacturees,
  sourcesDeLaRecherche,
  urlValide,
  type AppelMessages,
  type ReponseMessages,
} from "../../clients/claude-search";
import {
  estimerCoutMax,
  MODELE_OPUS,
  MODELES_ROLES,
  modeleAutorise,
  type AppelModele,
  type ReponseModele,
  type RequeteModele,
  type RoleChaine,
  type SourceLue,
} from "../roles/commun";

/** Reprises au plus d'un tour en pause (`pause_turn`) par appel. */
export const MAX_REPRISES_PAUSE = 2;
export const OUTIL_RECHERCHE_CHAINE = "web_search_20260318";
export const OUTIL_LECTURE_CHAINE = "web_fetch_20260318";
/** Borne du texte d'une page lue (jetons) : alignée sur la réserve de `estimerCoutMax` (8 000). */
export const JETONS_PAR_LECTURE_CHAINE = 8000;

export interface DependancesAppelChaine {
  readonly appeler?: AppelMessages;
  readonly reserver?: (
    req: GenerationRequest,
    role: RoleChaineBlogClaude,
    maintenant: Date,
    fraisFixesUsd: number,
    roleLedger: string,
  ) => Promise<AccordBlogClaude>;
  readonly solder?: typeof solderReservation;
  /** Lecture de l'environnement (testable) : sert à détecter l'URL stub de build. */
  readonly env?: Readonly<Record<string, string | undefined>>;
}

/** Clé de modèle du blog Claude pour un rôle de la chaîne : Opus ou Sonnet. */
export function roleBlogDeChaine(role: RoleChaine): RoleChaineBlogClaude {
  return MODELES_ROLES[role] === MODELE_OPUS ? "chaine_opus" : "chaine_sonnet";
}

/** Frais fixes des outils ajoutés à la réservation : recherches payées + texte des pages lues. */
/** Erreur 400 de l'API qui vise le schéma de sortie structurée (et non la clé ni le crédit). */
export function estRefusDeSchema(err: unknown): boolean {
  return (
    err instanceof FactCheckClaudeError &&
    err.status === 400 &&
    /output_config|json_schema|schema|structured|grammar|citation/i.test(err.message) &&
    !/credit balance|insufficient/i.test(err.message)
  );
}

export function fraisFixesOutilsUsd(modele: string, requete: RequeteModele): number {
  const sansOutils = { ...requete, maxRecherches: 0, maxLectures: 0 };
  return Math.max(0, estimerCoutMax(modele, requete) - estimerCoutMax(modele, sansOutils));
}

/** Document rendu par `web_fetch` : texte brut (`source.type` « text ») ou fichier encodé (« base64 », PDF). */
interface DocumentLu {
  readonly url: string;
  readonly titre?: string;
  readonly typeSource: string;
  readonly mediaType: string;
  readonly data: string;
}

function documentsLus(reponse: ReponseMessages): DocumentLu[] {
  const docs: DocumentLu[] = [];
  for (const bloc of reponse.content) {
    if (bloc.type !== "web_fetch_tool_result") continue;
    const c = bloc.content as
      | {
          type?: unknown;
          url?: unknown;
          content?: {
            title?: unknown;
            source?: { type?: unknown; media_type?: unknown; data?: unknown };
          };
        }
      | undefined;
    if (!c || c.type !== "web_fetch_result" || !urlValide(c.url)) continue;
    const src = c.content?.source;
    docs.push({
      url: c.url,
      ...(typeof c.content?.title === "string" ? { titre: c.content.title } : {}),
      typeSource: typeof src?.type === "string" ? src.type : "text",
      mediaType: typeof src?.media_type === "string" ? src.media_type : "",
      data: typeof src?.data === "string" ? src.data : "",
    });
  }
  return docs;
}

const estPdf = (d: DocumentLu) =>
  d.typeSource === "base64" && d.mediaType.toLowerCase().includes("pdf");

/**
 * Texte d'un document lu, SANS extraction PDF : « text » = tel quel ; « base64 » texte (text/*) =
 * décodé ; un PDF (ou tout autre binaire) = « » ici, jamais le base64 pris pour du texte (il
 * fausserait le décompte des pages lues et n'aurait jamais d'extrait retrouvable). Le PDF est
 * extrait par `sourcesDeLaReponseAvecPdf`.
 */
function texteDuDocument(d: DocumentLu): string {
  if (d.typeSource === "text") return d.data;
  if (d.typeSource !== "base64") return "";
  if (d.mediaType.toLowerCase().startsWith("text/")) {
    return Buffer.from(d.data, "base64").toString("utf8");
  }
  return "";
}

/** Pages RÉELLEMENT lues par `web_fetch` (texte), puis résultats de recherche (sans texte). */
export function sourcesDeLaReponse(reponse: ReponseMessages): SourceLue[] {
  const parUrl = new Map<string, SourceLue>();
  for (const [url, titre] of sourcesDeLaRecherche(reponse).sources) {
    parUrl.set(url, { url, titre });
  }
  for (const d of documentsLus(reponse)) {
    parUrl.set(d.url, {
      url: d.url,
      titre: d.titre ?? parUrl.get(d.url)?.titre ?? "",
      texte: texteDuDocument(d),
    });
  }
  return [...parUrl.values()];
}

/**
 * Comme `sourcesDeLaReponse`, avec le texte des PDF lus par `web_fetch` (document base64 : extrait par
 * `unpdf`). Un PDF illisible reste « sans texte » (jamais d'exception, jamais de texte inventé).
 */
export async function sourcesDeLaReponseAvecPdf(reponse: ReponseMessages): Promise<SourceLue[]> {
  const sources = sourcesDeLaReponse(reponse);
  const pdfs = documentsLus(reponse).filter(estPdf);
  if (pdfs.length === 0) return sources;
  const { pdfBufferToText } = await import("@/server/press/pdf-extract");
  for (const d of pdfs) {
    const i = sources.findIndex((s) => s.url === d.url);
    if (i < 0 || d.data === "") continue;
    const texte = await pdfBufferToText(Buffer.from(d.data, "base64"));
    sources[i] = { ...sources[i]!, texte };
  }
  return sources;
}

/**
 * Codes d'erreur des lectures `web_fetch` qui ont ÉCHOUÉ (`web_fetch_tool_error`) : jamais ignorés en
 * silence, ils entrent au diagnostic d'un abandon « pas de matière ». Bloc sans code lisible : « inconnu ».
 */
export function erreursLectureDeLaReponse(reponse: ReponseMessages): string[] {
  const codes: string[] = [];
  for (const bloc of reponse.content) {
    if (bloc.type !== "web_fetch_tool_result") continue;
    const c = bloc.content as { type?: unknown; error_code?: unknown } | undefined;
    if (!c || c.type === "web_fetch_result") continue;
    codes.push(typeof c.error_code === "string" && c.error_code !== "" ? c.error_code : "inconnu");
  }
  return codes;
}

function enOutils(requete: RequeteModele): Array<Record<string, unknown>> {
  const outils: Array<Record<string, unknown>> = [];
  const veutRecherche = requete.outils?.includes("web_search") === true;
  const veutLecture = requete.outils?.includes("web_fetch") === true;
  if (veutRecherche) {
    outils.push({
      type: OUTIL_RECHERCHE_CHAINE,
      name: "web_search",
      max_uses: Math.max(1, requete.maxRecherches ?? 1),
      // Comme web_fetch : appels directs, sinon ils passent par l'exécution de code.
      allowed_callers: ["direct"],
    });
  }
  if (veutLecture) {
    outils.push({
      type: OUTIL_LECTURE_CHAINE,
      name: "web_fetch",
      max_uses: Math.max(1, requete.maxLectures ?? 1),
      max_content_tokens: JETONS_PAR_LECTURE_CHAINE,
      // Sans cela, les lectures passent par l'exécution de code (filtrage dynamique) : elles ne
      // reviennent pas en blocs directs et le code ne voit aucun texte de page.
      allowed_callers: ["direct"],
    });
  }
  return outils;
}

/**
 * Construit l'appel injecté dans les rôles. `jobId` porte les réservations : les plafonds jour et
 * mois du blog Claude s'appliquent. Lève, sans requête, si la base est l'URL stub de build.
 */
export function creerAppelModeleChaine(
  jobId: string,
  contentType: string,
  deps: DependancesAppelChaine = {},
): AppelModele {
  return async (requete): Promise<ReponseModele> => {
    const env = deps.env ?? process.env;
    if (env["DATABASE_URL"]?.includes("stub.invalid")) {
      throw new BlogClaudeRefusError("Chaîne éditoriale : éteinte au build (URL stub)", "eteint");
    }

    const { role, modele } = requete;
    // 1. Modèle imposé par le rôle : refus avant toute réservation, donc avant toute dépense.
    const attendu = MODELES_ROLES[role];
    if (attendu === undefined || modele !== attendu || !modeleAutorise(modele)) {
      throw new BlogClaudeRefusError(
        `Modèle « ${modele} » refusé pour le rôle « ${role} »`,
        "modele_interdit",
      );
    }

    const reserver = deps.reserver ?? assertPlafondsClaude;
    const solder = deps.solder ?? solderReservation;
    const appeler = deps.appeler ?? appelerMessagesApi;
    const outils = enOutils(requete);

    // Annulation / plafond du job : la chaîne contourne le routeur, la garde du job est attendue ici.
    await verifierPlafondJob(jobId);

    // 2-4. Une passe = réservation AVANT l'appel, appel, solde au coût RÉEL. Un tour en pause
    // (`pause_turn`, outils web) est repris : la réponse partielle est renvoyée au modèle, au plus
    // MAX_REPRISES_PAUSE fois, chaque reprise réservée et soldée à part.
    const passe = async (
      messages: Array<Record<string, unknown>>,
    ): Promise<{ reponse: ReponseMessages; coutUsd: number }> => {
      const accord = await reserver(
        {
          jobId,
          contentType,
          role: "text",
          systemPrompt: requete.system,
          userPrompt: requete.user,
          maxTokens: requete.maxTokens,
          model: modele,
        } as GenerationRequest,
        roleBlogDeChaine(role),
        new Date(),
        outils.length > 0 ? fraisFixesOutilsUsd(modele, requete) : 0,
        role,
      );

      // Appel. Échec : réservation laissée au maximum, sauf clé absente (aucune requête partie).
      // Sorties structurées (C34) : le schéma JSON du rôle part dans `output_config.format`, en
      // gardant l'effort bas. Sans schéma : texte libre, corps inchangé.
      const corps = (avecFormat: boolean): Record<string, unknown> => ({
        model: modele,
        max_tokens: requete.maxTokens,
        // Effort bas : la réflexion adaptative compte dans max_tokens (même réglage que le blog).
        output_config: {
          effort: "low",
          ...(avecFormat && requete.schemaJson
            ? { format: { type: "json_schema", schema: requete.schemaJson } }
            : {}),
        },
        system: requete.system,
        messages,
        ...(outils.length > 0 ? { tools: outils } : {}),
      });
      let rep: ReponseMessages;
      try {
        try {
          rep = await appeler(corps(true));
        } catch (err) {
          // Filet : l'API refuse le SCHÉMA lui-même (400 « schéma »). Rien n'a été facturé : on
          // relance UNE fois sans format, comme avant C34 (zod relit), et on le dit au journal.
          if (!requete.schemaJson || !estRefusDeSchema(err)) throw err;
          console.warn(
            `[chaine-c34] rôle « ${role} » : schéma refusé par l'API, relance sans sortie structurée : ${(err as Error).message}`,
          );
          rep = await appeler(corps(false));
        }
      } catch (err) {
        if (err instanceof FactCheckClaudeError && err.code === "cle_absente") {
          await solder(accord.reservation.id, 0, { input: 0, output: 0 });
        }
        throw err;
      }
      // Un refus ou une coupure : la réponse peut ne pas suivre le schéma. Comportement inchangé
      // (zod relit, la correction unique et l'abandon jouent comme avant) ; on le dit clairement.
      if (rep.stop_reason === "refusal" || rep.stop_reason === "max_tokens") {
        console.warn(
          `[chaine-c34] rôle « ${role} » : arrêt « ${rep.stop_reason} » — sortie possiblement hors schéma, relue par zod`,
        );
      }

      // Solde au coût RÉEL. Usage absent : coût non établi, réservation maximale conservée.
      const usage = rep.usage;
      if (
        !usage ||
        typeof usage.input_tokens !== "number" ||
        typeof usage.output_tokens !== "number"
      ) {
        throw new FactCheckClaudeError(
          "Usage absent de la réponse : coût non établi, réservation maximale conservée",
          "reponse_invalide",
          undefined,
          undefined,
          "usage_absent",
        );
      }
      const lecture = usage.cache_read_input_tokens ?? 0;
      const ecriture = usage.cache_creation_input_tokens ?? 0;
      const cout =
        computeCost(modele, usage.input_tokens, usage.output_tokens, lecture, ecriture) +
        recherchesFacturees(rep) * PRIX_RECHERCHE_USD;
      await solder(accord.reservation.id, cout, {
        input: usage.input_tokens + lecture + ecriture,
        output: usage.output_tokens,
      });
      return { reponse: rep, coutUsd: cout };
    };

    const messages: Array<Record<string, unknown>> = [{ role: "user", content: requete.user }];
    let { reponse, coutUsd } = await passe(messages);
    const blocs: Array<ReponseMessages["content"][number]> = [...reponse.content];
    for (let n = 0; n < MAX_REPRISES_PAUSE && reponse.stop_reason === "pause_turn"; n++) {
      messages.push({ role: "assistant", content: reponse.content });
      const suite = await passe(messages);
      reponse = suite.reponse;
      coutUsd += suite.coutUsd;
      blocs.push(...reponse.content);
    }
    // Les pages lues et le texte de TOUTES les passes comptent ; l'arrêt est celui de la dernière.
    reponse = { ...reponse, content: blocs };

    const texte = reponse.content
      .filter((b) => b.type === "text" && typeof b.text === "string")
      .map((b) => b.text as string)
      .join("\n");
    return {
      texte,
      coutUsd,
      sources: await sourcesDeLaReponseAvecPdf(reponse),
      arret: reponse.stop_reason ?? null,
      erreursLecture: erreursLectureDeLaReponse(reponse),
    };
  };
}
