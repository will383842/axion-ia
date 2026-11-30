/* eslint-disable @typescript-eslint/no-explicit-any -- double de base en mémoire */
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Historique des e-mails de la fiche apporteur — lu par ADRESSE.
 *
 * 🔴 Régression d'origine : l'e-mail de bienvenue « apporteur-issue-retenu » part
 * sur la clé de la CANDIDATURE (`entityType: "Submission"`), pas sur celle du
 * dossier. La fiche de Gaëlle affichait « 0 » alors qu'il était parti. Les
 * adresses (celle du dossier, celle de la candidature) sont CHIFFRÉES en base :
 * elles sont déchiffrées avant d'être comparées.
 *
 * Aucune adresse réelle : domaine `.test` (RFC 2606).
 */
type Ligne = Record<string, any>;
const bd = vi.hoisted(() => ({
  logs: [] as Ligne[],
  apporteurs: [] as Ligne[],
  submissions: [] as Ligne[],
  /** Base muette (indisponible) : les lectures lèvent. */
  panne: false,
  dernierAppel: null as any,
}));

vi.mock("server-only", () => ({}));
// Le chiffrement est simulé : `enc:v1:` préfixe le clair, comme le fait le vrai format.
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) =>
    typeof v === "string" && v.startsWith("enc:v1:") ? v.slice("enc:v1:".length) : v,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: async ({ where }: any) => {
        if (bd.panne) throw new Error("base absente");
        return "id" in where
          ? (bd.apporteurs.find((a) => a.id === where.id) ?? null)
          : (bd.apporteurs.find((a) => a.submissionId === where.submissionId) ?? null);
      },
    },
    submission: {
      findUnique: async ({ where }: any) => {
        if (bd.panne) throw new Error("base absente");
        return bd.submissions.find((s) => s.id === where.id) ?? null;
      },
    },
    emailLog: {
      findMany: async (arg: any) => {
        bd.dernierAppel = arg;
        const { where, take } = arg;
        return bd.logs
          .filter((l) => where.recipient.in.includes(String(l.recipient).toLowerCase()))
          .filter((l) => !where.template.notIn.includes(l.template))
          .filter((l) =>
            where.OR.some((c: any) =>
              c.entityType === null ? l.entityType === null : l.entityType !== c.entityType.not,
            ),
          )
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, take);
      },
    },
  },
}));

import { LIMITE_HISTORIQUE_EMAILS, lireHistoriqueEmailsApporteur } from "../requetes-console";
import {
  adressesConnuesDeLApporteur,
  adressesConnuesDeLaCandidature,
} from "../adresses-de-la-personne";
import { libelleGabaritApporteur } from "../libelle-gabarit";

const EMAIL = "Camille@exemple.test";

const log = (id: string, minutes: number, extra: Ligne = {}): Ligne => ({
  id,
  entityType: "ApporteurReseau",
  entityId: "app-1",
  template: "apporteur-lien-espace",
  recipient: "camille@exemple.test",
  status: "sent",
  createdAt: new Date(Date.UTC(2026, 10, 1, 10, minutes)),
  sentAt: null,
  error: null,
  contenu: { subject: `Objet ${id}`, attachmentNames: [] },
  ...extra,
});

describe("lireHistoriqueEmailsApporteur", () => {
  beforeEach(() => {
    bd.logs = [];
    bd.apporteurs = [{ id: "app-1", submissionId: null, email: "enc:v1:camille@exemple.test" }];
    bd.submissions = [];
    bd.dernierAppel = null;
  });

  it("régression Gaëlle : l'e-mail posé sur la CANDIDATURE apparaît sur la fiche", async () => {
    bd.apporteurs = [{ id: "app-1", submissionId: "sub-1", email: "enc:v1:gaelle@exemple.test" }];
    bd.submissions = [{ id: "sub-1", contactEmail: "enc:v1:gaelle@exemple.test" }];
    bd.logs = [
      // Le gabarit de bienvenue part sur la clé de la candidature, pas sur le dossier.
      log("bienvenue", 1, {
        entityType: "Submission",
        entityId: "sub-1",
        template: "apporteur-issue-retenu",
        recipient: "gaelle@exemple.test",
      }),
    ];
    const r = await lireHistoriqueEmailsApporteur("app-1", "gaelle@exemple.test");
    expect(r.map((e) => e.id)).toEqual(["bienvenue"]);
    expect(r[0]!.template).toBe("apporteur-issue-retenu");
  });

  it("adresse de la candidature ≠ adresse actuelle : les DEUX sont lues", async () => {
    bd.apporteurs = [{ id: "app-1", submissionId: "sub-1", email: "enc:v1:camille@exemple.test" }];
    bd.submissions = [{ id: "sub-1", contactEmail: "enc:v1:ancienne@exemple.test" }];
    bd.logs = [
      log("actuelle", 1),
      log("ancienne", 2, { recipient: "ancienne@exemple.test" }),
      log("autre-personne", 3, { recipient: "quelqu-un@exemple.test" }),
    ];
    const r = await lireHistoriqueEmailsApporteur("app-1", EMAIL);
    expect(r.map((e) => e.id)).toEqual(["ancienne", "actuelle"]);
    expect(bd.dernierAppel.where.recipient.in).toEqual([
      "camille@exemple.test",
      "ancienne@exemple.test",
    ]);
  });

  it("déchiffre l'adresse de la candidature avant de comparer (jamais le chiffré en clair)", async () => {
    bd.apporteurs = [{ id: "app-1", submissionId: "sub-1", email: "enc:v1:camille@exemple.test" }];
    bd.submissions = [{ id: "sub-1", contactEmail: "enc:v1:camille@exemple.test" }];
    bd.logs = [log("bienvenue", 1, { entityType: "Submission", entityId: "sub-1" })];
    // La fiche n'a AUCUNE adresse en clair : tout vient du déchiffrement.
    const r = await lireHistoriqueEmailsApporteur("app-1", null);
    expect(r.map((e) => e.id)).toEqual(["bienvenue"]);
    expect(bd.dernierAppel.where.recipient.in).toEqual(["camille@exemple.test"]);
  });

  it("écarte les alertes internes et les courriers à d'autres destinataires", async () => {
    bd.logs = [
      log("pour-lui", 1),
      log("interne", 2, { template: "qualiopi-alerte-interne" }),
      log("interne-apporteur", 3, { template: "apporteur-dossier-a-verifier" }),
      log("alertes", 4, { recipient: "alertes@axion.test" }),
      log("entreprise", 5, { recipient: "contact@entreprise.test" }),
    ];
    const r = await lireHistoriqueEmailsApporteur("app-1", EMAIL);
    expect(r.map((e) => e.id)).toEqual(["pour-lui"]);
  });

  it("écarte les e-mails d'une candidature à une offre (vocabulaire de sélection)", async () => {
    bd.logs = [
      log("candidature", 1, { entityType: "JobApplication", entityId: "ja-1" }),
      log("dossier", 2),
    ];
    const r = await lireHistoriqueEmailsApporteur("app-1", EMAIL);
    expect(r.map((e) => e.id)).toEqual(["dossier"]);
  });

  it("sans adresse connue : liste vide, sans lire le journal", async () => {
    bd.apporteurs = [{ id: "app-1", submissionId: null, email: null }];
    bd.logs = [log("a", 1)];
    expect(await lireHistoriqueEmailsApporteur("app-1", null)).toEqual([]);
    expect(bd.dernierAppel).toBeNull();
  });

  it("apporteur inconnu : liste vide, sans lire le journal", async () => {
    bd.apporteurs = [];
    expect(await lireHistoriqueEmailsApporteur("app-inexistant", null)).toEqual([]);
    expect(bd.dernierAppel).toBeNull();
  });

  it("trie du plus récent au plus ancien", async () => {
    bd.logs = [log("vieux", 1), log("recent", 30), log("milieu", 15)];
    const r = await lireHistoriqueEmailsApporteur("app-1", EMAIL);
    expect(r.map((e) => e.id)).toEqual(["recent", "milieu", "vieux"]);
  });

  it("borne à 50 lignes (une de plus est demandée pour savoir qu'on tronque)", async () => {
    bd.logs = Array.from({ length: 60 }, (_, i) => log(`l${i}`, i));
    const r = await lireHistoriqueEmailsApporteur("app-1", EMAIL);
    expect(LIMITE_HISTORIQUE_EMAILS).toBe(50);
    expect(bd.dernierAppel.take).toBe(51);
    expect(r).toHaveLength(50);
    expect(r[0]!.id).toBe("l59");
  });

  it("date = envoi si parti, sinon création ; objet nul sans copie", async () => {
    const envoye = new Date("2026-11-02T08:00:00Z");
    bd.logs = [
      log("p", 5, { sentAt: envoye }),
      log("q", 4, { contenu: null, status: "failed", error: "refus" }),
    ];
    const [p, q] = await lireHistoriqueEmailsApporteur("app-1", EMAIL);
    expect(p!.date).toEqual(envoye);
    expect(p!.objet).toBe("Objet p");
    expect(q!.objet).toBeNull();
    expect(q!.date).toEqual(new Date(Date.UTC(2026, 10, 1, 10, 4)));
    expect(q!.status).toBe("failed");
  });

  it("aucun e-mail : liste vide", async () => {
    expect(await lireHistoriqueEmailsApporteur("app-1", EMAIL)).toEqual([]);
  });
});

describe("adressesConnuesDeLApporteur", () => {
  beforeEach(() => {
    bd.apporteurs = [];
    bd.submissions = [];
    bd.panne = false;
  });

  it("rend l'adresse actuelle et celle de la candidature, dédoublonnées", async () => {
    bd.apporteurs = [{ id: "app-1", submissionId: "sub-1", email: "enc:v1:camille@exemple.test" }];
    bd.submissions = [{ id: "sub-1", contactEmail: "enc:v1:ancienne@exemple.test" }];
    expect(await adressesConnuesDeLApporteur("app-1", " Camille@Exemple.test ")).toEqual([
      "camille@exemple.test",
      "ancienne@exemple.test",
    ]);
  });

  it("dossier sans candidature : l'adresse actuelle seule", async () => {
    bd.apporteurs = [{ id: "app-1", submissionId: null, email: "enc:v1:camille@exemple.test" }];
    expect(await adressesConnuesDeLApporteur("app-1", "camille@exemple.test")).toEqual([
      "camille@exemple.test",
    ]);
  });

  it("une adresse jamais chiffrée (ligne d'avant la migration) reste lisible", async () => {
    bd.apporteurs = [{ id: "app-1", submissionId: "sub-1", email: null }];
    bd.submissions = [{ id: "sub-1", contactEmail: "legacy@exemple.test" }];
    expect(await adressesConnuesDeLApporteur("app-1", null)).toEqual(["legacy@exemple.test"]);
  });

  it("base muette : rend l'adresse déjà tenue plutôt que de lever", async () => {
    bd.panne = true;
    expect(await adressesConnuesDeLApporteur("app-1", "camille@exemple.test")).toEqual([
      "camille@exemple.test",
    ]);
  });
});

describe("adressesConnuesDeLaCandidature", () => {
  beforeEach(() => {
    bd.apporteurs = [];
    bd.submissions = [];
    bd.panne = false;
  });

  it("base muette : rend l'adresse de la candidature plutôt que de lever", async () => {
    bd.panne = true;
    expect(await adressesConnuesDeLaCandidature("sub-1", "candidature@exemple.test")).toEqual([
      "candidature@exemple.test",
    ]);
  });

  it("rend l'adresse de la candidature et celle du dossier apporteur", async () => {
    bd.apporteurs = [{ id: "app-1", submissionId: "sub-1", email: "enc:v1:dossier@exemple.test" }];
    expect(await adressesConnuesDeLaCandidature("sub-1", "Candidature@exemple.test")).toEqual([
      "candidature@exemple.test",
      "dossier@exemple.test",
    ]);
  });

  it("candidature sans dossier apporteur : l'adresse de la candidature seule", async () => {
    expect(await adressesConnuesDeLaCandidature("sub-2", "candidature@exemple.test")).toEqual([
      "candidature@exemple.test",
    ]);
  });

  it("sans adresse du tout : liste vide", async () => {
    expect(await adressesConnuesDeLaCandidature("sub-2", null)).toEqual([]);
  });
});

describe("libelleGabaritApporteur", () => {
  it("rend un libellé lisible, jamais le nom technique", () => {
    expect(libelleGabaritApporteur("apporteur-lien-espace")).toBe("Lien espace");
    expect(libelleGabaritApporteur("apporteur-commission_avoir-client")).toBe(
      "Commission avoir client",
    );
    expect(libelleGabaritApporteur("autre-gabarit")).toBe("Autre gabarit");
    expect(libelleGabaritApporteur("apporteur-")).toBe("E-mail");
  });
});
