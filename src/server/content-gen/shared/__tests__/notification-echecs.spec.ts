/** La cloche date les échecs de contenu par le dernier échec réel, pas par l'heure d'affichage. */
import { describe, expect, it } from "vitest";

import { notificationEchecs } from "../notification-echecs";

const maintenant = new Date("2026-12-30T16:25:00Z");
const heures = (n: number) => new Date(maintenant.getTime() - n * 60 * 60 * 1000);
const notif = (nombre: number, dernierEchecAt: Date | null) =>
  notificationEchecs({ id: "failed_jobs", href: "/x", nombre, dernierEchecAt, maintenant });

describe("notification des contenus en échec ou bloqués", () => {
  it("porte la date du dernier échec", () => {
    expect(notif(20, heures(200)).createdAt).toBe(heures(200).toISOString());
  });

  it("dit en clair ce qui s'est passé et sur quelle période", () => {
    expect(notif(20, heures(200)).title).toBe("20 contenus en échec ou bloqués en 30 jours");
    expect(notif(1, heures(200)).title).toBe("1 contenu en échec ou bloqué en 30 jours");
  });

  it("est critique si le dernier échec a moins de 24 h", () => {
    expect(notif(3, heures(23)).severity).toBe("destructive");
  });

  it("est une simple information au-delà de 24 h", () => {
    expect(notif(3, heures(24)).severity).toBe("info");
    expect(notif(3, heures(700)).severity).toBe("info");
  });

  it("sans date connue : visible, en « attention », sans heure inventée", () => {
    const n = notif(3, null);
    expect(n.severity).toBe("warning");
    expect(n.createdAt).toBeUndefined();
  });
});
