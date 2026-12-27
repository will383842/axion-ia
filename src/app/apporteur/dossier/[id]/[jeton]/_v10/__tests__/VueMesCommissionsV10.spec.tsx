// DS-7 (E-05) : « Mes commissions » du nouveau design et « Pourquoi ce montant ? ». Argent : chaque
// montant rendu doit être CELUI de l'ancienne vue sur le même jeu ; rien n'est recalculé à l'écran.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import type { EspaceCommissionsVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import { VueMesCommissions } from "../../_vues/VueMesCommissions";
import type { ContexteEspace } from "../../_vues/contexte";
import { VueMesCommissionsV10 } from "../VueMesCommissionsV10";
import { ID, JETON, JEUX, JEU_MIXTE, VIDE } from "./commissions-jeux";

const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const APPORTEUR: ContexteEspace = { mode: "apporteur", id: ID, jeton: JETON, base: BASE };
const CONSOLE: ContexteEspace = {
  mode: "console",
  id: ID,
  base: "/fr/console/apporteurs/x/espace",
};
const DOSSIER = { id: ID, prenom: "Marie" };

function v10(
  vue: EspaceCommissionsVue,
  o: { contexte?: ContexteEspace; sousContrat?: boolean; releves?: never[] } = {},
) {
  return renderToStaticMarkup(
    <VueMesCommissionsV10
      dossier={DOSSIER}
      contexte={o.contexte ?? APPORTEUR}
      vue={vue}
      releves={o.releves ?? []}
      sousContrat={o.sousContrat ?? true}
    />,
  );
}
function ancienne(vue: EspaceCommissionsVue) {
  return renderToStaticMarkup(
    <VueMesCommissions dossier={DOSSIER} contexte={APPORTEUR} vue={vue} releves={[]} sousContrat />,
  );
}
const texte = (h: string) =>
  h
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
/** Tous les montants « 500,00 € », espaces normalisés, sans doublon. */
const montants = (h: string): string[] =>
  [
    ...new Set(
      (texte(h).match(/(?<!\d)\d{1,3}(?:[\s\u202f\u00a0]\d{3})*,\d{2}\s?€/g) ?? []).map((m) =>
        m.replace(/[\s\u202f\u00a0]/g, ""),
      ),
    ),
  ].sort();
/** Le tiroir « Pourquoi ce montant ? » : le contenu de chaque <details>. */
const tiroirs = (h: string): string[] =>
  [...h.matchAll(/<details[^>]*>[\s\S]*?<\/details>/g)]
    .map((m) => m[0])
    .filter((d) => d.includes("Pourquoi ce montant ?"));
const sansCadre = (h: string) => h.slice(h.indexOf('id="contenu"'));

beforeEach(() => {
  process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
  process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED = "true";
  process.env.APPORTEUR_MES_COMMISSIONS_ENABLED = "true";
  delete process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED;
});
afterEach(() => {
  for (const k of [
    "APPORTEUR_ESPACE_V10_ENABLED",
    "APPORTEUR_SUPPORTS_FICHES_ENABLED",
    "APPORTEUR_MES_COMMISSIONS_ENABLED",
    "APPORTEUR_CHALLENGES_ESPACE_ENABLED",
  ])
    delete process.env[k];
});

describe("sous-onglets", () => {
  it("quatre onglets dans l'ordre de la maquette, « Prime du mois » absent, un seul actif", () => {
    const h = v10(JEU_MIXTE);
    const nav = h.slice(h.indexOf('aria-label="Dans cette rubrique"'));
    const libelles = [...nav.slice(0, nav.indexOf("</nav>")).matchAll(/>([^<>]+)<\/a>/g)].map(
      (m) => m[1],
    );
    expect(libelles).toEqual(["À venir et versé", "Mon activité", "Factures et relevés", "Grille"]);
    expect(h).not.toContain("Prime du mois");
    expect(nav.slice(0, nav.indexOf("</nav>")).match(/aria-current="page"/g)).toHaveLength(1);
  });

  it("une seule rangée d'onglets (le cadre ne pose pas la sienne)", () => {
    expect(v10(JEU_MIXTE).match(/aria-label="Dans cette rubrique"/g)).toHaveLength(1);
  });

  it("« Prime du mois » reste absent même challenges allumés (la vague challenges est à part)", () => {
    process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
    expect(v10(JEU_MIXTE)).not.toContain("Prime du mois");
  });

  it("liens sous l'espace de l'apporteur", () => {
    const h = v10(JEU_MIXTE);
    for (const c of ["/stats", "/factures", "/commissions"])
      expect(h).toContain(`href="${BASE}${c}"`);
  });

  it("aucun lien « Retour à mon espace »", () => {
    expect(texte(v10(JEU_MIXTE))).not.toContain("Retour à mon espace");
  });
});

describe("montants : les mêmes que l'ancienne vue (D-APP-03 à D-APP-08)", () => {
  for (const [nom, vue] of Object.entries(JEUX)) {
    if (nom === "D-APP-05") continue; // prime : voir plus bas
    it(`${nom} : mêmes montants`, () => {
      const avant = montants(sansCadre(ancienne(vue)));
      const apres = montants(sansCadre(v10(vue)));
      expect(avant.length).toBeGreaterThan(0);
      expect(apres).toEqual(avant);
    });
  }

  it("D-APP-03 : 1,00 € s'affiche 1,00 € ; D-APP-04 : 0,99 € s'affiche 0,99 €", () => {
    expect(texte(v10(JEUX["D-APP-03"]))).toContain("1,00 €");
    expect(texte(v10(JEUX["D-APP-04"]))).toContain("0,99 €");
  });

  it("D-APP-07 : la reprise s'affiche avec son montant, comme avant", () => {
    expect(texte(v10(JEUX["D-APP-07"]))).toContain(
      "Journée qui ne compte plus : 200,00 € hors taxes",
    );
  });

  it("D-APP-06 : le parrainage garde son montant, sans le nom du filleul", () => {
    const h = v10(JEUX["D-APP-06"]);
    expect(texte(h)).toContain("125,00 €");
    expect(h).not.toContain("filleul");
  });

  it("le prochain versement est le chiffre clé : mêmes montants et même échéance que l'ancienne vue", () => {
    const vue = JEUX["D-APP-08"];
    const v = vue.virements[0]!;
    const t = texte(v10(vue));
    expect(t).toContain("Prochain versement");
    expect(t).toContain(
      `${(v.montants!.htCents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2 })} €`,
    );
    expect(t).toContain(`Facture n° ${v.numero}`);
  });

  it("aucun total ni somme : le chiffre clé n'additionne rien", () => {
    const t = texte(v10(JEU_MIXTE));
    expect(t).not.toMatch(/\btotal\b/i);
  });
});

describe("aucune trace de prime (challenges éteints)", () => {
  it("D-APP-05 : ni le mot, ni le montant, ni la section", () => {
    const h = v10(JEUX["D-APP-05"]);
    // La phrase du fondateur (« Comment lire cette page ») dit « votre prime » : ce n'est pas la prime de challenge.
    const t = texte(h).replace(/votre prime est versée/g, "");
    expect(t).not.toMatch(/prime|challenge|Hors entreprise/i);
    expect(t).not.toContain("300,00");
  });
  it("aucun lien vers /challenge", () => {
    expect(v10(JEU_MIXTE)).not.toContain("/challenge");
  });
});

describe("« Pourquoi ce montant ? »", () => {
  it("un tiroir <details> par ligne de commission, avec <summary> d'au moins 48 px", () => {
    const h = v10(JEU_MIXTE);
    const t = tiroirs(h).filter((d) => d.includes("Pourquoi ce montant ?"));
    expect(t).toHaveLength(2);
    for (const d of t) {
      expect(d).toMatch(/<summary[^>]*min-h-\[48px\]/);
      expect(d).not.toMatch(/\sopen(=|\s|>)/); // fermé au départ
    }
  });

  it("dit la prestation, la commission, le paiement du client, l'origine et le versement", () => {
    const h = v10(JEU_MIXTE);
    const verse = tiroirs(h).find((d) => d.includes("CAVE DU GONE"))!;
    const t = texte(verse);
    for (const mot of ["Prestation", "Commission", "Paiement", "Origine", "Versement"])
      expect(t).toContain(mot);
    expect(t).toContain("500,00 € hors taxes");
    expect(t).toContain("L'entreprise a réglé sa facture en entier");
    expect(t).toContain("Vous avez présenté cette entreprise");
    expect(t).toContain("Réglée le 5 décembre 2026");
    const avenir = texte(tiroirs(h).find((d) => d.includes("CABINET LEROY EXPERTISE"))!);
    expect(avenir).toContain("Audit");
    expect(avenir).toContain("Commission due");
  });

  it("AUCUNE donnée interne : ni taux, ni identifiant, ni règle de calcul, ni lien d'accès", () => {
    for (const nom of ["mixte", "D-APP-03", "D-APP-07", "D-APP-08"] as const) {
      for (const d of tiroirs(v10(JEUS(nom)))) {
        expect(d).not.toContain(ID);
        expect(d).not.toContain(JETON);
        expect(d).not.toContain("/apporteur/dossier");
        expect(texte(d)).not.toMatch(
          /taux|%|palier|\bbps\b|règle|calcul|identifiant|\bid\b|cle|uuid/i,
        );
        expect(d).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
      }
    }
  });

  it("reste au clavier : natif, aucun gestionnaire, aucun script", () => {
    const h = v10(JEU_MIXTE);
    expect(h).not.toMatch(/onClick|onKey|<script/);
    expect(h).toMatch(/<summary/);
  });
});
function JEUS(nom: keyof typeof JEUX) {
  return JEUX[nom];
}

describe("états", () => {
  it("vide : une phrase et un visuel, jamais « 0 € », aucun tiroir", () => {
    const h = v10(VIDE);
    const t = texte(h);
    expect(t).toContain("Vos commissions apparaîtront ici");
    expect(t).toContain("Dès qu'une entreprise que vous avez présentée aura réglé sa facture.");
    expect(t).not.toMatch(/0,00 €|\b0 €/);
    expect(t).not.toContain("Pourquoi ce montant ?");
  });

  it("« Versé » sans « À venir » : seule la section Versé", () => {
    const t = texte(v10(JEUX["D-APP-03"]));
    expect(t).toContain("Versé");
    expect(t).not.toContain("Prochain versement");
  });

  it("une entreprise présentée sans commission reste visible", () => {
    const sans: EspaceCommissionsVue = {
      ...VIDE,
      entreprises: [
        {
          cle: "e0",
          denomination: "PRESSING BEAUMONT",
          presenteeLe: new Date("2026-11-08T08:00:00Z"),
          etat: "a_l_etude",
          reserveeJusquAu: null,
          jusquAu: null,
          joursRestants: null,
          valideeLe: null,
          commissions: [],
        },
      ],
    };
    expect(texte(v10(sans))).toContain("PRESSING BEAUMONT");
  });
});

describe("mise en page : cartes sur téléphone, grille au-dessus de 768 px", () => {
  it("les lignes sont des cartes (rounded-2xl) qui passent en colonnes à md", () => {
    const h = v10(JEU_MIXTE);
    expect(h).toContain("rounded-2xl");
    expect(h).toMatch(/md:grid-cols-/);
  });
});

describe("vue administrateur (console)", () => {
  it("lecture seule : aucun formulaire ni bouton, aucun jeton, téléchargements inertes", () => {
    const h = v10(JEU_MIXTE, { contexte: CONSOLE });
    const c = sansCadre(h);
    expect(c).not.toMatch(/<form|<button|<input/);
    expect(h).not.toContain(JETON);
    expect(c).not.toMatch(/href="[^"]*\/factures\/AXI/);
    expect(texte(c)).toContain("Pourquoi ce montant ?");
    expect(montants(c)).toEqual(montants(sansCadre(v10(JEU_MIXTE))));
  });
  it("l'onglet « Grille » n'a pas de page en console : rendu sans lien", () => {
    const h = v10(JEU_MIXTE, { contexte: CONSOLE });
    expect(h).toContain("Grille");
    expect(h).not.toContain('href="/fr/console/apporteurs/x/espace/commissions"');
  });
});

describe("résilié (coquille simple)", () => {
  it("lecture seule : ni menu, ni formulaire ; les montants restent", () => {
    const h = v10(JEUX["D-APP-08"], { sousContrat: false });
    expect(h).not.toMatch(/<form|<button/);
    const vieux = renderToStaticMarkup(
      <VueMesCommissions
        dossier={DOSSIER}
        contexte={APPORTEUR}
        vue={JEUX["D-APP-08"]}
        releves={[]}
        sousContrat={false}
      />,
    );
    expect(montants(h)).toEqual(montants(vieux));
    expect(texte(h)).toContain("500,00 €");
  });
});

describe("résilié : avoirs, relevés, retour et grille (lot 3-B)", () => {
  const releves = [{ numero: "REL-2026-11", periode: "2026-11", rang: 0 }] as never[];
  // La coquille simple n'a ni menu ni « #contenu » : toute la page est lue.
  const liens = (h: string) =>
    [...h.matchAll(/href="(\/apporteur\/dossier\/[^"]*)"/g)].map((m) => m[1]);
  const jeux = { ...JEUX, mixte: JEU_MIXTE, vide: VIDE };

  it.each(Object.entries(jeux))("%s : aucun lien de l'ancienne vue ne manque", (_n, vue) => {
    const avant = renderToStaticMarkup(
      <VueMesCommissions
        dossier={DOSSIER}
        contexte={APPORTEUR}
        vue={vue}
        releves={releves}
        sousContrat={false}
      />,
    );
    const apres = v10(vue, { sousContrat: false, releves });
    const attendus = [...new Set(liens(avant))];
    expect(attendus).toContain(`${BASE}/commissions`);
    expect(attendus).toContain(`${BASE}/releves/REL-2026-11`);
    for (const l of attendus) expect(apres).toContain(`href="${l}"`);
    expect(apres).not.toContain(`href="${BASE}/factures"`);
  });

  it("l'avoir est listé et téléchargeable, la page reste en lecture seule", () => {
    const h = v10(JEUX["D-APP-07"], { sousContrat: false, releves });
    expect(h).toContain(`href="${BASE}/factures/AXI-AV-2026-0002"`);
    expect(texte(h)).toContain("Retour à mon espace");
    expect(h).not.toMatch(/<form|<button/);
  });

  it("sous contrat : rien de tout cela en plus (la page « Factures » les porte)", () => {
    const h = v10(JEUX["D-APP-07"], { releves });
    expect(texte(h)).not.toContain("Retour à mon espace");
    expect(h).not.toContain(`${BASE}/releves/`);
    expect(texte(h)).not.toContain("Mes factures et mes avoirs");
  });
});

describe("textes", () => {
  it("aucun interdit du cahier, dans les textes comme dans aria-label et title", () => {
    const interdits = [
      /depuis 2023/i,
      /Grenoble/i,
      /Aucun gain garanti/i,
      /!/,
      /il vous reste/i,
      /plus que|encore \d+|jours? restants?/i,
      /classement|palmar[èe]s|meilleur/i,
      /Axion-IA(?!\.com)/,
      /Action IA/i,
      /palier débloqué/i,
      /bravo/i,
      /objectif|moyenne|record|progression|compar/i,
    ];
    for (const vue of [...Object.values(JEUX), VIDE]) {
      const h = v10(vue);
      const visibles = [
        texte(h),
        ...[...h.matchAll(/(?:aria-label|title|placeholder)="([^"]*)"/g)].map((m) => m[1]!),
      ];
      for (const t of visibles) for (const re of interdits) expect(t, String(re)).not.toMatch(re);
    }
  });
});

describe("sources", () => {
  const racine = join(process.cwd(), "src/app/apporteur/dossier/[id]/[jeton]/_v10");
  const fichiers = [
    "VueMesCommissionsV10.tsx",
    "commissions/SousOngletsCommissions.tsx",
    "commissions/ChiffreProchainVersement.tsx",
    "commissions/LigneCommission.tsx",
    "commissions/TiroirPourquoi.tsx",
    "textes-v10/commissions.ts",
    "commissions/PiecesDuResilie.tsx",
    "VueFacturesV10.tsx",
  ];
  const src = (f: string) => readFileSync(join(racine, f), "utf8");

  it("aucun « use client », aucune importation de regles.ts ni de calculer*", () => {
    for (const f of fichiers) {
      const s = src(f);
      expect(s, f).not.toMatch(/^\s*["']use client["']/m);
      expect(s, f).not.toMatch(/from\s+["'][^"']*\/regles["']/);
      expect(s, f).not.toMatch(/calculer[A-Z_a-z]*/);
      expect(s, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(s, f).not.toMatch(/--color-primary/);
    }
  });

  it("aucun montant ni taux en dur dans les vues et les textes", () => {
    for (const f of fichiers) expect(src(f), f).not.toMatch(/\b\d+(?:[ ,.]\d+)?\s?(?:€|%)/);
  });
});

describe("lot 5-E8 : origine et explication d'une prime", () => {
  const jeu = {
    ...VIDE,
    horsEntreprise: [
      {
        cle: "h0",
        nature: "Prime exceptionnelle",
        montantCents: 11_100,
        etat: "facturee",
        numeroFacture: "P-1",
        factureLe: new Date("2027-03-10T10:00:00Z"),
        echeanceLe: null,
        verseeLe: null,
        numeroAvoir: null,
      },
    ],
  } as unknown as EspaceCommissionsVue;
  const rendu = (challenges?: Parameters<typeof VueMesCommissionsV10>[0]["challenges"]) =>
    renderToStaticMarkup(
      <VueMesCommissionsV10
        dossier={DOSSIER}
        contexte={APPORTEUR}
        vue={jeu}
        releves={[]}
        sousContrat
        {...(challenges === undefined ? {} : { challenges })}
      />,
    );

  beforeEach(() => {
    process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
  });

  it("éteint (aucune donnée) : la page d'avant, au caractère près", () => {
    expect(rendu(null)).toBe(rendu());
  });

  it("explique la prime : niveau, Journées comptées et non comptées, jamais « Parrainage »", () => {
    const t = texte(
      rendu({
        origines: new Map(),
        primes: new Map([
          [
            jeu.horsEntreprise[0]!,
            {
              titre: "Challenge d'essai",
              montantHtCents: 33_300,
              niveau: { seuil: 2, montantHtCents: 33_300 },
              journees: {
                total: 2,
                comptees: [{ jour: "2027-02-03", nombre: 2 }],
                retirees: [{ jour: "2027-02-03", motif: "commission_annulee" as const }],
                ajoutees: [{ jour: "2027-02-20", nombre: 1 }],
                ecartees: [{ jour: "2027-02-05", motif: "prix_sous_minimum" as const }],
              },
            },
          ],
        ]),
      }),
    );
    expect(t).toContain("À partir de 2 Journées IA comptées");
    expect(t).toContain("Facture du 3 février 2027 : 2 Journées IA");
    expect(t).toContain("prix sous le minimum du règlement");
    expect(t).toContain("Comptées alors, plus maintenant");
    expect(t).toContain("Comptées depuis");
    expect(t).toContain("111,00 € hors taxes, une partie de cette prime.");
    expect(t).not.toContain("Parrainage");
  });

  it("prime sans détail lisible : « Prime de challenge », jamais « Parrainage »", () => {
    const t = texte(rendu({ origines: new Map(), primes: new Map() }));
    expect(t).toContain("Prime de challenge");
    expect(t).not.toContain("Parrainage");
  });

  it.each(["suspendue", "suspendue_recompte"])("prime %s : aucun versement annoncé", (etat) => {
    const vue = {
      ...jeu,
      horsEntreprise: [{ ...jeu.horsEntreprise[0]!, etat, numeroFacture: null, factureLe: null }],
    } as unknown as EspaceCommissionsVue;
    const t = texte(
      renderToStaticMarkup(
        <VueMesCommissionsV10
          dossier={DOSSIER}
          contexte={APPORTEUR}
          vue={vue}
          releves={[]}
          sousContrat
          challenges={{ primes: new Map(), origines: new Map() }}
        />,
      ),
    );
    expect(t).toContain("Aucune date de versement pour le moment.");
    expect(t).not.toContain("À venir, ");
  });

  it("affiche l'étiquette d'origine, et le tiroir ne la contredit pas", () => {
    const ligne = { ...jeu.horsEntreprise[0]!, nature: "Journée IA", numeroFacture: "J-1" };
    const vue = {
      ...VIDE,
      entreprises: [
        {
          cle: "e0",
          denomination: "Entreprise d'essai",
          presenteeLe: new Date("2026-11-02T10:00:00Z"),
          etat: "validee",
          commissions: [ligne],
        },
      ],
    } as unknown as EspaceCommissionsVue;
    const t = texte(
      renderToStaticMarkup(
        <VueMesCommissionsV10
          dossier={DOSSIER}
          contexte={APPORTEUR}
          vue={vue}
          releves={[]}
          sousContrat
          challenges={{ primes: new Map(), origines: new Map([[ligne, "trouvee_par_axion"]]) }}
        />,
      ),
    );
    expect(t).toContain("elle ne compte pas pour les challenges 2027");
    expect(t).toContain("Cette vente-ci a été trouvée par Axion-IA.com.");
  });
});
