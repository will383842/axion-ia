// @vitest-environment node

// L'aperçu du kit réseaux dans la console : un ancien identifiant de visuel (un fichier par appareil) mène au
// visuel d'aujourd'hui (200), un identifiant inconnu reste un 404 neutre.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  appels: [] as unknown[][],
}));
const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: "admin" } }) }));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));
vi.mock("@/server/auth/habilitations", () => ({ peutVoirEspaceApporteur: () => true }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireEspacePourConsole: async () => ({
    etat: "ouvert",
    dossier: { id: ID, prenom: "Lea", restreint: false, statut: "signe" },
  }),
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/reseaux", async () => ({
  idVisuelActuel: (
    await vi.importActual<typeof import("@/features/apporteurs-reseau/supports/reseaux/zones")>(
      "@/features/apporteurs-reseau/supports/reseaux/zones",
    )
  ).idVisuelActuel,
  CLES_RESEAUX: ["facebook", "instagram", "linkedin", "tiktok", "google-business"],
  lirePersonneKit: async () => ({ etat: "pret", personne: { nom: "Lea" } }),
  kitDe: () => ({
    reseaux: [{ cle: "facebook", visuels: [{ id: "couverture" }, { id: "photo-profil" }] }],
  }),
  rendreApercuVisuelKit: async (...a: unknown[]) => {
    h.appels.push(a);
    return { octets: Buffer.from([0x52, 0x49, 0x46, 0x46]), type: "image/webp" };
  },
}));

import { GET } from "./route";

const appel = (visuel: string) =>
  GET(new Request("https://axion-ia.com/x"), {
    params: Promise.resolve({
      locale: "fr",
      adminPrefix: "gestion",
      id: ID,
      reseau: "facebook",
      visuel,
    }),
  });

beforeEach(() => {
  h.appels.length = 0;
});

describe("GET kit-apercu/[reseau]/[visuel] (console)", () => {
  it("identifiant d'aujourd'hui : 200", async () => {
    expect((await appel("couverture")).status).toBe(200);
  });

  it("ancien identifiant (banniere-telephone) : 200, rendu sous l'identifiant d'aujourd'hui", async () => {
    const r = await appel("banniere-telephone");
    expect(r.status).toBe(200);
    expect(h.appels[0]?.slice(1, 3)).toEqual(["facebook", "couverture"]);
  });

  it("identifiant inconnu : 404 neutre, aucun rendu", async () => {
    const r = await appel("banniere-inconnue");
    expect(r.status).toBe(404);
    expect(await r.text()).toBe("Aperçu introuvable.");
    expect(h.appels).toHaveLength(0);
  });
});
