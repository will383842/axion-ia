// Lot L5b (critiques C18, C28, C47, C48) : le relevé des apporteurs LAISSE PASSER un message qui
// répond à une de nos réponses « contact » ; il ne change rien d'autre.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { normaliserEntetes } from "@/lib/commercial-application/reponse-entrante";

const h = vi.hoisted(() => ({
  reponses: [] as Array<{ id: string; submission: { details: unknown; deletedAt: Date | null } }>,
  findMany: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { submissionReply: { findMany: h.findMany } } }));

import { reponseRevientAuxContacts } from "../reponse-laissee-aux-contacts";

const ALLUME = { CONTACTS_REPONSES_RECUES_ENABLED: "true" };
const entetes = (id: string) =>
  normaliserEntetes({ "in-reply-to": `<reponse-${id}@axion-ia.com>` });
const APPORTEUR = { unifiedType: "recrutement", subType: "candidature-commerciale" };

beforeEach(() => {
  h.reponses = [];
  h.findMany.mockReset();
  h.findMany.mockImplementation(async (a: { where: { id: { in: string[] } } }) =>
    h.reponses.filter((r) => a.where.id.in.includes(r.id)),
  );
});

describe("reponseRevientAuxContacts", () => {
  it("🔴 interrupteur éteint : `false`, sans lire la base — le relevé des apporteurs est comme avant", async () => {
    h.reponses.push({ id: "clxreponse0001", submission: { details: {}, deletedAt: null } });
    expect(await reponseRevientAuxContacts(entetes("clxreponse0001"), {})).toBe(false);
    expect(
      await reponseRevientAuxContacts(entetes("clxreponse0001"), {
        CONTACTS_REPONSES_RECUES_ENABLED: "false",
      }),
    ).toBe(false);
    expect(h.findMany).not.toHaveBeenCalled();
  });

  it("allumé : une réponse d'une demande qui n'est PAS celle d'un apporteur revient aux contacts", async () => {
    h.reponses.push({
      id: "clxreponse0001",
      submission: { details: { unifiedType: "audit" }, deletedAt: null },
    });
    expect(await reponseRevientAuxContacts(entetes("clxreponse0001"), ALLUME)).toBe(true);
  });

  it("allumé : une réponse envoyée à un apporteur reste au relevé des apporteurs", async () => {
    h.reponses.push({ id: "clxreponse0002", submission: { details: APPORTEUR, deletedAt: null } });
    expect(await reponseRevientAuxContacts(entetes("clxreponse0002"), ALLUME)).toBe(false);
  });

  it("une demande supprimée, un identifiant inconnu, ou pas d'en-tête : `false`", async () => {
    h.reponses.push({ id: "clxreponse0003", submission: { details: {}, deletedAt: new Date() } });
    expect(await reponseRevientAuxContacts(entetes("clxreponse0003"), ALLUME)).toBe(false);
    expect(await reponseRevientAuxContacts(entetes("clxinconnu0004"), ALLUME)).toBe(false);
    expect(await reponseRevientAuxContacts(null, ALLUME)).toBe(false);
    expect(
      await reponseRevientAuxContacts(normaliserEntetes({ "in-reply-to": "<x@y.fr>" }), ALLUME),
    ).toBe(false);
  });

  it("un doute (la base ne répond pas) : `false`, le relevé des apporteurs garde son comportement d'avant", async () => {
    h.findMany.mockRejectedValueOnce(new Error("panne"));
    expect(await reponseRevientAuxContacts(entetes("clxreponse0001"), ALLUME)).toBe(false);
  });
});

describe("le relevé des apporteurs", () => {
  const source = readFileSync(
    join(process.cwd(), "src/features/commercial-application/reponses-entrantes-apporteur.ts"),
    "utf8",
  );

  it("appelle la garde après la lecture des en-têtes, AVANT d'écrire la ligne", () => {
    const iEntetes = source.indexOf("entetes = await client.lireEntetes(m.folderId, m.messageId)");
    const iGarde = source.indexOf("await reponseRevientAuxContacts(entetes)");
    const iCreation = source.indexOf("prisma.submissionInboundReply.create");
    expect(iEntetes).toBeGreaterThan(0);
    expect(iGarde).toBeGreaterThan(iEntetes);
    expect(iCreation).toBeGreaterThan(iGarde);
  });

  it("🔴 C28 / C48 : les lecteurs par empreinte comptent TOUTE réponse, « contact » comprise (décision écrite)", () => {
    // Une réponse d'une personne est un signe de vie : pas d'archivage « sans nouvelles », pas de
    // rappel. `lireReponsesRecues` lit par `submissionId` OU par empreinte de l'expéditeur.
    const lecture = readFileSync(
      join(process.cwd(), "src/features/commercial-application/reponses-recues.ts"),
      "utf8",
    );
    expect(lecture).toMatch(/OR: \[\{ submissionId \}, \{ fromEmailHash: empreinte \}\]/);
    const relevecontacts = readFileSync(
      join(process.cwd(), "src/features/admin-submissions/reponses-entrantes-contact.ts"),
      "utf8",
    );
    expect(relevecontacts).toContain("C28");
    expect(relevecontacts).toContain("signe de vie");
  });
});
