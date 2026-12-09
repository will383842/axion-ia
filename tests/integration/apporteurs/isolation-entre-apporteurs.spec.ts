/**
 * ISOLATION ENTRE APPORTEURS CONTRE UN VRAI POSTGRES (lot A1 du cahier V10 ; P1-01 de 23 ;
 * T-ROL-05, T-ROL-06, S-01, S-02 ; 21 § 3.3).
 *
 *     pnpm test:integration -- tests/integration/apporteurs/isolation-entre-apporteurs.spec.ts
 *
 * Question posée : le jeton de l'apporteur A ouvre-t-il QUELQUE CHOSE de l'apporteur B ?
 * Deux apporteurs complets (A et B : pièce, autofacture, avoir, relevé) sont semés ; chaque route
 * (`route.ts`) et chaque Server Action de l'espace est appelée pour de vrai, contre la base.
 * Seuls les effets de bord externes sont simulés (R2, débit, adresse IP, rendu de navigation).
 *
 * La preuve n'est pas « ça répond 404 » mais « ça répond EXACTEMENT comme pour un objet absent » :
 * statut, corps et en-têtes identiques à ceux d'une requête portant un identifiant inexistant.
 * Aucune différence ne doit révéler que B existe.
 *
 * Cas, pour chaque route :
 *   1. identifiant de B + jeton de A ;
 *   2. identifiant de A + jeton de A + objet enfant de B (numéro de facture, de relevé) ;
 *   3. jeton altéré d'un caractère ;
 *   4. ancien jeton après « se déconnecter » (`versionLien`) ;
 *   5. dossier retiré du réseau ;
 *   6. lien mal formé : aucune requête en base ;
 * + un témoin : le lien légitime de A est bien servi (sinon la preuve serait creuse).
 *
 * Une route qui FUIRAIT ne serait pas corrigée ici (fichiers d'une autre session) : son cas serait
 * marqué `it.fails` avec « fuite à corriger, PR séparée ». Aucune fuite n'a été relevée.
 *
 * Sans `DATABASE_URL`, ce fichier ÉCHOUE — il ne se saute pas.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  appelsR2: [] as string[],
}));

// Effets de bord externes : jamais le réseau. R2 rend un faux PDF qui PORTE sa clé, de sorte
// qu'un octet d'un autre apporteur serait visible dans le corps de la réponse.
vi.mock("@/lib/r2-storage", () => ({
  getObjectBufferR2: async (cle: string) => {
    h.appelsR2.push(cle);
    return Buffer.from(`%PDF-1.4 ${cle}`);
  },
  isR2Configured: () => true,
  putObjectR2: async () => undefined,
  deleteObjectR2: async () => undefined,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "203.0.113.9",
  getClientUserAgent: async () => "vitest",
}));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash-fixe" }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: () => undefined }));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/journal-connexions-requete", () => ({
  noterConnexionDeLaRequete: async () => undefined,
}));

import { PrismaClient } from "../../../prisma/generated/client";
import { encryptPii } from "../../../src/lib/pii-crypto";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { jetonDossier } from "../../../src/features/apporteurs-reseau/jeton";

const prisma = new PrismaClient();

const INTERRUPTEURS = [
  "APPORTEUR_MES_COMMISSIONS_ENABLED",
  "APPORTEUR_SUPPORTS_FICHES_ENABLED",
  "APPORTEUR_CARTE_VISITE_ENABLED",
  "APPORTEUR_CHALLENGES_ESPACE_ENABLED",
] as const;

type Apporteur = {
  id: string;
  versionLien: number;
  jeton: string;
  facture: string;
  avoir: string;
  releve: string;
  pieceId: string;
  /** Marque unique : elle ne doit JAMAIS apparaître dans une réponse faite à un autre apporteur. */
  marque: string;
};

let A: Apporteur;
let B: Apporteur;
let RETIRE: Apporteur;
let sequence = 0;

const PREFIXE_SOCIETE = "Isolation-A1-";

/**
 * Numéros uniques à chaque exécution : un relevé « envoyé » est en ajout seul (déclencheur) et un
 * numéro d'autofacture est réservé à vie à son apporteur, donc rien ne s'efface. La base
 * d'intégration est jetable ; les lignes de ce fichier se reconnaissent à leur préfixe de société.
 */
const GRAINE = Math.floor(Math.random() * 3000);

async function semer(court: string): Promise<Apporteur> {
  sequence += 1;
  const numeroFacture = `AXI-APP-2026-${GRAINE * 100 + 10000 + sequence}`;
  const numeroReleve = `REL-2026-11-${1000 + GRAINE * 2 + sequence}`;
  const email = `${court}.${randomUUID()}@exemple.invalid`;
  const maintenant = new Date();
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Test")!,
      nom: encryptPii(court)!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      siren: "123456782",
      denomination: `${PREFIXE_SOCIETE}${court}-${randomUUID()}`,
      statutJuridique: "micro_entrepreneur",
      regimeTva: "franchise_293b",
      signeParApporteurAt: maintenant,
      signeParSocieteAt: maintenant,
      signatureApporteur: { version: "2.6", nom: `Test ${court}` },
    },
    select: { id: true, versionLien: true },
  });
  await prisma.apporteurReseau.update({
    where: { id: a.id },
    data: { contratSigneCle: `apporteurs/contrats/${a.id}/contrat-signe.pdf` },
  });
  const avoir = `AXI-APP-2026-${GRAINE * 100 + 400000 + sequence}`;
  await prisma.commissionApporteur.create({
    data: {
      apporteurId: a.id,
      factureId: randomUUID(),
      activite: "formation",
      factureHtCents: 100000,
      montantCents: 10000,
      statut: "versee",
      autofactureNumero: numeroFacture,
      avoirNumero: avoir,
    },
  });
  await prisma.releveMensuelApporteur.create({
    data: {
      numero: numeroReleve,
      apporteurId: a.id,
      periode: "2026-11",
      statut: "envoye",
      coupureAt: maintenant,
      contenu: {},
      empreinteSha256: "a".repeat(64),
      pdfR2Key: `apporteurs/releves/${a.id}/${numeroReleve}-aaaaaaaa.pdf`,
      envoyeAt: maintenant,
      prisAt: maintenant,
      emailJobId: `job-${randomUUID()}`,
    },
  });
  const piece = await prisma.pieceApporteur.create({
    data: {
      apporteurId: a.id,
      type: "identite",
      nomFichier: `kbis-${court}.pdf`,
      typeMime: "application/pdf",
      taille: 10,
      sha256: "b".repeat(64),
    },
    select: { id: true },
  });
  return {
    id: a.id,
    versionLien: a.versionLien,
    jeton: jetonDossier(a.id, a.versionLien)!,
    facture: numeroFacture,
    avoir,
    releve: numeroReleve,
    pieceId: piece.id,
    marque: a.id,
  };
}

/** Une réponse HTTP réduite à ce qu'un client peut observer (date et longueur exclues). */
async function observer(r: Response) {
  const entetes: Record<string, string> = {};
  r.headers.forEach((v, k) => {
    if (k !== "date") entetes[k] = v;
  });
  return { statut: r.status, entetes, corps: await r.text() };
}

/** Une altération d'UN caractère du jeton, qui reste bien formée (43 caractères base64url). */
function alterer(jeton: string): string {
  return (jeton[0] === "A" ? "B" : "A") + jeton.slice(1);
}

type Params = { id: string; jeton: string } & Record<string, string>;
type Appel = (p: Params, requete?: string) => Promise<Response>;

const URL_BASE = "https://axion-ia.com/apporteur/test";
const faire =
  (charger: () => Promise<{ GET: (r: Request, c: never) => Promise<Response> }>): Appel =>
  async (p, requete = "") => {
    const { GET } = await charger();
    return GET(new Request(`${URL_BASE}${requete}`), { params: Promise.resolve(p) } as never);
  };

type Route = {
  nom: string;
  appel: Appel;
  /** Requête (query string) qui rend la route utile. */
  requete?: string;
  /** Paramètres propres à la route, pour l'apporteur donné (objet enfant lui appartenant). */
  enfant?: (a: Apporteur) => Record<string, string>;
  /** Paramètres d'URL qui ne désignent aucun objet d'un apporteur (clé de catalogue, identifiant de challenge). */
  fixe?: Record<string, string>;
  /** Un objet enfant bien formé, mais inexistant. */
  enfantAbsent?: Record<string, string>;
  /** Le lien légitime est-il servi avec un 200 dans ce bac à sable ? */
  temoin200: boolean;
};

const ROUTES: Route[] = [
  {
    nom: "factures/[numero]",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/factures/[numero]/route")),
    enfant: (a) => ({ numero: a.facture }),
    enfantAbsent: { numero: "AXI-APP-2026-8888" },
    temoin200: true,
  },
  {
    nom: "factures/[numero] (avoir)",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/factures/[numero]/route")),
    enfant: (a) => ({ numero: a.avoir }),
    enfantAbsent: { numero: "AXI-APP-2026-8888" },
    temoin200: true,
  },
  {
    nom: "releves/[numero]",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/releves/[numero]/route")),
    enfant: (a) => ({ numero: a.releve }),
    enfantAbsent: { numero: "REL-2026-11-8888" },
    temoin200: true,
  },
  {
    nom: "contrat",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/contrat/route")),
    // Le contrat signé de chaque apporteur est semé (clé R2 sous son identifiant).
    temoin200: true,
  },
  {
    nom: "guide",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/guide/route")),
    temoin200: true,
  },
  {
    nom: "livret",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/livret/route")),
    temoin200: true,
  },
  {
    nom: "fiche-commissions",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/fiche-commissions/route")),
    temoin200: true,
  },
  {
    nom: "charte",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/charte/route")),
    temoin200: true,
  },
  {
    nom: "supports/carte/pdf",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/supports/carte/pdf/route")),
    requete: "?format=recto",
    temoin200: true,
  },
  {
    nom: "supports/fiche/[cle]/pdf",
    appel: faire(
      () => import("@/app/apporteur/dossier/[id]/[jeton]/supports/fiche/[cle]/pdf/route"),
    ),
    fixe: { cle: "journee-ia" },
    temoin200: true,
  },
  {
    nom: "challenge/affiche/[challengeId]",
    appel: faire(
      () => import("@/app/apporteur/dossier/[id]/[jeton]/challenge/affiche/[challengeId]/route"),
    ),
    fixe: { challengeId: "00000000-0000-4000-8000-0000000000aa" },
    temoin200: false,
  },
  {
    nom: "challenge/affiche/[challengeId]/pdf",
    appel: faire(
      () =>
        import("@/app/apporteur/dossier/[id]/[jeton]/challenge/affiche/[challengeId]/pdf/route"),
    ),
    fixe: { challengeId: "00000000-0000-4000-8000-0000000000aa" },
    temoin200: false,
  },
  {
    nom: "ma-page/photo/[taille]",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/ma-page/photo/[taille]/route")),
    fixe: { taille: "256" },
    temoin200: false,
  },
];

/** Compte les requêtes envoyées à la base pendant `fn`. */
async function requetesEnBase(fn: () => Promise<unknown>): Promise<number> {
  const espion = vi.spyOn(PrismaClient.prototype, "$queryRaw");
  const delegues = [prisma.apporteurReseau, prisma.apporteurReseauRetrait];
  const espions = delegues.flatMap((d) =>
    (["findUnique", "findFirst", "findMany", "count"] as const).map((m) =>
      vi.spyOn(d as never, m as never),
    ),
  );
  try {
    await fn();
    return espions.reduce((n, e) => n + e.mock.calls.length, 0) + espion.mock.calls.length;
  } finally {
    espion.mockRestore();
    for (const e of espions) e.mockRestore();
  }
}

beforeAll(async () => {
  if (!process.env["DATABASE_URL"]) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  for (const nom of INTERRUPTEURS) process.env[nom] = "true";
  A = await semer("alice");
  B = await semer("bruno");
  RETIRE = await semer("retire");
  await prisma.apporteurReseauRetrait.create({ data: { apporteurId: RETIRE.id, motif: "test" } });
  // « Retiré » sans argent en jeu : la page est neutre (aucun mode restreint).
  await prisma.commissionApporteur.updateMany({
    where: { apporteurId: RETIRE.id },
    data: { statut: "versee" },
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(() => {
  h.appelsR2.length = 0;
});

describe("isolation A/B : routes de l'espace", () => {
  for (const route of ROUTES) {
    describe(route.nom, () => {
      const ref = (id: string, jeton: string, extra: Record<string, string> = {}): Params => ({
        id,
        jeton,
        ...extra,
      });
      const enfantA = (a: Apporteur) => ({
        ...route.fixe,
        ...(route.enfant ? route.enfant(a) : {}),
      });

      if (route.temoin200) {
        it("témoin : le lien légitime de A est servi", async () => {
          const r = await route.appel(ref(A.id, A.jeton, enfantA(A)), route.requete);
          expect(r.status).toBe(200);
        });
      }

      it("1. id de B + jeton de A : même réponse qu'un dossier inexistant", async () => {
        const attaque = await observer(
          await route.appel(ref(B.id, A.jeton, enfantA(B)), route.requete),
        );
        const absent = await observer(
          await route.appel(ref(randomUUID(), A.jeton, enfantA(B)), route.requete),
        );
        expect(attaque).toEqual(absent);
        expect(attaque.statut).toBe(404);
        expect(attaque.corps).not.toContain(B.marque);
        expect(attaque.corps).not.toContain(B.facture);
        expect(attaque.corps).not.toContain(B.releve);
        expect(h.appelsR2).toEqual([]);
      });

      if (route.enfant && route.temoin200) {
        it("2. id de A + jeton de A + objet enfant de B : même réponse qu'un objet absent", async () => {
          const attaque = await observer(
            await route.appel(ref(A.id, A.jeton, enfantA(B)), route.requete),
          );
          h.appelsR2.length = 0;
          const absent = await observer(
            await route.appel(
              ref(A.id, A.jeton, { ...route.fixe, ...route.enfantAbsent }),
              route.requete,
            ),
          );
          expect(attaque).toEqual(absent);
          expect(attaque.statut).toBe(404);
          expect(attaque.corps).not.toContain(B.marque);
          // R2 n'a jamais été interrogé sur une clé de B.
          expect(h.appelsR2.filter((c) => c.includes(B.id))).toEqual([]);
        });
      }

      it("3. jeton altéré d'un caractère : même réponse qu'un dossier inexistant", async () => {
        const attaque = await observer(
          await route.appel(ref(A.id, alterer(A.jeton), enfantA(A)), route.requete),
        );
        const absent = await observer(
          await route.appel(ref(randomUUID(), A.jeton, enfantA(A)), route.requete),
        );
        expect(attaque).toEqual(absent);
        expect(attaque.statut).toBe(404);
        expect(attaque.corps).not.toContain(A.marque);
      });

      it("4. ancien jeton après déconnexion (versionLien) : refusé", async () => {
        const c = await semer("revoque");
        const ancien = c.jeton;
        // Avant la déconnexion, le lien sert (pour les routes dont le témoin est un 200).
        if (route.temoin200) {
          const avant = await route.appel(ref(c.id, ancien, enfantA(c)), route.requete);
          expect(avant.status).toBe(200);
        }
        await prisma.apporteurReseau.update({
          where: { id: c.id },
          data: { versionLien: { increment: 1 } },
        });
        const apres = await observer(
          await route.appel(ref(c.id, ancien, enfantA(c)), route.requete),
        );
        const absent = await observer(
          await route.appel(ref(randomUUID(), ancien, enfantA(c)), route.requete),
        );
        expect(apres).toEqual(absent);
        expect(apres.statut).toBe(404);
        expect(apres.corps).not.toContain(c.marque);
      });

      it("5. dossier retiré du réseau (sans argent en jeu) : refusé, même réponse neutre", async () => {
        const attaque = await observer(
          await route.appel(ref(RETIRE.id, RETIRE.jeton, enfantA(RETIRE)), route.requete),
        );
        const absent = await observer(
          await route.appel(ref(randomUUID(), RETIRE.jeton, enfantA(RETIRE)), route.requete),
        );
        expect(attaque).toEqual(absent);
        expect(attaque.statut).toBe(404);
      });

      it("6. lien mal formé : même réponse neutre, aucune requête sur les dossiers", async () => {
        let r: Response | undefined;
        const n = await requetesEnBase(async () => {
          r = await route.appel(ref("pas-un-uuid", "court", enfantA(A)), route.requete);
        });
        expect(r!.status).toBe(404);
        expect(n).toBe(0);
        const mal = await observer(r!);
        const absent = await observer(
          await route.appel(ref(randomUUID(), A.jeton, enfantA(A)), route.requete),
        );
        expect(mal).toEqual(absent);
      });
    });
  }
});

describe("isolation A/B : Server Actions de l'espace", () => {
  const formulaire = (champs: Record<string, string | Blob>): FormData => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(champs)) fd.set(k, v);
    return fd;
  };

  it("se déconnecter avec l'id de B et le jeton de A : la version du lien de B ne bouge pas", async () => {
    const { seDeconnecterAction } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/actions-deconnexion");
    const avant = await prisma.apporteurReseau.findUniqueOrThrow({
      where: { id: B.id },
      select: { versionLien: true },
    });
    await expect(seDeconnecterAction(formulaire({ id: B.id, jeton: A.jeton }))).rejects.toThrow(
      "NEXT_REDIRECT:/apporteur/dossier/retrouver?deconnecte=1",
    );
    const apres = await prisma.apporteurReseau.findUniqueOrThrow({
      where: { id: B.id },
      select: { versionLien: true },
    });
    expect(apres.versionLien).toBe(avant.versionLien);
    // Et le lien de B est toujours valide.
    const { lireDossierParLien } = await import("@/features/apporteurs-reseau/donnees");
    expect(await lireDossierParLien(B.id, B.jeton)).not.toBeNull();
  });

  it("changement de compte bancaire avec l'id de B et le jeton de A : refus neutre, rien d'écrit", async () => {
    const { demanderChangementCompteAction, annulerChangementCompteAction } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/actions-compte");
    const absent = await demanderChangementCompteAction(
      formulaire({
        id: randomUUID(),
        jeton: A.jeton,
        iban: "FR7630006000011234567890189",
        rib: new File([new Uint8Array([1, 2, 3])], "rib.pdf", { type: "application/pdf" }),
      }),
    );
    const attaque = await demanderChangementCompteAction(
      formulaire({
        id: B.id,
        jeton: A.jeton,
        iban: "FR7630006000011234567890189",
        rib: new File([new Uint8Array([1, 2, 3])], "rib.pdf", { type: "application/pdf" }),
      }),
    );
    expect(attaque).toEqual(absent);
    expect(attaque.ok).toBe(false);
    const temoin = await demanderChangementCompteAction(
      formulaire({
        id: A.id,
        jeton: A.jeton,
        iban: "FR7630006000011234567890189",
        rib: new File([new Uint8Array([1, 2, 3])], "rib.pdf", { type: "application/pdf" }),
      }),
    );
    // Témoin : avec SON lien, A franchit le contrôle du lien (la réponse n'est plus la réponse neutre).
    expect(temoin).not.toEqual(absent);
    const annuleAbsent = await annulerChangementCompteAction(
      formulaire({ id: randomUUID(), jeton: A.jeton }),
    );
    const annuleAttaque = await annulerChangementCompteAction(
      formulaire({ id: B.id, jeton: A.jeton }),
    );
    expect(annuleAttaque).toEqual(annuleAbsent);
    expect(annuleAttaque.ok).toBe(false);
  });

  it("dépôt de pièce avec l'id de B et le jeton de A : refus neutre, aucune pièce ajoutée à B", async () => {
    const { deposerPieceAction } = await import("@/app/apporteur/dossier/[id]/[jeton]/actions");
    const avant = await prisma.pieceApporteur.count({ where: { apporteurId: B.id } });
    const dateDelivrance = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
    const fichier = () =>
      new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "rib.pdf", { type: "application/pdf" });
    const absent = await deposerPieceAction(
      formulaire({
        id: randomUUID(),
        jeton: A.jeton,
        type: "vigilance",
        dateDelivrance,
        fichier: fichier(),
      }),
    );
    const attaque = await deposerPieceAction(
      formulaire({
        id: B.id,
        jeton: A.jeton,
        type: "vigilance",
        dateDelivrance,
        fichier: fichier(),
      }),
    );
    expect(attaque).toEqual(absent);
    expect(attaque.ok).toBe(false);
    expect(await prisma.pieceApporteur.count({ where: { apporteurId: B.id } })).toBe(avant);
    const temoin = await deposerPieceAction(
      formulaire({
        id: A.id,
        jeton: A.jeton,
        type: "vigilance",
        dateDelivrance,
        fichier: fichier(),
      }),
    );
    // Témoin : A franchit le contrôle du lien ; c'est ensuite le contrôle du fichier qui le refuse.
    expect(temoin).not.toEqual(absent);
    expect(await prisma.pieceApporteur.count({ where: { apporteurId: B.id } })).toBe(avant);
  });

  it("déclaration d'entreprise avec l'id de B et le jeton de A : refus neutre, rien déclaré pour B", async () => {
    const { declarerEntrepriseAction } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/actions-declaration");
    const avant = await prisma.presentationEntreprise.count({ where: { apporteurId: B.id } });
    const champs = {
      jeton: A.jeton,
      siret: "12345678200010",
      denomination: "Entreprise Fictive",
      personneNom: "Jean Dupont",
      personneFonction: "Dirigeant",
      personneEmail: "jean.dupont@exemple.invalid",
      personneTelephone: "0102030405",
      dateContact: new Date().toISOString().slice(0, 10),
    };
    const absent = await declarerEntrepriseAction(formulaire({ id: randomUUID(), ...champs }));
    const attaque = await declarerEntrepriseAction(formulaire({ id: B.id, ...champs }));
    expect(attaque).toEqual(absent);
    expect(attaque.ok).toBe(false);
    expect(await prisma.presentationEntreprise.count({ where: { apporteurId: B.id } })).toBe(avant);
    const temoin = await declarerEntrepriseAction(formulaire({ id: A.id, ...champs }));
    expect(temoin).not.toEqual(absent);
  });

  it("avenant 2.8 : accepter ou décliner avec l'id de B et le jeton de A est refusé, rien d'écrit", async () => {
    const { accepterAvenantAction, declinerAvenantAction } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/avenant/actions");
    for (const action of [accepterAvenantAction, declinerAvenantAction]) {
      const absent = await action(
        formulaire({ id: randomUUID(), jeton: A.jeton, empreinteLue: "ab" }),
      );
      const attaque = await action(formulaire({ id: B.id, jeton: A.jeton, empreinteLue: "ab" }));
      expect(attaque).toEqual(absent);
      expect(attaque.ok).toBe(false);
      const temoin = await action(formulaire({ id: A.id, jeton: A.jeton, empreinteLue: "ab" }));
      expect(temoin).not.toEqual(absent);
    }
    const b = await prisma.apporteurReseau.findUniqueOrThrow({ where: { id: B.id } });
    expect(JSON.stringify(b.signatureApporteur)).not.toContain("avenant");
  });
});
