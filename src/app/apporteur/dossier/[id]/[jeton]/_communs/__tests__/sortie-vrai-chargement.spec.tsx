// Après « Se déconnecter », « Retour » réaffichait l'espace (mémoire du routeur). La sortie est un vrai
// chargement qui remplace l'historique ; une page ressortie du cache du navigateur est redemandée.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ couper: vi.fn(async (_fd: unknown) => undefined) }));
vi.mock("../../actions-deconnexion", () => ({ couperLeLienAction: h.couper }));

import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";

import { TEXTES_CADRE } from "../../_v10/textes-v10/cadre";
import { TEXTES_COMPTE_V10 } from "../../_v10/textes-v10/compte";
import { TEXTES_ESPACE } from "../../textes-espace";
import {
  BOUTONS_DE_SORTIE,
  PAGE_DE_SORTIE,
  rechargerSiSorti,
  SEGMENT_EMPRUNT,
  sortirParUnVraiChargement,
} from "../GardeDeconnexion";

const replace = vi.fn();
const reload = vi.fn();
const stockage = new Map<string, string>();
const racine = { style: { visibility: "" } };

beforeEach(() => {
  vi.clearAllMocks();
  stockage.clear();
  racine.style.visibility = "";
  vi.stubGlobal("window", {
    location: { pathname: "/apporteur/dossier/ID/JETON/mes-commissions", replace, reload },
    sessionStorage: {
      getItem: (c: string) => stockage.get(c) ?? null,
      setItem: (c: string, v: string) => stockage.set(c, v),
    },
  });
  vi.stubGlobal("document", { documentElement: racine });
  vi.stubGlobal("FormData", class {});
});
afterEach(() => vi.unstubAllGlobals());

function envoyer(libelle: string, jeton = "JETON", defaultPrevented = false) {
  const e = {
    defaultPrevented,
    submitter: { textContent: libelle },
    target: { querySelector: () => ({ value: jeton }) },
    preventDefault: vi.fn(),
    stopImmediatePropagation: vi.fn(),
  };
  sortirParUnVraiChargement(e as unknown as Event);
  return e;
}
const revenir = (persisted: boolean) => rechargerSiSorti({ persisted } as PageTransitionEvent);
const fini = () => new Promise((r) => setTimeout(r, 0));

describe("sortie de l'espace", () => {
  it("les quatre boutons : lien coupé puis chargement qui remplace l'historique", async () => {
    expect(BOUTONS_DE_SORTIE).toEqual([
      TEXTES_ESPACE.quitter,
      TEXTES_ESPACE.quitterCourt,
      TEXTES_CADRE.deconnexionConfirmer,
    ]);
    expect(TEXTES_COMPTE_V10.securite.confirmer).toBe(TEXTES_CADRE.deconnexionConfirmer);
    for (const libelle of BOUTONS_DE_SORTIE) {
      replace.mockClear();
      const e = envoyer(libelle);
      expect(e.preventDefault).toHaveBeenCalled();
      expect(e.stopImmediatePropagation).toHaveBeenCalled();
      await fini();
      expect(replace).toHaveBeenCalledWith(PAGE_DE_SORTIE);
    }
  });

  it("autre bouton, question annulée ou « voir en tant que » : rien ne change", () => {
    expect(SEGMENT_EMPRUNT).toBe(JETON_EMPRUNT);
    for (const e of [
      envoyer("Envoyer"),
      envoyer(TEXTES_ESPACE.quitter, "JETON", true),
      envoyer(TEXTES_CADRE.deconnexionConfirmer, JETON_EMPRUNT),
    ]) {
      expect(e.preventDefault).not.toHaveBeenCalled();
    }
    expect(h.couper).not.toHaveBeenCalled();
  });

  it("coupure en échec : on recharge, sans dire « déconnecté »", async () => {
    h.couper.mockRejectedValueOnce(new Error("réseau"));
    envoyer(TEXTES_CADRE.deconnexionConfirmer);
    await fini();
    expect(replace).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
    expect(stockage.size).toBe(0);
  });

  it("retour du cache du navigateur : redemandée seulement après une déconnexion", async () => {
    revenir(true);
    expect(reload).not.toHaveBeenCalled(); // usage normal de « Retour » inchangé
    envoyer(TEXTES_ESPACE.quitter);
    await fini();
    expect([...stockage.keys()]).toEqual(["apporteur-sorti:ID"]);
    revenir(false);
    expect(reload).not.toHaveBeenCalled();
    revenir(true);
    expect(reload).toHaveBeenCalled();
    expect(racine.style.visibility).toBe("hidden");
  });
});
