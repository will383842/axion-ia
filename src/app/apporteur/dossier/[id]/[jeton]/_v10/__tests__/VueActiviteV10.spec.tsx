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
import { ID, JETON, vueActivite, vueVide } from "./jeux-activite";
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
  contexte?: ContexteEspace;
  vide?: boolean;
};

function rendre(o: Options = {}): string {
  const periode = o.periode ?? "6";
  const n = periode === "tout" ? 10 : Number(periode);
  return renderToStaticMarkup(
    <VueActiviteV10
      dossier={DOSSIER}
      contexte={o.contexte ?? APPORTEUR}
      vue={o.vide ? vueVide(n) : vueActivite(n)}
      periode={periode}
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
      ["Déclarées", e.declarees],
      ["Protégées", e.validees],
      ["Ont acheté", e.reglees],
      ["Versées", e.versees],
    ] as const) {
      expect(nouveau, libelle).toMatch(new RegExp(`${valeur} ${libelle}`));
    }
  });
});

describe("chaque chiffre a sa définition", () => {
  it.each(["3", "6", "12", "tout"] as const)("période %s : repli et cinq phrases", (periode) => {
    const t = texte(rendre({ periode }));
    expect(t).toContain("Que comptent ces chiffres ?");
    for (const phrase of Object.values(TEXTES_ACTIVITE.definitions)) expect(t).toContain(phrase);
  });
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
      periode="6"
      arriveeLe={null}
    />,
  );
  const t = texte(html);

  it("déclarées 4, protégées 3, ont acheté 2, versé 360 € HT (300 + 150 + 30 - 120)", () => {
    expect(t).toMatch(/4 Déclarées 3 Protégées 2 Ont acheté 1 Versées/);
    expect(t).toMatch(/Versé sur 6 mois 360 € HT/);
    expect(t).not.toMatch(/Rendez-vous tenus|Réglées|Validées/);
  });
  it("le montant est dit hors taxes, primes comprises, déductions faites", () => {
    expect(TEXTES_ACTIVITE.definitions.commissions).toMatch(
      /primes.*hors taxes.*déductions faites/,
    );
  });
});

describe("sélecteur de période", () => {
  it("quatre liens ?periode=, celui de la période porte aria-current", () => {
    const h = rendre({ periode: "12" });
    for (const p of ["3", "6", "12", "tout"]) expect(h).toContain(`${BASE}/stats?periode=${p}`);
    const lien = new RegExp(`<a[^>]*href="${BASE}/stats\\?periode=12"[^>]*>`).exec(h)?.[0] ?? "";
    expect(lien).toContain('aria-current="true"');
    expect(texte(h)).toContain("Tout");
  });
  it("aucune mise en regard avec la période d'avant", () => {
    const h = rendre();
    expect(h).not.toContain("avant=1");
    expect(texte(h)).not.toMatch(/mois d'avant|par rapport/);
  });
});

describe("blocs", () => {
  it("un seul grand montant, et ni entreprises par mois ni bloc répété", () => {
    const h = rendre();
    expect(h.match(/data-taille="geant"/g)).toHaveLength(1);
    expect(texte(h)).not.toMatch(/Entreprises déclarées par mois|Ce que vous avez construit/);
    expect(texte(h)).not.toContain("%");
    expect(attributsTextuels(h)).not.toContain("%");
  });
  it("par mois : debout jusqu'à trois mois, couchées au-delà, chaque montant écrit", () => {
    expect(rendre({ periode: "3" })).toContain("repeat(3, minmax(0, 1fr))");
    const h = rendre({ periode: "6" });
    expect(h).not.toContain("repeat(");
    expect(texte(h)).toContain("1 000 € HT");
  });
  it("par type de prestation : libellé, montant et nombre de versements", () => {
    const t = texte(rendre());
    expect(t).toMatch(/2 500 € HT 1 versement/);
    expect(t).toMatch(/1 000 € HT 1 versement/);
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
  it("rien sur la période : la période reste, « Tout voir »", () => {
    const h = rendre({ vide: true });
    expect(texte(h)).toContain("Rien sur 6 mois");
    expect(texte(h)).toContain("Tout voir");
    expect(h).toContain(`${BASE}/stats?periode=3`);
    expect(texte(h)).not.toContain("0 €");
  });
  it("depuis le début et rien : état vide avec l'action de déclarer", () => {
    const h = rendre({ vide: true, periode: "tout" });
    expect(texte(h)).toContain("Vos chiffres apparaîtront ici");
    expect(h).toContain(`${BASE}/entreprises`);
    expect(h).not.toContain("stats?periode=");
  });
  it("aucune activité depuis l'arrivée : état vide complet même sur 6 mois (M1)", () => {
    const h = rendre({ vide: true, jamaisRien: true });
    expect(texte(h)).toContain("Vos chiffres apparaîtront ici");
    expect(texte(h)).not.toContain("Rien sur");
  });
  it("une seule vente : le singulier", () => {
    const t = texte(rendre({ periode: "3" }));
    expect(t).not.toMatch(/\b1 ventes\b|\b1 déclarées\b|\b1 versements\b/);
  });
  it("lecture tronquée : la phrase le dit", () => {
    const vue = { ...vueActivite(6), tronque: true };
    const h = renderToStaticMarkup(
      <VueActiviteV10
        dossier={DOSSIER}
        contexte={APPORTEUR}
        vue={vue}
        periode="6"
        arriveeLe={null}
      />,
    );
    expect(texte(h)).toContain("Les 1 000 dernières lignes seulement");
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
    expect(attributsTextuels(rendre({ periode: "tout" }))).not.toMatch(re);
  });
  it("aucune comparaison avec d'autres apporteurs", () => {
    expect(texte(rendre({ periode: "tout" }))).not.toMatch(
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
