import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { lireBlocagesAgents } from "../lecture-console";

describe("lireBlocagesAgents : étiquette « Bloquée par l'équipe IA »", () => {
  it("lit les blocages terminés ET les motifs d'erreur clos en repli", async () => {
    const db = {
      teamPageAmelioration: {
        findMany: vi.fn().mockResolvedValue([
          { memberId: "m1", motif: "bloquee_cout", etat: "terminee" },
          { memberId: "m2", motif: "examen_erreur", etat: "repli" },
          { memberId: "m3", motif: "redaction_erreur", etat: "repli" },
          { memberId: "m4", motif: "perime", etat: "repli" },
        ]),
      },
    };
    const r = await lireBlocagesAgents(["m1", "m2", "m3", "m4"], db as never);
    expect(r.get("m1")).toBe("cout");
    expect(r.get("m2")).toBe("examen");
    expect(r.get("m3")).toBe("texte");
    expect(r.has("m4")).toBe(false);
    expect(db.teamPageAmelioration.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ etat: { in: ["terminee", "repli"] } }),
      }),
    );
  });
});
