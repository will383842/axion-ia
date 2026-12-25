/**
 * Finition des vues v2027 « fiche d'accompagnement » et « fiche de formation » : titres sans saut, dates à l'heure de
 * Paris, titre de page propre, et règles d'habillage des composants partagés (lues dans les feuilles).
 */
import { readFileSync } from "node:fs";
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/qualiopi/trainers/mission-formateur", () => ({
  LIBELLE_STATUT_MISSION: {},
  MOTIF_REFUS_MIN: 10,
}));
vi.mock("@/components/espace-formateur/MissionReponseForm", () => ({
  MissionReponseForm: () => null,
}));

import { Suivi2027 } from "../seances/[id]/_v2027/Suivi";
import { Formation2027 } from "../sessions/[id]/_v2027/Formation";

const feuille = (f: string) =>
  readFileSync(`public/refonte/pages/${f}.css`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const niveaux = (html: string) => [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));

describe("fiche d'un accompagnement", () => {
  const html = renderToStaticMarkup(
    <Suivi2027
      titre="Collaborateur · Optimisation du poste"
      beneficiaireNom={null}
      beneficiaireEntreprise={null}
      dateLisible="18 janvier 2027"
      etapes={{ cartographie: false, optimisations: 0, plan: false, comptesRendus: 0, journaux: 0 }}
    >
      {/* L'éditeur commence ses blocs par un h3. */}
      <h3>Ajouter une optimisation</h3>
    </Suivi2027>,
  );
  it("h1, h2, h3 : aucun saut de niveau", () => {
    expect(niveaux(html)).toEqual([1, 2, 3]);
  });
  it("le point médian du titre ne peut pas commencer une ligne", () => {
    expect(html).toContain("Collaborateur\u00a0· Optimisation");
  });
  it("champs à contour visible, intitulés de colonne à 16 px", () => {
    const css = feuille("formateur-suivi");
    expect(css).toMatch(/\.fd-editeur select,[^{]*\{[^}]*--color-border-field/);
    expect(css).toMatch(/\.fd-editeur label \{[^}]*font-size: 1rem/);
  });
});

describe("fiche d'une formation", () => {
  const session = {
    id: "s1",
    numero: "S-1",
    titreSession: "IA en entreprise",
    statut: "planifiee",
    role: "principal",
    modalite: "presentiel",
    // 0 h 30 à Paris le 19 janvier : encore le 18 en UTC.
    dateDebut: new Date("2027-01-18T23:30:00Z"),
    dateFin: new Date("2027-01-20T16:00:00Z"),
    lieuSalle: null,
    lieuVisioUrl: null,
    consignesAcces: null,
    dureeReelleHeures: null,
    peutCloturerEmargement: true,
    convocationJ7EnvoyeeAt: null,
    inscrits: [],
  } as unknown as ComponentProps<typeof Formation2027>["session"];
  const rendre = (plus: object = {}) =>
    renderToStaticMarkup(
      <Formation2027
        session={{ ...session, ...plus }}
        horaires={null}
        lieu="2 rue de l'Essai, Lyon"
        contact={null}
        effectif="8"
        mission={null}
        refusLibre={false}
        pageMission={false}
        sessionAVenir
        kit={null}
        demandeContresignature={null}
        finFormation={null}
        evaluation={null}
        emargement={null}
        releve={null}
      />,
    );
  const html = rendre();
  it("dates, lieu et rôle : dits une seule fois, dans le bandeau", () => {
    expect(html.match(/mardi 19 janvier 2027/g)).toHaveLength(1);
    expect(html.match(/rue de l&#x27;Essai/g)).toHaveLength(1);
    expect(html.match(/Votre rôle/g)).toHaveLength(1);
    expect(html).not.toContain("en tant que");
  });
  it("à distance : « Pour se connecter » ; le droit de clôture reste dit quand il manque", () => {
    expect(html).toContain("Pour arriver et entrer");
    expect(html).not.toContain("clôturer");
    const loin = rendre({ modalite: "distanciel", peutCloturerEmargement: false });
    expect(loin).toContain("Pour se connecter");
    expect(loin).not.toContain("Pour arriver et entrer");
    expect(loin).toContain("Seul le formateur principal peut clôturer");
  });
  it("les dates écrites suivent l'heure de Paris, comme le feuillet", () => {
    expect(html).toContain("mardi 19 janvier 2027");
    expect(html).not.toContain("lundi 18 janvier 2027");
  });
  it("un seul h1, aucun saut de niveau", () => {
    expect(niveaux(html)).toEqual([1, 2, 2, 2]);
  });
  it("émargement et relevé : boutons terre cuite, cibles de 44 px", () => {
    const css = feuille("formateur-formation");
    expect(css).toMatch(/\.fn-feuille button \{[^}]*min-height: 44px/);
    expect(css).toMatch(
      /\.fn-feuille button:is\(\.bg-neutral-900, \.bg-mocha\) \{[^}]*background: var\(--color-terracotta\)/,
    );
    // Les classes visées sont bien celles des boutons d'action des composants partagés.
    const lire = (f: string) => readFileSync(`src/components/espace-formateur/${f}.tsx`, "utf8");
    expect(lire("EmargementGroupe")).toContain("bg-neutral-900");
    expect(lire("SignatureDocument")).toContain("bg-mocha");
  });
});

describe("titre des pages et noindex", () => {
  it.each(["seances", "sessions"])("%s/[id] : une seule marque, noindex", (d) => {
    const src = readFileSync(`src/app/[locale]/espace-formateur/${d}/[id]/page.tsx`, "utf8");
    const titre = /title: \{ absolute: "([^"]+)" \}/.exec(src)?.[1] ?? "";
    expect(titre.match(/Axion-IA\.com/g)).toHaveLength(1);
    expect(src).toContain("robots: { index: false, follow: false }");
  });
});

it("aucune couleur en dur dans les feuilles de ces pages", () => {
  for (const f of ["formateur-mission", "formateur-suivi", "formateur-formation"])
    expect(feuille(f), f).not.toMatch(/#[0-9a-f]{3,8}\b(?!["\]])|rgba?\(/i);
});
