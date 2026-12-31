// DS-8 (E-05b) : « Factures et relevés » du nouveau design. Argent : mêmes numéros, mêmes dates et mêmes liens
// que l'ancienne vue sur le même jeu ; aucun montant n'est calculé, il est lu de la vue ou absent.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import type {
  EspaceCommissionsVue,
  PieceVue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import type { ReleveDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";

import type { ContexteEspace } from "../../_vues/contexte";
import { VueFactures } from "../../_vues/VueFactures";
import { VueFacturesV10 } from "../VueFacturesV10";
import type { MontantsPieces } from "@/features/apporteurs-reseau/design-v10/montants-pieces";
import { ID, JETON, JEUX, JEU_MIXTE, VIDE } from "./commissions-jeux";

const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const APPORTEUR: ContexteEspace = { mode: "apporteur", id: ID, jeton: JETON, base: BASE };
const CONSOLE: ContexteEspace = {
  mode: "console",
  id: ID,
  base: "/fr/console/apporteurs/x/espace",
};
const DOSSIER = { id: ID, prenom: "Marie" };
const RELEVES: ReleveDeLEspace[] = [
  { numero: "REL-2026-11", periode: "2026-11", rang: 0 },
  { numero: "REL-2026-10", periode: "2026-10", rang: 1 },
] as unknown as ReleveDeLEspace[];

const v10 = (
  vue: EspaceCommissionsVue,
  o: {
    contexte?: ContexteEspace;
    releves?: readonly ReleveDeLEspace[];
    montants?: MontantsPieces;
  } = {},
) =>
  renderToStaticMarkup(
    <VueFacturesV10
      dossier={DOSSIER}
      contexte={o.contexte ?? APPORTEUR}
      vue={vue}
      releves={o.releves ?? []}
      montants={o.montants ?? new Map()}
    />,
  );
const ancienne = (vue: EspaceCommissionsVue, releves: readonly ReleveDeLEspace[] = []) =>
  renderToStaticMarkup(
    <VueFactures dossier={DOSSIER} contexte={APPORTEUR} vue={vue} releves={releves} />,
  );
const texte = (h: string) =>
  h
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
const numeros = (h: string) =>
  [...new Set(h.match(/(?:AXI-APP|AXI-AV)-\d{4}-\d{4}/g) ?? [])].sort();
const lienFactures = (h: string) =>
  // « Télécharger » du nouvel espace porte `?dl=1` : on compare les routes visées.
  [...h.matchAll(/href="([^"?]*\/factures\/[^"?]+)(?:\?dl=1)?"/g)].map((m) => m[1]).sort();
const sansCadre = (h: string) => h.slice(h.indexOf('id="contenu"'));

beforeEach(() => {
  process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
  process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED = "true";
  delete process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED;
});
afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED;
});

describe("mêmes pièces que l'ancienne vue, sur le même jeu", () => {
  it.each(Object.entries({ ...JEUX, mixte: JEU_MIXTE }))(
    "%s : mêmes numéros et mêmes liens",
    (_n, vue) => {
      expect(numeros(sansCadre(v10(vue)))).toEqual(numeros(sansCadre(ancienne(vue))));
      expect(lienFactures(sansCadre(v10(vue)))).toEqual(lienFactures(sansCadre(ancienne(vue))));
    },
  );

  it("mêmes dates que l'ancienne vue", () => {
    const t = texte(v10(JEUX["D-APP-03"]));
    expect(t).toContain("18 novembre 2026");
    expect(texte(ancienne(JEUX["D-APP-03"]))).toContain("18 novembre 2026");
  });

  it("mêmes relevés, mêmes liens de téléchargement", () => {
    const h = v10(VIDE, { releves: RELEVES });
    for (const r of RELEVES) expect(h).toContain(`${BASE}/releves/${r.numero}`);
    expect(texte(h)).toContain("Relevé de novembre 2026");
    expect(texte(h)).toContain("Relevé rectificatif n° 1 de octobre 2026");
    expect(texte(h)).toContain("n'est pas une facture");
  });
});

describe("une carte par pièce", () => {
  it("date, numéro, « Télécharger » vers la route existante", () => {
    const h = v10(JEUX["D-APP-03"]);
    expect(h).toContain(`href="${BASE}/factures/AXI-APP-2026-0014?dl=1"`);
    const t = texte(h);
    expect(t).toContain("AXI-APP-2026-0014");
    expect(t).toContain("Télécharger");
    expect(t).toContain("Mes factures");
  });

  it("facture avec avoir : montant, avoir à part, net — sans lire la vue", () => {
    const montants: MontantsPieces = new Map([
      [
        "AXI-APP-2026-0040",
        { genre: "facture", htCents: 50_000, avoirsHtCents: 20_000, netHtCents: 30_000 },
      ],
    ]);
    const t = texte(v10(JEUX["D-APP-08"], { montants })).replace(/\s/g, " ");
    expect(t).toContain("500,00 € hors taxes");
    expect(t).toContain("Avoirs déduits : 200,00 € hors taxes");
    expect(t).toContain("Net après avoirs : 300,00 € hors taxes");
  });

  it("sans avoir : un seul montant, aucun « net »", () => {
    const montants: MontantsPieces = new Map([
      [
        "AXI-APP-2026-0040",
        { genre: "facture", htCents: 50_000, avoirsHtCents: 0, netHtCents: 50_000 },
      ],
    ]);
    const t = texte(v10(JEUX["D-APP-08"], { montants })).replace(/\s/g, " ");
    expect(t).toContain("500,00 € hors taxes");
    expect(t).not.toMatch(/Avoirs déduits|Net après avoirs/);
  });

  it("totaux figés inconnus : aucun montant, même avec un virement à venir dans la vue", () => {
    expect(JEUX["D-APP-08"].virements).toHaveLength(1);
    expect(texte(v10(JEUX["D-APP-08"]))).not.toMatch(/€/);
  });

  it("pas de montant lisible : aucun « 0,00 € » par défaut", () => {
    const vue: EspaceCommissionsVue = {
      ...VIDE,
      pieces: [{ numero: "AXI-APP-2026-0099", genre: "facture", le: new Date("2026-11-01") }],
    };
    expect(texte(v10(vue))).not.toMatch(/0,00\s?€/);
  });

  it("un avoir sans date : ni « du », ni « undefined »", () => {
    const piece: PieceVue = { numero: "AXI-AV-2026-0002", genre: "avoir", le: null };
    const t = texte(v10({ ...VIDE, pieces: [piece] }));
    expect(t).toContain("AXI-AV-2026-0002");
    expect(t).not.toContain("undefined");
    expect(t).not.toMatch(/AXI-AV-2026-0002 du/);
  });

  it("lecture bornée : « Les plus anciennes ne sont pas affichées »", () => {
    const t = texte(v10({ ...JEUX["D-APP-03"], tronque: true }));
    expect(t).toContain("Les plus anciennes ne sont pas affichées");
  });
});

describe("états et accès", () => {
  it("état vide : « Aucune pièce pour l'instant »", () => {
    const t = texte(v10(VIDE));
    expect(t).toContain("Aucune pièce pour l'instant");
  });

  it("le titre est « Factures et relevés » et l'entrée active du menu est Mes commissions", () => {
    const h = v10(JEUX["D-APP-03"]);
    expect(texte(h)).toContain("Factures et relevés");
    expect(h).toMatch(/aria-current="page"[^>]*>[^<]*(<[^>]+>)*[^<]*Factures et relevés/);
    expect(h).not.toMatch(/aria-current="page"[^>]*>(?:[^<]|<[^/])*Mon compte/);
  });

  it("console : lecture seule, aucun lien de PDF ni jeton", () => {
    const h = v10(JEUX["D-APP-03"], { contexte: CONSOLE, releves: RELEVES });
    expect(h).not.toContain("/factures/AXI");
    expect(h).not.toContain("/releves/");
    expect(h).not.toContain(JETON);
    expect(h).not.toContain("<form");
    expect(texte(h)).toContain("AXI-APP-2026-0014");
  });

  it("remboursement : jamais « reprise », « prorata » ni « sans remboursement en cours »", () => {
    for (const vue of [...Object.values(JEUX), JEU_MIXTE, VIDE]) {
      const t = texte(sansCadre(v10(vue, { releves: RELEVES })));
      expect(t).not.toMatch(/\breprises?\b|prorata|sans remboursement en cours|\bReprendre/i);
    }
  });

  it("aucune carte de challenge, aucun texte interdit", () => {
    const t = texte(sansCadre(v10(JEU_MIXTE, { releves: RELEVES })));
    expect(t).not.toMatch(
      /Prime du mois|Présenter un contact|il vous reste|!|encore \d|Axion-IA(?!\.com)/,
    );
  });
});
