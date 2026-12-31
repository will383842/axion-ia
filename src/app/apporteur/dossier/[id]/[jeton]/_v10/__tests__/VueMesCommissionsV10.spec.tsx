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
      "Montant qui ne compte plus : 200,00 € hors taxes",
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

describe("challenges éteints : la prime réelle reste montrée, sans lien challenge", () => {
  const primeSeule = (etat: "versee" | "suspendue_recompte") => {
    const vue = JEUX["D-APP-05"];
    return { ...vue, horsEntreprise: [{ ...vue.horsEntreprise[0]!, etat }] };
  };
  it("D-APP-05 : la prime payée reste, avec son montant et sa date", () => {
    const t = texte(v10(JEUX["D-APP-05"]));
    for (const m of ["Prime exceptionnelle", "300,00 €", "Réglée le"]) expect(t).toContain(m);
  });
  it("prime suspendue par un recompte : montrée", () => {
    const t = texte(v10(primeSeule("suspendue_recompte")));
    expect(t).toContain("Prime exceptionnelle");
    expect(t).toContain("Suspendue");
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
        // Choix assumé (décision 9 : le prix n'est pas montré, le taux oui, il est dans la grille).
        expect(texte(d).replace(/\d+(,\d)? % du prix HT/g, "")).not.toMatch(
          /taux|%|palier|\bbps\b|règle|calcul|identifiant|\bid\b|cle|uuid/i,
        );
        expect(d).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
      }
    }
  });

  it("le détail dit la règle figée, et son montant est celui de la ligne", () => {
    expect(tiroirs(v10(JEU_MIXTE)).map(texte).join(" ")).toContain("30 % du prix HT");
    const lignes = JEU_MIXTE.entreprises.flatMap((e) => e.commissions);
    expect(lignes).toHaveLength(2);
    for (const c of lignes) expect(c.pourquoi!.montantCents).toBe(c.montantCents);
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
    expect(t).toContain("Aucune commission pour le moment");
    expect(t.match(/Vos commissions apparaîtront ici/g)).toHaveLength(1);
    expect(t).toContain(
      "Vos commissions apparaîtront ici dès qu'une entreprise que vous avez présentée aura réglé sa facture.",
    );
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

describe("états rangés au bon endroit (lot 3-C)", () => {
  const { etat, mot } = { etat: "annulee", mot: "Annulée" };
  const base = JEU_MIXTE.entreprises[0]!;
  const avec = (...etats: readonly string[]): EspaceCommissionsVue => ({
    ...VIDE,
    entreprises: etats.map((e, i) => ({
      ...base,
      cle: `e${i}`,
      denomination: `ENTREPRISE ${i}`,
      commissions: [{ ...base.commissions[0]!, cle: "c0", etat: e as never, montantCents: null }],
    })),
  });
  const bloc = (h: string, id: string) =>
    new RegExp(`<section[^>]*aria-labelledby="${id}"[\\s\\S]*?</section>`).exec(h)?.[0] ?? "";

  it(`aucune ligne « ${mot} », retenue ou sans commission sous « À venir »`, () => {
    const h = v10(avec(etat, "retenue", "sans_commission"));
    expect(bloc(h, "a-venir")).toBe("");
    const t = texte(bloc(h, "sans-versement"));
    for (const m of ["Sans versement", "Annulée", "Retenue", "Sans commission"])
      expect(t).toContain(m);
    expect(t).not.toContain("En cours");
  });

  it("suspendue : aucune contestation n'est affirmée, pastille exacte", () => {
    const t = texte(bloc(v10(avec("suspendue")), "a-venir"));
    expect(t).toContain("Suspendue");
    expect(t).toContain("Cette commission est suspendue : rien n'est versé pour le moment.");
    expect(t).not.toMatch(/conteste/i);
  });

  it("chaque entreprise dit son état et sa date, avec ou sans commission", () => {
    const vue = avec("due");
    vue.entreprises[0] = {
      ...vue.entreprises[0]!,
      etat: "reservee",
      jusquAu: new Date("2027-01-15T09:00:00Z"),
      valideeLe: null,
    };
    vue.entreprises.push({ ...vue.entreprises[0]!, cle: "e9", commissions: [] });
    const t = texte(v10(vue));
    expect(t.match(/Réservée jusqu'au 15 janvier 2027/g)).toHaveLength(2);
    expect(t).not.toMatch(/il vous reste|il reste/i);
  });

  it("clés de liste uniques d'une entreprise à l'autre", async () => {
    // Le rendu serveur ne signale aucune clé en double : seul un rendu navigateur le dit.
    const { render, cleanup } = await import("@testing-library/react");
    const erreurs = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <VueMesCommissionsV10
        dossier={DOSSIER}
        contexte={APPORTEUR}
        vue={avec("due", "due")}
        releves={[]}
        sousContrat
      />,
    );
    expect(erreurs.mock.calls.filter((a) => String(a[0]).includes("same key"))).toEqual([]);
    cleanup();
    erreurs.mockRestore();
  });

  /** Une facture de 500 € et, sur elle, une déduction de 200 €. */
  const factureEtDeduction = (verseeLe: Date | null): EspaceCommissionsVue => {
    const vue = avec("due");
    const c = vue.entreprises[0]!.commissions[0]!;
    vue.entreprises[0]!.commissions = [
      {
        ...c,
        cle: "c0",
        etat: verseeLe ? "versee" : "facturee",
        montantCents: 50_000,
        verseeLe,
      },
      { ...c, cle: "c1", etat: "reprise_deduite", montantCents: 20_000, verseeLe },
    ];
    return vue;
  };

  it("déduction pas encore virée : sous « À venir », rien sous « Versé »", () => {
    const h = v10(factureEtDeduction(null));
    expect(bloc(h, "verse")).toBe("");
    const t = texte(bloc(h, "a-venir"));
    expect(t).toContain("500,00 €");
    expect(t).toContain("déduit de votre prochain versement");
    expect(t).toContain("À déduire");
    expect(t).not.toContain("Déjà déduite");
  });

  it("déduction virée : sous « Versé », « Déjà déduite »", () => {
    const h = v10(factureEtDeduction(new Date("2026-12-05T08:00:00Z")));
    expect(bloc(h, "a-venir")).toBe("");
    const t = texte(bloc(h, "verse"));
    expect(t).toContain("Déjà déduite");
    expect(t).not.toContain("prochain versement");
  });

  it("déduction à venir : pastille « À déduire », jamais « En cours »", () => {
    const t = texte(bloc(v10(avec("reprise_a_deduire")), "a-venir"));
    expect(t).toContain("À déduire");
    expect(t).not.toContain("En cours");
  });

  it("entreprise validée puis terminée : la validation reste dite", () => {
    const vue = avec("due");
    vue.entreprises[0] = {
      ...vue.entreprises[0]!,
      etat: "terminee",
      jusquAu: new Date("2027-01-15T09:00:00Z"),
      valideeLe: new Date("2026-11-20T09:00:00Z"),
    };
    expect(texte(v10(vue))).toContain(
      "Protection obtenue le 20 novembre 2026 · Terminée le 15 janvier 2027",
    );
  });

  it("suspendue par un recompte : pastille « Suspendue »", () => {
    const t = texte(bloc(v10(avec("suspendue_recompte")), "a-venir"));
    expect(t).toContain("Suspendue");
    expect(t).not.toContain("En cours");
  });

  it("suspendue par un paiement rejeté : pastille « Suspendue », aucun délai promis", () => {
    const li = bloc(v10(avec("suspendue_paiement")), "a-venir");
    expect(texte(li)).toContain("Suspendue : le paiement du client n'a pas abouti.");
    expect(texte(li)).not.toContain("En cours");
    expect(texte(li)).not.toContain("au plus tard");
  });

  it("annulée : aucune horloge ni coche dans la pastille", () => {
    const li = bloc(v10(avec("annulee")), "sans-versement");
    expect(li).not.toContain("<svg");
    expect(bloc(v10(avec("due")), "a-venir")).toContain("<svg");
  });

  it("une prime suspendue n'est pas appelée « commission »", () => {
    const vue = avec("suspendue");
    vue.entreprises[0]!.commissions[0]!.prime = true;
    const t = texte(bloc(v10(vue), "a-venir"));
    expect(t).toContain("Cette prime est suspendue");
    expect(t).not.toContain("Cette commission");
  });

  it("une ligne « Sans versement » dit la date de présentation", () => {
    const t = texte(bloc(v10(avec("annulee")), "sans-versement"));
    expect(t).toMatch(/Présentée le \d{1,2}(er)? \S+ 2026/);
  });

  it("le titre nomme la section « sans commission », pas sa liste", () => {
    const vue = avec("due");
    vue.entreprises.push({ ...vue.entreprises[0]!, cle: "e9", commissions: [] });
    expect(v10(vue)).toMatch(/<h2[^>]*id="sans-commission"/);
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

describe("résilié : avoirs, relevés, retour, sans la grille (lot 3-B, R4)", () => {
  const releves = [{ numero: "REL-2026-11", periode: "2026-11", rang: 0 }] as never[];
  // La coquille simple n'a ni menu ni « #contenu » : toute la page est lue.
  // « Télécharger » du nouvel espace porte `?dl=1` : c'est la même route de pièce.
  const liens = (h: string) =>
    [...h.matchAll(/href="(\/apporteur\/dossier\/[^"]*)"/g)].map((m) =>
      m[1]!.replace(/\?dl=1$/, ""),
    );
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
    // La grille est réservée aux apporteurs du réseau : le résilié n'y est plus envoyé.
    for (const l of attendus.filter((l) => l !== `${BASE}/commissions`))
      expect(liens(apres)).toContain(l);
    expect(apres).not.toContain(`href="${BASE}/commissions"`);
    expect(apres).not.toContain(`href="${BASE}/factures"`);
  });

  it("l'avoir est listé et téléchargeable, la page reste en lecture seule", () => {
    const h = v10(JEUX["D-APP-07"], { sousContrat: false, releves });
    expect(h).toContain(`href="${BASE}/factures/AXI-AV-2026-0002?dl=1"`);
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

describe("liste coupée et carte du virement (relecture 3-E)", () => {
  const coupee = { ...JEU_MIXTE, tronque: true, virements: [] };
  it("dit ce qui manque, et ne range personne « sans commission »", () => {
    const vue = { ...coupee, entreprises: [{ ...coupee.entreprises[0]!, commissions: [] }] };
    const t = texte(v10(vue));
    expect(t).toContain("vos prochains versements ne sont pas affichés ici");
    expect(t).not.toContain("sans commission pour l'instant");
    expect(t).toContain("Autres entreprises présentées");
  });
  it("liste coupée et vide : aucune promesse de commissions à venir", () => {
    const t = texte(v10({ ...VIDE, tronque: true }));
    expect(t).not.toContain("Dès qu'une entreprise");
  });
  it("le « Prochain versement » est le plus proche par échéance, comme à l'accueil", () => {
    const v = JEUX["D-APP-08"].virements[0]!;
    const loin = {
      ...v,
      numero: "AXI-APP-2027-0901",
      echeanceLe: new Date("2099-02-20T12:00:00Z"),
    };
    const pres = {
      ...v,
      numero: "AXI-APP-2027-0902",
      echeanceLe: new Date("2099-02-01T12:00:00Z"),
    };
    const h = v10({ ...JEUX["D-APP-08"], entreprises: [], virements: [loin, pres] });
    expect(h.indexOf("AXI-APP-2027-0902")).toBeLessThan(h.indexOf("AXI-APP-2027-0901"));
  });
  it("échéance passée : aucune date ni aucun délai promis", () => {
    const v = {
      ...JEUX["D-APP-08"].virements[0]!,
      factureLe: new Date("2020-01-05T10:00:00Z"),
      echeanceLe: new Date("2020-02-04T12:00:00Z"),
    };
    const h = v10({ ...JEUX["D-APP-08"], entreprises: [], virements: [v] });
    const carte = /<section[^>]*aria-label="Prochain versement"[\s\S]*?<\/section>/.exec(h)![0];
    expect(texte(carte)).toContain("Aucune date de versement pour le moment.");
    expect(texte(carte)).not.toMatch(/30 jours|Au plus tard/);
  });
  it("virement d'une prime : aucun délai après encaissement promis", () => {
    const v = { ...JEUX["D-APP-08"].virements[0]!, prime: true as const };
    const h = v10({ ...JEUX["D-APP-08"], entreprises: [], virements: [v] });
    const carte = /<section[^>]*aria-label="Prochain versement"[\s\S]*?<\/section>/.exec(h)![0];
    expect(texte(carte)).toContain("règlement du challenge");
    expect(texte(carte)).not.toMatch(/30 jours|Au plus tard|encaissement/);
  });
});

describe("lot 5-E8 : origine et explication d'une prime", () => {
  const jeu = {
    ...VIDE,
    horsEntreprise: [
      {
        cle: "h0",
        nature: "Prime exceptionnelle",
        prime: true,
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
    delete ligne.prime;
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
