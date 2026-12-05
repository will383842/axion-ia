import { describe, expect, it } from "vitest";
import { MESSAGE_RESERVE_SUPER_ADMIN, messageErreurDroits } from "./message-erreur";

describe("messageErreurDroits", () => {
  it("traduit « forbidden » et « unauthorized », rien d'autre", () => {
    expect(messageErreurDroits(new Error("forbidden"))).toBe(MESSAGE_RESERVE_SUPER_ADMIN);
    expect(messageErreurDroits(new Error("unauthorized"))).toMatch(/session/);
    expect(messageErreurDroits(new Error("boom"))).toBeNull();
    expect(messageErreurDroits("forbidden")).toBeNull();
  });
});
