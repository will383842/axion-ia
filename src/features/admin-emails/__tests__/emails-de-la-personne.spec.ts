/**
 * Les e-mails d'une personne, lus par ADRESSE (et non par entité) : la lecture
 * qui répare la fiche apporteur — l'e-mail « Bienvenue » part sur la clé de la
 * candidature, pas sur celle du dossier, et l'ancien filtre ne le voyait pas.
 *
 * Aucune adresse réelle : domaine `.test` (RFC 2606).
 */

/* eslint-disable @typescript-eslint/no-explicit-any -- double de base en mémoire */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, any>;
const bd = vi.hoisted(() => ({ logs: [] as Ligne[], dernierAppel: null as any }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: {
      findMany: async (arg: any) => {
        bd.dernierAppel = arg;
        const { where, take } = arg;
        return (
          bd.logs
            .filter((l) => where.recipient.in.includes(String(l.recipient).toLowerCase()))
            // Les gabarits internes partent vers Axion, jamais vers la personne.
            .filter((l) => !where.template.notIn.includes(l.template))
            // `OR` du journal : les lignes sans entité, ou d'une famille autre que JobApplication.
            .filter((l) =>
              where.OR.some((c: any) =>
                c.entityType === null ? l.entityType === null : l.entityType !== c.entityType.not,
              ),
            )
            .sort(
              (a, b) =>
                b.createdAt.getTime() - a.createdAt.getTime() || String(b.id).localeCompare(a.id),
            )
            .slice(0, take)
        );
      },
    },
  },
}));

import { GABARITS_INTERNES } from "@/features/dossier-client/gabarits-internes";
import {
  LIMITE_EMAILS_FICHE,
  normaliserAdresses,
  peutVoirEmailsDesFiches,
  lireEmailsAdressesA,
} from "../emails-de-la-personne";

const log = (id: string, minutes: number, extra: Ligne = {}): Ligne => ({
  id,
  template: "apporteur-lien-espace",
  recipient: "camille@exemple.test",
  status: "sent",
  bounceType: null,
  createdAt: new Date(Date.UTC(2026, 10, 1, 10, minutes)),
  sentAt: null,
  dueAt: null,
  error: null,
  entityType: null,
  entityId: null,
  contenu: { subject: `Objet ${id}`, attachmentNames: [] },
  ...extra,
});

describe("normaliserAdresses", () => {
  it("retire les espaces, met en minuscules, dédoublonne et écarte les vides", () => {
    expect(
      normaliserAdresses(["  Camille@Exemple.test ", "camille@exemple.test", "", "   ", null]),
    ).toEqual(["camille@exemple.test"]);
  });

  it("garde l'ordre de première apparition et accepte une liste vide", () => {
    expect(normaliserAdresses(["b@exemple.test", "a@exemple.test"])).toEqual([
      "b@exemple.test",
      "a@exemple.test",
    ]);
    expect(normaliserAdresses([])).toEqual([]);
  });
});

describe("peutVoirEmailsDesFiches", () => {
  it("n'ouvre l'historique qu'aux administrateurs", () => {
    expect(peutVoirEmailsDesFiches("admin")).toBe(true);
    expect(peutVoirEmailsDesFiches("super_admin")).toBe(true);
    for (const role of [
      "reader",
      "editor",
      "responsable_qualite",
      "secretaire",
      null,
      undefined,
      "",
    ])
      expect(peutVoirEmailsDesFiches(role)).toBe(false);
  });
});

describe("lireEmailsAdressesA", () => {
  beforeEach(() => {
    bd.logs = [];
    bd.dernierAppel = null;
  });

  it("sans adresse : liste vide, AUCUNE requête (jamais le journal entier)", async () => {
    bd.logs = [log("a", 1)];
    expect(await lireEmailsAdressesA([])).toEqual({ emails: [], tronque: false });
    expect(await lireEmailsAdressesA(["", "   "])).toEqual({ emails: [], tronque: false });
    expect(bd.dernierAppel).toBeNull();
  });

  it("pose exactement le filtre attendu : adresses, gabarits internes, JobApplication écartée", async () => {
    await lireEmailsAdressesA([" Camille@Exemple.test ", "camille@exemple.test"]);
    const appel = bd.dernierAppel;
    expect(appel.where).toEqual({
      recipient: { in: ["camille@exemple.test"] },
      template: { notIn: [...GABARITS_INTERNES] },
      OR: [{ entityType: null }, { entityType: { not: "JobApplication" } }],
    });
    expect(appel.orderBy).toEqual([{ createdAt: "desc" }, { id: "desc" }]);
    expect(appel.take).toBe(LIMITE_EMAILS_FICHE + 1);
    expect(LIMITE_EMAILS_FICHE).toBe(50);
    // La copie du journal est lue en même temps que la ligne : objet et pièces jointes.
    expect(appel.select.contenu).toEqual({ select: { subject: true, attachmentNames: true } });
  });

  it("ne rend que les lignes adressées à ces adresses", async () => {
    bd.logs = [
      log("pour-lui", 1),
      log("autre-personne", 2, { recipient: "autre@exemple.test" }),
      log("en-majuscules", 3, { recipient: "Camille@Exemple.test" }),
    ];
    const { emails } = await lireEmailsAdressesA(["camille@exemple.test"]);
    expect(emails.map((e) => e.id)).toEqual(["en-majuscules", "pour-lui"]);
  });

  it("écarte les gabarits internes (alertes d'Axion) et les e-mails de candidature à une offre", async () => {
    bd.logs = [
      log("a-lui", 1),
      log("interne", 2, { template: "qualiopi-alerte-interne" }),
      log("candidature", 3, { entityType: "JobApplication", entityId: "ja-1" }),
      log("candidature-sans-entite", 4, { entityType: "JobApplication" }),
      log("candidature-submission", 5, { entityType: "Submission", entityId: "sub-1" }),
    ];
    const { emails } = await lireEmailsAdressesA(["camille@exemple.test"]);
    expect(emails.map((e) => e.id)).toEqual(["candidature-submission", "a-lui"]);
  });

  it("rend la forme attendue : date = envoi si parti, objet et pièces jointes de la copie", async () => {
    const envoye = new Date("2026-11-02T08:00:00Z");
    bd.logs = [
      log("p", 5, {
        sentAt: envoye,
        dueAt: new Date("2026-11-02T07:00:00Z"),
        entityType: "Submission",
        entityId: "sub-1",
        bounceType: "hard",
        contenu: { subject: "Objet p", attachmentNames: ["contrat.pdf", "annexe-1.pdf"] },
      }),
      log("q", 4, { contenu: null, status: "failed", error: "refus du relais" }),
    ];
    const { emails } = await lireEmailsAdressesA(["camille@exemple.test"]);
    const [p, q] = emails;
    expect(p).toMatchObject({
      id: "p",
      template: "apporteur-lien-espace",
      objet: "Objet p",
      destinataire: "camille@exemple.test",
      piecesJointes: ["contrat.pdf", "annexe-1.pdf"],
      status: "sent",
      bounceType: "hard",
      date: envoye,
      entityType: "Submission",
      entityId: "sub-1",
    });
    expect(p!.dueAt).toEqual(new Date("2026-11-02T07:00:00Z"));
    // Sans copie : objet nul, aucune pièce jointe — la ligne reste lisible.
    expect(q!.objet).toBeNull();
    expect(q!.piecesJointes).toEqual([]);
    expect(q!.date).toEqual(new Date(Date.UTC(2026, 10, 1, 10, 4)));
    expect(q!.status).toBe("failed");
    expect(q!.error).toBe("refus du relais");
  });

  it("trie du plus récent au plus ancien", async () => {
    bd.logs = [log("vieux", 1), log("recent", 30), log("milieu", 15)];
    const { emails } = await lireEmailsAdressesA(["camille@exemple.test"]);
    expect(emails.map((e) => e.id)).toEqual(["recent", "milieu", "vieux"]);
  });

  it("borne à la limite, et le DIT (tronque) plutôt que de couper en silence", async () => {
    bd.logs = Array.from({ length: 60 }, (_, i) => log(`l${i}`, i));
    const { emails, tronque } = await lireEmailsAdressesA(["camille@exemple.test"]);
    expect(emails).toHaveLength(50);
    expect(tronque).toBe(true);
    expect(bd.dernierAppel.take).toBe(51);
    expect(emails[0]!.id).toBe("l59");
  });

  it("exactement à la limite : rien n'est tronqué", async () => {
    bd.logs = Array.from({ length: 50 }, (_, i) => log(`l${i}`, i));
    const { emails, tronque } = await lireEmailsAdressesA(["camille@exemple.test"]);
    expect(emails).toHaveLength(50);
    expect(tronque).toBe(false);
  });

  it("accepte une limite plus basse (les autres fiches n'ont pas la même fenêtre)", async () => {
    bd.logs = Array.from({ length: 10 }, (_, i) => log(`l${i}`, i));
    const { emails, tronque } = await lireEmailsAdressesA(["camille@exemple.test"], 3);
    expect(emails.map((e) => e.id)).toEqual(["l9", "l8", "l7"]);
    expect(tronque).toBe(true);
  });

  it("aucun e-mail : liste vide, non tronquée", async () => {
    expect(await lireEmailsAdressesA(["camille@exemple.test"])).toEqual({
      emails: [],
      tronque: false,
    });
  });
});
