// Lot L2 — aucun tri éditorial : ni par note, ni « mis en avant ». Chronologique seulement.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { orderByFor } from "@/server/reviews/queries";

describe("ordre public des avis", () => {
  it.each(["recent", "rating_desc", "rating_asc", "featured", undefined] as const)(
    "tri %s → chronologique sur la première publication",
    (tri) => {
      const ordre = orderByFor(tri as never);
      expect(Object.keys(ordre[0]!)[0]).toBe("premierePublicationAt");
      const cles = ordre.flatMap((o) => Object.keys(o));
      expect(cles).not.toContain("rating");
      expect(cles).not.toContain("featured");
      expect(cles).not.toContain("displayOrder");
    },
  );
});
