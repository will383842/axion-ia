// DS-17 : « Mes réseaux » V10. Le vrai catalogue du kit (`kitDe`, lecture seule) alimente la vue : un rendu par
// réseau, « J'en ai déjà un », images prêtes et noms de fichiers, « Tout télécharger », Google Business sans
// logo-profil, kit sans page, kit éteint, vue console, et AUCUN second moteur d'images dans `_v10/`.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { kitDe } from "@/features/apporteurs-reseau/supports/reseaux/catalogue-reseaux";
import type { PersonneKit } from "@/features/apporteurs-reseau/supports/reseaux/types";

import { lignesSignature } from "../reseaux/SignatureEmail";
import { PageReseau } from "../reseaux/PageReseau";
import { TEXTES_RESEAUX } from "../textes-v10/reseaux";

const BASE = "/apporteur/dossier/id-1/jeton-1";
const CTX = { mode: "apporteur", id: "id-1", jeton: "jeton-1", base: BASE } as const;
const GOOGLE = { fiche: "https://g.page/axion-ia-com", avis: "https://g.page/axion-ia-com/review" };

const PERSONNE: PersonneKit = {
  slug: "camille",
  nom: "Camille",
  accord: "f",
  palette: "defaut",
  lieu: "à Lyon",
  lieuCourt: "Lyon",
  intitule: "Conseillère IA",
  secteurs: ["Commerce"],
  url: "https://axion-ia.com/fr/equipe/camille",
  urlCourte: "axion-ia.com/fr/equipe/camille",
  jetonPhoto: "a".repeat(32),
};
const SANS_PAGE: PersonneKit = {
  slug: "",
  nom: "Camille",
  accord: "f",
  palette: "defaut",
  lieu: null,
  lieuCourt: null,
  intitule: null,
  secteurs: [],
  url: "https://axion-ia.com",
  urlCourte: "axion-ia.com",
  jetonPhoto: null,
  sansPage: true,
};

const CLES = ["facebook", "instagram", "linkedin", "tiktok", "google-business"] as const;
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

function rendre(
  opts: {
    reseau?: string;
    personne?: PersonneKit;
    allume?: boolean;
    console?: boolean;
    sansPage?: { refus: boolean };
  } = {},
): string {
  const personne = opts.personne ?? PERSONNE;
  return renderToStaticMarkup(
    <PageReseau
      ctx={
        opts.console ? { mode: "console", id: "id-1", base: "/fr/x/apporteurs/id-1/espace" } : CTX
      }
      kitAllume={opts.allume ?? true}
      kit={kitDe(personne, GOOGLE)}
      reseauDemande={opts.reseau}
      sansPage={opts.sansPage}
    />,
  );
}

describe("une page par réseau (un rendu par réseau)", () => {
  for (const cle of CLES) {
    it(`${cle} : lien officiel, « J'en ai déjà un », images prêtes, tout télécharger, texte à copier`, () => {
      const x = rendre({ reseau: cle });
      const t = texte(x);
      expect(x).toContain(`data-reseau="${cle}"`);
      expect(x).toMatch(/data-lien-officiel=""/);
      expect(x).toContain(TEXTES_RESEAUX.adressesOfficielles[cle]);
      expect(t).toContain(TEXTES_RESEAUX.jaiDeja);
      expect(t).toContain(TEXTES_RESEAUX.changerImages);
      expect(x).toContain(`id="images-${cle}"`);
      expect(x).toContain(`href="#images-${cle}"`);
      expect(x).toContain(`${BASE}/supports/kit-reseaux/${cle}/zip?dl=1`);
      expect(t).toContain(TEXTES_RESEAUX.toutTelecharger);
      expect(t).toContain(TEXTES_RESEAUX.textesTitre);
      expect(x).toContain("data-lien-page");
      expect(x).toContain(`value="${PERSONNE.url}"`);
    });
  }

  it("sans réseau demandé : la liste des cinq réseaux, un lien par page", () => {
    const x = rendre();
    for (const c of CLES) expect(x).toContain(`?reseau=${c}"`);
    expect(x).not.toContain("data-reseau=");
  });

  it("un réseau inconnu retombe sur la liste", () => {
    expect(rendre({ reseau: "myspace" })).not.toContain("data-reseau=");
  });
});

describe("images prêtes : noms de fichiers et Google Business", () => {
  it("chaque image porte axion-ia-com-<réseau>-<visuel>-<prénom>.png", () => {
    for (const cle of CLES) {
      const x = texte(rendre({ reseau: cle }));
      const noms = [...x.matchAll(/Nom du fichier : (\S+)/g)].map((m) => m[1]!);
      expect(noms.length).toBeGreaterThan(0);
      for (const n of noms) expect(n).toMatch(new RegExp(`^axion-ia-com-.+-camille\\.png$`));
    }
    // Les visuels propres à un réseau portent son nom ; la photo de profil, commune aux réseaux, garde le nom
    // que lui donne le moteur du kit (lecture seule) : on affiche le nom du moteur, on ne le recompose jamais.
    const fb = [...texte(rendre({ reseau: "facebook" })).matchAll(/Nom du fichier : (\S+)/g)].map(
      (m) => m[1]!,
    );
    expect(fb.some((n) => n.startsWith("axion-ia-com-facebook-banniere-"))).toBe(true);
    const kit = kitDe(PERSONNE, GOOGLE);
    for (const r of kit.reseaux) {
      const x = texte(rendre({ reseau: r.cle }));
      for (const v of r.visuels) expect(x).toContain(v.nomFichier("Camille"));
    }
  });

  it("Google Business : jamais de logo-profil, jamais de visuel réservé à la console", () => {
    const google = kitDe(PERSONNE, GOOGLE).reseaux.find((r) => r.cle === "google-business")!;
    const x = rendre({ reseau: "google-business" });
    expect(google.visuels.length).toBeGreaterThan(0);
    expect(google.visuels.every((v) => !v.reserveConsole && v.gabarit !== "gbp-logo")).toBe(true);
    expect(x).not.toContain("kit-reseaux/google-business/gbp-logo/png");
    expect(x).not.toContain("gbp-logo");
    expect(x).not.toContain("photo-profil");
  });

  it("sans photo validée : pas d'aperçu ni de lien pour une image qui exige la photo", () => {
    const x = rendre({ reseau: "linkedin", personne: { ...PERSONNE, jetonPhoto: null } });
    expect(x).toContain("data-sans-photo");
    expect(texte(x)).toContain(TEXTES_RESEAUX.photoRequise);
  });
});

describe("kit pour l'apporteur sans page", () => {
  const x = rendre({ reseau: "facebook", personne: SANS_PAGE, sansPage: { refus: false } });
  it("prénom seul, lien vers l'accueil, invitation douce à préparer sa page", () => {
    expect(x).toContain('value="https://axion-ia.com"');
    expect(x).not.toContain("/fr/equipe/");
    expect(x).not.toMatch(/Lyon/);
    expect(x).toContain('data-kit-sans-page="invitation"');
    expect(texte(x)).toContain(TEXTES_RESEAUX.invitationAction);
    expect(x).toContain(`${BASE}/ma-page`);
    expect(texte(x)).toContain(TEXTES_RESEAUX.lienAccueil);
  });
  it("la signature n'a ni mention d'accord ni photo", () => {
    expect(lignesSignature(SANS_PAGE)).toEqual(["Camille", "Axion-IA.com", "https://axion-ia.com"]);
  });
  it("après un refus : lien discret, aucun bouton plein", () => {
    const r = rendre({ reseau: "facebook", personne: SANS_PAGE, sansPage: { refus: true } });
    expect(r).toContain('data-kit-sans-page="refus"');
    expect(r).not.toContain(TEXTES_RESEAUX.invitationAction);
  });
});

describe("signature d'e-mail", () => {
  it("prénom, mention des fiches clients, lien de la page", () => {
    expect(lignesSignature(PERSONNE)).toEqual([
      "Camille",
      "Collaboratrice Axion-IA.com",
      PERSONNE.url,
    ]);
    expect(rendre()).toContain("data-signature-email");
  });
});

describe("kit éteint, vue console", () => {
  it("kit éteint : « Images prêtes éteintes » et repli vers /outils", () => {
    const x = rendre({ allume: false, reseau: "facebook" });
    expect(x).toContain("data-images-pretes-eteintes");
    expect(x).toContain(`${BASE}/outils`);
    expect(x).not.toContain("data-reseau=");
    expect(x).not.toContain("/png");
  });

  it("vue console : aucun téléchargement ni archive, aucun formulaire", () => {
    const x = rendre({ console: true, reseau: "facebook" });
    expect(x).not.toContain("/png");
    expect(x).not.toContain("/zip");
    expect(x).not.toContain("<form");
  });
});

describe("aucun second moteur d'images dans _v10/reseaux", () => {
  const dossiers = [join(__dirname, "..", "reseaux")];
  const lister = (d: string): string[] =>
    readdirSync(d).flatMap((n) =>
      statSync(join(d, n)).isDirectory() ? lister(join(d, n)) : [join(d, n)],
    );
  const sources = [...dossiers.flatMap(lister), join(__dirname, "..", "VueReseauxV10.tsx")];
  it("ni canvas, ni satori, ni sharp, ni rendu de visuel", () => {
    for (const f of sources) {
      const s = readFileSync(f, "utf8");
      expect(s, f).not.toMatch(
        /createCanvas|getContext\(|<canvas|satori|from "sharp"|ImageResponse|rendreVisuel|OffscreenCanvas/,
      );
      expect(s, f).not.toMatch(/^\s*["']use client["']/m);
    }
  });
});
