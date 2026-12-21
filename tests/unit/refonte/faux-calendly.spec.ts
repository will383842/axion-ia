// @vitest-environment node
/**
 * Faux Calendly de routine (`tests/refonte-captures/faux-calendly.cjs`, PLAN-CODE-PAGES § 8.4).
 *
 * Le site appelle Calendly CÔTÉ SERVEUR (`https://api.calendly.com`) : Playwright ne peut pas
 * l'intercepter. Le faux remplace `fetch` (chargé par `NODE_OPTIONS=--require`) : réponses figées,
 * et AUCUNE requête ne part jamais vers un hôte Calendly, même si l'adresse est inconnue du faux.
 */
import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";

process.env.FAUX_CALENDLY_AUTO = "0"; // le module ne s'installe pas tout seul pendant le test
const require_ = createRequire(import.meta.url);
const faux = require_("../../refonte-captures/faux-calendly.cjs") as {
  installer: (cible: { fetch: typeof fetch }) => {
    appels: Array<{ methode: string; url: string }>;
  };
  UUID_EVENEMENT: string;
};

const BASE = "https://api.calendly.com";

function monde() {
  const reel = vi.fn(async () => new Response("reel", { status: 200 }));
  const cible = { fetch: reel as unknown as typeof fetch };
  const etat = faux.installer(cible);
  return { reel, cible, etat };
}

describe("faux Calendly", () => {
  it("relit l'événement figé : date, fin, visio, type", async () => {
    const { cible, reel } = monde();
    const res = await cible.fetch(`${BASE}/scheduled_events/${faux.UUID_EVENEMENT}`, {
      headers: { Authorization: "Bearer faux" },
    });
    expect(res.status).toBe(200);
    const { resource } = (await res.json()) as { resource: Record<string, unknown> };
    expect(resource["start_time"]).toBe("2027-01-12T09:00:00.000000Z");
    expect(resource["end_time"]).toBe("2027-01-12T09:30:00.000000Z");
    expect(String((resource["location"] as { join_url: string }).join_url)).toMatch(/^https:\/\//);
    expect(String(resource["event_type"])).toMatch(/^https:\/\/api\.calendly\.com\/event_types\//);
    expect(reel).not.toHaveBeenCalled();
  });

  it("répond aux créneaux, à la liste des types et à la réservation", async () => {
    const { cible, reel } = monde();
    const types = await cible.fetch(`${BASE}/event_types?user=x`);
    expect(types.status).toBe(200);
    const creneaux = await cible.fetch(
      `${BASE}/event_type_available_times?event_type=${encodeURIComponent(`${BASE}/event_types/T1`)}&start_time=a&end_time=b`,
    );
    expect(creneaux.status).toBe(200);
    expect(
      ((await creneaux.json()) as { collection: unknown[] }).collection.length,
    ).toBeGreaterThan(0);
    const resa = await cible.fetch(`${BASE}/invitees`, { method: "POST", body: "{}" });
    expect(resa.status).toBe(201);
    expect(reel).not.toHaveBeenCalled();
  });

  it("une adresse Calendly inconnue rend 404, sans jamais sortir, et reste notée", async () => {
    const { cible, reel, etat } = monde();
    const res = await cible.fetch(`${BASE}/users/me`);
    expect(res.status).toBe(404);
    const autre = await cible.fetch("https://calendly.com/axion/appel");
    expect(autre.status).toBe(404);
    expect(reel).not.toHaveBeenCalled();
    expect(etat.appels.map((a) => a.url)).toContain(`${BASE}/users/me`);
  });

  it("un hôte qui n'est pas Calendly passe au vrai fetch (le site local)", async () => {
    const { cible, reel } = monde();
    await cible.fetch("http://127.0.0.1:3000/fr");
    expect(reel).toHaveBeenCalledTimes(1);
  });

  it("accepte aussi une requête de type URL ou Request", async () => {
    const { cible, reel } = monde();
    const a = await cible.fetch(new URL(`${BASE}/scheduled_events/${faux.UUID_EVENEMENT}`));
    const b = await cible.fetch(new Request(`${BASE}/scheduled_events/${faux.UUID_EVENEMENT}`));
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(reel).not.toHaveBeenCalled();
  });
});
