// Audit PR 3285 (2026-12-07) : les types d'événement apporteur demandent désormais le PRÉNOM et le NOM
// dans deux champs. Calendly rend alors `first_name` / `last_name` sur l'invité ; `name` peut manquer.
// Partout où le site construit le nom d'un invité (API, charge brute confirmée), il lit d'abord
// `first_name` + `last_name`, et `name` en repli.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nomDeLInvite } from "@/lib/calendly/nom-invite";
import { fetchCalendlyInvitee } from "../api";

describe("nomDeLInvite", () => {
  it("prénom + nom séparés", () => {
    expect(nomDeLInvite({ first_name: " Andele ", last_name: "Fambi" })).toBe("Andele Fambi");
  });
  it("les deux champs l'emportent sur `name`", () => {
    expect(nomDeLInvite({ first_name: "Emmanuel", last_name: "Ekm", name: "Emmanuel" })).toBe(
      "Emmanuel Ekm",
    );
  });
  it("un seul des deux champs : il suffit", () => {
    expect(nomDeLInvite({ first_name: "ANDELE", last_name: null })).toBe("ANDELE");
  });
  it("repli sur `name` (type d'événement à champ unique)", () => {
    expect(nomDeLInvite({ name: "Jean Dupont", first_name: null, last_name: null })).toBe(
      "Jean Dupont",
    );
  });
  it("rien d'exploitable : null", () => {
    expect(nomDeLInvite({ first_name: "  ", name: "" })).toBeNull();
    expect(nomDeLInvite(null)).toBeNull();
  });
});

describe("fetchCalendlyInvitee lit le prénom et le nom", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    process.env.CALENDLY_API_TOKEN = "pat_test_token";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.CALENDLY_API_TOKEN;
  });

  it("`name` absent, `first_name` + `last_name` présents : le nom complet", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          resource: {
            name: null,
            first_name: "Andele",
            last_name: "Fambi",
            email: "a@exemple.fr",
            status: "active",
          },
        }),
        { status: 200 },
      ),
    );
    const res = await fetchCalendlyInvitee(
      "https://api.calendly.com/scheduled_events/EVT/invitees/INV",
    );
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.inviteeName).toBe("Andele Fambi");
  });
});
