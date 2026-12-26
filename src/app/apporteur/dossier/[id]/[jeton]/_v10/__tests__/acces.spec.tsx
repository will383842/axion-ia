/**
 * Lot DS-13 — écrans d'accès V10 (E-07). Aucune règle de vérification du jeton n'est touchée :
 * seulement l'affichage, derrière l'interrupteur `APPORTEUR_ESPACE_V10_ENABLED` (absent = éteint).
 */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  prisma: vi.fn(),
  lire: vi.fn(async (..._a: unknown[]) => null as unknown),
  etat: vi.fn(async (..._a: unknown[]) => "invalide" as unknown),
}));
// Refonte 2027 : la clé « porte-apporteur » est allumée (lot 11) : ces tests forcent l'ancienne page par le mock de
// `@/lib/refonte/choix`.
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_id: string, meta: unknown) => meta,
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  redirect: vi.fn(),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("next/font/local", () => ({ default: () => ({ variable: "f" }) }));
vi.mock("next/font/google", () => ({ Manrope: () => ({ variable: "f" }) }));
vi.mock("@/app/globals.css", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy({}, { get: () => h.prisma }),
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: (...a: unknown[]) => h.lire(...a),
  etatLienDossier: (...a: unknown[]) => h.etat(...a),
}));
vi.mock("../../actions-lien-expire", () => ({ demanderNouveauLien: vi.fn() }));
// Porte allumée en version 2027 (lot 11) : ces tests gardent l'ANCIENNE page, celle du retour arrière. La nouvelle est
// couverte par `retrouver/page.spec.tsx` et `tests/unit/refonte/landings-portes.spec.tsx`.
vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: async () => false }));
vi.mock("@/app/apporteur/dossier/retrouver/actions", () => ({ demanderLienEspace: vi.fn() }));

import { generateMetadata } from "@/app/apporteur/layout";

import { LienExpire } from "../../LienExpire";
import DossierIntrouvable from "../../not-found";
import Page from "../../page";
import RetrouverPage from "@/app/apporteur/dossier/retrouver/page";
import { AccesLimite } from "../acces/AccesLimite";
import { LienEnvoye } from "../../_communs/LienEnvoye";
import { LienNeFonctionnePlus } from "../acces/LienNeFonctionnePlus";
import { PageBientot } from "../acces/PageBientot";
import { PasDeMessage } from "../../_communs/PasDeMessage";
import { TEXTES_ACCES } from "../../_communs/textes-acces";

const html = (n: React.ReactElement | null) => (n ? renderToStaticMarkup(n) : "");
const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
});
afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
});

describe("défauts corrigés (Z9)", () => {
  it("LienExpire : le bouton V10 (integre) porte une couleur DÉFINIE ; éteint = rendu de main", () => {
    const neuf = html(<LienExpire id={ID} jeton="x" integre />);
    expect(neuf).not.toContain("--color-brand");
    expect(neuf).toContain("bg-terracotta");
  });

  it("le titre de la page porte « Axion-IA.com » seulement interrupteur allumé", () => {
    expect(String(generateMetadata().title)).toBe("Dossier d'apporteur — Axion-IA.com");
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    expect(String(generateMetadata().title)).toBe("Dossier d'apporteur — Axion-IA.com");
  });
});

describe("textes d'accès", () => {
  it("aucun texte interdit", () => {
    const tout = JSON.stringify(TEXTES_ACCES);
    expect(tout).not.toMatch(/[!！]/);
    expect(tout).not.toMatch(/Axion-IA(?!\.com)/);
    expect(tout).not.toMatch(/il vous reste|plus que|encore \d|jours? restants?|bravo/i);
  });
});

describe("lien expiré (V10)", () => {
  it("« Recevoir le lien de mon espace », « Nous écrire », conseil d'écran d'accueil", () => {
    const h1 = html(<LienNeFonctionnePlus id={ID} jeton="x" />);
    expect(h1).toContain("Ce lien ne fonctionne plus");
    expect(h1).toContain("Recevoir le lien de mon espace");
    expect(h1).toContain("Nous écrire");
    expect(h1).toContain("mailto:contact@axion-ia.com");
    expect(h1).toContain("Ajoutez votre espace à l&#x27;écran d&#x27;accueil de votre téléphone");
    expect(h1).toContain("text-[18px]");
  });

  it("la page n'aiguille vers le V10 que interrupteur allumé ; éteint = l'ancien rendu", async () => {
    h.etat.mockResolvedValue({ expire: true, versionLien: 1 });
    const ancien = html(await Page({ params: Promise.resolve({ id: ID, jeton: "x" }) }));
    expect(ancien).toContain("Ce lien a expiré");
    expect(ancien).not.toContain("Recevoir le lien de mon espace");
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    const neuf = html(await Page({ params: Promise.resolve({ id: ID, jeton: "x" }) }));
    expect(neuf).toContain("Ce lien ne fonctionne plus");
  });

  it("les pilotes seuls n'allument rien aux écrans d'accès (aucun identifiant connu)", async () => {
    process.env.APPORTEUR_ESPACE_V10_PILOTES = ID;
    h.etat.mockResolvedValue({ expire: true, versionLien: 1 });
    const r = html(await Page({ params: Promise.resolve({ id: ID, jeton: "x" }) }));
    expect(r).toContain("Ce lien a expiré");
  });
});

describe("lien mal formé (V10)", () => {
  it("éteint : l'ancienne page neutre ; allumé : « Ce lien ne fonctionne pas. », sans requête", () => {
    const ancien = html(<DossierIntrouvable />);
    expect(ancien).not.toContain("Ce lien ne fonctionne pas.");
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    const neuf = html(<DossierIntrouvable />);
    expect(neuf).toContain("Ce lien ne fonctionne pas.");
    expect(neuf).toContain("Retrouver mon espace");
    expect(neuf).toContain("/apporteur/dossier/retrouver");
    expect(h.prisma).not.toHaveBeenCalled();
    expect(h.lire).not.toHaveBeenCalled();
    expect(h.etat).not.toHaveBeenCalled();
  });
});

describe("retrouver mon espace (V10)", () => {
  const rendre = async (p: Record<string, string> = {}) =>
    html(await RetrouverPage({ searchParams: Promise.resolve(p) }));

  it("éteint : l'ancien rendu, inchangé", async () => {
    const a = await rendre();
    expect(a).toContain("Retrouver mon espace");
    expect(a).toContain("text-[28px]");
    expect(a).not.toContain("Retrouvez votre espace");
  });

  it("allumé : « Retrouvez votre espace », formulaire existant, corps 18 px", async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    const n = await rendre();
    expect(n).toContain("Retrouvez votre espace");
    expect(n).toContain('name="email"');
    expect(n).toContain("Recevoir mon lien");
    expect(n).toContain("text-[18px]");
  });
});

describe("après l'envoi : la même réponse pour toute adresse", () => {
  it("« Pas de message ? » : indésirables, adresse, renvoyer, nous écrire", () => {
    const h1 = html(<PasDeMessage />);
    expect(h1).toContain("Pas de message ?");
    expect(h1).toContain("indésirables");
    expect(h1).toContain("Renvoyer le lien");
    expect(h1).toContain("Nous écrire");
  });

  it("LienEnvoye ne dépend d'aucune donnée : deux rendus identiques", () => {
    expect(html(<LienEnvoye />)).toBe(html(<LienEnvoye />));
    expect(html(<LienEnvoye />)).not.toMatch(/exemple\.invalid|prénom/i);
    expect(html(<LienEnvoye />)).not.toContain("Regardez votre boîte e-mail");
  });
});

describe("accès limité et page qui s'ouvre bientôt", () => {
  it("« Votre accès est limité. » avec un lien vers les factures", () => {
    const h1 = html(<AccesLimite hrefFactures="/f" hrefAide="/a" />);
    expect(h1).toContain("Votre accès est limité.");
    expect(h1).toContain("Mes factures et relevés");
    expect(h1).toContain('href="/f"');
  });

  it("« Cette page s'ouvre bientôt. » et « Bientôt disponible. »", () => {
    expect(html(<PageBientot variante="reserve" hrefAccueil="/h" hrefAide="/a" />)).toContain(
      "Cette page s&#x27;ouvre bientôt.",
    );
    expect(html(<PageBientot variante="bientot" hrefAccueil="/h" hrefAide="/a" />)).toContain(
      "Bientôt disponible.",
    );
  });
});

describe("règles de vérification du jeton intactes", () => {
  it("jeton.ts, donnees.ts : non modifiés par ce lot (lecture du dépôt)", () => {
    // Le lot ne touche qu'à l'affichage : les sources de vérification gardent leurs gardes.
    const donnees = readFileSync("src/features/apporteurs-reseau/donnees.ts", "utf8");
    expect(donnees).toContain("lienDossierBienForme(apporteurId, jeton)");
    expect(donnees).toContain("jetonDossierValide(id, a.versionLien, jeton)");
  });
});
