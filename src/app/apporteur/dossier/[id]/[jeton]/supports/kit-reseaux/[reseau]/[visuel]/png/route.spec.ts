// Les images du kit réseaux ne sont servies QU'À un apporteur signé, par son lien personnel, interrupteur
// allumé, réseau et visuel du catalogue `kitDe` ; jamais indexées ni en cache partagé ; sinon 404 neutre.
// Le rendu est celui de `rendreVisuelKit` (mocké ici) et le nom du fichier celui de `FichierKit.nomFichier`.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  actif: true,
  permis: true,
  etat: { etat: "pret", personne: { nom: "Lea" } } as Record<string, unknown>,
  google: false,
  fichier: null as Record<string, unknown> | null,
  appels: [] as unknown[][],
  appelsApercu: [] as unknown[][],
  apercu: null as Record<string, unknown> | null,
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
vi.mock("@/features/apporteurs-reseau/supports/reseaux", async () => ({
  // La vraie table d'alias : le test garde ainsi le lien avec `zones.ts`.
  idVisuelActuel: (
    await vi.importActual<typeof import("@/features/apporteurs-reseau/supports/reseaux/zones")>(
      "@/features/apporteurs-reseau/supports/reseaux/zones",
    )
  ).idVisuelActuel,
  CLES_RESEAUX: ["facebook", "instagram", "linkedin", "tiktok", "google-business"],
  lirePersonneKit: vi.fn(async () => h.etat),
  kitDe: () => ({
    reseaux: [
      { cle: "facebook", visuels: [{ id: "couverture" }, { id: "photo-profil" }] },
      ...(h.google ? [{ cle: "google-business", visuels: [{ id: "photo-activite" }] }] : []),
    ],
  }),
  rendreApercuVisuelKit: vi.fn(async (...a: unknown[]) => {
    h.appelsApercu.push(a);
    return h.apercu;
  }),
  rendreVisuelKit: vi.fn(async (...a: unknown[]) => {
    h.appels.push(a);
    return h.fichier;
  }),
}));

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import { GET } from "./route";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const NOM = "axion-ia-com-facebook-couverture-lea.png";
const appel = (reseau = "facebook", visuel = "couverture", q = "", id = ID) =>
  GET(new Request(`https://axion-ia.com/x?${q}`), {
    params: Promise.resolve({ id, jeton: "jeton-valide", reseau, visuel }),
  });

beforeEach(() => {
  h.actif = true;
  h.permis = true;
  h.google = false;
  h.appels.length = 0;
  h.appelsApercu.length = 0;
  h.apercu = { octets: Buffer.from([0x52, 0x49, 0x46, 0x46]), type: "image/webp" };
  h.etat = { etat: "pret", personne: { nom: "Lea" } };
  h.fichier = {
    octets: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    type: "image/png",
    nomFichier: NOM,
    largeur: 1,
    hauteur: 1,
  };
  h.dossier = { id: ID, prenom: "Lea", nom: "Marchand", restreint: false, statut: "signe" };
});

describe("les images du kit réseaux", () => {
  it("?apercu=1 : le WebP réduit du rendu d'aperçu, jamais le PNG ; le téléchargement n'est pas touché", async () => {
    const rep = await appel("facebook", "couverture", "apercu=1");
    expect(rep.status).toBe(200);
    expect(rep.headers.get("Content-Type")).toBe("image/webp");
    expect(h.appelsApercu).toHaveLength(1);
    expect(h.appels).toHaveLength(0);
    const dl = await appel("facebook", "couverture", "apercu=1&dl=1");
    expect(dl.headers.get("Content-Type")).toBe("image/png");
    expect(h.appels[0]?.slice(1)).toEqual(["facebook", "couverture"]);
  });

  it("apporteur signé : PNG de rendreVisuelKit, privé, non indexé, nom fourni par l'API", async () => {
    const r = await appel();
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("image/png");
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    expect(r.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(r.headers.get("Content-Disposition")).toBe(`inline; filename="${NOM}"`);
    expect(r.headers.get("Content-Disposition")).not.toMatch(/Marchand/);
    // Un téléchargement ne passe jamais par la file des aperçus.
    expect(h.appels[0]?.slice(1)).toEqual(["facebook", "couverture"]);
  });

  it("ancien identifiant (banniere-telephone) : 200, rendu demandé sous l'identifiant d'aujourd'hui ; inconnu : 404", async () => {
    const r = await appel("facebook", "banniere-telephone", "dl=1");
    expect(r.status).toBe(200);
    expect(h.appels[0]?.slice(1)).toEqual(["facebook", "couverture"]);
    expect((await appel("facebook", "banniere-inconnue")).status).toBe(404);
  });

  it("sans page : servi aussi, avec le prénom du dossier ; dossier retiré : 404", async () => {
    h.etat = { etat: "sans-page", refusPage: false, personne: { nom: "Lea", sansPage: true } };
    expect((await appel()).status).toBe(200);
    expect(h.appels[0]?.[0]).toMatchObject({ sansPage: true });
    h.dossier = { ...h.dossier, statut: "refuse" };
    expect((await appel()).status).toBe(404);
  });

  it("?dl=1 : enregistrement", async () => {
    const r = await appel("facebook", "photo-profil", "dl=1");
    expect(r.headers.get("Content-Disposition")).toMatch(/^attachment;/);
  });

  it("rendu absent (visuel pas encore disponible) : 404", async () => {
    h.fichier = null;
    expect((await appel()).status).toBe(404);
  });

  it("Google Business : 404 tant que kitDe ne le renvoie pas, servi sinon", async () => {
    expect((await appel("google-business", "photo-activite")).status).toBe(404);
    h.google = true;
    expect((await appel("google-business", "photo-activite")).status).toBe(200);
  });

  it.each([
    ["interrupteur éteint", () => void (h.actif = false)],
    ["dossier introuvable", () => void (h.dossier = null)],
    ["dossier non signé", () => void (h.dossier = { ...h.dossier, statut: "invite" })],
    ["mode restreint", () => void (h.dossier = { ...h.dossier, restreint: true })],
    ["page hors ligne", () => void (h.etat = { etat: "page-hors-ligne" })],
    ["sans accord", () => void (h.etat = { etat: "sans-accord" })],
  ])("%s : 404 neutre", async (_n, regler) => {
    regler();
    const r = await appel();
    expect(r.status).toBe(404);
    expect(await r.text()).toBe("Page introuvable.");
    expect(h.appels).toHaveLength(0);
  });

  it("réseau ou visuel inconnu, forme douteuse, lien d'exemple : 404", async () => {
    expect((await appel("myspace")).status).toBe(404);
    expect((await appel("facebook", "inconnu")).status).toBe(404);
    expect((await appel("facebook", "../secret")).status).toBe(404);
    expect((await appel("facebook", "photo-profil", "", ID_DOSSIER_EXEMPLE)).status).toBe(404);
    expect(h.appels).toHaveLength(0);
  });

  it("jeton d'un autre dossier : 404, aucun rendu, aucune lecture de personne par l'identifiant d'URL", async () => {
    const r = await GET(new Request("https://axion-ia.com/x"), {
      params: Promise.resolve({
        id: ID,
        jeton: "jeton-d-un-autre-dossier",
        reseau: "facebook",
        visuel: "photo-profil",
      }),
    });
    expect(r.status).toBe(404);
    expect(h.appels).toHaveLength(0);
  });

  it("visuels gbp-* : 404 fiche éteinte (aucun rendu demandé hors catalogue)", async () => {
    for (const v of ["gbp-logo", "gbp-photo", "gbp-couverture"])
      expect((await appel("google-business", v)).status).toBe(404);
    expect(h.appels).toHaveLength(0);
  });

  it("débit dépassé : 429", async () => {
    h.permis = false;
    expect((await appel()).status).toBe(429);
  });
});
