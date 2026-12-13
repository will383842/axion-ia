// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { enregistrerArrivee } from "../arrivee-ecriture";

const ON = { PROSPECTS_ARRIVEE_ENABLED: "true" };
const ARRIVEE = { pa: "/fr/blog/a", ca: "google", le: "2026-12-07" };
const fauxPrisma = () => ({ rendezVousArrivee: { upsert: vi.fn().mockResolvedValue({}) } });

describe("enregistrerArrivee (C7a)", () => {
  it("éteint : rien n'est écrit", async () => {
    const p = fauxPrisma();
    expect(await enregistrerArrivee({ eventUri: "u", arrivee: ARRIVEE }, p, {})).toBe("eteint");
    expect(p.rendezVousArrivee.upsert).not.toHaveBeenCalled();
  });
  it("allumé : écrit une fois, sans jamais écraser (update vide = premier contact)", async () => {
    const p = fauxPrisma();
    expect(await enregistrerArrivee({ eventUri: "u", arrivee: ARRIVEE }, p, ON)).toBe(
      "enregistree",
    );
    expect(p.rendezVousArrivee.upsert).toHaveBeenCalledWith({
      where: { eventUri: "u" },
      create: { eventUri: "u", pageArrivee: "/fr/blog/a", canalArrivee: "google" },
      update: {},
    });
  });
  it("sans accord (pas d'arrivée) : rien n'est écrit", async () => {
    const p = fauxPrisma();
    expect(await enregistrerArrivee({ eventUri: "u", arrivee: null }, p, ON)).toBe("sans_arrivee");
    expect(p.rendezVousArrivee.upsert).not.toHaveBeenCalled();
  });
  it("sans eventUri : rien n'est écrit", async () => {
    const p = fauxPrisma();
    expect(await enregistrerArrivee({ eventUri: "", arrivee: ARRIVEE }, p, ON)).toBe(
      "sans_arrivee",
    );
  });
  it("une panne de base ou une table absente ne fait jamais échouer la réservation", async () => {
    const p = { rendezVousArrivee: { upsert: vi.fn().mockRejectedValue(new Error("P2021")) } };
    expect(await enregistrerArrivee({ eventUri: "u", arrivee: ARRIVEE }, p, ON)).toBe("echec");
  });
  it("une exception synchrone (modèle absent du client) est avalée aussi", async () => {
    const p = {
      rendezVousArrivee: {
        upsert: () => {
          throw new TypeError("undefined");
        },
      },
    };
    expect(await enregistrerArrivee({ eventUri: "u", arrivee: ARRIVEE }, p, ON)).toBe("echec");
  });
});
