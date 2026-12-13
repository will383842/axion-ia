// @vitest-environment node
/**
 * « Créer la fiche prospect » depuis un message (lot L1b) : `assurerFicheDemande` en mode
 * manuel, pour les messages que le balayage ne traite pas (`autre`, chatbot) ou quand son
 * interrupteur est éteint.
 *
 * Ce qui est RÉEL : le prédicat, les refus, la recherche de la fiche sûre. Ce qui est simulé :
 * la base (en mémoire) et la porte unique (testée à part). Aucune donnée réelle.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  refus: null as null | Record<string, unknown>,
  opposees: new Set<string>(),
}));

vi.mock("@/server/email/opposition", () => ({
  estOpposee: async (email: string) => etat.opposees.has(email.toLowerCase()),
}));

vi.mock("@/server/qualiopi/crm/porte-client", async (importOriginal) => {
  const reel = await importOriginal<typeof import("@/server/qualiopi/crm/porte-client")>();
  const { porteSimulee } = await import("./_porte-simulee");
  const { hashEmailForLookup } = await import("@/lib/security/email-hash");
  const { natureAdresse, domaineDe } = await import("@/lib/email/nature-adresse");
  type Lignes = Array<Record<string, unknown>>;
  return {
    ...reel,
    chargerFichesCandidates: async (db: Record<string, { findMany: () => Promise<Lignes> }>) => {
      const clients = await db["client"]!.findMany();
      const adresses = await db["clientContactAdresse"]!.findMany();
      const contacts = await db["clientContact"]!.findMany();
      return clients.map((c) => {
        const siennes = adresses.filter((a) =>
          contacts.some((p) => p["id"] === a["contactId"] && p["clientId"] === c["id"]),
        );
        const mails = [
          ...(c["contactEmail"] ? [String(c["contactEmail"]).toLowerCase()] : []),
          ...siennes.map((a) => String(a["email"]).toLowerCase()),
        ];
        return {
          id: c["id"],
          numero: c["numero"],
          raisonSociale: c["raisonSociale"],
          siren: c["siren"] ?? null,
          adresseVille: c["adresseVille"] ?? null,
          adresseCodePostal: c["adresseCodePostal"] ?? null,
          emailHashes: mails.map((m) => hashEmailForLookup(m)),
          domainesPro: [
            ...new Set(mails.filter((m) => natureAdresse(m) === "pro").map((m) => domaineDe(m))),
          ],
          absorbee: false,
        };
      });
    },
    creerOuRetrouverClient: (...a: Parameters<typeof porteSimulee>) =>
      etat.refus ? Promise.resolve(etat.refus) : porteSimulee(...a),
  };
});

vi.mock("@/server/visio/gestes-compte-rendu", () => ({
  completerApresRattachement: async () => null,
}));

import { encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { empreinteSha256 } from "@/server/newsletter/exports";
import { assurerFicheDemande } from "../fiche-demande";
import { appelsPorte } from "./_porte-simulee";
import { CLE_TEST, dossierEnMemoire, fiche, id } from "./_dossier-en-memoire";
import type { BaseEnMemoire, Ligne } from "./_prisma-en-memoire";

const ID_A = "00000000-0000-4000-0006-aaaaaaaaaaaa";
const APRES = new Date("2026-11-05T09:00:00Z");
const CLE_INITIALE = process.env["PII_ENCRYPTION_KEY"];
const ADMIN = "00000000-0000-4000-0009-adadadadadad";

beforeEach(() => {
  process.env["PII_ENCRYPTION_KEY"] = CLE_TEST;
  // Interrupteurs du balayage ÉTEINTS : le geste de la console n'en dépend pas.
  vi.stubEnv("DOSSIER_FICHE_DEMANDE", "false");
  appelsPorte.length = 0;
  etat.refus = null;
  etat.opposees.clear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  if (CLE_INITIALE === undefined) delete process.env["PII_ENCRYPTION_KEY"];
  else process.env["PII_ENCRYPTION_KEY"] = CLE_INITIALE;
});

/** Une demande du formulaire de contact, adresse et nom chiffrés comme en production. */
function demande(partiel: Partial<Ligne> = {}, details: Record<string, unknown> = {}): Ligne {
  const email = (partiel["_email"] as string | undefined) ?? "alex@exemple-fictif.fr";
  const ligne: Ligne = {
    id: id(5),
    type: "contact",
    source: null,
    companyName: "Atelier Fictif",
    contactName: encryptPii("Alex Demandeur"),
    contactEmail: encryptPii(email),
    contactEmailHash: hashEmailForLookup(email),
    contactPhone: null,
    registrationNumber: null,
    details: { unifiedType: "audit", message: "Bonjour", ...details },
    submittedAt: APRES,
    deletedAt: null,
    archivedAt: null,
    ficheClientId: null,
    ...partiel,
  };
  delete ligne["_email"];
  return ligne;
}

const manuelle = { manuelle: { parAdminId: ADMIN } };
const clients = (b: BaseEnMemoire) => b.tables["client"] ?? [];
const traces = (b: BaseEnMemoire, action: string) =>
  (b.tables["activityLog"] ?? []).filter((l) => l["action"] === action);
const message = (b: BaseEnMemoire) => b.tables["submission"]?.[0];
const fait = (l: Ligne) => (b: BaseEnMemoire) =>
  assurerFicheDemande(b.client as never, String(l["id"]), manuelle);

describe("« Créer la fiche prospect » : les messages hors périmètre automatique", () => {
  it("un message « autre » reçoit sa fiche, reliée, avec la trace de la personne qui a cliqué", async () => {
    const m = demande({ id: ID_A }, { unifiedType: "autre" });
    const b = dossierEnMemoire({ submission: [m] });
    const r = await fait(m)(b);
    expect(r.statut).toBe("creee");
    expect(clients(b)).toHaveLength(1);
    expect(clients(b)[0]).toMatchObject({ statut: "prospect", raisonSociale: "Atelier Fictif" });
    expect(clients(b)[0]?.["siren"]).toBeUndefined();
    expect(message(b)?.["ficheClientId"]).toBe(clients(b)[0]?.["id"]);
    expect(appelsPorte[0]?.options).toMatchObject({ parAdminId: ADMIN });
    const t = traces(b, "client.creation_depuis_message");
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ adminUserId: ADMIN, targetId: clients(b)[0]?.["id"] });
    expect(t[0]?.["changes"]).toMatchObject({ origine: "manuelle", submissionId: ID_A });
    expect(traces(b, "client.creation_automatique")).toHaveLength(0);
  });

  it("un message du chatbot aussi, et un message antérieur à la date d'activation", async () => {
    const m = demande({
      id: ID_A,
      source: "chatbot",
      companyName: "Via chatbot",
      details: { canal: "chatbot" },
      submittedAt: new Date("2025-01-01T00:00:00Z"),
    });
    const b = dossierEnMemoire({ submission: [m] });
    expect((await fait(m)(b)).statut).toBe("creee");
    // Sans entreprise utilisable : une fiche de particulier au nom de la personne.
    expect(clients(b)[0]).toMatchObject({ type: "particulier", raisonSociale: "Alex Demandeur" });
  });

  it("un type commercial se crée aussi à la main quand le balayage est éteint", async () => {
    const m = demande({ id: ID_A });
    const b = dossierEnMemoire({ submission: [m] });
    expect((await fait(m)(b)).statut).toBe("creee");
    expect(message(b)?.["ficheClientId"]).not.toBeNull();
  });

  it("🔴 idempotent : deux clics = une seule fiche (le second constate le lien)", async () => {
    const m = demande({ id: ID_A }, { unifiedType: "autre" });
    const b = dossierEnMemoire({ submission: [m] });
    expect((await fait(m)(b)).statut).toBe("creee");
    expect((await fait(m)(b)).statut).toBe("deja_liee");
    expect(clients(b)).toHaveLength(1);
    expect(traces(b, "client.creation_depuis_message")).toHaveLength(1);
  });

  it("une page restée ouverte : la fiche créée entre-temps pour la même adresse est reliée, pas doublée", async () => {
    const existante = fiche({
      raisonSociale: "Atelier Existant",
      contactEmail: "alex@exemple-fictif.fr",
    });
    const avant = structuredClone(existante);
    const m = demande({ id: ID_A }, { unifiedType: "autre" });
    const b = dossierEnMemoire({ submission: [m], client: [existante] });
    const r = await fait(m)(b);
    expect(r).toMatchObject({ statut: "liee", clientId: existante["id"] });
    expect(clients(b)).toHaveLength(1);
    expect(clients(b)[0]).toEqual(avant);
    expect(appelsPorte).toHaveLength(0);
    expect(traces(b, "submission.fiche_liee_automatique")[0]).toMatchObject({ adminUserId: ADMIN });
  });
});

describe("« Créer la fiche prospect » : les refus", () => {
  it("🔴 un apporteur : jamais de fiche client", async () => {
    const m = demande(
      { id: ID_A },
      { unifiedType: "recrutement", subType: "candidature-commerciale" },
    );
    const b = dossierEnMemoire({ submission: [m] });
    expect((await fait(m)(b)).statut).toBe("ignoree");
    expect(clients(b)).toHaveLength(0);
    expect(message(b)?.["ficheClientId"]).toBeNull();
  });

  it("captcha non validé, corbeille, archivé, autre sujet (presse) : aucune fiche", async () => {
    const cas = [
      demande({ id: ID_A }, { unifiedType: "autre", turnstilePassed: false }),
      demande({ id: ID_A, deletedAt: new Date() }, { unifiedType: "autre" }),
      demande({ id: ID_A, archivedAt: new Date() }, { unifiedType: "autre" }),
      demande({ id: ID_A }, { unifiedType: "presse" }),
    ];
    for (const m of cas) {
      const b = dossierEnMemoire({ submission: [m] });
      expect((await fait(m)(b)).statut).toBe("ignoree");
      expect(clients(b)).toHaveLength(0);
    }
  });

  it("🔴 adresse sous opposition : aucune fiche, aucune écriture", async () => {
    etat.opposees.add("alex@exemple-fictif.fr");
    const m = demande({ id: ID_A }, { unifiedType: "autre" });
    const b = dossierEnMemoire({ submission: [m] });
    expect(await fait(m)(b)).toEqual({ statut: "doute", raison: "opposition" });
    expect(clients(b)).toHaveLength(0);
    expect(message(b)?.["ficheClientId"]).toBeNull();
    expect(b.tables["activityLog"] ?? []).toHaveLength(0);
  });

  it("🔴 adresse mise à l'écart du CRM : aucune fiche", async () => {
    vi.stubEnv("CRM_SYNC_EXCLUSIONS_SHA256", empreinteSha256("interne@exemple-fictif.fr"));
    const m = demande({ id: ID_A, _email: "interne@exemple-fictif.fr" }, { unifiedType: "autre" });
    const b = dossierEnMemoire({ submission: [m] });
    expect((await fait(m)(b)).statut).toBe("ignoree");
    expect(clients(b)).toHaveLength(0);
  });

  it("adresse effacée (art. 17) : aucune fiche", async () => {
    const m = demande(
      {
        id: ID_A,
        contactName: "[erased-rgpd-art17]",
        contactEmail: "sub-1@erased.local",
        contactEmailHash: null,
      },
      { unifiedType: "autre" },
    );
    const b = dossierEnMemoire({ submission: [m] });
    expect(await fait(m)(b)).toEqual({ statut: "doute", raison: "effacee" });
    expect(clients(b)).toHaveLength(0);
  });

  it("plusieurs fiches à la même adresse : rien n'est créé ni relié", async () => {
    const f1 = fiche({ raisonSociale: "Une", contactEmail: "alex@exemple-fictif.fr" });
    const f2 = fiche({ raisonSociale: "Deux", contactEmail: "alex@exemple-fictif.fr" });
    const m = demande({ id: ID_A }, { unifiedType: "autre" });
    const b = dossierEnMemoire({ submission: [m], client: [f1, f2] });
    expect(await fait(m)(b)).toEqual({ statut: "doute", raison: "plusieurs_fiches" });
    expect(clients(b)).toHaveLength(2);
    expect(message(b)?.["ficheClientId"]).toBeNull();
  });

  it("un refus de la porte ne laisse rien d'écrit sur le message", async () => {
    etat.refus = { statut: "refuse_siren", fiche: {}, message: "non" };
    const m = demande({ id: ID_A }, { unifiedType: "autre" });
    const b = dossierEnMemoire({ submission: [m] });
    expect(await fait(m)(b)).toEqual({ statut: "doute", raison: "refus_porte" });
    expect(message(b)?.["ficheClientId"]).toBeNull();
  });

  it("le balayage, lui, laisse toujours « autre » en doute (inchangé)", async () => {
    const m = demande({ id: ID_A }, { unifiedType: "autre" });
    const b = dossierEnMemoire({ submission: [m] });
    const r = await assurerFicheDemande(b.client as never, ID_A, {});
    expect(r).toEqual({ statut: "doute", raison: "type_a_confirmer" });
    expect(clients(b)).toHaveLength(0);
  });
});
