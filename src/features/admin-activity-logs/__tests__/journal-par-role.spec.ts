// @vitest-environment node
// Journal d'activité : le lecteur et le rédacteur ne lisent pas le texte saisi, anciennes lignes
// comprises ; la base n'est pas touchée et rien ne change pour les autres. Données inventées.

import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
vi.mock("@/auth", () => ({ auth: () => authMock() }));

const NOM = "Zoé Inventée";
const ID = "123e4567-e89b-42d3-a456-426614174000";
const LIGNES = [
  { id: "1", changes: { status: "processed", internalNotes: `rappeler ${NOM}`, assignedTo: ID } },
  { id: "2", changes: { motif: `${NOM} insiste` } },
  { id: "3", changes: { motifLevee: "zoe" } },
  { id: "4", changes: { avant: { nom: "inventee", adresse: "1 rue Fictive" }, liste: [NOM] } },
  { id: "5", changes: { email: "zoe@example.com", telephone: "0600000000", ref: "0600000000" } },
  { id: "6", changes: { [NOM]: 2, total: 3, ok: true, le: "2026-12-01T10:00:00.000Z" } },
  { id: "7", changes: null },
  { id: "8", changes: { assignedTo: "zoe" } },
];

const ecriture = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    activityLog: {
      count: async () => LIGNES.length,
      findMany: async () => LIGNES,
      update: (...a: unknown[]) => ecriture(...a),
      updateMany: (...a: unknown[]) => ecriture(...a),
    },
  },
}));

import { listActivityLogsAction } from "../actions";

const lire = async (role: string | undefined) => {
  authMock.mockResolvedValue({ user: { id: ID, role } });
  return (await listActivityLogsAction()).items.map((l) => l.changes);
};

beforeEach(() => ecriture.mockReset());

describe("journal d'activité, selon le rôle", () => {
  it.each(["reader", "editor", undefined])("%s : aucun texte saisi", async (role) => {
    const lu = await lire(role);
    const brut = JSON.stringify(lu);
    for (const interdit of ["Zoé", "zoe", "inventee", "Fictive", "0600000000"]) {
      expect(brut).not.toContain(interdit);
    }
    expect(lu[0]).toEqual({ status: "processed", internalNotes: "[masqué]", assignedTo: ID });
    expect(lu[5]).toEqual({ "[masqué] 1": 2, total: 3, ok: true, le: "2026-12-01T10:00:00.000Z" });
    expect(lu[6]).toBeNull();
    expect(ecriture).not.toHaveBeenCalled();
  });

  it.each(["super_admin", "admin", "secretaire", "responsable_qualite"])(
    "%s : la ligne telle qu'elle est en base",
    async (role) => {
      expect(await lire(role)).toEqual(LIGNES.map((l) => l.changes));
    },
  );
});
