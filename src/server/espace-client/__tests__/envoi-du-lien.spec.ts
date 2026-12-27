// @vitest-environment node
/** Espace client (ADR 0086, lot L4) : ce qui empêche un lien de partir, juste avant l'envoi. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ etat: vi.fn(), file: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { setting: { findUnique: d.etat } } }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: d.file }));

import { hashEmailForLookup } from "@/lib/security/email-hash";
import { envoyerLien } from "../acces/liens";

const INVITEE = "camille@exemple.invalid";
const JETON = "Zk3vQ8pLr2Xw7sT4uYb6NcMd1Ge5HfJaKoPiRqStUvW";
const membre = {
  id: "11111111-1111-4111-8111-111111111111",
  clientId: "22222222-2222-4222-8222-222222222222",
  emailHash: hashEmailForLookup(INVITEE) as string,
  role: "responsable",
  retireLe: null as Date | null,
  contact: {
    clientId: "22222222-2222-4222-8222-222222222222",
    statut: "actif" as const,
    partiLe: null,
    nom: "Camille Dupré",
    prenom: "Camille",
    nomFamille: "Dupré",
    adresses: [{ emailHash: hashEmailForLookup(INVITEE) as string }],
  },
  client: {
    type: "entreprise" as const,
    raisonSociale: "Société Exemple",
    profil: null,
    fusionsAbsorbee: [],
  },
};
const envoyer = (plus: Partial<typeof membre> = {}, adresse = INVITEE) =>
  envoyerLien({ membre: { ...membre, ...plus }, nature: "redemande", jeton: JETON, adresse });

const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
beforeEach(() => {
  journal.mockClear();
  d.file.mockReset().mockResolvedValue({ enqueued: true });
  d.etat.mockReset().mockResolvedValue({ value: { etat: "ouvert" } });
});

describe("envoyer un lien", () => {
  it("part vers l'adresse invitée, sans dépendre de la casse", async () => {
    expect(await envoyer({}, "Camille@Exemple.invalid")).toBe(true);
    expect(d.file).toHaveBeenCalledTimes(1);
  });

  it("jamais vers une autre adresse", async () => {
    expect(await envoyer({}, "autre@exemple.invalid")).toBe(false);
    expect(d.file).not.toHaveBeenCalled();
  });

  it("jamais si l'espace s'est refermé, ou si le membre est retiré", async () => {
    expect(await envoyer({ retireLe: new Date() })).toBe(false);
    d.etat.mockResolvedValue({ value: { etat: "eteint" } });
    expect(await envoyer()).toBe(false);
    d.etat.mockResolvedValue(null);
    expect(await envoyer()).toBe(false);
    expect(d.file).not.toHaveBeenCalled();
  });

  it("adresse retenue ou file absente : l'échec est journalisé, sans jeton ni adresse", async () => {
    for (const r of [{ enqueued: false, retenu: "bounce" }, { enqueued: false }]) {
      d.file.mockResolvedValueOnce(r);
      expect(await envoyer()).toBe(false);
    }
    const ecrit = journal.mock.calls.flat().join(" ");
    expect(ecrit).toContain(membre.id);
    expect(ecrit).toContain("adresse retenue");
    expect(ecrit).not.toContain(JETON);
    expect(ecrit).not.toContain("@");
  });
});
