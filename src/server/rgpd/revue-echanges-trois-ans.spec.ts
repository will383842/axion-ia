// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { submission: { findMany } } }));

import {
  dernierEchangeDe,
  demandesARevoir,
  REVUE_ECHANGES_LIMITE,
  seuilRevueEchanges,
} from "./revue-echanges-trois-ans";

describe("revue à 3 ans des échanges", () => {
  it("le seuil est exactement 3 ans avant", () => {
    expect(seuilRevueEchanges(new Date("2026-12-13T08:00:00.000Z")).toISOString()).toBe(
      "2023-12-13T08:00:00.000Z",
    );
  });

  it("le dernier échange est la date la plus récente", () => {
    const a = new Date("2022-01-01");
    const b = new Date("2023-06-01");
    expect(dernierEchangeDe([a, null, b, undefined])).toEqual(b);
    expect(dernierEchangeDe([])).toBeNull();
  });

  it("n'interroge qu'en lecture, borné, sans rendre de donnée de personne", async () => {
    findMany.mockResolvedValueOnce([
      {
        id: "s1",
        type: "contact",
        submittedAt: new Date("2022-01-01"),
        replies: [{ repliedAt: new Date("2022-02-01") }],
        inboundReplies: [{ receivedAt: new Date("2022-03-01") }],
      },
    ]);
    const r = await demandesARevoir(new Date("2026-12-13T00:00:00.000Z"));
    expect(r).toEqual([
      {
        submissionId: "s1",
        type: "contact",
        dernierEchange: new Date("2022-03-01"),
        nbEchanges: 2,
      },
    ]);
    const arg = findMany.mock.calls[0]![0];
    expect(arg.take).toBe(REVUE_ECHANGES_LIMITE);
    expect(Object.keys(arg.select)).not.toContain("contactEmail");
  });
});

describe("revue des trois ans : demandes de rappel", () => {
  it("les inclut dans la liste à revoir", async () => {
    findMany.mockReset().mockResolvedValueOnce([]);
    await demandesARevoir(new Date("2026-12-30"));
    expect(JSON.stringify(findMany.mock.calls[0]![0].where)).toContain(
      '{"details":{"path":["unifiedType"],"equals":"rappel"}}',
    );
  });
});
