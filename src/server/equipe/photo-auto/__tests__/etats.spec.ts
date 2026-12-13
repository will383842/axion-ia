// T-PHO-01 (côté serveur) : la machine d'états ne connaît AUCUN état de validation humaine ;
// les textes ne parlent ni de « validation » ni d'« attente ». Fonctions pures, aucun accès base ni disque.
import { describe, expect, it } from "vitest";

import {
  CHANGEMENTS_PAR_JOUR,
  EXAMENS_PAR_JOUR,
  EXAMEN_ABANDON_MS,
  ETATS_PHOTO_ESPACE,
  estEligibleAuRetour,
  etatPhotoEspace,
  photoPrecedente,
  transitionPermise,
  type LignePhoto,
} from "../etats";
import { TEXTES_PHOTO, texteRefus } from "../textes";

const ligne = (over: Partial<LignePhoto> = {}): LignePhoto => ({
  id: "p1",
  etat: "precedente",
  retraitOrigine: null,
  examenVerdict: "ok",
  remplaceeAt: new Date("2026-12-01T10:00:00Z"),
  retireeAt: null,
  ...over,
});

describe("constantes", () => {
  it("3 changements, 10 examens par jour, abandon à 10 minutes", () => {
    expect(CHANGEMENTS_PAR_JOUR).toBe(3);
    expect(EXAMENS_PAR_JOUR).toBe(10);
    expect(EXAMEN_ABANDON_MS).toBe(600_000);
  });
});

describe("transitionPermise", () => {
  it.each([
    ["en_examen", "refusee"],
    ["en_examen", "non_publiee"],
    ["en_examen", "publiee"],
    ["publiee", "precedente"],
    ["publiee", "retiree"],
    ["precedente", "publiee"],
    ["precedente", "retiree"],
    ["retiree", "publiee"],
  ] as const)("%s → %s est permise", (de, vers) => {
    expect(transitionPermise(de, vers)).toBe(true);
  });

  it.each([
    ["refusee", "publiee"],
    ["non_publiee", "publiee"],
    ["en_examen", "precedente"],
    ["en_examen", "retiree"],
    ["refusee", "retiree"],
    ["publiee", "en_examen"],
    ["publiee", "publiee"],
  ] as const)("%s → %s est refusée (terminal ou saut)", (de, vers) => {
    expect(transitionPermise(de, vers)).toBe(false);
  });
});

describe("estEligibleAuRetour", () => {
  it("une précédente validée (ok ou humain) est éligible", () => {
    expect(estEligibleAuRetour(ligne({ examenVerdict: "ok" }))).toBe(true);
    expect(estEligibleAuRetour(ligne({ examenVerdict: "humain" }))).toBe(true);
  });
  it("une précédente sans verdict (reprise non validée) ne l'est jamais", () => {
    expect(estEligibleAuRetour(ligne({ examenVerdict: null }))).toBe(false);
  });
  it("retirée par la personne : éligible ; retirée par la console : jamais", () => {
    expect(estEligibleAuRetour(ligne({ etat: "retiree", retraitOrigine: "personne" }))).toBe(true);
    expect(estEligibleAuRetour(ligne({ etat: "retiree", retraitOrigine: "console" }))).toBe(false);
  });
  it("refusée, non publiée, en examen, publiée : jamais", () => {
    for (const etat of ["refusee", "non_publiee", "en_examen", "publiee"] as const) {
      expect(estEligibleAuRetour(ligne({ etat }))).toBe(false);
    }
  });
});

describe("photoPrecedente", () => {
  it("rend la plus récente éligible, par retireeAt ou remplaceeAt", () => {
    const a = ligne({ id: "a", remplaceeAt: new Date("2026-12-01T10:00:00Z") });
    const b = ligne({
      id: "b",
      etat: "retiree",
      retraitOrigine: "personne",
      remplaceeAt: null,
      retireeAt: new Date("2026-12-05T10:00:00Z"),
    });
    const c = ligne({
      id: "c",
      etat: "retiree",
      retraitOrigine: "console",
      retireeAt: new Date("2026-12-09T10:00:00Z"),
    });
    expect(photoPrecedente([a, b, c])?.id).toBe("b");
  });
  it("rend null sans ligne éligible", () => {
    expect(photoPrecedente([])).toBeNull();
    expect(photoPrecedente([ligne({ etat: "refusee" })])).toBeNull();
  });
});

describe("etatPhotoEspace : les 9 états de E-20, jamais une validation humaine", () => {
  it("la liste des états est fermée et sans validation", () => {
    expect([...ETATS_PHOTO_ESPACE].sort()).toEqual(
      [
        "sans_photo",
        "photo_en_place",
        "verification_en_cours",
        "mise_a_jour_partout",
        "a_refaire",
        "limite_du_jour",
        "verification_indisponible",
        "retiree_par_moi",
        "retiree_par_axion",
      ].sort(),
    );
    for (const e of ETATS_PHOTO_ESPACE) expect(e).not.toMatch(/valid|attente/);
  });

  const base = { aPhoto: false, derniere: null, enCours: false, recente: false };
  it("sans photo / photo en place", () => {
    expect(etatPhotoEspace(base)).toBe("sans_photo");
    expect(etatPhotoEspace({ ...base, aPhoto: true })).toBe("photo_en_place");
  });
  it("pendant l'appel : vérification en cours", () => {
    expect(etatPhotoEspace({ ...base, aPhoto: true, enCours: true })).toBe("verification_en_cours");
  });
  it("derniers résultats", () => {
    const d = (etat: string, extra: Record<string, unknown> = {}) => ({
      etat,
      retraitOrigine: null,
      raisonNonPublication: null,
      ...extra,
    });
    expect(
      etatPhotoEspace({ ...base, aPhoto: true, recente: true, derniere: d("publiee") as never }),
    ).toBe("mise_a_jour_partout");
    expect(
      etatPhotoEspace({ ...base, aPhoto: true, recente: true, derniere: d("refusee") as never }),
    ).toBe("a_refaire");
    expect(
      etatPhotoEspace({
        ...base,
        aPhoto: true,
        recente: true,
        derniere: d("non_publiee", { raisonNonPublication: "limite" }) as never,
      }),
    ).toBe("limite_du_jour");
    expect(
      etatPhotoEspace({
        ...base,
        aPhoto: true,
        recente: true,
        derniere: d("non_publiee", { raisonNonPublication: "delai" }) as never,
      }),
    ).toBe("verification_indisponible");
    expect(
      etatPhotoEspace({ ...base, derniere: d("retiree", { retraitOrigine: "personne" }) as never }),
    ).toBe("retiree_par_moi");
    expect(
      etatPhotoEspace({ ...base, derniere: d("retiree", { retraitOrigine: "console" }) as never }),
    ).toBe("retiree_par_axion");
  });
});

describe("textes : sans « ! », « Axion-IA.com » en entier, aucun décompte, aucune validation", () => {
  const tous = [
    ...Object.values(TEXTES_PHOTO),
    ...(["plusieurs_visages", "aucun_visage", "texte", "floue", "contenu"] as const).map(
      texteRefus,
    ),
  ];
  it("aucun point d'exclamation", () => {
    for (const t of tous) expect(t).not.toContain("!");
  });
  it("Axion-IA toujours suivi de .com", () => {
    for (const t of tous) expect(t).not.toMatch(/Axion-IA(?!\.com)/);
  });
  it("aucun décompte à rebours", () => {
    for (const t of tous) {
      expect(t).not.toMatch(/il vous reste/i);
      expect(t).not.toMatch(/plus que/i);
      expect(t).not.toMatch(/encore \d/i);
    }
  });
  it("ni « validation » ni « en attente »", () => {
    for (const t of tous) {
      expect(t).not.toMatch(/validation/i);
      expect(t).not.toMatch(/en attente/i);
    }
  });
  it("un refus garde la photo actuelle en place", () => {
    for (const m of ["plusieurs_visages", "aucun_visage", "texte", "floue", "contenu"] as const) {
      expect(texteRefus(m)).toContain("Votre photo actuelle reste en place.");
    }
  });
  it("textes exacts du plan", () => {
    expect(TEXTES_PHOTO.limite).toBe(
      "Vous avez déjà changé votre photo 3 fois aujourd'hui. Vous pourrez la changer de nouveau demain.",
    );
    expect(TEXTES_PHOTO.indisponible).toBe(
      "La vérification des photos n'est pas disponible pour le moment. Votre photo actuelle reste en place. Réessayez dans quelques minutes.",
    );
    expect(TEXTES_PHOTO.retour).toBe("Votre photo précédente est de nouveau en place partout.");
    expect(TEXTES_PHOTO.aucunePrecedente).toBe("Aucune photo précédente n'est disponible.");
    expect(TEXTES_PHOTO.retrait).toBe(
      "Votre photo est retirée. Vos initiales s'affichent à sa place.",
    );
  });
});
