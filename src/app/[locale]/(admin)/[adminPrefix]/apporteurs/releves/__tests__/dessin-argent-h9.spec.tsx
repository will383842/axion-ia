// Lot 6-H9 — relevés, comptes bancaires et journal : chaque montant de l'écran actuel se retrouve au
// nouveau dessin, les mêmes gestes selon le rôle, et rien ne change tant que le réglage est éteint.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "super_admin" }));

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(u);
  },
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...p }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...p}>
      {children}
    </a>
  ),
}));
vi.mock("@/features/apporteurs-reseau/releve-mensuel/actions-envoi", () => ({
  envoyerATousAction: async () => ({ etat: "initial" }),
  renvoyerEchecsAction: async () => ({ etat: "initial" }),
  envoyerRectificatifAction: async () => ({ etat: "initial" }),
}));
vi.mock("@/features/apporteurs-reseau/releve-mensuel/actions-preparation", () => ({
  preparerRelevesAction: async () => ({ etat: "initial" }),
  recalculerReleveAction: async () => ({ etat: "initial" }),
  ecarterReleveAction: async () => ({ etat: "initial" }),
  retablirReleveAction: async () => ({ etat: "initial" }),
}));
vi.mock("@/features/apporteurs-reseau/actions-changement-iban", () => ({
  validerChangementCompteAction: async () => ({ ok: true }),
  refuserChangementCompteAction: async () => ({ ok: true }),
}));

const releve = (n: number, statut: string) => ({
  id: `r${n}`,
  numero: `REL-2026-11-000${n}`,
  apporteurId: `a${n}`,
  apporteurNom: `Personne Inventée ${n}`,
  rang: 0,
  statut,
  jamaisPris: statut === "prepare",
  nbLignes: n,
  facturesHtCents: 111_100 * n,
  avoirsHtCents: 22_200 * n,
  tvaCents: n === 2 ? null : 3_330 * n,
  ttcCents: n === 2 ? null : 133_320 * n,
  viresTtcCents: 44_400 * n,
  enAttenteHtCents: 5_550 * n,
  cumulAnneeHtCents: 999_900,
  empreinteCourte: `abcd000${n}`,
  pdfDisponible: true,
  emailPresent: true,
  erreur: n === 3 ? "relais indisponible" : null,
  motifEcart: n === 4 ? "Dossier retiré" : null,
  envoyeAt: statut === "envoye" ? new Date("2026-12-02T09:00:00Z") : null,
});

vi.mock("@/features/apporteurs-reseau/releve-mensuel/statistiques", async (orig) => {
  const reel =
    await orig<typeof import("@/features/apporteurs-reseau/releve-mensuel/statistiques")>();
  return {
    ...reel,
    lireVueStatistiques: async () => ({
      cartes: {
        periode: "2026-11",
        apporteursSignes: 11,
        avecMouvement: 9,
        facturesHtCents: 950_000,
        viresTtcCents: 1_140_000,
        enAttenteHtCents: 420_000,
        cumulAnneeHtCents: 9_000_000,
        source: "releves" as const,
      },
      serie: [
        {
          periode: "2026-10",
          source: "releves" as const,
          facturesHtCents: 900_000,
          avoirsHtCents: 0,
          viresTtcCents: 1,
        },
        {
          periode: "2026-11",
          source: "releves" as const,
          facturesHtCents: 950_000,
          avoirsHtCents: 0,
          viresTtcCents: 1,
        },
      ],
      periodes: [
        { periode: "2026-11", prepares: 3, envoyes: 8, echecs: 1, ecartes: 0 },
        { periode: "2026-10", prepares: 0, envoyes: 9, echecs: 0, ecartes: 1 },
      ],
    }),
    lireVuePeriode: async () => ({
      cibles: [{ apporteurId: "a9", nom: "Absente Inventée" }],
      releves: [releve(1, "prepare"), releve(2, "envoye"), releve(3, "echec"), releve(4, "ecarte")],
    }),
  };
});

vi.mock("@/features/apporteurs-reseau/requetes-changements-iban", () => ({
  etatConsole: () => ({ secretAbsent: false, interrupteurAllume: true }),
  listerDemandesConsole: async () => [
    {
      id: "11111111-1111-4111-8111-111111111111",
      apporteurId: "a1",
      statut: "confirmee",
      fin4: "0189",
      ancienFin4: "3333",
      demandeeAt: new Date("2026-12-01T10:00:00Z"),
      confirmeeAt: new Date("2026-12-02T10:00:00Z"),
      decidable: true,
      motifRefus: null,
    },
  ],
  lireDetailDemande: async () => ({
    demande: {
      id: "11111111-1111-4111-8111-111111111111",
      apporteurId: "a1",
      statut: "confirmee",
      fin4: "0189",
      ancienFin4: "3333",
      demandeeAt: new Date("2026-12-01T10:00:00Z"),
      confirmeeAt: new Date("2026-12-02T10:00:00Z"),
      decidable: false,
      motifRefus: null,
    },
    alertes: [{ code: "deja-connu", apporteurId: "a2" }],
    adresseChangeeLe: new Date("2026-11-20T10:00:00Z"),
    accesCoupeApresContestation: true,
  }),
}));

const piece = (n: number, extra: Record<string, unknown> = {}) => ({
  numero: `AXI-APP-2026-000${n}`,
  genre: "facture" as const,
  emiseAt: new Date("2026-11-05T10:00:00Z"),
  factureRectifiee: null,
  denomination: `Entreprise Inventée ${n}`,
  siren: null,
  regimeTva: "assujetti" as const,
  numeroTva: null,
  totalHtCents: 50_000 * n,
  totalTvaCents: 10_000 * n,
  totalTtcCents: 60_000 * n,
  origine: "x",
  viree: [new Date("2026-11-20T10:00:00Z")],
  ...extra,
});
vi.mock("@/features/apporteurs-reseau/journal-autofactures", () => ({
  lireJournal: async () => ({
    lignes: [
      piece(1),
      piece(2, { genre: "avoir", factureRectifiee: "AXI-APP-2026-0001", viree: [] }),
      piece(3, { totalHtCents: null }),
    ],
    trous: ["AXI-APP-2026-0058"],
  }),
}));

import PageComptes from "../../changements-de-compte/page";
import PageDetail from "../../changements-de-compte/[demandeId]/page";
import PageJournal from "../../commissions/journal/page";
import PageListe from "../page";
import PagePeriode from "../[periode]/page";

const ENVS = ["APPORTEUR_CONSOLE_V10_ENABLED", "APPORTEUR_CONSOLE_DESSIN_ENABLED"];
afterEach(() => {
  for (const e of ENVS) delete process.env[e];
  h.role = "super_admin";
});

const params = Promise.resolve({ adminPrefix: "gestion" });
const vide = Promise.resolve({});
const ecrans = {
  liste: () => PageListe({ params }),
  periode: () =>
    PagePeriode({
      params: Promise.resolve({ adminPrefix: "gestion", periode: "2026-11" }),
      searchParams: vide,
    }),
  journal: () => PageJournal({ params, searchParams: vide }),
  comptes: () => PageComptes({ params }),
  detail: () =>
    PageDetail({
      params: Promise.resolve({
        adminPrefix: "gestion",
        demandeId: "11111111-1111-4111-8111-111111111111",
      }),
      searchParams: vide,
    }),
};

async function rendre(ecran: keyof typeof ecrans, dessin: boolean): Promise<string> {
  process.env.APPORTEUR_CONSOLE_V10_ENABLED = "true";
  if (dessin) process.env.APPORTEUR_CONSOLE_DESSIN_ENABLED = "true";
  else delete process.env.APPORTEUR_CONSOLE_DESSIN_ENABLED;
  return renderToStaticMarkup(await ecrans[ecran]());
}

const texte = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .replace(/&#x27;/g, "'");

/** Tous les montants écrits, avec leur nombre d'apparitions distinctes. */
const montants = (html: string) =>
  [...new Set(texte(html).match(/−?-?\d{1,3}(?:[  ]\d{3})*,\d{2}(?: €)?/g) ?? [])]
    .map((m) => m.replace(/[  ]?€$/, ""))
    .sort();

const liens = (html: string) =>
  [...new Set([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!))].sort();

describe("lot 6-H9 : montants et liens identiques à l'écran actuel", () => {
  it.each(["liste", "periode", "journal"] as const)("%s : mêmes montants", async (ecran) => {
    const avant = montants(await rendre(ecran, false));
    const apres = montants(await rendre(ecran, true));
    expect(avant.length).toBeGreaterThan(3);
    expect(apres).toEqual(avant);
  });

  it.each(["liste", "periode", "journal", "comptes", "detail"] as const)(
    "%s : aucun lien perdu",
    async (ecran) => {
      const avant = liens(await rendre(ecran, false));
      const apres = liens(await rendre(ecran, true));
      for (const l of avant) expect(apres).toContain(l);
    },
  );

  it("journal : totaux nets écrits à l'identique", async () => {
    const t = texte(await rendre("journal", true));
    // 500,00 (facture) − 1 000,00 (avoir) ; la pièce sans totaux n'entre pas.
    expect(t).toMatch(/HT −500,00 €/);
    expect(t).toMatch(/TVA −100,00 € · TTC −600,00 €/);
  });
});

describe("lot 6-H9 : rôles", () => {
  it.each(["super_admin", "admin"])("%s : gestes sur les relevés", async (role) => {
    h.role = role;
    const html = await rendre("periode", true);
    expect(html).toContain("Gestes sur le relevé REL-2026-11-0001");
    expect(html).toContain("Envoyer les relevés à tout le monde");
    expect(html).toContain("pdf?numero=");
  });
  it.each(["secretary", "responsable_qualite"])("%s : lecture sans geste", async (role) => {
    h.role = role;
    const periode = await rendre("periode", true);
    expect(periode).not.toMatch(/<button/);
    expect(periode).not.toContain("pdf?numero=");
    const detail = await rendre("detail", true);
    expect(detail).not.toMatch(/<button|<form/);
    expect(detail).not.toContain("/rib");
    expect(await rendre("journal", true)).not.toContain("format=csv");
  });
  it("seul le super administrateur décide d'un compte", async () => {
    expect(await rendre("detail", true)).toContain("Valider le changement");
    h.role = "admin";
    expect(await rendre("detail", true)).not.toContain("Valider le changement");
  });
});

describe("lot 6-H9 : détail d'un compte", () => {
  it("garde les trois alertes, le délai et aucun IBAN entier", async () => {
    const t = texte(await rendre("detail", true));
    expect(t).toContain("Accès à l'espace coupé après contestation");
    expect(t).toContain("Adresse e-mail changée le 20 novembre 2026");
    expect(t).toContain("Ce compte est déjà celui d'un autre apporteur");
    expect(t).toContain("Le délai d'opposition de 72 heures n'est pas écoulé.");
    expect(t).toContain("Demande du 1 décembre 2026");
    expect(t).not.toMatch(/FR\d{2}[ \d]{10,}/);
  });
});
