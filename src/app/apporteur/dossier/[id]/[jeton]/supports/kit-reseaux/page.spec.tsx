// « Mon kit réseaux » : réservé à un apporteur signé, hors mode restreint, interrupteur allumé ; sinon l'écran
// « Réservé » (jamais un 404). L'API du kit (`lirePersonneKit`, `kitDe`) est simulée : un kit de démonstration.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  actif: true,
  etat: "pret" as "pret" | "sans-page" | "page-hors-ligne" | "sans-accord" | "indisponible",
  refus: false,
  appels: [] as unknown[][],
  google: false,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => h.dossier),
  etatLienDossier: vi.fn(async () => "invalide"),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => h.actif,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => true,
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("@/features/apporteurs-reseau/supports/reseaux", () => {
  const spec = (id: string, libelle: string) => ({
    id,
    libelle,
    usage: "Où la poser.",
    largeur: 820,
    hauteur: 312,
    gabarit: "facebook-couverture",
  });
  const reseau = (cle: string, nom: string, visuels: unknown[]) => ({
    cle,
    nom,
    pourquoi: `Pourquoi ${nom}.`,
    dureeEstimee: "10 minutes",
    visuels,
    champs: [{ champ: "Intro", longueur: "court", max: 80, lienPermis: true }],
    champLien: "Site web",
    avertissements: [],
    etapesAdaptees: [{ numero: 1, titre: `Ouvrez ${nom}`, texte: "Texte neutre." }],
  });
  return {
    CLES_RESEAUX: ["facebook", "instagram", "linkedin", "tiktok", "google-business"],
    lirePersonneKit: vi.fn(async (...a: unknown[]) => {
      h.appels.push(a);
      return h.etat === "pret"
        ? {
            etat: "pret",
            personne: { url: "https://axion-ia.com/fr/equipe/lea", jetonPhoto: "a".repeat(32) },
          }
        : h.etat === "sans-page"
          ? {
              etat: "sans-page",
              refusPage: h.refus,
              personne: { url: "https://axion-ia.com", jetonPhoto: null, sansPage: true },
            }
          : { etat: h.etat };
    }),
    kitDe: (personne: { url: string }) => ({
      personne,
      descriptif: {
        titre: "Titre démo",
        court: "Court démo",
        moyen: "Moyen démo",
        long: "Long démo",
      },
      reseaux: [
        reseau("facebook", "Facebook", [
          spec("couverture", "Couverture (ordinateur et téléphone)"),
        ]),
        reseau("instagram", "Instagram", []),
        reseau("linkedin", "LinkedIn", []),
        reseau("tiktok", "TikTok", []),
        ...(h.google ? [reseau("google-business", "Google Business", [])] : []),
      ],
    }),
  };
});

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import { VueKitReseaux } from "../../_vues/VueKitReseaux";
import { VueMesSupports } from "../../_vues/VueMesSupports";
import Page, { metadata } from "./page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const rendre = async (q: Record<string, string> = {}, id = ID) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ id, jeton: "jeton-valide" }),
      searchParams: Promise.resolve(q),
    }),
  );
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

beforeEach(() => {
  h.actif = true;
  h.etat = "pret";
  h.refus = false;
  h.appels.length = 0;
  h.google = false;
  h.dossier = { id: ID, statut: "signe", restreint: false, prenom: "Lea", nom: "Marchand" };
});

describe("la page « Mon kit réseaux »", () => {
  it("jamais indexée", () => {
    expect(metadata.robots).toMatchObject({ index: false, follow: false });
  });

  it("apporteur signé : les images de chaque réseau tout de suite, puis étapes et textes repliés", async () => {
    const x = await rendre();
    const t = texte(x);
    expect(x).not.toContain("data-onglet=");
    for (const c of ["facebook", "instagram", "linkedin", "tiktok"])
      expect(x).toContain(`data-detail-reseau="${c}"`);
    expect(x).toContain('data-reseau="facebook"');
    expect(t).toContain("Ouvrez Facebook");
    expect(x).toContain("/supports/kit-reseaux/facebook/couverture/png");
    expect(x).toContain("dl=1");
    // Aperçu image réduit (WebP), paresseux, au-dessus du bouton de téléchargement (qui reste).
    expect(x).toMatch(
      /<img[^>]*src="[^"]*\/supports\/kit-reseaux\/facebook\/couverture\/png\?apercu=1"[^>]*loading="lazy"/,
    );
    expect(x).toContain('data-apercu-visuel="couverture"');
    expect(x.indexOf("data-apercu-visuel")).toBeLessThan(x.indexOf("dl=1"));
    // Les images avant le premier repli.
    expect(x.indexOf("data-apercu-visuel")).toBeLessThan(x.indexOf("<details"));
    expect(x).toContain("Court démo");
    expect(x).toMatch(/value="https:\/\/axion-ia\.com\/fr\/equipe\/lea"/);
    expect(x).toContain("data-prompt-photo");
  });

  it("sans page : le prénom du dossier est passé, bandeau + « Créer ma page », lien = accueil, visuels sans « photo requise »", async () => {
    h.etat = "sans-page";
    const x = await rendre();
    const t = texte(x);
    expect(h.appels[0]).toEqual([ID, "Lea"]);
    expect(t).toContain(
      "Avec votre page, vos visuels porteront votre photo et un lien à votre nom.",
    );
    expect(x).toContain(`href="/apporteur/dossier/${ID}/jeton-valide/ma-page"`);
    expect(t).toContain("Créer ma page");
    expect(x).toContain('data-kit-sans-page="invitation"');
    expect(x).toContain("/supports/kit-reseaux/facebook/couverture/png");
    expect(x).not.toContain("data-sans-photo");
    expect(x).toMatch(/value="https:\/\/axion-ia\.com"/);
    expect(x).not.toContain("/fr/equipe/");
    expect(t).toContain("Le lien d'Axion-IA.com");
    expect(x).not.toContain("data-prompt-photo");
  });

  it("sans page et « Je ne souhaite pas de page » : pas de bouton, un lien discret", async () => {
    h.etat = "sans-page";
    h.refus = true;
    const x = await rendre();
    expect(x).toContain('data-kit-sans-page="refus"');
    expect(texte(x)).not.toContain("Avec votre page, vos visuels");
    expect(x).toContain("/ma-page");
    const bandeau = x.slice(x.indexOf("data-kit-sans-page"), x.indexOf("data-visuels-reseaux"));
    expect(bandeau).not.toContain("border-2");
  });

  it("page en ligne : aucun bandeau « sans page » (le kit normal a repris)", async () => {
    const x = await rendre();
    expect(x).not.toContain("data-kit-sans-page");
  });

  it("le réseau demandé par l'adresse ouvre son détail ; un réseau inconnu n'en ouvre aucun", async () => {
    const x = await rendre({ reseau: "instagram" });
    expect(x).toMatch(/<details[^>]*open=""[^>]*data-detail-reseau="instagram"/);
    expect(x).toContain('data-reseau="facebook"');
    expect(await rendre({ reseau: "myspace" })).not.toMatch(/<details[^>]*open=""/);
  });

  it("Google Business n'apparaît jamais, même si kitDe le renvoyait (décision de Will : éteint)", async () => {
    expect(await rendre()).not.toContain("google-business");
    h.google = true;
    const x = await rendre({ reseau: "google-business" });
    expect(x).not.toContain("google-business");
    expect(texte(x)).not.toContain("Google Business");
  });

  it.each([
    ["page-hors-ligne", "Votre kit s'ouvre quand votre page est en ligne."],
    ["sans-accord", "Indiquez-le dans Ma page web"],
    ["indisponible", "pas disponible pour le moment"],
  ] as const)("kit %s : message, aucun onglet", async (etat, phrase) => {
    h.etat = etat;
    const x = await rendre();
    expect(texte(x)).toContain(phrase);
    expect(x).not.toContain("data-onglet");
  });

  const lire = (x: string) =>
    x
      .replace(/<[^>]+>/g, " ")
      .replace(/&#x27;/g, "'")
      .replace(/\s+/g, " ");
  it.each([
    ["interrupteur éteint", () => void (h.actif = false), "Votre contrat n'est pas en cause."],
    [
      "dossier introuvable",
      () => void (h.dossier = null),
      "Ce lien ne permet pas d'ouvrir cette page.",
    ],
    [
      "non signé",
      () => void (h.dossier = { ...h.dossier, statut: "a_verifier" }),
      "Cette page s'ouvre une fois votre contrat signé.",
    ],
    [
      "restreint",
      () => void (h.dossier = { ...h.dossier, restreint: true }),
      "Votre espace est en accès limité",
    ],
    [
      "dossier retiré du réseau",
      () => void (h.dossier = { ...h.dossier, statut: "refuse" }),
      "Ce lien ne permet pas d'ouvrir cette page.",
    ],
    [
      "dossier résilié",
      () => void (h.dossier = { ...h.dossier, statut: "resilie" }),
      "Ce lien ne permet pas d'ouvrir cette page.",
    ],
  ])("%s : écran d'accès au message juste", async (_n, regler, phrase) => {
    regler();
    const x = await rendre();
    expect(lire(x)).toContain(phrase);
    expect(x).not.toContain("data-onglet");
  });

  it.each(["refuse", "resilie"] as const)(
    "statut %s : jamais « contrat signé »",
    async (statut) => {
      h.dossier = { ...h.dossier, statut };
      expect(lire(await rendre())).not.toContain("contrat signé");
    },
  );

  it("interrupteur éteint : jamais « contrat signé » (D3)", async () => {
    h.actif = false;
    expect(lire(await rendre())).not.toContain("contrat signé");
  });

  it("lien d'exemple : message dédié", async () => {
    expect(lire(await rendre({}, ID_DOSSIER_EXEMPLE))).toContain(
      "Ceci est un lien d'exemple : cette page ne s'y ouvre pas.",
    );
  });
});

describe("la vue du kit", () => {
  const ctx = {
    mode: "apporteur",
    id: ID,
    jeton: "j",
    base: `/apporteur/dossier/${ID}/j`,
  } as const;
  const kit = {
    personne: { url: "https://x.test/p" },
    descriptif: { titre: "T", court: "C", moyen: "M", long: "L" },
    reseaux: [
      {
        cle: "facebook",
        nom: "Réseau de démonstration",
        pourquoi: "",
        dureeEstimee: "",
        visuels: [{ id: "v1", libelle: "Visuel", usage: "Ici.", largeur: 10, hauteur: 10 }],
        champs: [{ champ: "Intro", longueur: "court", max: 80, lienPermis: true }],
        champLien: "",
        avertissements: [],
        etapesAdaptees: [
          { numero: 1, titre: "Premier geste", texte: "Texte neutre un." },
          { numero: 2, titre: "Second geste", texte: "Texte neutre deux." },
        ],
      },
    ],
  } as never;

  it("les étapes fournies s'affichent dans l'ordre, numérotées", () => {
    const t = texte(renderToStaticMarkup(<VueKitReseaux ctx={ctx} kit={kit} />));
    expect(t.indexOf("Étape 1")).toBeLessThan(t.indexOf("Étape 2"));
    expect(t).toContain("Premier geste");
    expect(t).not.toContain("arrivent bientôt");
  });

  it("un repère d'écran n'apparaît jamais seul : il est précédé de « À repérer : »", () => {
    const avec = {
      ...(kit as unknown as { reseaux: Array<Record<string, unknown>> }),
    };
    const k = {
      ...avec,
      reseaux: [
        {
          ...avec.reseaux[0],
          etapesAdaptees: [
            {
              numero: 2,
              titre: "Changez votre photo de profil",
              texte: "Touchez votre photo.",
              repereEcran: "l'icône appareil photo sur votre photo",
            },
          ],
        },
      ],
    } as never;
    const t = texte(renderToStaticMarkup(<VueKitReseaux ctx={ctx} kit={k} />));
    expect(t).toContain("À repérer : l'icône appareil photo sur votre photo.");
  });

  it("vue console : aucun lien, aucun jeton", () => {
    const x = renderToStaticMarkup(
      <VueKitReseaux
        ctx={{ mode: "console", id: ID, base: "/fr/x/apporteurs/1/espace" }}
        kit={kit}
      />,
    );
    expect(x).not.toContain("/png");
    expect(x).toContain("data-lien-inerte");
  });

  it("fiche sans photo validée : les images restent proposées (monogramme de l'initiale, pas de 404)", () => {
    const sansPhoto = {
      ...(kit as object),
      personne: { url: "https://x.test/p", jetonPhoto: null },
    } as never;
    const x = renderToStaticMarkup(<VueKitReseaux ctx={ctx} kit={sansPhoto} />);
    expect(x).toContain("/png");
    expect(x).not.toContain("data-sans-photo");
  });

  it("aucun texte sous 18 px", () => {
    const x = renderToStaticMarkup(<VueKitReseaux ctx={ctx} kit={kit} />);
    for (const m of x.matchAll(/text-\[(\d+)px\]/g))
      expect(Number(m[1])).toBeGreaterThanOrEqual(18);
  });
});

describe("la 4e famille dans le hub", () => {
  const ctx = {
    mode: "apporteur",
    id: ID,
    jeton: "j",
    base: `/apporteur/dossier/${ID}/j`,
  } as const;
  it("éteinte : absente", () => {
    const x = renderToStaticMarkup(<VueMesSupports ctx={ctx} q="" carte={null} />);
    expect(x).not.toContain("kit-reseaux");
  });
  it("allumée : une carte vers le kit et une pastille", () => {
    const x = renderToStaticMarkup(<VueMesSupports ctx={ctx} q="" carte={null} kitReseaux />);
    expect(x).toContain(`href="${ctx.base}/supports/kit-reseaux"`);
    expect(x).toContain('href="#kit-reseaux"');
    expect(texte(x)).toContain("Mon kit réseaux");
  });
  it("pendant une recherche : absente", () => {
    expect(
      renderToStaticMarkup(<VueMesSupports ctx={ctx} q="journée" carte={null} kitReseaux />),
    ).not.toContain("kit-reseaux");
  });
});
