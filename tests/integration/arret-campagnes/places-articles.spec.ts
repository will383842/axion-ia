/**
 * Places d'articles du jour contre un VRAI Redis : la prise est atomique.
 * Sans `REDIS_URL`, ce fichier ÉCHOUE. Hors CI, comme `arret-durable.spec.ts`.
 */
import Redis from "ioredis";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  clePlacesArticles,
  portPlacesArticlesReel,
} from "@/server/content-gen/queue/place-article-io";

// Jours lointains : aucune clé réelle n'est touchée.
const SOIR = new Date("2000-01-01T22:30:00Z"); // 23 h 30 à Paris, le 1er
const APRES_MINUIT = new Date("2000-01-01T23:30:00Z"); // 0 h 30 à Paris, le 2
const CLES = ["2000-01-01", "2000-01-02"].map(clePlacesArticles);

let redis: Redis;

beforeAll(async () => {
  if (!process.env["REDIS_URL"]) throw new Error("REDIS_URL requis");
  redis = new Redis(process.env["REDIS_URL"], { maxRetriesPerRequest: 1 });
  await redis.del(...CLES);
});
afterAll(async () => {
  await redis?.del(...CLES);
  await redis?.quit();
});

describe("places d'articles du jour (vrai Redis)", () => {
  it("20 prises en parallèle, plafond 15 : exactement 15 ; une place prise est gardée", async () => {
    const port = portPlacesArticlesReel(() => SOIR);
    const prises = await Promise.all(
      Array.from({ length: 20 }, (_, i) => port.prendre(`job-${i}`, 15)),
    );
    expect(prises.filter((p) => p.etat === "nouvelle")).toHaveLength(15);
    expect(prises.filter((p) => p.etat === "pleine")).toHaveLength(5);
    const premier = prises.findIndex((p) => p.etat === "nouvelle");
    expect((await port.prendre(`job-${premier}`, 15)).etat).toBe("deja");
    expect(await redis.scard(CLES[0]!)).toBe(15);
    expect(await redis.ttl(CLES[0]!)).toBeGreaterThan(24 * 3600);
  });

  it("minuit à Paris : nouveau jour, places neuves ; rendre vise le jour de la prise", async () => {
    const soir = portPlacesArticlesReel(() => SOIR);
    const nuit = portPlacesArticlesReel(() => APRES_MINUIT);
    expect((await soir.prendre("tard", 15)).etat).toBe("pleine");
    expect(await nuit.prendre("tard", 15)).toEqual({ etat: "nouvelle", jour: "2000-01-02" });
    await nuit.rendre("job-0", "2000-01-01");
    await nuit.rendre("job-1", "2000-01-01");
    expect((await soir.prendre("tard", 15)).etat).toBe("nouvelle");
  });
});
