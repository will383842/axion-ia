// DS-12 : « Mon compte » V10 (E-15). Rendu serveur, sans navigateur. Le compte bancaire est
// montré (réemploi de MonCompteBancaire tel quel) ; la vue administrateur est en lecture seule.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  section: null as Record<string, unknown> | null,
  avenant: null as Record<string, unknown> | null,
  lireSection: vi.fn(),
  vueEmail: null as Record<string, unknown> | null,
  avenantActif: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/features/apporteurs-reseau/changement-iban-espace-lecture", () => ({
  lireSectionCompte: (...a: unknown[]) => h.lireSection(...a),
}));
vi.mock("@/features/apporteurs-reseau/avenant/depot", () => ({
  avenantActif: (...a: unknown[]) => h.avenantActif(...a),
  // Les lignes acceptées ou enregistrées : ici, celle de `avenantActif` quand elle l'est.
  avenantsAcceptes: async (id: string) => {
    const l = await h.avenantActif(id);
    return l && l.statut !== "propose"
      ? [{ id: "l1", texteContratSha256: "c".repeat(64), ...l }]
      : [];
  },
}));
vi.mock("../../changement-email-lecture", () => ({ lireVueEmail: async () => h.vueEmail }));
vi.mock("../../actions-email", () => ({
  demanderChangementEmailAction: vi.fn(),
  annulerChangementEmailAction: vi.fn(),
}));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  getSignedUrlR2: vi.fn(async () => "https://r2.test/avenant.pdf"),
}));
vi.mock("@/features/apporteurs-reseau/documents-prives", () => ({ lireLivret: async () => null }));
vi.mock("../../actions-compte", () => ({
  demanderChangementCompteAction: vi.fn(),
  annulerChangementCompteAction: vi.fn(),
}));
vi.mock("../../actions", () => ({ deposerPieceAction: vi.fn() }));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import {
  NOM_AVENANT_4_JOINT,
  NOM_CONTRAT_2_13_JOINT,
  NOM_FICHE_4_JOINTE,
} from "@/features/apporteurs-reseau/avenant/noms-pieces";
import { getSignedUrlR2 } from "@/lib/r2-storage";

import type { ContexteEspace } from "../../_vues/contexte";
import { TEXTES_EMAIL } from "../../textes-email";
import { VueMonCompteV10 } from "../VueMonCompteV10";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-valide";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const CTX: ContexteEspace = { mode: "apporteur", id: ID, jeton: JETON, base: BASE };
const CTX_CONSOLE: ContexteEspace = {
  mode: "console",
  id: ID,
  base: "/fr/console/apporteurs/x/espace",
};

const rendre = async (ctx: ContexteEspace = CTX, pieces: unknown[] = [], codeEmail?: string) =>
  renderToStaticMarkup(
    await VueMonCompteV10({
      ctx,
      dossierId: ID,
      statut: "signe",
      aContratSigne: true,
      pieces: pieces as never,
      ...(codeEmail !== undefined ? { codeEmail } : {}),
    }),
  );
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

beforeEach(() => {
  h.lireSection.mockReset();
  h.avenantActif.mockReset();
  h.lireSection.mockResolvedValue({
    fin4: "1234",
    demandeId: null,
    etat: { etat: "normal" },
    demandeeAt: null,
    confirmeeAt: null,
  });
  h.avenantActif.mockResolvedValue(null);
  h.vueEmail = { adresseMasquee: "a***@exemple.fr", enAttente: null };
});

describe("Mon compte V10 : résultat du changement d'e-mail (?email=)", () => {
  it("code connu « envoye » : le texte correspondant s'affiche", async () => {
    const t = texte(await rendre(CTX, [], "envoye"));
    expect(t).toContain(TEXTES_EMAIL.codes.envoye);
  });

  it("code inconnu ou hostile : aucun texte de résultat, rien n'est recopié", async () => {
    const html = await rendre(CTX, [], "<script>");
    expect(html).not.toContain("&lt;script&gt;");
    for (const m of Object.values(TEXTES_EMAIL.codes)) expect(texte(html)).not.toContain(m);
  });
});

describe("Mon compte V10 : les cartes", () => {
  it("montre le compte bancaire (fin du compte) avec le formulaire existant et les mêmes champs cachés", async () => {
    const html = await rendre();
    expect(texte(html)).toContain("1234");
    expect(html).toContain(`name="id" value="${ID}"`);
    expect(html).toContain(`name="jeton" value="${JETON}"`);
    expect(h.lireSection).toHaveBeenCalledWith(ID, false);
  });

  it("changement en attente : la carte dit quoi confirmer", async () => {
    h.lireSection.mockResolvedValue({
      fin4: "1234",
      demandeId: "d",
      etat: { etat: "a-confirmer" },
      demandeeAt: new Date("2026-12-20T10:00:00Z"),
      confirmeeAt: null,
    });
    const t = texte(await rendre());
    expect(t).toContain("Confirmez votre nouveau compte bancaire");
    expect(t).not.toContain("Regardez vos e-mails");
  });

  it("rend les neuf cartes dans l'ordre de la maquette", async () => {
    // Les raccourcis du haut (C13) répètent des noms de cartes : on juge l'ordre des cartes sans eux.
    const t = texte((await rendre()).replace(/<nav[^>]*data-reperes[\s\S]*?<\/nav>/, ""));
    const ordre = [
      "Mon contrat",
      "Mes pièces",
      "Mon compte bancaire",
      "Ma photo",
      "Mes avenants",
      "Documents remis",
      "Ma page web",
      "Affichage",
      "Sécurité",
    ];
    const pos = ordre.map((m) => t.indexOf(m));
    expect(pos.every((p) => p >= 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
  });

  it("C13 : des raccourcis vers le contrat, la banque et la photo, chacun vers sa carte", async () => {
    const html = await rendre();
    const nav = /<nav[^>]*data-reperes[\s\S]*?<\/nav>/.exec(html)![0];
    for (const [ancre, nom] of [
      ["contrat", "Mon contrat"],
      ["compte", "Ma banque"],
      ["photo", "Ma photo"],
    ] as const) {
      expect(nav).toContain(`href="#${ancre}"`);
      expect(nav).toContain(nom);
      expect(html).toContain(`id="${ancre}"`);
    }
  });

  it("IMP-16 : rubrique RGPD (accès, suppression, durées lues des règles) et lien vers l'aide", async () => {
    const html = await rendre();
    const t = texte(html);
    expect(t).toContain("Mes données personnelles");
    expect(t).toContain("Accès");
    expect(t).toContain("Suppression");
    expect(t).toContain("10 ans après la clôture");
    expect(t).toContain("le temps de notre relation et des obligations légales");
    const rgpd = t.slice(t.indexOf("Mes données personnelles"), t.indexOf("Documents remis"));
    expect(rgpd).not.toMatch(/6 mois|24 mois|5 ans/);
    expect(html).toContain(`${BASE}/aide?sujet=donnees`);
    expect(t.indexOf("Mes données personnelles")).toBeLessThan(t.indexOf("Documents remis"));
  });

  it("2-F1 : chaque document remis garde sa phrase descriptive", async () => {
    const t = texte(await rendre());
    for (const phrase of [
      "Ce guide vous est remis avec votre contrat",
      "Comment vos commissions sont calculées et versées, expliqué simplement.",
    ])
      expect(t.replace(/&#x27;/g, "'")).toContain(phrase);
  });

  it("IMP-16 : en console, la rubrique RGPD est lisible mais sans lien actif", async () => {
    const html = await rendre(CTX_CONSOLE);
    expect(texte(html)).toContain("Mes données personnelles");
    expect(html).not.toContain("/aide?sujet=autre");
    expect(html).not.toContain("/fr/politique-confidentialite");
  });

  it("dit ce que notre logiciel de suivi (CRM) reçoit, sans case ni alerte, équipe comprise", async () => {
    for (const ctx of [undefined, CTX_CONSOLE]) {
      const html = await rendre(ctx);
      const bloc = html.slice(html.indexOf('data-rgpd="crm"'));
      expect(texte(bloc)).toContain("Votre contrat et notre logiciel de suivi");
      expect(texte(bloc)).toContain("votre type d’activité (particulier ou société)");
      expect(texte(bloc)).toContain("jamais l’adresse elle-même");
    }
  });

  it("le lien vers la politique ne donne jamais l'adresse de l'espace (aucun Referer)", async () => {
    const lien =
      /<a[^>]*href="\/fr\/politique-confidentialite"[^>]*>/.exec(await rendre())?.[0] ?? "";
    expect(lien).toContain('referrerPolicy="no-referrer"');
    expect(lien).toContain('rel="noreferrer noopener"');
  });

  it("V-18 : « Ma photo » mène à l'écran photo, « Ma page » reste à Ma page", async () => {
    const html = await rendre();
    expect(html).toContain(`href="${BASE}/photo"`);
    expect(html).toContain(`href="${BASE}/ma-page"`);
  });

  it("le contrat se télécharge par la route existante", async () => {
    expect(await rendre()).toContain(`href="${BASE}/contrat?dl=1"`);
  });

  it("avenant proposé : lien vers la page d'avenant ; sinon « aucun avenant en attente »", async () => {
    expect(texte(await rendre())).toMatch(/Aucun avenant en attente/);
    h.avenantActif.mockResolvedValue({
      statut: "propose",
      accepteAt: null,
      enregistreAt: null,
      versionDepart: "2.6",
      versionCible: "2.8",
      preuve: null,
      pdfCle: null,
    });
    const html = await rendre();
    expect(html).toContain(`href="${BASE}/avenant"`);
    expect(h.avenantActif).toHaveBeenCalledWith(ID);
  });

  it("avenant accepté avec preuve : titre, date, empreinte et contrat en vigueur", async () => {
    h.avenantActif.mockResolvedValue({
      statut: "enregistre",
      accepteAt: new Date("2026-11-03T10:00:00Z"),
      enregistreAt: new Date("2026-11-05T10:00:00Z"),
      versionDepart: "2.6",
      versionCible: "2.8",
      preuve: {
        accepteAt: "2026-11-03T10:00:00Z",
        texteRempliSha256: "ab12cd34ef56".padEnd(64, "0"),
      },
      pdfCle: null,
    });
    const html = await rendre();
    const t = texte(html);
    expect(t).toContain("Preuve d'acceptation de l'avenant");
    expect(html).toContain('<span class="font-mono">ab12cd34ef56…</span>');
    expect(t).toMatch(/Votre contrat en vigueur est la version 2\.8/);
  });

  it("avenant n° 4 : bien nommé, avec son PDF, le contrat 2.13 et la fiche acceptée", async () => {
    const cle = `documents-apporteurs/fiche-commissions/${"f".repeat(64)}.pdf`;
    h.avenantActif.mockResolvedValue({
      statut: "enregistre",
      accepteAt: new Date("2027-02-10T10:00:00Z"),
      enregistreAt: new Date("2027-02-11T10:00:00Z"),
      versionDepart: "2.6",
      versionCible: "2.13",
      preuve: {
        accepteAt: "2027-02-10T10:00:00Z",
        texteRempliSha256: "ab12cd34ef56".padEnd(64, "0"),
        ficheCommissions: { cle, sha256: "f".repeat(64) },
      },
      pdfCle: "apporteurs/x/avenant-2.13.pdf",
      texteContratSha256: "1".repeat(64),
    });
    const t = texte(await rendre());
    expect(t).toContain("Avenant n° 4, version 2.13");
    expect(t).not.toContain("Avenant 2.8");
    expect(t).toContain("Ouvrir le contrat 2.13 (PDF)");
    expect(t).toContain("Ouvrir la fiche des commissions jointe (PDF)");
    const demandes = vi.mocked(getSignedUrlR2).mock.calls.map((c) => [c[0], c[2]?.fichier?.nom]);
    expect(demandes).toEqual(
      expect.arrayContaining([
        ["apporteurs/x/avenant-2.13.pdf", NOM_AVENANT_4_JOINT],
        [`apporteurs/${ID}/contrat-2.13-${"1".repeat(16)}.pdf`, NOM_CONTRAT_2_13_JOINT],
        [cle, NOM_FICHE_4_JOINTE],
      ]),
    );
    const console4 = texte(await rendre(CTX_CONSOLE));
    expect(console4).not.toContain("Ouvrir le contrat 2.13");
    expect(console4).not.toContain("Ouvrir la fiche des commissions");
  });

  it("dépôt de pièces réemployé : l'attestation de vigilance se dépose ici", async () => {
    const html = await rendre();
    expect(html).toMatch(/type="file"/);
  });

  it("« Couper les animations » : case + CSS :has(), non mémorisée, écrite « pour cette visite »", async () => {
    const html = await rendre();
    expect(html).toMatch(/<input[^>]+type="checkbox"/);
    expect(html).toMatch(/Couper les animations/);
    expect(texte(html)).toMatch(/pour cette visite/);
    expect(html).toMatch(/has-\[input\[data-couper-animations\]:checked\]/);
  });

  it("« Se déconnecter ? » demande confirmation avec le même formulaire que le cadre", async () => {
    const html = await rendre();
    expect(html).toContain("<details");
    expect(texte(html)).toContain("Se déconnecter ?");
    expect(html).toContain("/__se-deconnecter");
  });

  it("plus aucune carte « Bientôt » ni texte provisoire", async () => {
    const t = texte(await rendre());
    expect(t).not.toMatch(/bientôt/i);
    expect(t).not.toContain("Téléphone d'affichage");
    expect(t).not.toContain("préférences d'e-mails");
  });

  it("changement d'e-mail : formulaire réemployé avec id et jeton cachés", async () => {
    const html = await rendre();
    expect(texte(html)).toContain("a***@exemple.fr");
    expect(html).toMatch(
      /<input[^>]+type="email"[^>]+name="email"|<input[^>]+name="email"[^>]+type="email"/,
    );
    expect(html).toContain(`name="jeton" value="${JETON}"`);
  });

  it("changement d'e-mail éteint : aucune carte e-mail", async () => {
    h.vueEmail = null;
    expect(await rendre()).not.toMatch(/type="email"/);
  });

  it("changement d'e-mail en console : lecture seule, sans formulaire ni jeton", async () => {
    const html = await rendre(CTX_CONSOLE);
    expect(html).not.toMatch(/type="email"/);
    expect(html).not.toContain(JETON);
  });

  it("aucune trace de challenge (interrupteurs éteints)", async () => {
    expect(texte(await rendre())).not.toMatch(/challenge|prime du mois|présenter un contact/i);
  });
});

describe("Mon compte V10 : vue administrateur", () => {
  it("lecture seule : aucun formulaire, aucun champ, aucun jeton", async () => {
    const html = await rendre(CTX_CONSOLE);
    expect(html).not.toMatch(/<form|<input|<button/);
    expect(html).not.toContain(JETON);
    expect(texte(html)).toContain("1234");
  });
});
