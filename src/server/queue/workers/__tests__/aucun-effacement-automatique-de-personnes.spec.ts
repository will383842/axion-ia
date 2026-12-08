/**
 * 🛑 AUCUN EFFACEMENT AUTOMATIQUE DE DONNÉES DE PERSONNES OU D'ÉCHANGES.
 *
 * **Décision du responsable de traitement, 2026-10-07** : « non je ne veux
 * surtout pas d'effacement », puis « coupe tous les effacements ». Elle
 * prolonge ses ordres du 29/09 (« strictement interdit de purger quoi que ce
 * soit et de perdre des contacts ») et du 03/10 (« je veux tout qu'on garde et
 * surtout pas qu'on efface quoi que ce soit »).
 *
 * **Une exception, décidée par lui le 2026-10-11** : les candidatures aux
 * offres d'emploi (`jobApplication`, CV, photo et vidéos compris) s'effacent
 * 24 mois après le dernier échange. Elle est gardée, avec ses bornes, par
 * `les-candidatures-s-effacent-a-2-ans.spec.ts` ; ici, `jobApplication` est le
 * SEUL modèle de personnes admis dans la liste blanche, et rien d'autre.
 *
 * Même forme que `prospection-aucune-purge-automatique.spec.ts` : ce fichier
 * ne rappelle rien, il **empêche**. Si une suppression de données de
 * personnes réapparaît dans le worker de purge — par un correctif automatique,
 * une reprise d'audit, ou quelqu'un qui « répare » la rétention sans connaître
 * la décision — la suite rougit.
 *
 * ## Ce que le worker a encore le droit de purger
 *
 * Des tables TECHNIQUES, sans personne ni échange : `generationLog`,
 * `webVitalSample`, `funnelEvent` (mesure d'audience sans bannière : la CNIL
 * EXIGE une rétention bornée), `chatSemanticCache`, `chatActionIdempotency`,
 * et la file CRM déjà acquittée (`purgerOutboxCrm`). Toute autre suppression
 * observée à l'exécution fait rougir le cas « liste blanche ».
 *
 * ## Ce qui n'est pas concerné
 *
 * Les effacements MANUELS — console, droit à l'effacement (`api/gdpr-erase`),
 * suppression d'une candidature — ne vivent pas dans ce worker et ne sont pas
 * touchés. Les fonctions de purge de `newsletter/retention.ts`,
 * `lib/rgpd-erase.ts` et `visio/` existent toujours ; seul leur APPEL
 * planifié est retiré.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const SOURCE = join(
  process.cwd(),
  "src",
  "server",
  "queue",
  "workers",
  "retention-purge-worker.ts",
);

/**
 * ⚠️ Les commentaires sont RETIRÉS avant analyse : le worker raconte en prose
 * ce qu'il ne fait plus. Un test statique qui trouverait ses propres
 * explications serait un faux positif.
 */
function sansCommentaires(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (bloc) => bloc.replace(/[^\n]/g, ""))
    .replace(/^[ \t]*\/\/.*$/gm, "");
}

/** Modèles Prisma qui portent des personnes ou des échanges : jamais supprimés ici. */
const MODELES_INTOUCHABLES = [
  "submission",
  "activityLog",
  "calendlyEvent",
  "newsletterSubscriber",
  "guideRequest",
  "consentEvent",
  "chatConversation",
  "chatMessage",
  "chatEscalation",
  "emailLog",
  "emailLogContent",
  "emailOutbox",
  "prospectionAccessLog",
  "prospectionCompany",
  "prospectionPerson",
  "prospectionHealthPractitioner",
  "venteBrouillon",
  "costLedger",
  "imageUsageLog",
  "imageDownloadLog",
  "rencontre",
  "transcriptionSegment",
  "compteRendu",
  "enregistrementConsentement",
] as const;

/** Fonctions de purge qui ne doivent plus être APPELÉES par le worker. */
const APPELS_INTERDITS = [
  "purgerDesinscrits",
  "purgerLettreEtGuide",
  "purgerSegmentsAnciens",
  "purgerVersionsComptesRendus",
  "viderFaitsRejetes",
  "purgerDossiersVisioEchus",
  "purgerPreuvesAccordEchues",
  "figerRencontresAvantPurge",
  "executerPurgeVisio",
] as const;

/**
 * La seule exception (décision du 2026-10-11) : les candidatures aux offres
 * d'emploi. Listée À PART pour qu'on ne l'allonge pas par mégarde.
 */
const EXCEPTION_CANDIDATURES = ["jobApplication"] as const;

/**
 * Seconde exception, décision de l'éditeur (conservation de 24 mois validée le 2026-11-27) :
 * les réponses non nominatives au questionnaire du Baromètre 2027, effacées 24 mois après leur
 * date d'envoi (collecte sans fin). Listée À PART, nommée, et non comme purge technique : elle ne s'allonge pas.
 */
const EXCEPTION_QUESTIONNAIRE_BAROMETRE = ["barometreQuestionnaireReponse"] as const;

/**
 * Troisième exception (C7d) : la TRACE d'arrivée seule (page, canal, jour) d'un rendez-vous, 13 mois.
 * Ni contact, ni demande, ni rendez-vous. Gardée par `src/server/calendly/__tests__/arrivee-purge.spec.ts`.
 */
const EXCEPTION_TRACE_ARRIVEE = ["rendezVousArrivee"] as const;

/** Les seules tables que la passe a le droit de purger. */
const PURGES_TECHNIQUES_AUTORISEES = [
  "generationLog",
  "webVitalSample",
  "funnelEvent",
  "chatSemanticCache",
  "chatActionIdempotency",
] as const;

// ── Harnais d'exécution : Prisma mocké, aucun accès à une vraie base ──────────

const suppressions = new Map<string, number>();

function enregistrer(modele: string) {
  const noter = () => suppressions.set(modele, (suppressions.get(modele) ?? 0) + 1);
  return {
    deleteMany: vi.fn(async () => {
      noter();
      return { count: 0 };
    }),
    delete: vi.fn(async () => {
      noter();
      return {};
    }),
    findMany: vi.fn(async () => []),
    count: vi.fn(async () => 0),
    update: vi.fn(async () => ({})),
    updateMany: vi.fn(async () => ({ count: 0 })),
    create: vi.fn(async () => ({})),
  };
}

vi.mock("@/lib/prisma", () => {
  const cache = new Map<string, ReturnType<typeof enregistrer>>();
  return {
    prisma: new Proxy(
      {},
      {
        get(_cible, modele: string, recepteur: unknown) {
          if (modele === "$executeRaw") return async () => 0;
          if (modele === "$transaction") {
            return (fn: (tx: unknown) => unknown) => fn(recepteur);
          }
          if (!cache.has(modele)) cache.set(modele, enregistrer(modele));
          return cache.get(modele);
        },
      },
    ),
  };
});

const { purgerOutboxCrm, captureWorkerError } = vi.hoisted(() => ({
  purgerOutboxCrm: vi.fn(async () => 0),
  captureWorkerError: vi.fn(),
}));
vi.mock("@/server/newsletter/retention", () => ({ purgerOutboxCrm }));
vi.mock("@/server/careers/cv-storage", () => ({ deleteCv: vi.fn(async () => undefined) }));
vi.mock("@/server/careers/videos-candidat", () => ({
  supprimerVideosCandidature: vi.fn(async () => undefined),
}));
vi.mock("bullmq", () => ({ Worker: class {} }));
vi.mock("../connection", () => ({ getBullConnectionOrThrow: () => ({}) }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError }));

import { executerPurgeRetention } from "../retention-purge-worker";

describe("🛑 aucun effacement automatique de données de personnes", () => {
  it("le fichier du worker est bien lu — sinon la garde ne garde rien", () => {
    // Témoin de NON-VACUITÉ : une source vide ou tronquée passerait tout au vert.
    const code = sansCommentaires(readFileSync(SOURCE, "utf8"));
    expect(code).toContain("executerPurgeRetention");
    expect(code.length).toBeGreaterThan(2_500);
  });

  it("🛑 aucune suppression sur un modèle qui porte des personnes ou des échanges", () => {
    const code = sansCommentaires(readFileSync(SOURCE, "utf8"));
    const fautifs = MODELES_INTOUCHABLES.filter((m) =>
      new RegExp(`\\.${m}\\s*\\.\\s*delete`).test(code),
    );
    expect(
      fautifs,
      "Une suppression automatique a été réintroduite sur des données de personnes. " +
        "C'est INTERDIT par décision du responsable de traitement (2026-10-07) : elles se " +
        "conservent et ne s'effacent qu'à la main. Ne pas « réparer » la rétention ici sans " +
        "un nouvel arbitrage explicite de sa part.",
    ).toEqual([]);
  });

  it("🛑 aucune fonction de purge de personnes n'est appelée par le worker", () => {
    const code = sansCommentaires(readFileSync(SOURCE, "utf8"));
    const fautifs = APPELS_INTERDITS.filter((f) => new RegExp(`\\b${f}\\s*\\(`).test(code));
    expect(fautifs, "purge planifiée réintroduite (décision du 2026-10-07)").toEqual([]);
  });

  it("🛑 aucune lecture de durée ne réarme une purge retirée", () => {
    const code = sansCommentaires(readFileSync(SOURCE, "utf8"));
    for (const variable of [
      "RETENTION_LOGS_MONTHS",
      "RETENTION_GDPR_TRACES_MONTHS",
      "RETENTION_CALENDLY_MONTHS",
      "RETENTION_NEWSLETTER_UNSUB_MONTHS",
      "RETENTION_COST_LEDGER_MONTHS",
      "RETENTION_IMAGE_LOGS_MONTHS",
      "RETENTION_EMAIL_LOGS_MONTHS",
      "RETENTION_EMAIL_LOGS_MARKETING_MONTHS",
      "RETENTION_EMAIL_CONTENTS_MONTHS",
      "RETENTION_EMAIL_OUTBOX_MONTHS",
      "RETENTION_PROSPECTION_ACCESS_MONTHS",
      // La durée des candidatures est écrite en dur (24 mois) : aucune variable.
      "RETENTION_CANDIDATURES_MONTHS",
      "RETENTION_SUBS_ARCHIVE_MONTHS",
    ]) {
      expect(code, variable).not.toContain(variable);
    }
  });

  describe("à l'exécution, sur un Prisma mocké", () => {
    beforeEach(async () => {
      suppressions.clear();
      purgerOutboxCrm.mockClear();
      captureWorkerError.mockClear();
      await executerPurgeRetention();
    });

    it("la passe tourne sans erreur et exécute TOUTES les purges techniques restantes", () => {
      // Témoin inverse : un correctif qui viderait tout le worker passerait les
      // cas ci-dessus. On prouverait l'obéissance par la destruction.
      for (const modele of PURGES_TECHNIQUES_AUTORISEES) {
        expect(suppressions.get(modele) ?? 0, `${modele} n'est plus purgé`).toBeGreaterThan(0);
      }
      expect(purgerOutboxCrm).toHaveBeenCalledTimes(1);
      expect(captureWorkerError).not.toHaveBeenCalled();
    });

    it("🛑 liste blanche : la passe ne supprime RIEN d'autre que les tables techniques et les candidatures échues", () => {
      const autorisees = new Set<string>([
        ...PURGES_TECHNIQUES_AUTORISEES,
        ...EXCEPTION_CANDIDATURES,
        ...EXCEPTION_QUESTIONNAIRE_BAROMETRE,
        ...EXCEPTION_TRACE_ARRIVEE,
      ]);
      const horsListe = [...suppressions.keys()].filter((m) => !autorisees.has(m));
      expect(
        horsListe,
        "suppression hors des tables techniques autorisées (décision du 2026-10-07) " +
          "et de l'exception candidatures (décision du 2026-10-11)",
      ).toEqual([]);
    });
  });
});

/**
 * 🛑 Aucun chemin AUTOMATIQUE n'importe une fonction d'effacement de `lib/rgpd-erase.ts`.
 *
 * Les routes HTTP (`src/app/api/**`) et les files (`src/server/queue/**`) tournent sans humain à
 * la barre : y importer un `erase*` ou un `purger*` rebrancherait un effacement de personnes. Les
 * effacements restent des gestes de console (humain) ou de la personne elle-même, hors de ces
 * deux arbres.
 */
describe("🛑 ni les routes ni les files n'importent un erase* / purger* de lib/rgpd-erase", () => {
  const RACINES = [join("src", "app", "api"), join("src", "server", "queue")];

  function fichiers(dossier: string): string[] {
    const sortie: string[] = [];
    for (const nom of readdirSync(dossier)) {
      const chemin = join(dossier, nom);
      if (statSync(chemin).isDirectory()) {
        if (nom === "__tests__" || nom === "node_modules") continue;
        sortie.push(...fichiers(chemin));
      } else if (/\.tsx?$/.test(nom) && !/\.(spec|test)\.tsx?$/.test(nom)) {
        sortie.push(chemin);
      }
    }
    return sortie;
  }

  /** Noms importés (hors `import type`) depuis `rgpd-erase`, alias `as` ignorés. */
  function importsDeRgpdErase(code: string): string[] {
    const noms: string[] = [];
    const re = /import\s+(type\s+)?\{([^}]*)\}\s+from\s+["'][^"']*\/rgpd-erase["']/g;
    for (const m of code.matchAll(re)) {
      if (m[1]) continue;
      for (const brut of m[2]!.split(",")) {
        const nom = brut
          .trim()
          .replace(/^type\s+/, "")
          .split(/\s+as\s+/)[0]!
          .trim();
        if (nom) noms.push(nom);
      }
    }
    // `import * as x` ou import dynamique : on ne sait pas lesquels, donc on les refuse.
    if (/import\s+\*\s+as\s+\w+\s+from\s+["'][^"']*\/rgpd-erase["']/.test(code)) noms.push("*");
    if (/import\(\s*["'][^"']*\/rgpd-erase["']\s*\)/.test(code)) noms.push("import()");
    return noms;
  }

  it("le détecteur voit bien un import fautif (témoin)", () => {
    expect(
      importsDeRgpdErase(
        'import { eraseNewsletterForEmail as x, ADRESSE_MASQUEE } from "@/lib/rgpd-erase";',
      ),
    ).toEqual(["eraseNewsletterForEmail", "ADRESSE_MASQUEE"]);
  });

  it("aucun fichier sous src/app/api/** ni src/server/queue/** n'importe un erase* ou purger*", () => {
    const fautes: string[] = [];
    let vus = 0;
    for (const racine of RACINES) {
      for (const f of fichiers(join(process.cwd(), racine))) {
        vus++;
        for (const nom of importsDeRgpdErase(readFileSync(f, "utf8"))) {
          if (/^(erase|purger)/i.test(nom) || nom === "*" || nom === "import()") {
            fautes.push(`${f.replace(process.cwd() + "/", "")} → ${nom}`);
          }
        }
      }
    }
    expect(vus, "le parcours doit voir des fichiers").toBeGreaterThan(20);
    expect(fautes).toEqual([]);
  });
});
