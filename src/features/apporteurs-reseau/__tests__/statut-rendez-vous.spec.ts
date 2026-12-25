/** AU14 : un rendez-vous annulé, absent ou reporté n'a pas eu lieu ; la date de tenue vient de la source. */
import { describe, expect, it, vi } from "vitest";

import { lireSourceRendezVous, rendezVousNonTenu } from "../statut-rendez-vous";

const d = (iso: string) => new Date(iso);
const client = (ev: unknown, rencontre: unknown = null) => ({
  calendlyEvent: { findUnique: vi.fn(async () => ev) },
  rencontre: { findUnique: vi.fn(async () => rencontre) },
});

describe("rendezVousNonTenu", () => {
  it.each([
    [{ calendlyStatus: "canceled" }],
    [{ calendlyStatus: "no_show" }],
    [{ rencontreStatut: "annule" }],
    [{ rencontreStatut: "absent" }],
    [{ rencontreStatut: "reporte" }],
    // Une seule des deux sources suffit à écarter.
    [{ calendlyStatus: "active", rencontreStatut: "absent" }],
    [{ calendlyStatus: "canceled", rencontreStatut: "tenu" }],
  ])("%o : écarté", (s) => expect(rendezVousNonTenu(s)).toBe(true));

  it.each([
    [{}],
    [{ calendlyStatus: null, rencontreStatut: null }],
    [{ calendlyStatus: "active" }],
  ])("%o : gardé", (s) => expect(rendezVousNonTenu(s)).toBe(false));
});

describe("lireSourceRendezVous", () => {
  it.each(["", "calendly", "calendly:", "rencontre:", "autre:1", ":1"])(
    "clé « %s » : introuvable, sans lecture",
    async (cle) => {
      const c = client({}, {});
      expect(await lireSourceRendezVous(c, cle)).toBeNull();
      expect(c.calendlyEvent.findUnique).not.toHaveBeenCalled();
      expect(c.rencontre.findUnique).not.toHaveBeenCalled();
    },
  );

  it("ligne disparue : introuvable", async () => {
    expect(await lireSourceRendezVous(client(null), "calendly:1")).toBeNull();
    expect(await lireSourceRendezVous(client(null), "rencontre:1")).toBeNull();
  });

  it("Calendly : l'heure de l'événement d'abord, puis le réel, puis le prévu, sinon rien", async () => {
    const [a, b, c] = [d("2026-12-01T09:00Z"), d("2026-12-02T09:00Z"), d("2026-12-03T09:00Z")];
    const lire = async (startTime: Date | null, debutReel: Date | null, debutPrevu: Date | null) =>
      (
        await lireSourceRendezVous(
          client({
            status: "active",
            startTime,
            rencontre: { statut: "tenu", debutReel, debutPrevu },
          }),
          "calendly:1",
        )
      )?.tenuAt;
    expect(await lire(a, b, c)).toEqual(a);
    expect(await lire(null, b, c)).toEqual(b);
    expect(await lire(null, null, c)).toEqual(c);
    expect(await lire(null, null, null)).toBeNull();
  });

  it("Calendly sans rencontre rattachée : statut lu, aucune erreur", async () => {
    expect(
      await lireSourceRendezVous(
        client({ status: "canceled", startTime: null, rencontre: null }),
        "calendly:1",
      ),
    ).toEqual({ calendlyStatus: "canceled", rencontreStatut: null, tenuAt: null });
  });
});
