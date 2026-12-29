// DS-10 (E-03) : « Mon activité » du nouveau design. Mêmes totaux que l'ancienne page sur le même jeu,
// aucun pourcentage, aucune comparaison entre apporteurs, tableaux équivalents, deux contextes.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { INTERDITS_V10_TEXTES } from "./interdits";
import { ID, JETON, vueActivite, vueAvant, vueVide } from "./jeux-activite";
import {
  assemblerStats,
  type CommissionStat,
  type PresentationStat,
} from "@/features/apporteurs-reseau/stats-espace";

import { VueStats } from "../../_vues/VueStats";
import type { ContexteEspace } from "../../_vues/contexte";
import { VueActiviteV10 } from "../VueActiviteV10";
import { TEXTES_ACTIVITE } from "../textes-v10/activite";

const RACINE = join(process.cwd(), "src/app/apporteur/dossier/[id]/[jeton]/_v10");
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const APPORTEUR: ContexteEspace = { mode: "apporteur", id: ID, jeton: JETON, base: BASE };
const CONSOLE: ContexteEspace = {
  mode: "console",
  id: ID,
  base: "/fr/console/apporteurs/x/espace",
};
const DOSSIER = { id: ID, prenom: "Marie" };

type Options = {
  jamaisRien?: boolean;
  periode?: "3" | "6" | "12" | "tout";
  avant?: boolean;
  contexte?: ContexteEspace;
  vide?: boolean;
  sansAvant?: boolean;
};

function rendre(o: Options = {}): string {
  const periode = o.periode ?? "6";
  const n = periode === "tout" ? 10 : Number(periode);
  return renderToStaticMarkup(
    <VueActiviteV10
      dossier={DOSSIER}
      contexte={o.contexte ?? APPORTEUR}
      vue={o.vide ? vueVide(n) : vueActivite(n)}
      vueAvant={o.sansAvant || periode === "tout" ? null : vueAvant(n)}
      periode={periode}
      avant={o.avant ?? false}
      arriveeLe={new Date("2026-03-14T10:00:00Z")}
      jamaisRien={o.jamaisRien ?? false}
    />,
  );
}
const texte = (h: string) =>
  h
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
const attributsTextuels = (h: string) =>
  [...h.matchAll(/(?:aria-label|title|placeholder)="([^"]*)"/g)].map((m) => m[1]).join(" ");

describe("mêmes totaux que l'ancienne page", () => {
  it.each([3, 6, 12])("%i mois : déclarées, validées, réglées et versé", (n) => {
    const vue = vueActivite(n);
    const ancien = texte(
      renderToStaticMarkup(
        <VueStats dossier={DOSSIER} contexte={APPORTEUR} vue={vue} periode={n as 3 | 6 | 12} />,
      ),
    );
    const nouveau = texte(rendre({ periode: String(n) as "3" | "6" | "12" }));
    // L'ancienne page écrit « 3 500,00 € » ; la nouvelle « 3 500 € HT » : même valeur.
    const euros = (c: number) =>
      (c / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 }).replace(/\s/g, " ");
    expect(ancien).toContain(
      (vue.verseCentsPeriode / 100)
        .toLocaleString("fr-FR", { minimumFractionDigits: 2 })
        .replace(/\s/g, " "),
    );
    expect(nouveau).toContain(`${euros(vue.verseCentsPeriode)} € HT`);
    const e = vue.entonnoir;
    for (const [libelle, valeur] of [
      ["Entreprises déclarées", e.declarees],
      ["Entreprises validées", e.validees],
      ["Entreprises ayant acheté", e.reglees],
    ] as const) {
      expect(nouveau, libelle).toMatch(new RegExp(`${valeur} ${libelle}`));
    }
  });
});

describe("chaque chiffre a sa définition", () => {
  it.each(["3", "6", "12", "tout"] as const)(
    "période %s : quatre cartes, quatre phrases",
    (periode) => {
      const h = rendre({ periode });
      const cartes = [...h.matchAll(/<li data-chiffre-cle[\s\S]*?<\/li>/g)].map((m) => texte(m[0]));
      const d = TEXTES_ACTIVITE.definitions;
      const attendues = [d.declarees, d.rendezVous, d.ventes, d.commissions];
      expect(cartes).toHaveLength(attendues.length);
      attendues.forEach((phrase, i) => expect(cartes[i]).toContain(phrase));
    },
  );
  it("« Ventes » seul n'est plus un libellé", () => {
    expect(texte(rendre())).not.toMatch(/\bVentes\b/);
  });
});

describe("les définitions disent ce que le calcul compte", () => {
  const JOUR = new Date("2026-11-20T10:00:00Z");
  const ligne = (o: Partial<CommissionStat>): CommissionStat => ({
    presentationId: "e1",
    presentationApporteurId: ID,
    parrainage: false,
    activite: "audit",
    palier: null,
    montantCents: 30_000,
    statut: "versee",
    verseeAt: JOUR,
    releveMois: "2026-11",
    ...o,
  });
  const pres = (id: string): PresentationStat => ({
    id,
    recueAt: new Date("2026-10-05T10:00:00Z"),
    statut: "confirmee",
    confirmeeAt: new Date("2026-10-10T10:00:00Z"),
  });
  // Trois entreprises validées, deux achats réglés, une seule commission versée : aucun chiffre égal.
  const vue = assemblerStats(
    ID,
    new Date("2026-12-10T10:00:00Z"),
    6,
    [pres("e1"), pres("e2"), pres("e3"), { ...pres("e4"), statut: "reservee", confirmeeAt: null }],
    [],
    [
      ligne({}),
      ligne({ presentationId: "e2", statut: "due", verseeAt: null, releveMois: null }),
      ligne({ presentationId: null, activite: "prime_challenge", montantCents: 15_000 }),
      ligne({
        presentationId: "f",
        presentationApporteurId: "autre",
        parrainage: true,
        montantCents: 3_000,
      }),
      ligne({ activite: "reprise", statut: "reprise", montantCents: -12_000 }),
    ],
    false,
  );
  const html = renderToStaticMarkup(
    <VueActiviteV10
      dossier={DOSSIER}
      contexte={APPORTEUR}
      vue={vue}
      vueAvant={null}
      periode="6"
      avant={false}
      arriveeLe={null}
    />,
  );
  const t = texte(html);

  it("déclarées 4, validées 3, ayant acheté 2, versé 360 € HT (300 + 150 + 30 - 120)", () => {
    expect(t).toContain("4 Entreprises déclarées");
    expect(t).toContain("3 Entreprises validées");
    expect(t).toContain("2 Entreprises ayant acheté");
    expect(t).toContain("360 € HT Commissions versées");
  });
  it("le chemin dit les mêmes chiffres, avec les mêmes mots", () => {
    expect(t).toMatch(/4 Déclarées 3 Protégées 2 Ayant acheté 1 Versées/);
    expect(t).not.toMatch(/Rendez-vous tenus|Réglées/);
  });
  it("le montant est dit hors taxes, primes comprises, déductions faites", () => {
    expect(TEXTES_ACTIVITE.definitions.commissions).toMatch(
      /primes.*hors taxes.*déductions faites/,
    );
  });
  it("les cartes sont sur une colonne au téléphone", () => {
    expect(html).toMatch(/grid-cols-1 [^"]*sm:grid-cols-2 xl:grid-cols-4/);
  });
});

describe("sélecteur de période", () => {
  it("quatre liens ?periode=, celui de la période porte aria-current", () => {
    const h = rendre({ periode: "12" });
    for (const p of ["3", "6", "12", "tout"]) expect(h).toContain(`${BASE}/stats?periode=${p}`);
    const lien = new RegExp(`<a[^>]*href="${BASE}/stats\\?periode=12"[^>]*>`).exec(h)?.[0] ?? "";
    expect(lien).toContain('aria-current="true"');
    expect(texte(h)).toContain("Depuis le début");
  });
  it("grille 2 × 2 sous 420 px", () => {
    expect(rendre()).toMatch(/grid-cols-2[^"]*min-\[420px\]:flex/);
  });
  it("la période choisie ne perd pas « les mois d'avant »", () => {
    expect(rendre({ avant: true })).toContain(`${BASE}/stats?periode=3&amp;avant=1`);
  });
});

describe("chiffres clés et tendance PERSONNELLE en nombre", () => {
  it("dit l'écart en nombre, jamais en pourcentage", () => {
    const vue = vueActivite(6);
    const avant = vueAvant(6);
    const ecart = vue.entonnoir.declarees - avant.entonnoir.declarees;
    const t = texte(rendre());
    expect(t).toContain(`+${ecart} par rapport aux 6 mois d'avant`);
    expect(t).not.toContain("%");
    expect(attributsTextuels(rendre())).not.toContain("%");
  });
  it("un écart d'argent se dit en euros hors taxes", () => {
    expect(texte(rendre())).toMatch(/\+3\s500 € par rapport aux 6 mois d'avant/);
  });
  it("un recul s'écrit avec le signe moins, une égalité en toutes lettres", () => {
    const t = texte(rendre({ periode: "3" }));
    expect(t).toMatch(
      /(?:\+|−)\d[^ ]* par rapport aux 3 mois d'avant|Autant que sur les 3 mois d'avant/,
    );
  });
  it("sans fenêtre d'avant (période « depuis le début »), « depuis votre arrivée en mars »", () => {
    const t = texte(rendre({ periode: "tout" }));
    expect(t).toContain("depuis votre arrivée en mars");
    expect(t).not.toContain("par rapport aux");
  });
  it("une icône et au moins une sparkline par jeu de chiffres clés", () => {
    const h = rendre();
    expect(h.match(/data-chiffre-cle/g)?.length).toBe(4);
    expect(h).toContain('data-sparkline=""');
  });
});

describe("graphiques", () => {
  it("commissions en aire, déclarées en barres, chacun avec son tableau", () => {
    const h = rendre();
    expect(texte(h)).toContain("Commissions versées par mois");
    expect(texte(h)).toContain("Entreprises déclarées par mois");
    expect(h.match(/Voir les chiffres en tableau/g)?.length).toBeGreaterThanOrEqual(2);
    expect(h.match(/<details/g)?.length).toBeGreaterThanOrEqual(2);
  });
  it("« Afficher les mois d'avant » : pointillé seulement quand ?avant=1", () => {
    const sans = rendre();
    const avec = rendre({ avant: true });
    expect(texte(sans)).toContain("Afficher les mois d'avant");
    expect(sans).toContain(`${BASE}/stats?periode=6&amp;avant=1`);
    expect(sans).not.toContain('stroke-dasharray="1 7"');
    expect(avec).toContain('stroke-dasharray="1 7"');
    expect(texte(avec)).toContain("Masquer les mois d'avant");
  });
  it("la période « depuis le début » n'offre pas les mois d'avant", () => {
    expect(texte(rendre({ periode: "tout" }))).not.toContain("mois d'avant");
  });
  it("anneau « Par type de prestation » : total au centre, valeurs et non pourcentages", () => {
    const h = rendre();
    const t = texte(h);
    expect(t).toContain("Par type de prestation");
    expect(t).toContain("3 500 € HT");
    expect(h).toContain("data-centre");
  });
  it("entonnoir « Le chemin de vos entreprises » et bloc sombre « Ce que vous avez construit »", () => {
    const h = rendre();
    const t = texte(h);
    expect(t).toContain("Le chemin de vos entreprises");
    expect(h).toContain("data-etape");
    expect(t).toContain("Ce que vous avez construit");
    expect(h).toMatch(/data-bloc-sombre[^>]*bg-mocha|bg-mocha[^>]*data-bloc-sombre/);
  });
  it("jalons : l'arrivée est une date de fait", () => {
    const t = texte(rendre());
    expect(t).toContain("Mes jalons");
    expect(t).toContain("Vous avez rejoint Axion-IA.com");
    expect(t).toContain("14 mars 2026");
  });
  it("ne rend ni « D'où viennent vos ventes » (aucune donnée) ni Prime du mois", () => {
    const t = texte(rendre());
    expect(t).not.toContain("D'où viennent");
    expect(t).not.toContain("Prime du mois");
  });
});

describe("états", () => {
  it("jamais de chiffres sur la période : phrase et lien vers une période plus longue", () => {
    const t = texte(rendre({ vide: true }));
    expect(t).toContain("Rien sur ces 6 mois. Choisissez une période plus longue.");
    expect(t).not.toContain("0 €");
  });
  it("depuis le début et rien : état vide illustré avec l'action de déclarer", () => {
    const h = rendre({ vide: true, periode: "tout" });
    expect(texte(h)).toContain("Vos premiers chiffres apparaîtront ici");
    expect(h).toContain(`${BASE}/entreprises`);
  });
  it("aucune activité depuis l'arrivée : état vide complet même sur 6 mois (M1)", () => {
    const h = rendre({ vide: true, jamaisRien: true });
    expect(texte(h)).toContain("Vos premiers chiffres apparaîtront ici");
    expect(texte(h)).not.toContain("Choisissez une période plus longue");
  });
  it("une seule vente : le singulier", () => {
    const t = texte(rendre({ periode: "3" }));
    expect(t).not.toMatch(/\b1 ventes\b|\b1 déclarées\b/);
  });
  it("lecture tronquée : la phrase le dit", () => {
    const vue = { ...vueActivite(6), tronque: true };
    const h = renderToStaticMarkup(
      <VueActiviteV10
        dossier={DOSSIER}
        contexte={APPORTEUR}
        vue={vue}
        vueAvant={null}
        periode="6"
        avant={false}
        arriveeLe={null}
      />,
    );
    expect(texte(h)).toContain("Les 1 000 dernières lignes sont montrées.");
  });
});

describe("mode console (lecture seule)", () => {
  it("aucun jeton, liens sous la base de la console, aucun appel à déclarer", () => {
    const h = rendre({ contexte: CONSOLE, vide: true, periode: "tout" });
    expect(h).not.toContain(JETON);
    expect(h).not.toContain("Déclarer une entreprise");
    expect(h).not.toMatch(/<form/);
    expect(rendre({ contexte: CONSOLE })).toContain(
      "/fr/console/apporteurs/x/espace/stats?periode=3",
    );
  });
});

describe("règles du nouveau design", () => {
  const textes = JSON.stringify(TEXTES_ACTIVITE);
  it.each(INTERDITS_V10_TEXTES)("aucun %s dans les textes ni le rendu", (_nom, re) => {
    expect(textes).not.toMatch(re);
    expect(texte(rendre())).not.toMatch(re);
    expect(attributsTextuels(rendre({ avant: true }))).not.toMatch(re);
  });
  it("aucune comparaison avec d'autres apporteurs", () => {
    expect(texte(rendre({ avant: true }))).not.toMatch(
      /classement|autres apporteurs|moyenne|objectif|meilleur|palmar|\brang\b/i,
    );
  });
  it("aucun JavaScript client", () => {
    for (const f of ["VueActiviteV10.tsx", "PageActiviteV10.tsx", "textes-v10/activite.ts"]) {
      const src = readFileSync(join(RACINE, f), "utf8");
      expect(src).not.toMatch(/^\s*["']use client["']/m);
    }
  });
  it("aucun texte sous 16 px hors graphiques", () => {
    const src = readFileSync(join(RACINE, "VueActiviteV10.tsx"), "utf8");
    expect(src).not.toMatch(/text-\[(?:[0-9]|1[0-5])px\]/);
  });
});
