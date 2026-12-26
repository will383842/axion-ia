// Défauts relevés en ouvrant la console « Visibilité » dans un navigateur (essai, partie 1).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AnalytiqueHoraire } from "../_v2/AnalytiqueHoraire";
import { PagesTemoins } from "../_v2/PagesTemoins";
import { libelleErreurImport } from "../_v2/libelles-erreurs";
import { AlertesSeoEtats } from "../_v2/AlertesSeoEtats";
import { PlansDuSite } from "../_v2/PlansDuSite";
import { ControlesCi } from "../_v2/ControlesCi";
import { construireFeuxSante } from "@/server/seo-pilotage/lecture-unique/feux-sante";
import {
  NON_VERIFIE_DEPENSES,
  PREFIXE_PROBLEME_DEPENSE,
} from "@/server/seo-pilotage/ecran/aujourdhui";
import { RedirectionsEtRendu } from "../_v2/ReleveSondes";

describe("Heure par heure : la valeur et sa référence ne se collent pas", () => {
  it("« 7 j avant » passe à la ligne (sinon 3 puis 7 se lisent « 37 »)", () => {
    const actuel = {
      heure: "2026-03-10T13:00:00Z",
      hote: "axion-ia.com",
      requetes: 1,
      erreurs5xx: 3,
      erreurs404: 0,
      tauxHit: null,
      robots: {},
    };
    const html = renderToStaticMarkup(
      <AnalytiqueHoraire
        vue={{
          dernierSuccesLe: null,
          raison: null,
          lignes: [{ heure: actuel.heure, hote: actuel.hote, actuel, reference: null }],
        }}
      />,
    );
    expect(html).toMatch(/<span class="admin-meta-block block">7 j avant/);
  });
});

describe("Pages témoins : les régressions s'écrivent en français", () => {
  it("aucun nom de code (statut, robots, canonique, jsonld, titre_vide)", () => {
    const genres = ["statut", "robots", "canonique", "jsonld", "titre_vide"] as const;
    const html = renderToStaticMarkup(
      <PagesTemoins
        vue={{
          verifieLe: "2026-03-10T10:00:00Z",
          motif: "releve_fait",
          releveLe: "2026-03-10T10:00:00Z",
          comparees: 5,
          regressions: 5,
          illisibles: 0,
          exemples: genres.map((genre) => ({ chemin: `/fr/p-${genre.length}`, genre })),
        }}
      />,
    );
    expect(html).not.toMatch(/: (statut|robots|canonique|jsonld|titre_vide)</);
    for (const texte of [
      "la page ne répond plus normalement",
      "indexation interdite depuis la mise en ligne",
      "adresse de référence changée",
      "données structurées disparues",
      "titre vide",
    ])
      expect(html).toContain(texte);
  });
});

describe("Fiabilité des chiffres : l'erreur d'un chargement s'écrit en français", () => {
  it.each([
    ["quota", "quota de Google atteint"],
    ["refus", "accès refusé par Google"],
    ["identifiants_absents", "identifiants Google absents"],
    ["erreur", "échec de l'appel à Google"],
    ["incomplet", "réponse de Google incomplète"],
    ["exception", "panne pendant le chargement"],
    ["tables_absentes", "base pas encore à jour"],
    ["jour_invalide", "date demandée invalide"],
  ])("%s", (code, texte) => {
    expect(libelleErreurImport(code)).toBe(texte);
  });
  it("code inconnu : montré tel quel ; aucun : tiret", () => {
    expect(libelleErreurImport("autre_code")).toBe("autre_code");
    expect(libelleErreurImport(null)).toBe("—");
  });
});

vi.mock("@/server/actions/content-gen/marquer-alerte-seo", () => ({
  marquerAlerteSeoAction: vi.fn(),
}));

describe("Alertes envoyées : chaque alerte est datée", () => {
  it("date illisible : dite inconnue, la page ne tombe pas", () => {
    const html = renderToStaticMarkup(
      <AlertesSeoEtats
        lignes={[{ cle: "a", titre: "Essai", etat: "vue", renvois: 1, derniereLe: "abc" }]}
      />,
    );
    expect(html).toContain("date inconnue");
  });
  // `derniereLe` avance à chaque détection, même quand rien n'est envoyé (alerte réglée, fausse, ou tue 24 h).
  it("date de la dernière détection (pas « d'envoi »), heure de Paris", () => {
    const html = renderToStaticMarkup(
      <AlertesSeoEtats
        lignes={[
          {
            cle: "a",
            titre: "Import en échec",
            etat: "en_cours",
            renvois: 2,
            derniereLe: "2026-03-10T23:30:00Z",
          },
        ]}
      />,
    );
    expect(html).toContain("détectée le 11/03/2026");
    expect(html).not.toContain("dernier le");
  });
});

describe("Plans du site : dates au format français", () => {
  it("ni le relevé ni « 80 % vers le » en AAAA-MM-JJ", () => {
    const html = renderToStaticMarkup(
      <PlansDuSite
        vue={{
          leJour: "2026-03-10",
          lignes: [
            { chemin: "/s.xml", part: 0.5, palier: "ok", date80: "2026-09-01", constats: [] },
          ],
        }}
      />,
    );
    expect(html).toContain("10/03/2026");
    expect(html).toContain("01/09/2026");
    expect(html).not.toMatch(/2026-\d\d-\d\d/);
  });
});

describe("Contrôles automatiques : sans jargon", () => {
  it("éteint : ni drapeau, ni variable, ni « CI »", () => {
    const html = renderToStaticMarkup(<ControlesCi lignes={[]} />);
    expect(html).toContain("Contrôles automatiques et accessibilité");
    expect(html).toContain("la lecture de ces contrôles est éteinte");
    expect(html).not.toMatch(/drapeau|SEO_CONTROLES_CI|\bCI\b/);
  });
  it("passage lu : « version », pas « commit » ni « release »", () => {
    const html = renderToStaticMarkup(
      <ControlesCi
        lignes={[
          {
            cle: "axe",
            titre: "Accessibilité",
            etat: "ok",
            date: "2026-03-10T10:00:00Z",
            sha: "abcdef1",
            constat: "Réussi.",
          },
        ]}
      />,
    );
    expect(html).toContain("version abcdef1");
    expect(html).not.toContain("commit");
  });
});

describe("Feu « Écarts » : un inventaire lu n'est pas « pas encore de relevé réussi »", () => {
  const vue = {
    problemes: [],
    nonVerifie: [],
    taches: { etat: "indisponible" as const },
  } as unknown as Parameters<typeof construireFeuxSante>[0];
  const feu = (ecartsIndexables: number) =>
    construireFeuxSante(vue, "2026-03-10T12:00:00Z", {
      total: 3,
      suivies: 3,
      parFamille: [],
      horsListeInspectees: null,
      aClasser: 0,
      controlees: 3,
      ecartsIndexables,
      attenteIndexables: 0,
      majLe: "2026-03-10",
    }).find((f) => f.cle === "ecarts");
  it.each([0, 2])("%i écart(s) : le pied donne le jour de l'inventaire", (n) => {
    expect(feu(n)?.pied).toBe("Inventaire du 10/03/2026");
  });
});

describe("Feu « Dépenses » : un plafond approché a bien été lu", () => {
  const feu = (nonVerifie: string[], problemes: unknown[]) =>
    construireFeuxSante(
      { problemes, nonVerifie, taches: { etat: "indisponible" } } as unknown as Parameters<
        typeof construireFeuxSante
      >[0],
      "2026-03-10T12:00:00Z",
    ).find((f) => f.cle === "depenses");
  const probleme = { id: `${PREFIXE_PROBLEME_DEPENSE}x`, gravite: "alerte", titre: "Plafond" };
  it("en alerte : « Relevé du mois en cours lu. »", () => {
    expect(feu([], [probleme])).toMatchObject({
      etat: "alerte",
      pied: "Relevé du mois en cours lu.",
    });
  });
  it("dépense illisible : aucun pied rassurant", () => {
    const f = feu([NON_VERIFIE_DEPENSES], []);
    expect(f?.etat).toBe("indisponible");
    expect(f?.pied).toBeUndefined();
  });
});

describe("Redirections en écart : l'accord au singulier", () => {
  it("1 contrôlée, 1 non lue", () => {
    const html = renderToStaticMarkup(
      <RedirectionsEtRendu
        releve={{
          redirections: {
            releveLe: "2026-03-10T10:00:00Z",
            controlees: 1,
            nonLues: 1,
            totalEcarts: 0,
            ecarts: [],
          },
          gabarits: null,
        }}
      />,
    );
    expect(html.replace(/<!-- -->/g, "")).toContain("1 contrôlée, 1 non lue.");
  });
});
