// « Bien démarrer » (DS-16, écran E-19) : les 11 états de la maquette rendus côté serveur, l'anneau, la carte de
// l'Accueil, le mode console (lecture seule) et les gardes de texte. Cadre simulé : seul le contenu de l'écran compte.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../EspaceCadre", () => ({
  EspaceCadre: ({ titre, children }: { titre: string; children: React.ReactNode }) => (
    <div data-cadre="">
      <h1>{titre}</h1>
      {children}
    </div>
  ),
}));

import {
  calculerParcours,
  type ChoixEtape,
  type CleEtapeDemarrage,
  type EntreesParcours,
} from "@/features/apporteurs-reseau/demarrage/etapes";
import type { LectureDemarrage } from "@/features/apporteurs-reseau/demarrage/lecture";

import { CarteBienDemarrer } from "../demarrage/CarteBienDemarrer";
import { VueDemarrerV10 } from "../VueDemarrerV10";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const DOSSIER = { id: ID, prenom: "Camille" } as never;
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCd";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const CTX = { mode: "apporteur", id: ID, jeton: JETON, base: BASE } as const;
const CTX_CONSOLE = { mode: "console", id: ID, base: "/fr/admin/apporteurs/x/espace" } as const;
const noop = async () => {};
const ACTIONS = { cocher: noop, repondreGoogle: noop };

type Cases = Partial<Record<CleEtapeDemarrage, ChoixEtape>>;
const lecture = (
  o: Partial<EntreesParcours> & { cases?: Cases },
  extra: Partial<LectureDemarrage> = {},
): LectureDemarrage => ({
  parcours: calculerParcours({
    cases: {},
    photoFaite: false,
    pageFaite: false,
    range: false,
    ...o,
  }),
  premiereEntrepriseFaite: false,
  accord: "m",
  ...extra,
});

function rendre(
  l: LectureDemarrage | null,
  o: { ouvrir?: string | null; google?: boolean; kit?: boolean; console?: boolean } = {},
): string {
  const console_ = o.console === true;
  return renderToStaticMarkup(
    <VueDemarrerV10
      dossier={DOSSIER}
      lecture={l}
      contexte={console_ ? CTX_CONSOLE : CTX}
      ouvrir={o.ouvrir ?? null}
      googleOui={o.google === true}
      kitAllume={o.kit !== false}
      maintenant={new Date("2026-12-12T10:00:00Z")}
      actions={console_ ? null : ACTIONS}
      ranger={console_ ? null : noop}
      rouvrir={console_ ? null : noop}
    />,
  );
}

/** Un bouton de formulaire `name`/`value`, quel que soit l'ordre des attributs rendus par React. */
const bouton = (h: string, name: string, value: string): boolean =>
  new RegExp(
    `<button[^>]*\\bname="${name}"[^>]*\\bvalue="${value}"|<button[^>]*\\bvalue="${value}"[^>]*\\bname="${name}"`,
  ).test(h);

const LES_QUATRE = {
  photoFaite: true,
  pageFaite: true,
  cases: { carte: "fait", fiches: "fait" } as Cases,
};
const PARTOUT_TRANCHE: Cases = {
  carte: "fait",
  fiches: "fait",
  linkedin: "fait",
  facebook: "deja",
  google_business: "pas_pour_moi",
  instagram: "fait",
  tiktok: "pas_pour_moi",
};

describe("les 11 états de la maquette", () => {
  it("1 · zéro : « 0 étape sur 9 », la photo est la prochaine", () => {
    const h = rendre(lecture({}));
    expect(h).toContain("0 étape sur 9");
    expect(h).toContain('data-faites="0"');
    expect(h).toContain("Prochaine étape :");
    expect(h).toContain("Ma photo et mon profil");
  });

  it("2 · quatre sur neuf : LinkedIn est la prochaine étape", () => {
    const h = rendre(lecture(LES_QUATRE));
    expect(h).toContain("4 étapes sur 9");
    expect(h).toMatch(/Prochaine étape :[^]*LinkedIn : mon profil à jour/);
  });

  it("3 · sept sur neuf : Google Business est la prochaine", () => {
    const h = rendre(
      lecture({
        ...LES_QUATRE,
        cases: { ...LES_QUATRE.cases, linkedin: "fait", facebook: "fait", instagram: "deja" },
      }),
    );
    expect(h).toContain("7 étapes sur 9");
    expect(h).toMatch(/Prochaine étape :[^]*Ma fiche Google Business Profile/);
  });

  it("4 · « Pas pour moi » retire l'étape du total : quatre sur sept", () => {
    const h = rendre(
      lecture({
        ...LES_QUATRE,
        cases: { ...LES_QUATRE.cases, instagram: "pas_pour_moi", tiktok: "pas_pour_moi" },
      }),
    );
    expect(h).toContain("4 étapes sur 7");
    expect(h).toContain('data-etape="tiktok" data-etat="pas_pour_moi"');
  });

  it("5 · Google Business : la question précède le pas à pas ; « Non » et « Oui » sont des boutons de formulaire", () => {
    const h = rendre(lecture(LES_QUATRE), { ouvrir: "google_business" });
    expect(h).toContain(
      "Avez-vous une activité à votre nom qui reçoit des clients dans une zone ?",
    );
    expect(bouton(h, "reponse", "oui")).toBe(true);
    expect(bouton(h, "reponse", "non")).toBe(true);
    expect(h).not.toContain("Ouvrez business.google.com/add.");
  });

  it("5 bis · « Oui » ouvre le pas à pas de Google Business", () => {
    const h = rendre(lecture(LES_QUATRE), { ouvrir: "google_business", google: true });
    expect(h).toContain("Ouvrez business.google.com/add.");
    expect(h).toContain("Dernière vérification : décembre 2026.");
    expect(h).not.toContain('name="reponse"');
  });

  it("6 · six sur huit : une étape retirée, Instagram est la prochaine", () => {
    const h = rendre(
      lecture({
        ...LES_QUATRE,
        cases: {
          ...LES_QUATRE.cases,
          linkedin: "fait",
          facebook: "fait",
          google_business: "pas_pour_moi",
        },
      }),
    );
    expect(h).toContain("6 étapes sur 8");
    expect(h).toMatch(/Prochaine étape :[^]*Mon compte Instagram pro/);
  });

  it("7 · une étape dépliée : pas à pas, texte à copier, lien officiel en nouvel onglet, cases", () => {
    const h = rendre(lecture(LES_QUATRE), { ouvrir: "linkedin" });
    expect(h).toContain("Ouvrez votre profil LinkedIn.");
    expect(h).toContain("Titre proposé");
    expect(h).toContain("Collaborateur Axion-IA.com");
    expect(h).toContain('target="_blank"');
    expect(h).toContain('rel="noopener noreferrer"');
    expect(h).toContain("Où en êtes-vous ?");
    for (const v of ["fait", "annuler", "deja", "pas_pour_moi"])
      expect(bouton(h, "choix", v)).toBe(true);
    expect(h).toContain("J&#x27;en ai déjà un");
  });

  it("8 · tout fait : le cachet « Votre espace est prêt » et « Ranger le parcours », jamais « bravo »", () => {
    const h = rendre(lecture({ photoFaite: true, pageFaite: true, cases: PARTOUT_TRANCHE }));
    expect(h).toContain("Votre espace est prêt");
    expect(h).toContain("12 décembre 2026");
    expect(h).toContain("Ranger le parcours");
    expect(h).not.toMatch(/bravo|félicitations/i);
  });

  it("9 · rangé : la petite carte « Parcours terminé » et « Le rouvrir »", () => {
    const h = rendre(
      lecture({ photoFaite: true, pageFaite: true, cases: PARTOUT_TRANCHE, range: true }),
    );
    expect(h).toContain("Parcours terminé");
    expect(h).toContain("Le rouvrir");
    expect(h).not.toContain("Ranger le parcours");
  });

  it("10 · erreur de lecture : « Un problème est survenu. », « Réessayer », rien n'est perdu", () => {
    const h = rendre(null);
    expect(h).toContain("Un problème est survenu.");
    expect(h).toContain("Réessayer");
    expect(h).toContain("Rien n&#x27;a été perdu.");
    expect(h).toContain(`${BASE}/demarrer`);
  });

  it("11 · kit éteint : l'état « Images prêtes éteintes », aucun lien vers le kit", () => {
    const h = rendre(lecture(LES_QUATRE), { ouvrir: "linkedin", kit: false });
    expect(h).toContain("data-images-eteintes");
    expect(h).toContain("Les images prêtes arrivent bientôt.");
    expect(h).not.toContain("/supports/kit-reseaux");
    const allume = rendre(lecture(LES_QUATRE), { ouvrir: "linkedin", kit: true });
    expect(allume).toContain(`${BASE}/supports/kit-reseaux`);
  });
});

describe("la carte « Déclarer ma première entreprise » : à part, hors de l'anneau", () => {
  it("n'entre pas dans le total, et bascule quand une entreprise existe", () => {
    const a = rendre(lecture({}));
    expect(a).toContain('data-premiere-entreprise="a-faire"');
    expect(a).toContain(`${BASE}/entreprises#declarer`);
    expect(a).toContain("0 étape sur 9");
    const f = rendre(lecture({}, { premiereEntrepriseFaite: true }));
    expect(f).toContain('data-premiere-entreprise="faite"');
    expect(f).not.toContain("Déclarer une entreprise");
  });
});

describe("vue administrateur : lecture seule", () => {
  it("aucun formulaire, aucun bouton, aucun lien d'action ; la phrase de lecture seule", () => {
    for (const l of [
      lecture({}),
      lecture(LES_QUATRE),
      lecture({ photoFaite: true, pageFaite: true, cases: PARTOUT_TRANCHE }),
      lecture({ photoFaite: true, pageFaite: true, cases: PARTOUT_TRANCHE, range: true }),
    ]) {
      const h = rendre(l, { ouvrir: "linkedin", console: true });
      expect(h).not.toContain("<form");
      expect(h).not.toContain('type="submit"');
      expect(h).not.toContain(`${BASE}`);
      expect(h).toContain("lecture seule");
    }
  });
});

describe("la carte de l'Accueil", () => {
  it("anneau de 56 px, « n étapes sur N », prochaine étape, lien vers tout le parcours", () => {
    const p = lecture(LES_QUATRE).parcours;
    const h = renderToStaticMarkup(<CarteBienDemarrer parcours={p} base={BASE} />);
    expect(h).toContain("4 étapes sur 9");
    expect(h).toContain("LinkedIn : mon profil à jour");
    expect(h).toContain(`href="${BASE}/demarrer"`);
    expect(h).toContain('width="56"');
  });
  it("parcours rangé : aucune carte", () => {
    const p = lecture({
      photoFaite: true,
      pageFaite: true,
      cases: PARTOUT_TRANCHE,
      range: true,
    }).parcours;
    expect(renderToStaticMarkup(<CarteBienDemarrer parcours={p} base={BASE} />)).toBe("");
  });
});

describe("l'anneau est la seule exception : aucun autre décompte dans l'écran", () => {
  it("le rendu ne contient ni « il vous reste », ni « plus que », ni pourcentage, ni « ! »", () => {
    for (const l of [lecture({}), lecture(LES_QUATRE)]) {
      const texte = rendre(l, { ouvrir: "linkedin" })
        .replace(/<script[^]*?<\/script>/g, " ")
        .replace(/<[^>]+>/g, " ");
      expect(texte.match(/il vous reste|plus que|jours restants|\d+ ?%|!/i)).toBeNull();
      expect(texte).not.toMatch(/Axion-IA(?!\.com)/);
      expect(texte).not.toMatch(/Grenoble|depuis 2023|Aucun gain garanti|indépendant/i);
    }
  });
});
