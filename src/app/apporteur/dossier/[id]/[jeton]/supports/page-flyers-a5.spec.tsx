// @vitest-environment node
// Les 18 flyers à remplir dans les quatre tiroirs. Données fictives, stockage simulé.
import { PDFDocument } from "pdf-lib";
import { renderToStaticMarkup } from "react-dom/server";
import { getDocumentProxy } from "unpdf";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DOSSIERS = vi.hoisted(() =>
  Object.fromEntries(
    [
      ["6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b", "Lea", "Marchand"],
      ["7a2d3b4c-5e6f-4a71-9b8c-0d1e2f3a4b5c", "Noa", "Verdier"],
    ].map(([id, prenom, nom]) => [
      id,
      {
        id: id!,
        statut: "signe",
        restreint: false,
        prenom: prenom!,
        nom: nom!,
        email: `${prenom!.toLowerCase()}@exemple.test`,
        telephone: "0612345678",
      },
    ]),
  ),
);

const R2 = vi.hoisted(() => ({
  objets: new Map<string, number>(),
  panne: false,
  lent: false,
  listes: 0,
  configure: true,
}));
vi.mock("@/lib/r2-storage", async (original) => ({
  ...(await original<object>()),
  isR2Configured: () => R2.configure,
  listerObjetsR2: async (prefixe: string) => {
    R2.listes++;
    if (R2.panne) throw new Error("panne");
    if (R2.lent) return new Promise(() => {});
    return {
      objets: [...R2.objets]
        .filter(([cle]) => cle.startsWith(prefixe))
        .map(([cle, taille]) => ({ cle, taille, etag: "x", modifieLe: null })),
      suite: null,
    };
  },
}));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async (id: string, jeton: string) =>
    jeton === `jeton-${id}` ? DOSSIERS[id] : null,
  ),
  etatLienDossier: vi.fn(async () => "invalide"),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => false,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/kit-pour-vue", () => ({
  lireKitPourVue: vi.fn(async () => ({ kit: null, kitRaison: "indisponible" })),
}));
vi.mock("@/features/apporteurs-reseau/supports/affiche-journee-ia-donnees", () => ({
  afficheJourneeIaActive: async () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/catalogue-2027/disponibilite", () => ({
  poidsCatalogue: async () => ({ bureau: 1_000_000, imprimeur: 2_000_000 }),
}));
vi.mock("../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("@/features/apporteurs-reseau/carte-code", () => ({
  assurerCodeCarte: async (id: string) => (id.startsWith("6f1c") ? "abcdefghjk" : "mnpqrstuvw"),
  urlCarte: (c: string) => `https://axion-ia.com/c/${c}`,
}));
vi.mock("@/features/apporteurs-reseau/carte-visite-donnees", () => ({
  lireContexteCarte: async () => ({ pageEnLigne: true, palette: null, accordPage: "n" }),
}));
vi.mock("@/features/apporteurs-reseau/pour-demarrer/etat", () => ({
  lirePageEnLigne: async () => true,
}));

import { assemblerFlyerA5 } from "@/features/apporteurs-reseau/supports/flyers-a5/assemblage";
import { fabriquerFondA5 } from "@/features/apporteurs-reseau/supports/flyers-a5/__tests__/fond-essai";
import {
  CLES_SITUATIONS,
  flyerA5,
  FLYERS_A5,
} from "@/features/apporteurs-reseau/supports/flyers-a5/modele";

import Page from "./page";

const ids = Object.keys(DOSSIERS);
const ID = ids[0]!;
const BASE = `/apporteur/dossier/${ID}/jeton-${ID}`;

const VARIABLES = [
  "APPORTEUR_ESPACE_V10_ENABLED",
  "APPORTEUR_SUPPORTS_TIROIRS_ENABLED",
  "APPORTEUR_FLYERS_A5_ENABLED",
  "APPORTEUR_FLYERS_PRIX_ENABLED",
];

/** Dépose le fond et les deux aperçus de chaque clé. */
const deposer = (...cles: string[]) => {
  for (const c of cles)
    for (const s of ["fond.pdf", "recto.webp", "verso.webp"])
      R2.objets.set(`documents-apporteurs/${c}-${s}`, 10);
};
const TOUS = FLYERS_A5.map((f) => f.cle);
const SITUATIONS = [...CLES_SITUATIONS];

beforeEach(() => {
  for (const v of VARIABLES) process.env[v] = "true";
  R2.objets = new Map();
  R2.panne = false;
  R2.lent = false;
  R2.configure = true;
  R2.listes = 0;
});
afterEach(() => {
  for (const v of [...VARIABLES, "APPORTEUR_KIT_IMPRIMER_ENABLED"]) delete process.env[v];
  vi.useRealTimers();
});

const entier = async (q: Record<string, string> = {}, id: string = ID) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ id, jeton: `jeton-${id}` }),
      searchParams: Promise.resolve(q),
    }),
  );
const rendre = async (q: Record<string, string> = {}, id: string = ID) =>
  /<div data-supports-v10="">[\s\S]*?<\/main>/
    .exec(await entier(q, id))![0]
    .split("Informations légales")[0]!;
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
const liens = (h: string) =>
  [...h.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) => m[1]!.replace(/&amp;/g, "&"));
const lignes = (h: string) => [...h.matchAll(/data-ligne="([^"]+)"/g)].map((m) => m[1]!);
const PROBLEME = { tiroir: "probleme" };
const TIROIRS_OUVRABLES = ["premiere-rencontre", "probleme", "offre"];
const toutesLesLignes = async (q: Record<string, string> = {}) => {
  const vus: string[] = [];
  for (const tiroir of TIROIRS_OUVRABLES) vus.push(...lignes(await rendre({ ...q, tiroir })));
  return vus;
};

describe("éteint ou rien de déposé : l'écran d'aujourd'hui", () => {
  const ECRANS: Record<string, string>[] = [
    {},
    { tiroir: "premiere-rencontre" },
    { tiroir: "offre" },
    { support: "formations" },
    { support: "journee-ia" },
    { support: "global" },
  ];
  const instantane = async () => Promise.all(ECRANS.map((q) => entier(q)));

  it("réglage éteint, 18 fonds déposés : identique, sans lire le stockage", async () => {
    delete process.env.APPORTEUR_FLYERS_A5_ENABLED;
    const reference = await instantane();
    deposer(...TOUS);
    expect(await instantane()).toEqual(reference);
    expect(R2.listes).toBe(0);
  });

  it("allumé sans aucun fond, en panne ou stockage absent : identique à éteint", async () => {
    delete process.env.APPORTEUR_FLYERS_A5_ENABLED;
    const reference = await instantane();
    process.env.APPORTEUR_FLYERS_A5_ENABLED = "true";
    expect(await instantane()).toEqual(reference);
    deposer(...TOUS);
    R2.panne = true;
    expect(await instantane()).toEqual(reference);
    R2.panne = false;
    R2.configure = false;
    expect(await instantane()).toEqual(reference);
  });

  it("stockage trop lent : la page n'attend pas, les anciens flyers s'affichent", async () => {
    deposer(...TOUS);
    R2.lent = true;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const page = rendre({ tiroir: "offre" });
    await vi.waitFor(() => expect(R2.listes).toBe(1));
    await vi.advanceTimersByTimeAsync(3_100);
    expect(await page).not.toContain("flyer-a5");
  });

  it("un aperçu manquant : l'ancien flyer du sujet reste", async () => {
    deposer("formations");
    R2.objets.delete("documents-apporteurs/formations-verso.webp");
    const h = await rendre({ support: "formations" });
    expect(h).toContain("/supports/flyer/formations/pdf");
    expect(h).not.toContain("flyer-a5");
  });
});

describe("les 18 déposés", () => {
  beforeEach(() => deposer(...TOUS));

  it("les quatre tiroirs, dans l'ordre demandé, sans aucun sujet en double", async () => {
    const h = await rendre();
    expect([...h.matchAll(/data-tiroir="([^"]+)"/g)].map((m) => m[1])).toEqual([
      "premiere-rencontre",
      "probleme",
      "offre",
      "apres",
    ]);
    expect(lignes(await rendre({ tiroir: "premiere-rencontre" }))).toEqual([
      "carte",
      "apports-ia",
      "offres",
      "depliant-offres",
      "loi-ia",
    ]);
    expect(lignes(await rendre(PROBLEME))).toEqual(SITUATIONS);
    expect(lignes(await rendre({ tiroir: "offre" }))).toEqual([
      "journee-ia",
      "formations",
      "automatisations",
      "audit",
      "dirigeants",
    ]);
    expect(await rendre({ tiroir: "apres" })).toContain('data-support="prochaine-etape"');
    const vus = await toutesLesLignes();
    expect(new Set(vus).size).toBe(vus.length);
    expect(vus).not.toContain("global");
    expect(vus).not.toContain("ce-que-l-ia-apporte");
    expect(await rendre({ support: "global" })).toContain("À qui parlez-vous");
  });

  it("le stockage est lu une seule fois par page", async () => {
    await rendre(PROBLEME);
    expect(R2.listes).toBe(1);
  });

  it("« Un problème » : ce que la personne dit, puis le nom du flyer", async () => {
    const t = texte(await rendre(PROBLEME));
    expect(t).toContain("« Je regarde ma banque tous les matins. » Trésorerie");
    expect(t).toContain("« Des clients partent sans rien dire. » Clients perdus");
  });

  it("« Association, mairie » : les situations d'entreprise sortent", async () => {
    expect(lignes(await rendre({ ...PROBLEME, public: "association" }))).toEqual([
      "tresorerie",
      "organisation",
      "clients-perdus",
    ]);
  });

  it("la page d'un flyer : aperçus, phrase, suivant, les gestes et les PDF A5", async () => {
    const h = await rendre({ support: "tresorerie" });
    const t = texte(h);
    for (const face of ["recto", "verso"])
      expect(h).toContain(`href="${BASE}/supports/flyer-a5/tresorerie/apercu/${face}"`);
    expect(t).toContain("A5, recto verso");
    expect(t).toContain("Qu’est-ce qui rentre trop tard ?");
    expect(h).toContain('data-suivant="masse-salariale"');
    expect([...h.matchAll(/data-geste="([^"]+)"/g)].map((m) => m[1])).toEqual([
      "voir",
      "envoyer",
      "imprimer",
      "faire-imprimer",
    ]);
    expect(liens(h)).toContain(`${BASE}/supports/flyer-a5/tresorerie/pdf`);
    expect(liens(h)).toContain(`${BASE}/supports/flyer-a5/tresorerie/pdf?sortie=imprimeur`);
    expect(h).not.toContain("/supports/flyer/tresorerie");
    expect(t).toContain("148 × 210 mm");
    const voir = await rendre({ support: "tresorerie", voir: "1" });
    expect(voir).toContain("data-apercu-a5");
    expect(voir).not.toMatch(/\/pdf|<iframe|<object|<embed/);
  });

  it("le dépliant : A4 plié en deux", async () => {
    const t = texte(await rendre({ support: "depliant-offres" }));
    expect(t).toContain("A4 plié en deux");
    expect(t).not.toContain("A5, recto verso");
  });

  it("deux apporteurs : chacun son nom, ses liens et son QR", async () => {
    const [un, deux] = await Promise.all(ids.map((id) => rendre({ support: "tresorerie" }, id)));
    const qr = (h: string) => [...h.matchAll(/<rect [^>]*>/g)].map((m) => m[0]).join("");
    expect(un).toContain("Lea Marchand");
    expect(un).not.toContain("Verdier");
    expect(deux).toContain("Noa Verdier");
    expect(deux).not.toContain("Marchand");
    expect(deux).not.toContain(ID);
    expect(qr(un!)).not.toBe(qr(deux!));
  });

  it("« Bien imprimer » dit le format des flyers montrés ; jamais un lien public", async () => {
    const h = await rendre();
    const t = texte(h);
    expect(t).toContain("148 × 210 mm");
    expect(t).toContain("plié en deux");
    expect(t).not.toContain("Commandez chaque support seul, en A4");
    for (const q of [{}, PROBLEME, { support: "depliant-offres" }])
      for (const l of liens(await rendre(q))) expect(l, l).toMatch(/^(\/apporteur\/dossier\/|#)/);
  });

  it("kit à imprimer allumé : il garde les anciens flyers, la page A5 dit son format", async () => {
    process.env.APPORTEUR_KIT_IMPRIMER_ENABLED = "true";
    const h = await rendre();
    expect(h).toContain("data-kit-imprimer");
    expect(liens(h).some((l) => l.includes("flyer-a5"))).toBe(false);
    expect(liens(h)).toContain(`${BASE}/supports/flyer/formations/pdf`);
    const page = await rendre({ support: "formations" });
    expect(texte(page)).toContain("148 × 210 mm");
    expect(liens(page)).not.toContain(`${BASE}/supports?#bien-imprimer`);
  });

  it("les vignettes ont les dimensions du format fini", async () => {
    const vignettes = async (q: Record<string, string>) =>
      [...(await rendre(q)).matchAll(/<img [^>]*>/g)]
        .map((m) => m[0])
        .filter((b) => b.includes("flyer-a5"))
        .map((b) => [/width="(\d+)"/.exec(b)![1], /height="(\d+)"/.exec(b)![1]].join("x"));
    const premiere = await vignettes({ tiroir: "premiere-rencontre" });
    expect([...premiere].sort()).toEqual(["1280x905", "640x908", "640x908", "640x908"]);
    expect(new Set(await vignettes(PROBLEME))).toEqual(new Set(["640x908"]));
  });

  it("18 px au moins, zones de clic de 48 px", async () => {
    for (const q of [PROBLEME, { support: "tresorerie" }, { support: "depliant-offres" }, {}]) {
      const h = await rendre(q);
      for (const m of h.matchAll(/text-\[(\d+)px\]/g))
        expect(Number(m[1])).toBeGreaterThanOrEqual(18);
      expect(h).not.toMatch(/\btext-(xs|sm|base)\b/);
      for (const [balise] of h.matchAll(/<(?:a|button|summary)\b[^>]*>/g))
        expect(balise).toMatch(/min-h-\[(48|56)px\]|sb-bloc/);
    }
  });
});

describe("un seul fond déposé", () => {
  it("seul ce flyer change ; les autres sujets gardent l'ancien", async () => {
    deposer("offres");
    expect(lignes(await rendre({ tiroir: "premiere-rencontre" }))).toEqual([
      "carte",
      "ce-que-l-ia-apporte",
      "offres",
      "loi-ia",
    ]);
    expect(await rendre({ support: "formations" })).toContain("/supports/flyer/formations/pdf");
    expect(await rendre()).not.toContain('data-tiroir="probleme"');
  });

  it("une situation seule ouvre « Un problème »", async () => {
    deposer("marges");
    expect(lignes(await rendre(PROBLEME))).toEqual(["marges"]);
  });
});

const MM = 72 / 25.4;
const nombre = (balise: string, attribut: string) =>
  Number(new RegExp(` ${attribut}="([\\d.]+)"`).exec(balise)![1]);

/** La sortie « chez moi » : textes (mm depuis le coin haut gauche de la page APRÈS la coupe). */
async function textesDuPdf(cle: string, nom: string, telephone: string) {
  const flyer = flyerA5(cle)!;
  const pdf = await assemblerFlyerA5(
    flyer,
    await fabriquerFondA5(flyer),
    { nom, telephone, urlQr: "https://axion-ia.com/c/abcdefghjk" },
    "bureau",
  );
  const coupe = (await PDFDocument.load(pdf)).getPages()[0]!.getCropBox();
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  return Promise.all(
    [1, 2].map(async (n) =>
      (await (await doc.getPage(n)).getTextContent()).items.flatMap((i) =>
        "str" in i && i.str.trim() && !i.str.startsWith("fond ")
          ? [
              {
                texte: i.str,
                x: (i.transform[4]! - coupe.x) / MM,
                base: (coupe.y + coupe.height - i.transform[5]!) / MM,
                corps: (i.transform[0]! as number) / MM,
                longueur: i.width / MM,
              },
            ]
          : [],
      ),
    ),
  );
}

describe.each([
  ["A5", "tresorerie", 148],
  ["dépliant", "depliant-offres", 297],
] as const)("l'aperçu montre la page comme après la coupe : %s", (_n, cle, largeurFinie) => {
  beforeEach(() => deposer(...TOUS));

  it.each([
    ["avec téléphone", "0612345678", "06 12 34 56 78"],
    ["sans téléphone", "", ""],
  ])("%s : les positions du PDF moins 3 mm", async (_c, saisi, ecrit) => {
    const dossier = DOSSIERS[ID]!;
    const avant = dossier.telephone;
    dossier.telephone = saisi;
    try {
      const h = await rendre({ support: cle });
      const svgs = [...h.matchAll(/<svg data-apercu-a5[\s\S]*?<\/svg>/g)].map((m) => m[0]);
      expect(svgs).toHaveLength(2);
      const pdf = await textesDuPdf(cle, "Lea Marchand", ecrit);
      for (const [i, svg] of svgs.entries()) {
        expect(svg).toContain(`viewBox="3 3 ${largeurFinie} 210"`);
        // L'image (format fini, sans fond perdu) couvre exactement le repère.
        const image = /<image [^>]*>/.exec(svg)![0];
        expect([
          nombre(image, "x"),
          nombre(image, "y"),
          nombre(image, "width"),
          nombre(image, "height"),
        ]).toEqual([3, 3, largeurFinie, 210]);
        const lignes = [...svg.matchAll(/<text ([^>]*)>([^<]*)<\/text>/g)].map((m) => ({
          texte: m[2]!,
          x: nombre(` ${m[1]}`, "x") - 3,
          base: nombre(` ${m[1]}`, "y") - 3,
          corps: Number(/font:\d+ ([\d.]+)px/.exec(m[1]!)![1]),
          longueur: nombre(` ${m[1]}`, "textLength"),
        }));
        const attendues = pdf[i]!;
        expect(lignes.map((l) => l.texte).sort()).toEqual(attendues.map((l) => l.texte).sort());
        for (const a of attendues) {
          const l = lignes.find((v) => v.texte === a.texte)!;
          expect(Math.abs(l.x - a.x), `${a.texte} x`).toBeLessThan(0.1);
          expect(Math.abs(l.base - a.base), `${a.texte} base`).toBeLessThan(0.1);
          expect(Math.abs(l.corps - a.corps), `${a.texte} corps`).toBeLessThan(0.05);
          expect(Math.abs(l.longueur - a.longueur), `${a.texte} longueur`).toBeLessThan(0.5);
        }
        if (!ecrit && attendues.length > 0) expect(svg).toMatch(/font:800 /);
        const zone = flyerA5(cle)!.faces[i]?.qr;
        const rects = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/g)];
        if (!zone) {
          expect(rects).toHaveLength(0);
          continue;
        }
        expect(Math.min(...rects.map((m) => Number(m[1])))).toBeCloseTo(zone.x, 2);
        expect(Math.min(...rects.map((m) => Number(m[2])))).toBeCloseTo(zone.haut, 2);
        expect(Math.max(...rects.map((m) => Number(m[1]) + Number(m[3])))).toBeCloseTo(
          zone.x + zone.cote,
          2,
        );
      }
    } finally {
      dossier.telephone = avant;
    }
  });
});

describe("sans téléphone au dossier", () => {
  const dossier = DOSSIERS[ID]!;
  const { telephone, prenom, nom } = dossier;
  beforeEach(() => {
    deposer(...TOUS);
    dossier.telephone = "";
  });
  afterEach(() => Object.assign(dossier, { telephone, prenom, nom }));
  const gestes = (h: string) => [...h.matchAll(/data-geste="([^"]+)"/g)].map((m) => m[1]);
  const PDF = `${BASE}/supports/flyer-a5/tresorerie/pdf`;

  it("le nom s'écrit : les mêmes boutons et la même liste de PDF que les autres", async () => {
    const h = await rendre({ support: "tresorerie" });
    expect(gestes(h)).toEqual(["voir", "envoyer", "imprimer", "faire-imprimer"]);
    expect(h).not.toContain("data-sans-telephone");
    expect(liens(h)).toContain(PDF);
    expect(liens(h)).toContain(`${PDF}?sortie=imprimeur`);
    // La liste « Bien imprimer » : les PDF pour un imprimeur.
    expect(liens(await rendre())).toContain(`${PDF}?sortie=imprimeur`);
  });

  it("ni téléphone ni nom écrivable : pas de PDF, et la page le dit", async () => {
    Object.assign(dossier, { prenom: "王", nom: "小明" });
    const muet = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const h = await rendre({ support: "tresorerie" });
      expect(gestes(h)).toEqual(["voir"]);
      expect(h).toContain("data-sans-telephone");
      expect(liens(h).some((l) => l.includes("/pdf"))).toBe(false);
      expect(liens(await rendre()).some((l) => l.includes("flyer-a5"))).toBe(false);
    } finally {
      muet.mockRestore();
    }
  });
});
