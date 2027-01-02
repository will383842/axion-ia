// Le rangement des supports en quatre tiroirs : la seule liste. Données inventées pour les exemples.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { CLE_AFFICHE_JOURNEE_IA } from "../catalogue";
import { FLYERS_2027 } from "../flyers-2027/modele";
import { tiroirsSupportsActifs } from "../interrupteur-tiroirs";
import { RANGEMENT, ranger, TIROIRS, type Rangement } from "../rangement";

const dispo = (...cles: string[]) => cles.map((cle) => ({ cle }));

describe("la seule liste", () => {
  it("chaque support est dans un seul tiroir", () => {
    const cles = RANGEMENT.map((r) => r.cle);
    expect(new Set(cles).size).toBe(cles.length);
    for (const r of RANGEMENT) expect(TIROIRS).toContain(r.tiroir);
  });

  it("chaque support déjà en ligne a sa place : les flyers, l'affiche, le catalogue, la carte", () => {
    const cles = RANGEMENT.map((r) => r.cle);
    for (const cle of [
      ...FLYERS_2027.map((f) => f.cle),
      CLE_AFFICHE_JOURNEE_IA,
      "catalogue",
      "carte",
    ])
      expect(cles).toContain(cle);
  });

  it("deux supports d'un tiroir n'ont jamais le même rang", () => {
    const places = RANGEMENT.map((r) => `${r.tiroir}/${r.rang}`);
    expect(new Set(places).size).toBe(places.length);
  });

  it("« Vous pouvez dire » est une question, sans promesse ni chiffre", () => {
    for (const r of RANGEMENT) {
      expect(r.aDire, r.cle).toMatch(/\?$/);
      expect(r.aDire, r.cle).not.toMatch(/\d|gagner|gain|garanti|rembours|Axion-IA(?!\.com)/i);
    }
  });

  it("« Un problème » n'a encore aucun support : rien n'y est inventé", () => {
    expect(RANGEMENT.filter((r) => r.tiroir === "probleme")).toEqual([]);
  });
});

describe("ranger", () => {
  it("huit supports : quatre tiroirs au plus, aucun double, dans l'ordre", () => {
    const huit = dispo(
      "prochaine-etape",
      "journee-ia",
      "formations",
      "carte",
      "catalogue",
      "audit",
      "global",
      "loi-ia",
    );
    const t = ranger(huit, "entreprise");
    expect(t.map((x) => x.cle)).toEqual(["premiere-rencontre", "offre", "apres"]);
    const cles = t.flatMap((x) => x.supports.map((s) => s.cle));
    expect(cles).toHaveLength(8);
    expect(new Set(cles).size).toBe(8);
    expect(t[0]!.supports.map((s) => s.cle)).toEqual(["catalogue", "carte", "global", "loi-ia"]);
  });

  it("« Association, mairie » : six supports dont deux entreprises, il en reste quatre", () => {
    const liste: Rangement[] = ["a", "b", "c", "d", "e", "f"].map((cle, i) => ({
      cle,
      tiroir: "offre",
      public: i < 2 ? "entreprises" : "tous",
      rang: i,
      aDire: "Une question ?",
    }));
    const six = dispo("a", "b", "c", "d", "e", "f");
    expect(ranger(six, "entreprise", liste)[0]!.supports).toHaveLength(6);
    expect(ranger(six, "association", liste)[0]!.supports.map((s) => s.cle)).toEqual([
      "c",
      "d",
      "e",
      "f",
    ]);
  });

  it("un tiroir sans support disponible n'est pas là : « Après la Journée IA » compris", () => {
    const t = ranger(dispo("carte", "formations"), "entreprise");
    expect(t.map((x) => x.cle)).toEqual(["premiere-rencontre", "offre"]);
  });

  it("un tiroir « Un problème » garni passe à sa place, avec la phrase de la personne", () => {
    const liste: Rangement[] = [
      ...RANGEMENT,
      {
        cle: "essai",
        tiroir: "probleme",
        public: "tous",
        rang: 1,
        aDire: "Une question ?",
        phrase: "Ce que dit la personne",
      },
    ];
    const t = ranger(dispo("essai", "formations", "carte"), "entreprise", liste);
    expect(t.map((x) => x.cle)).toEqual(["premiere-rencontre", "probleme", "offre"]);
    expect(t[1]!.supports[0]!.phrase).toBe("Ce que dit la personne");
  });

  it("une clé inconnue n'est pas rendue", () => {
    expect(ranger(dispo("inconnu"), "entreprise")).toEqual([]);
  });
});

describe("le réglage", () => {
  it("absent ou autre que « true » exact : éteint", () => {
    vi.stubEnv("APPORTEUR_SUPPORTS_TIROIRS_ENABLED", "");
    expect(tiroirsSupportsActifs()).toBe(false);
    vi.stubEnv("APPORTEUR_SUPPORTS_TIROIRS_ENABLED", "TRUE");
    expect(tiroirsSupportsActifs()).toBe(false);
    vi.stubEnv("APPORTEUR_SUPPORTS_TIROIRS_ENABLED", "true");
    expect(tiroirsSupportsActifs()).toBe(true);
    vi.unstubAllEnvs();
  });
});
