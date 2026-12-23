/**
 * Les e-mails d'une ENTITÉ (l'entreprise présentée) : rattachés à sa
 * présentation ET adressés à son contact. La double condition est le sujet —
 * sur la clé d'une présentation, le journal porte aussi l'accusé de l'apporteur
 * et les alertes internes, qui ne concernent pas l'entreprise.
 *
 * Aucune adresse réelle : domaine `.test` (RFC 2606).
 */

/* eslint-disable @typescript-eslint/no-explicit-any -- double de base en mémoire */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, any>;
const bd = vi.hoisted(() => ({
  logs: [] as Ligne[],
  /** Base muette (indisponible) : la lecture lève. */
  panne: false,
  dernierAppel: null as any,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: {
      findMany: async (arg: any) => {
        if (bd.panne) throw new Error("base absente");
        bd.dernierAppel = arg;
        const { where, take } = arg;
        return bd.logs
          .filter((l) => l.entityType === where.entityType)
          .filter((l) => where.entityId.in.includes(l.entityId))
          .filter((l) => where.recipient.in.includes(String(l.recipient).toLowerCase()))
          .filter((l) => !where.template.notIn.includes(l.template))
          .sort(
            (a, b) =>
              b.createdAt.getTime() - a.createdAt.getTime() || String(b.id).localeCompare(a.id),
          )
          .slice(0, take ?? undefined);
      },
    },
  },
}));

import { GABARITS_INTERNES } from "@/features/dossier-client/gabarits-internes";
import { lireEmailsDesEntites } from "../emails-des-entites";

const PRESENTATION = "11111111-2222-4333-8444-555555555555";
const AUTRE_PRESENTATION = "99999999-2222-4333-8444-555555555555";
const CONTACT = "contact@entreprise.test";
const AUTRE_CONTACT = "autre@entreprise.test";
const APPORTEUR = "apporteur@exemple.test";

const log = (id: string, minutes: number, extra: Ligne = {}): Ligne => ({
  id,
  entityType: "PresentationEntreprise",
  entityId: PRESENTATION,
  template: "entreprise-prise-de-contact-apporteur",
  recipient: CONTACT,
  status: "sent",
  bounceType: null,
  createdAt: new Date(Date.UTC(2026, 10, 1, 10, minutes)),
  sentAt: null,
  dueAt: null,
  error: null,
  contenu: { subject: `Objet ${id}`, attachmentNames: [] },
  ...extra,
});

const lire = (
  entites: Array<{ id: string; adresse: string | null }> = [{ id: PRESENTATION, adresse: CONTACT }],
) => lireEmailsDesEntites("PresentationEntreprise", entites);

beforeEach(() => {
  bd.logs = [];
  bd.panne = false;
  bd.dernierAppel = null;
});

describe("lireEmailsDesEntites", () => {
  it("ne rend que les courriers de l'entreprise, adressés à son contact", async () => {
    bd.logs = [
      log("prise-de-contact", 1),
      // Même clé de présentation, mais adressé à l'apporteur : ce n'est pas un
      // courrier à l'entreprise.
      log("accuse-apporteur", 2, { recipient: APPORTEUR }),
      // Alertes internes d'Axion : rattachées, mais jamais pour l'entreprise.
      log("interne", 3, { template: GABARITS_INTERNES[0] }),
      // Une AUTRE entreprise, et un courrier sans rattachement.
      log("autre-entreprise", 4, { entityId: AUTRE_PRESENTATION }),
      log("sans-entite", 5, { entityType: null, entityId: null }),
    ];
    const parEntite = await lire();
    expect(parEntite.get(PRESENTATION)!.emails.map((e) => e.id)).toEqual(["prise-de-contact"]);
  });

  it("l'adresse du contact est comparée normalisée (espaces, majuscules)", async () => {
    bd.logs = [log("a", 1)];
    const parEntite = await lire([{ id: PRESENTATION, adresse: "  Contact@Entreprise.test  " }]);
    expect(parEntite.get(PRESENTATION)!.emails.map((e) => e.id)).toEqual(["a"]);
    expect(bd.dernierAppel.where.recipient.in).toEqual([CONTACT]);
    expect(parEntite.get(PRESENTATION)!.adresses).toEqual([CONTACT]);
  });

  it("deux entreprises présentées par la même personne ne se voient pas l'une l'autre", async () => {
    bd.logs = [
      log("pour-la-premiere", 1),
      log("pour-la-seconde", 2, { entityId: AUTRE_PRESENTATION }),
    ];
    const parEntite = await lire([
      { id: PRESENTATION, adresse: CONTACT },
      { id: AUTRE_PRESENTATION, adresse: CONTACT },
    ]);
    expect(parEntite.get(PRESENTATION)!.emails.map((e) => e.id)).toEqual(["pour-la-premiere"]);
    expect(parEntite.get(AUTRE_PRESENTATION)!.emails.map((e) => e.id)).toEqual(["pour-la-seconde"]);
  });

  it("entreprise sans adresse lisible : entrée vide, et elle n'est pas interrogée", async () => {
    bd.logs = [log("a", 1)];
    const parEntite = await lire([
      { id: PRESENTATION, adresse: "" },
      { id: AUTRE_PRESENTATION, adresse: CONTACT },
    ]);
    expect(parEntite.get(PRESENTATION)).toEqual({
      emails: [],
      adresses: [],
      tronque: false,
      panne: false,
    });
    expect(bd.dernierAppel.where.entityId.in).toEqual([AUTRE_PRESENTATION]);
  });

  it("aucune adresse connue : aucune requête, aucune ligne", async () => {
    bd.logs = [log("a", 1)];
    const parEntite = await lire([{ id: PRESENTATION, adresse: null }]);
    expect(parEntite.get(PRESENTATION)!.emails).toEqual([]);
    expect(bd.dernierAppel).toBeNull();
  });

  it("aucune entité : aucune requête", async () => {
    expect((await lire([])).size).toBe(0);
    expect(bd.dernierAppel).toBeNull();
  });

  it("entreprise sans courrier : l'entrée existe quand même (la carte dit « aucun »)", async () => {
    const parEntite = await lire();
    expect(parEntite.has(PRESENTATION)).toBe(true);
    expect(parEntite.get(PRESENTATION)!.emails).toEqual([]);
    expect(parEntite.get(PRESENTATION)!.panne).toBe(false);
  });

  it("trie du plus récent au plus ancien", async () => {
    bd.logs = [log("vieux", 1), log("recent", 30), log("milieu", 15)];
    const parEntite = await lire();
    expect(parEntite.get(PRESENTATION)!.emails.map((e) => e.id)).toEqual([
      "recent",
      "milieu",
      "vieux",
    ]);
  });

  it("borne chaque entreprise à la limite, et le dit (tronque)", async () => {
    bd.logs = Array.from({ length: 4 }, (_, i) => log(`l${i}`, i));
    const parEntite = await lireEmailsDesEntites(
      "PresentationEntreprise",
      [{ id: PRESENTATION, adresse: CONTACT }],
      2,
    );
    expect(parEntite.get(PRESENTATION)!.emails.map((e) => e.id)).toEqual(["l3", "l2"]);
    expect(parEntite.get(PRESENTATION)!.tronque).toBe(true);
  });

  it("sous la limite, rien n'est annoncé comme tronqué", async () => {
    bd.logs = [log("a", 1)];
    expect((await lire()).get(PRESENTATION)!.tronque).toBe(false);
  });

  it("journal illisible : tout est marqué « panne », sans lever", async () => {
    bd.panne = true;
    const parEntite = await lire();
    expect(parEntite.get(PRESENTATION)).toEqual({
      emails: [],
      adresses: [CONTACT],
      tronque: false,
      panne: true,
    });
  });

  it("date = envoi si parti, sinon création ; objet nul sans copie", async () => {
    const envoye = new Date("2026-11-02T08:00:00Z");
    bd.logs = [
      log("p", 5, { sentAt: envoye }),
      log("q", 4, { contenu: null, status: "failed", error: "refus" }),
    ];
    const [p, q] = (await lire()).get(PRESENTATION)!.emails;
    expect(p!.date).toEqual(envoye);
    expect(p!.objet).toBe("Objet p");
    expect(q!.objet).toBeNull();
    expect(q!.date).toEqual(new Date(Date.UTC(2026, 10, 1, 10, 4)));
    expect(q!.status).toBe("failed");
    expect(q!.error).toBe("refus");
  });

  it("un contact d'une autre entreprise ne remonte pas sur celle-ci", async () => {
    bd.logs = [log("a", 1, { recipient: AUTRE_CONTACT })];
    expect((await lire()).get(PRESENTATION)!.emails).toEqual([]);
  });
});
