import { describe, expect, it } from "vitest";
import { motsInterdits } from "@/lib/equipe/garde-independance";
import { PHOTO_OBLIGATOIRE_POUR_PUBLIER } from "../page-equipe-regles";
import {
  AVATAR_AUTORISE_EN_PROVISOIRE,
  etatPublic,
  gabaritProvisoire,
  lieuAffiche,
  peutCreerProvisoire,
  prenomAvecMajuscule,
  photoExigeePourPublier,
  STATUTS_PARCOURS_PROVISOIRE,
  type DossierPourProvisoire,
} from "../page-provisoire-regles";

const OK: DossierPourProvisoire = {
  statut: "signe",
  contresigne: true,
  dossierEfface: false,
  departementDeduit: "38",
  preavisOuvert: false,
  ficheExistante: false,
  interrupteurAllume: true,
  accord: { accordAt: new Date("2026-12-16T09:00:00Z"), retireAt: null, departementCode: "38" },
};
const MAINTENANT = new Date("2026-12-20T10:00:00Z");
const EN_LIGNE = new Date("2026-12-16T09:00:00Z");

describe("D1 : avatar permis pour la provisoire seulement", () => {
  it("la constante de la provisoire est séparée et la garde de la définitive est intacte", () => {
    expect(AVATAR_AUTORISE_EN_PROVISOIRE).toBe(true);
    expect(PHOTO_OBLIGATOIRE_POUR_PUBLIER).toBe(true);
    expect(photoExigeePourPublier()).toBe(true);
  });
});

describe("peutCreerProvisoire", () => {
  it("crée quand tout est réuni", () => {
    expect(peutCreerProvisoire(OK)).toEqual({ ok: true });
  });
  it.each([
    ["interrupteur éteint", { interrupteurAllume: false }, "interrupteur_eteint"],
    ["contrat non signé", { statut: "a_verifier" }, "contrat_non_signe"],
    ["contrat résilié", { statut: "resilie" }, "contrat_non_signe"],
    ["préavis ouvert", { preavisOuvert: true }, "preavis_ouvert"],
    ["fiche déjà là", { ficheExistante: true }, "fiche_existante"],
    ["signé mais non contresigné", { contresigne: false }, "contrat_non_signe"],
    ["dossier effacé", { dossierEfface: true }, "dossier_efface"],
    [
      "sans accord ni département déduit",
      { accord: null, departementDeduit: null },
      "sans_departement",
    ],
    ["département déduit invalide", { accord: null, departementDeduit: "ZZ" }, "sans_departement"],
    [
      "accord retiré",
      { accord: { accordAt: EN_LIGNE, retireAt: MAINTENANT, departementCode: "38" } },
      "accord_retire",
    ],
    [
      "sans département",
      {
        accord: { accordAt: EN_LIGNE, retireAt: null, departementCode: null },
        departementDeduit: null,
      },
      "sans_departement",
    ],
    [
      "département invalide",
      {
        accord: { accordAt: EN_LIGNE, retireAt: null, departementCode: "ZZ" },
        departementDeduit: null,
      },
      "sans_departement",
    ],
  ] as const)("refuse : %s", (_n, patch, motif) => {
    expect(peutCreerProvisoire({ ...OK, ...patch } as DossierPourProvisoire)).toEqual({
      ok: false,
      motif,
    });
  });
  it("sans accord, avec un département déduit : la page est permise (pas d'accord n'est pas un retrait)", () => {
    expect(peutCreerProvisoire({ ...OK, accord: null })).toEqual({ ok: true });
  });
  it("un retrait EXPLICITE l'emporte, même avec un département déduit", () => {
    expect(
      peutCreerProvisoire({
        ...OK,
        accord: { accordAt: null, retireAt: MAINTENANT, departementCode: null },
      }),
    ).toEqual({ ok: false, motif: "accord_retire" });
  });
  it("accepte la Corse et l'outre-mer", () => {
    for (const code of ["2A", "2B", "971"])
      expect(
        peutCreerProvisoire({ ...OK, accord: { ...OK.accord!, departementCode: code } }).ok,
      ).toBe(true);
  });
});

describe("etatPublic", () => {
  const ctx = { dossierSigne: true, maintenant: MAINTENANT };
  const base = { status: "provisoire", provisoireEnLigneAt: EN_LIGNE, erasureRequestedAt: null };
  it("publie reste publie", () => {
    expect(etatPublic({ ...base, status: "publie", provisoireEnLigneAt: null }, ctx)).toBe(
      "publie",
    );
  });
  it("provisoire visible pendant tout le parcours de « Ma page »", () => {
    for (const status of ["provisoire", "en_apercu", "en_preparation", "a_valider", "brouillon"])
      expect(etatPublic({ ...base, status }, ctx)).toBe("provisoire");
  });
  it("invisible sans mise en ligne, retire, effacement, dossier non signé", () => {
    expect(etatPublic({ ...base, provisoireEnLigneAt: null }, ctx)).toBe("invisible");
    expect(etatPublic(base, { ...ctx, accordRetireAt: ctx.maintenant })).toBe("invisible");
    expect(etatPublic(base, { ...ctx, preavisOuvert: true })).toBe("invisible");
    // Brouillon : la page générique reste en ligne si `provisoireEnLigneAt` est posé (D), sinon invisible.
    expect(etatPublic({ ...base, status: "brouillon", provisoireEnLigneAt: null }, ctx)).toBe(
      "invisible",
    );
    expect(etatPublic(base, { ...ctx, refusActif: true })).toBe("invisible");
    expect(etatPublic(base, { ...ctx, dossierEssai: true })).toBe("invisible");
    expect(etatPublic({ ...base, status: "retire" }, ctx)).toBe("invisible");
    expect(etatPublic({ ...base, erasureRequestedAt: MAINTENANT }, ctx)).toBe("invisible");
    expect(etatPublic(base, { ...ctx, dossierSigne: false })).toBe("invisible");
  });
  it("plus de limite de durée : visible au bout de deux ans, sans accord enregistré", () => {
    const tard = new Date(EN_LIGNE.getTime() + 2 * 365 * 86_400_000);
    expect(etatPublic(base, { dossierSigne: true, maintenant: tard, accordRetireAt: null })).toBe(
      "provisoire",
    );
  });
  it("un accord retiré masque toujours la page", () => {
    expect(etatPublic(base, { ...ctx, accordRetireAt: MAINTENANT })).toBe("invisible");
  });
});

describe("gabaritProvisoire", () => {
  const signeAt = new Date("2026-12-16T09:00:00Z");
  const dep = { prenom: "Camille", ville: "Annecy", codeDepartement: "74", afficherVille: false };
  it("département par défaut : la ville n'apparaît pas (D3)", () => {
    const g = gabaritProvisoire(dep, { signeAt });
    // D5 : jamais « à Haute-Savoie » : la préposition et l'article du département.
    expect(g.titre).toBe("Camille, dans la Haute-Savoie · Axion-IA.com");
    expect(g.h1).toBe("Camille, dans la Haute-Savoie");
    expect(g.description).toMatch(/^Camille, dans la Haute-Savoie, a rejoint/);
    expect(gabaritProvisoire({ ...dep, codeDepartement: "69" }, { signeAt }).h1).toBe(
      "Camille, dans le Rhône",
    );
    expect(gabaritProvisoire({ ...dep, codeDepartement: "75" }, { signeAt }).h1).toBe(
      "Camille, à Paris",
    );
    expect(JSON.stringify(g)).not.toContain("Annecy");
    expect(lieuAffiche(dep)).toBe("Haute-Savoie");
  });
  it("ville seulement si choisie", () => {
    const g = gabaritProvisoire({ ...dep, afficherVille: true }, { signeAt });
    expect(g.h1).toBe("Camille, à Annecy (Haute-Savoie)");
    expect(g.titre).toContain("Annecy");
  });
  it("afficherVille sans ville connue : retombe sur le département", () => {
    expect(lieuAffiche({ ...dep, ville: null, afficherVille: true })).toBe("Haute-Savoie");
  });
  it("la page générique porte « Collaborateur d'Axion-IA.com », jamais « apporteur » ni la ville", () => {
    const g = gabaritProvisoire(dep, { signeAt });
    expect(g.role).toBe("Collaborateur d'Axion-IA.com");
    expect(JSON.stringify(g)).not.toMatch(/apporteur/i);
  });
  it("noindex, version du gabarit, date d'arrivée réelle", () => {
    const g = gabaritProvisoire(dep, { signeAt });
    expect(g.robots).toBe("noindex, follow");
    expect(g.gabarit).toBe("provisoire-v1");
    expect(g.blocs[0]).toEqual({
      id: "arrivee",
      texte: "Dans l'équipe Axion-IA.com depuis décembre 2026.",
    });
    // Plus d'écriture à parenthèses, et la description dit à qui écrire.
    expect(g.blocs[0]?.texte).not.toContain("(e)");
    expect(g.description).toContain("Écrivez à Camille depuis cette page");
  });
  it("blocs facultatifs seulement s'ils reposent sur des données réelles", () => {
    expect(gabaritProvisoire(dep, { signeAt }).blocs.map((b) => b.id)).toEqual(["arrivee"]);
    const g = gabaritProvisoire(dep, {
      signeAt,
      urlDepartement: "/fr/implantations/x/departement/38",
      collaborateursProches: ["Léa", " ", "Sami"],
    });
    expect(g.blocs.map((b) => b.id)).toEqual(["arrivee", "departement", "proches"]);
    expect(g.blocs[2]!.texte).toContain("Léa, Sami");
  });
  it("D6 : aucun mot « provisoire » ; aucun vocabulaire d'indépendance (garde publique)", () => {
    const g = gabaritProvisoire(
      { ...dep, afficherVille: true },
      { signeAt, urlDepartement: "/x", collaborateursProches: ["Léa"] },
    );
    const texte = [g.titre, g.h1, g.description, ...g.blocs.map((b) => b.texte)].join("\n");
    expect(texte).not.toMatch(/provisoire/i);
    expect(motsInterdits(texte, "public")).toEqual([]);
  });
  it("sans lieu connu : le prénom seul, sans « à »", () => {
    const g = gabaritProvisoire({ ...dep, codeDepartement: "00" }, { signeAt });
    expect(g.titre).toBe("Camille · Axion-IA.com");
    expect(g.h1).toBe("Camille");
  });
});

describe("remplacement : la page finale prend la place de la page générique", () => {
  const base = { status: "provisoire", provisoireEnLigneAt: EN_LIGNE, erasureRequestedAt: null };
  it("« publie » n'est jamais un statut de parcours de la générique : un seul état à la fois", () => {
    expect(STATUTS_PARCOURS_PROVISOIRE.has("publie")).toBe(false);
    expect(
      etatPublic({ ...base, status: "publie", provisoireEnLigneAt: EN_LIGNE }, ctxVisible),
    ).toBe("publie");
    expect(etatPublic(base, ctxVisible)).toBe("provisoire");
  });
});
const ctxVisible = { dossierSigne: true, maintenant: MAINTENANT };

describe("prenomAvecMajuscule", () => {
  it.each([
    ["pierre", "Pierre"],
    ["JEAN-MARC", "Jean-Marc"],
    ["marie claire", "Marie Claire"],
    ["Pierre", "Pierre"],
    ["JeanMarc", "JeanMarc"],
    ["éloïse", "Éloïse"],
  ])("%s → %s", (a, b) => expect(prenomAvecMajuscule(a)).toBe(b));
});
