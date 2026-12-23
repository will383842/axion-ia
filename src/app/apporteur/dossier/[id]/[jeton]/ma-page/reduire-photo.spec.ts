import { describe, expect, it } from "vitest";

import { COTE_MAX, OCTETS_MAX } from "./reduire-photo";

describe("réduction de la photo dans le navigateur", () => {
  it("côté long de 2048 px (portrait 1024 × 1280 sans agrandissement)", () => {
    expect(COTE_MAX).toBe(2048);
  });
  it("la limite de 5 Mo ne change pas", () => {
    expect(OCTETS_MAX).toBe(5 * 1024 * 1024);
  });
});
