// @vitest-environment node
// G9-11 : réglages après l'essai réel L0 (aucun appel réel, API factice).

import { describe, expect, it, vi } from "vitest";

import { controlerFiche } from "../controles-fiche";
import { CRITERES_SUR_IMAGE, GRILLE } from "../grille";

import { charger } from "./charger-script";
import { CONTEXTE_AUDIT, FICHE_AUDIT } from "./fiches-exemples";

const NON_TRANSCRIT = "non transcrit : lisez-le sur l'image";
const PAGE = {
  ...CONTEXTE_AUDIT,
  lot: "LP",
  lieu: "",
  texteImage: "",
  actuel: { title: "ancien titre", alt: "ancien alt" },
};
const IMAGE = { type: "image", source: { type: "base64", media_type: "image/webp", data: "AA" } };
const TOUS_BONS = Object.fromEntries(Array.from({ length: 36 }, (_, i) => [i + 1, { ok: true }]));

interface Requete {
  contenu: Array<{ type: string; text?: string }>;
}

const texteDe = (r: Requete) => r.contenu.flatMap((b) => b.text ?? []).join("\n");
const voitImage = (r: Requete) => r.contenu.some((b) => b.type === "image");

function apiFactice() {
  return vi.fn(async (requete: Requete) => {
    const texte = texteDe(requete);
    const reponse = texte.startsWith("Rôle : rédacteur")
      ? FICHE_AUDIT
      : texte.startsWith("Rôle : pilote, dernière relecture")
        ? { validee: true, raisons: [] }
        : texte.startsWith("Rôle : pilote")
          ? { fiches: [{ slug: PAGE.slug, profil: "PME", secteur: "BTP", ouverture: "devis" }] }
          : { avis: TOUS_BONS, reformulation: "savoir où part le temps" };
    return { texte: JSON.stringify(reponse), coutUsd: 0 };
  });
}

describe("texte de l'image", () => {
  it("n'est jamais transmis vide, et seulement à qui voit l'image", async () => {
    const { etatNeuf, traiterFiche } = await charger("chaine.mjs");
    const { planifier } = await charger("roles/pilote.mjs");
    const appel = apiFactice();
    await planifier({ appel, groupe: { fiches: [PAGE] }, images: { [PAGE.slug]: IMAGE } });
    await traiterFiche({
      appel,
      page: PAGE,
      image: IMAGE,
      etat: etatNeuf(PAGE),
      acceptees: [],
      anglesPris: [],
      consignePilote: null,
      sauver: () => {},
    });
    const avecTexte = appel.mock.calls
      .map(([r]) => r)
      .filter((r) => /Texte lu dans l'image :|"texteImage"/.test(texteDe(r)));
    // pilote (plan), rédacteur, fidélité, SEO, pilote (relecture)
    expect(avecTexte).toHaveLength(5);
    for (const r of avecTexte) {
      expect(texteDe(r)).toContain(NON_TRANSCRIT);
      expect(texteDe(r)).not.toMatch(/""\n<\/donnees>|"texteImage": ""/);
      expect(voitImage(r)).toBe(true);
    }
  });

  it("est remplacé dès la lecture de la page", async () => {
    const { analyserPage } = await charger("pages-publiques.mjs");
    expect(analyserPage("fiche", "<html></html>").texteImage).toBe(NON_TRANSCRIT);
  });

  it("sans vignette, le pilote reçoit l'alt actuel et les critères 2, 30 et 31", async () => {
    const { planifier } = await charger("roles/pilote.mjs");
    const appel = apiFactice();
    await planifier({ appel, groupe: { fiches: [PAGE] } });
    const texte = texteDe(appel.mock.calls[0]![0]);
    expect(texte).toContain("ancien alt");
    expect(texte).toContain("« aucun »");
    for (const n of [2, 30, 31]) expect(texte).toContain(`${n}. ${GRILLE[n - 1]!.libelle}`);
  });
});

describe("critères sur l'image", () => {
  it("sont jugés par des agents qui voient l'image", async () => {
    const { AGENTS } = await charger("roles/controleurs.mjs");
    for (const numero of CRITERES_SUR_IMAGE) {
      const agents = GRILLE[numero - 1]!.controles.filter((c) => c !== "script");
      expect(agents.length, `critère ${numero}`).toBeGreaterThan(0);
      for (const agent of agents) expect(AGENTS[agent].vision, `critère ${numero}`).toBe(true);
    }
  });
});

describe("euro et images de marque", () => {
  const criteres = (caption: string) =>
    controlerFiche({ ...FICHE_AUDIT, caption }, CONTEXTE_AUDIT).map((m) => m.critere);

  it.each([
    "Un symbole euro au centre du schéma.",
    "Le signe de l'euro près de la loupe.",
    "Un symbole de l’euro et une horloge.",
  ])("accepte « %s »", (texte) => {
    expect(criteres(texte)).toEqual([]);
  });

  it.each(["Cinq cents euros pour commencer.", "Un symbole : cent euros.", "Des euros en plus."])(
    "refuse « %s »",
    (texte) => {
      expect(criteres(texte)).toContain(1);
    },
  );

  it("n'exige pas de question d'ouverture pour un logo, et force l'angle marque", async () => {
    const description = "Voici le logo d'Axion-IA, une entreprise française.";
    const refusQuestion = (module: "logo" | "audits") =>
      controlerFiche({ ...FICHE_AUDIT, description }, { ...CONTEXTE_AUDIT, module }).some(
        (m) => m.critere === 30,
      );
    expect(refusQuestion("logo")).toBe(false);
    expect(refusQuestion("audits")).toBe(true);

    const { planifier } = await charger("roles/pilote.mjs");
    const logo = { ...PAGE, module: "logo" };
    const plan = await planifier({ appel: apiFactice(), groupe: { fiches: [logo] } });
    expect(plan[PAGE.slug].secteur).toBe("aucun");
  });
});
