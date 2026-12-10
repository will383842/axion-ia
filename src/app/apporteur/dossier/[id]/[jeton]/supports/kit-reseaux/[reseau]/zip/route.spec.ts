// « Tout télécharger » d'un réseau du kit : même garde que la route des images, une archive ZIP valide, jamais
// de visuel réservé à la console ni de visuel sans photo, nom d'archive sans donnée personnelle, 404 neutre.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  actif: true,
  permis: true,
  etat: { etat: "pret", personne: { nom: "Lea", jetonPhoto: "a".repeat(32) } } as Record<
    string,
    unknown
  >,
  rendus: [] as string[],
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: h.permis })) }));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async (id: string, jeton: string) =>
    jeton === "jeton-valide" && id === (h.dossier?.["id"] as string) ? h.dossier : null,
  ),
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => h.actif,
}));
vi.mock("@/features/apporteurs-reseau/supports/reseaux", () => ({
  CLES_RESEAUX: ["facebook", "instagram", "linkedin", "tiktok", "google-business"],
  lirePersonneKit: vi.fn(async () => h.etat),
  kitDe: () => ({
    reseaux: [
      {
        cle: "facebook",
        visuels: [
          { id: "banniere-telephone", gabarit: "facebook-couverture" },
          { id: "photo-profil", gabarit: "photo-profil" },
          { id: "logo-console", gabarit: "gbp-logo", reserveConsole: true },
        ],
      },
    ],
  }),
  rendreVisuelKit: vi.fn(async (_p: unknown, _r: string, visuel: string) => {
    h.rendus.push(visuel);
    return {
      octets: Buffer.from([0x89, 0x50, 0x4e, 0x47, visuel.length]),
      type: "image/png",
      nomFichier: `axion-ia-com-${visuel}-lea.png`,
    };
  }),
}));

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import { GET } from "./route";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const appel = (reseau = "facebook", q = "", id = ID) =>
  GET(new Request(`https://axion-ia.com/x?${q}`), {
    params: Promise.resolve({ id, jeton: "jeton-valide", reseau }),
  });

beforeEach(() => {
  h.actif = true;
  h.permis = true;
  h.rendus.length = 0;
  h.etat = { etat: "pret", personne: { nom: "Lea", jetonPhoto: "a".repeat(32) } };
  h.dossier = { id: ID, prenom: "Lea", nom: "Marchand", restreint: false, statut: "signe" };
});

describe("l'archive des images d'un réseau", () => {
  it("apporteur signé : un ZIP privé, non indexé, sans visuel réservé à la console", async () => {
    const r = await appel();
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("application/zip");
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    expect(r.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(r.headers.get("Content-Disposition")).toContain("axion-ia-com-facebook-images.zip");
    expect(r.headers.get("Content-Disposition")).not.toMatch(/Marchand|Lea/i);
    expect(h.rendus).toEqual(["banniere-telephone", "photo-profil"]);
    const o = new Uint8Array(await r.arrayBuffer());
    expect([o[0], o[1], o[2], o[3]]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const texte = new TextDecoder().decode(o);
    expect(texte).toContain("axion-ia-com-banniere-telephone-lea.png");
    expect(texte).toContain("axion-ia-com-photo-profil-lea.png");
    expect(texte).not.toContain("logo-console");
  });

  it("?dl=1 : enregistrement", async () => {
    const r = await appel("facebook", "dl=1");
    expect(r.headers.get("Content-Disposition")).toMatch(/^attachment/);
  });

  it("sans photo validée : aucun visuel qui exige la photo n'est rendu, archive vide = 404", async () => {
    h.etat = { etat: "pret", personne: { nom: "Lea", jetonPhoto: null } };
    expect((await appel()).status).toBe(404);
    expect(h.rendus).toEqual([]);
  });

  it("404 neutre : kit éteint, réseau inconnu ou hors catalogue, lien invalide, dossier non signé, exemple", async () => {
    h.actif = false;
    expect((await appel()).status).toBe(404);
    h.actif = true;
    expect((await appel("myspace")).status).toBe(404);
    expect((await appel("instagram")).status).toBe(404);
    expect((await appel("facebook", "", "autre-id")).status).toBe(404);
    expect((await appel("facebook", "", ID_DOSSIER_EXEMPLE)).status).toBe(404);
    h.dossier = { ...h.dossier, statut: "refuse" };
    expect((await appel()).status).toBe(404);
  });

  it("kit sans page non servi quand la lecture échoue ; trop de demandes : 429", async () => {
    h.etat = { etat: "page-hors-ligne" };
    expect((await appel()).status).toBe(404);
    h.permis = false;
    expect((await appel()).status).toBe(429);
  });
});
