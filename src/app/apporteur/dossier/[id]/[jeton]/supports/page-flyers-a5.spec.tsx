// Les 18 flyers à remplir dans les quatre tiroirs. Données fictives, stockage simulé.
import { renderToStaticMarkup } from "react-dom/server";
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

  it("l'aperçu est aux cotes du PDF : nom, téléphone, QR", async () => {
    const h = await rendre({ support: "tresorerie" });
    const [recto, verso] = [...h.matchAll(/<svg data-apercu-a5[\s\S]*?<\/svg>/g)].map((m) => m[0]);
    const zones = flyerA5("tresorerie")!.faces;
    for (const [svg, z] of [
      [recto!, zones[0]!],
      [verso!, zones[1]!],
    ] as const) {
      expect(svg).toContain('viewBox="3 3 148 210"');
      expect(svg).toContain(`x="${z.nom.x}" y="${z.nom.base}"`);
      expect(svg).toContain(`x="${z.telephone.x}" y="${z.telephone.base}"`);
      expect(texte(svg)).toContain("Lea Marchand");
      expect(texte(svg)).toContain("06 12 34 56 78");
      const xs = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/g)];
      expect(Math.min(...xs.map((m) => Number(m[1])))).toBeCloseTo(z.qr.x, 2);
      expect(Math.min(...xs.map((m) => Number(m[2])))).toBeCloseTo(z.qr.haut, 2);
      expect(Math.max(...xs.map((m) => Number(m[1]) + Number(m[3])))).toBeCloseTo(
        z.qr.x + z.qr.cote,
        2,
      );
    }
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

  it("sans téléphone : le nom à sa place, ni téléphone ni bouton de PDF", async () => {
    const dossier = DOSSIERS[ID]!;
    const telephone = dossier.telephone;
    dossier.telephone = "";
    try {
      const h = await rendre({ support: "tresorerie" });
      expect(h).toContain("data-sans-telephone");
      expect(texte(h)).toContain("Lea Marchand");
      expect(h).not.toContain("06 12");
      expect(h).not.toContain("data-envoyer");
      expect(liens(h).some((l) => l.includes("/pdf"))).toBe(false);
    } finally {
      dossier.telephone = telephone;
    }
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
