// « Bien démarrer » (DS-16) : la liste fermée des 9 étapes et le calcul du parcours (fonction pure).
import { describe, expect, it } from "vitest";

import {
  CLES_ETAPES,
  ETAPES,
  calculerParcours,
  choixPermis,
  defEtape,
  type CleEtapeDemarrage,
  type EntreesParcours,
} from "../etapes";

const VIDE: EntreesParcours = { cases: {}, photoFaite: false, pageFaite: false, range: false };
const avec = (o: Partial<EntreesParcours>): EntreesParcours => ({ ...VIDE, ...o });

describe("la liste fermée des 9 étapes", () => {
  it("compte exactement 9 étapes, dans l'ordre de la maquette", () => {
    expect([...CLES_ETAPES]).toEqual([
      "photo",
      "page",
      "carte",
      "fiches",
      "linkedin",
      "facebook",
      "google_business",
      "instagram",
      "tiktok",
    ]);
    expect(ETAPES.map((e) => e.cle)).toEqual([...CLES_ETAPES]);
  });

  it("seules la photo et la page sont automatiques (lues, jamais cochées à la main)", () => {
    expect(ETAPES.filter((e) => e.automatique).map((e) => e.cle)).toEqual(["photo", "page"]);
    expect(choixPermis("photo", "fait")).toBe(false);
    expect(choixPermis("page", "fait")).toBe(false);
  });

  it("chaque case est permise seulement là où la maquette la propose", () => {
    expect(choixPermis("carte", "fait")).toBe(true);
    expect(choixPermis("carte", "deja")).toBe(true);
    expect(choixPermis("carte", "pas_pour_moi")).toBe(false);
    expect(choixPermis("fiches", "fait")).toBe(true);
    expect(choixPermis("fiches", "deja")).toBe(false);
    for (const r of ["linkedin", "facebook", "google_business", "instagram", "tiktok"]) {
      for (const c of ["fait", "deja", "pas_pour_moi"]) expect(choixPermis(r, c)).toBe(true);
    }
    expect(choixPermis("inconnue", "fait")).toBe(false);
    expect(choixPermis("linkedin", "n'importe quoi")).toBe(false);
    expect(defEtape("inconnue")).toBeNull();
  });

  it("un lien officiel est en https et chaque réseau en a un", () => {
    for (const e of ETAPES.filter((x) => x.reseau)) {
      expect(e.lienOfficiel?.href).toMatch(/^https:\/\//);
      expect(e.pas.length).toBeGreaterThan(0);
    }
  });
});

describe("calculerParcours", () => {
  it("rien de fait : 0 étape sur 9, la photo est la prochaine", () => {
    const p = calculerParcours(VIDE);
    expect([p.faites, p.total]).toEqual([0, 9]);
    expect(p.prochaine?.cle).toBe("photo");
    expect(p.toutFait).toBe(false);
  });

  it("4 sur 9 : photo, page (lues) puis carte et fiches cochées ; LinkedIn est la prochaine", () => {
    const p = calculerParcours(
      avec({ photoFaite: true, pageFaite: true, cases: { carte: "fait", fiches: "fait" } }),
    );
    expect([p.faites, p.total]).toEqual([4, 9]);
    expect(p.prochaine?.cle).toBe("linkedin");
  });

  it("« Pas pour moi » RETIRE l'étape du total : 4 sur 7", () => {
    const p = calculerParcours(
      avec({
        photoFaite: true,
        pageFaite: true,
        cases: { carte: "fait", fiches: "fait", instagram: "pas_pour_moi", tiktok: "pas_pour_moi" },
      }),
    );
    expect([p.faites, p.total]).toEqual([4, 7]);
    expect(p.lignes.find((l) => l.def.cle === "tiktok")?.compte).toBe(false);
  });

  it("« J'en ai déjà un » compte comme fait", () => {
    const p = calculerParcours(avec({ cases: { linkedin: "deja" } }));
    expect(p.faites).toBe(1);
  });

  it("tout fait (avec des « Pas pour moi ») : plus de prochaine étape, parcours terminé", () => {
    const cases: Partial<Record<CleEtapeDemarrage, "fait" | "deja" | "pas_pour_moi">> = {
      carte: "deja",
      fiches: "fait",
      linkedin: "fait",
      facebook: "pas_pour_moi",
      google_business: "pas_pour_moi",
      instagram: "deja",
      tiktok: "pas_pour_moi",
    };
    const p = calculerParcours(avec({ photoFaite: true, pageFaite: true, cases }));
    expect([p.faites, p.total]).toEqual([6, 6]);
    expect(p.prochaine).toBeNull();
    expect(p.toutFait).toBe(true);
  });

  it("une case posée sur une étape automatique est ignorée : seule la lecture compte", () => {
    const p = calculerParcours(avec({ cases: { photo: "fait", page: "fait" } }));
    expect(p.faites).toBe(0);
  });

  it("le total ne descend jamais sous 4 : photo, page, carte et fiches ne se retirent pas", () => {
    const p = calculerParcours(
      avec({
        cases: {
          linkedin: "pas_pour_moi",
          facebook: "pas_pour_moi",
          google_business: "pas_pour_moi",
          instagram: "pas_pour_moi",
          tiktok: "pas_pour_moi",
        },
      }),
    );
    expect(p.total).toBe(4);
  });
});
