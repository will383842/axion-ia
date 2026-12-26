/**
 * @vitest-environment node
 *
 * « VOIR EN TANT QUE » : sur un apporteur RÉEL, même en « Agir comme lui », l'administrateur ne fait
 * pas à la place de l'apporteur : saisir l'IBAN, changer / annuler le changement de compte bancaire,
 * poser l'accord de publication (consentement + IP de l'admin), retirer / valider / refuser sa page
 * web. Compte d'ESSAI (note interne « ESSAI recette ») : tout reste actif.
 *
 * VRAIES actions serveur, VRAIE garde (`acteInterditEnEmprunt`), VRAI cookie d'emprunt signé. Doublés :
 * `next/headers`, `auth()`, Prisma (toute écriture est notée), et chaque couche qui écrit ou envoie un
 * e-mail (elles ne doivent JAMAIS être appelées en emprunt réel). Données FICTIVES.
 *
 * Mutation qui rougit : retirer l'appel `refusActeEnEmprunt` d'une de ces actions → son cas devient rouge.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ADMIN = "aaaaaaaa-1111-4111-8111-111111111111";
const DEMANDE = "11111111-1111-4111-8111-111111111111";

const h = vi.hoisted(() => {
  const ecriture = (nom: string) => vi.fn(async (..._a: unknown[]) => ({ ok: true, nom }));
  return {
    cookie: undefined as string | undefined,
    session: null as unknown,
    fiche: {} as Record<string, unknown>,
    statut: "signe",
    traces: [] as Array<Record<string, unknown>>,
    prismaTouches: [] as string[],
    regimeDemande: null as string | null,
    // Tout ce qui écrit en base, dépose un fichier ou met un e-mail en file.
    ecritures: {
      enregistrerActivite: ecriture("enregistrerActivite"),
      enregistrerCoordonnees: ecriture("enregistrerCoordonnees"),
      demanderChangementIban: ecriture("demanderChangementIban"),
      annulerDemande: ecriture("annulerDemande"),
      demanderChangementEmail: ecriture("demanderChangementEmail"),
      annulerChangementEmail: ecriture("annulerChangementEmail"),
      demanderMaPage: vi.fn(async (..._a: unknown[]) => ({
        ok: true,
        appliquee: false,
        photo: "ok",
      })),
      retirerPage: vi.fn(async (..._a: unknown[]) => ({ etat: "retiree" })),
      validerApercu: ecriture("validerApercu"),
      enregistrerRefus: ecriture("enregistrerRefus"),
      annulerRefus: ecriture("annulerRefus"),
      enregistrerBrouillon: vi.fn(async (..._a: unknown[]) => ({ ok: true })),
      viderBrouillon: ecriture("viderBrouillon"),
      demanderPreparation: ecriture("demanderPreparation"),
      envoyer: ecriture("envoyer"),
      clicGarde: ecriture("clicGarde"),
      evenement: ecriture("evenement"),
      ecrireTexte: ecriture("ecrireTexte"),
      demanderAmelioration: vi.fn(async (..._a: unknown[]) => ({ ok: true })),
      changerPhoto: vi.fn(async (..._a: unknown[]) => ({ etat: "mise_a_jour_partout" })),
      revenirPhoto: vi.fn(async (..._a: unknown[]) => ({ etat: "mise_a_jour_partout" })),
      retirerPhoto: vi.fn(async (..._a: unknown[]) => ({ etat: "retiree_par_moi" })),
    },
  };
});

vi.mock("server-only", () => ({}));
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  cache: <T>(f: T) => f,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (h.cookie ? { name: n, value: h.cookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
vi.mock("@/auth", () => ({ auth: async () => h.session }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => v,
  encryptPii: (v: string | null) => v,
}));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "203.0.113.9",
  getClientUserAgent: async () => "ua-admin",
}));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({
  retraitDe: async () => null,
  argentEnJeu: async () => false,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {
      apporteurReseau: { findUnique: async () => h.fiche },
      activityLog: {
        create: async (a: { data: Record<string, unknown> }) => {
          h.traces.push(a.data);
          return a.data;
        },
      },
      // « Corriger » et « redemander » : une fiche en aperçu, aucune demande de mise en forme passée.
      teamMember: { findUnique: async () => ({ id: "m1", status: "en_apercu" }) },
      teamPageAmelioration: { count: async () => 0, findFirst: async () => null },
      teamMemberDemande: {
        findFirst: async () => ({ id: DEMANDE, memberId: "m1", regime: h.regimeDemande }),
      },
      teamMemberEvent: {
        findFirst: async () => null,
        create: (...a: unknown[]) => h.ecritures.evenement(...a),
      },
    } as Record<string, unknown>,
    {
      get(cible, cle) {
        if (typeof cle === "string" && cle in cible) return cible[cle];
        h.prismaTouches.push(String(cle));
        throw new Error(`prisma.${String(cle)} : écriture inattendue`);
      },
    },
  ),
}));

vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  TAILLE_MAX_PIECE: 10 * 1024 * 1024,
  deposerPiece: vi.fn(),
  lireDossierParLien: async () => ({
    id: ID,
    statut: h.statut,
    restreint: false,
    nom: "Durand",
    ibanSaisi: false,
  }),
  enregistrerActivite: (...a: unknown[]) => h.ecritures.enregistrerActivite(...a),
  enregistrerCoordonnees: (...a: unknown[]) => h.ecritures.enregistrerCoordonnees(...a),
}));
vi.mock("@/features/apporteurs-reseau/annuaire", () => ({
  lireRegistre: async () => ({
    ok: true,
    entreprise: {
      siren: "732829320",
      denomination: "Registre SAS",
      adresse: "2 rue du Registre",
      naf: "7022Z",
      statutSuggere: null,
      diffusionPartielle: false,
      active: true,
      francaise: true,
    },
  }),
}));
vi.mock("@/features/apporteurs-reseau/signature", async () => {
  const regles = await import("@/features/apporteurs-reseau/signature-regles");
  return { ...regles, signerContrat: vi.fn() };
});
vi.mock("@/features/apporteurs-reseau/envois", () => ({
  envoyer: (...a: unknown[]) => h.ecritures.envoyer(...a),
}));
vi.mock("@/features/apporteurs-reseau/changement-iban", () => ({
  demanderChangementIban: (...a: unknown[]) => h.ecritures.demanderChangementIban(...a),
  annulerDemande: (...a: unknown[]) => h.ecritures.annulerDemande(...a),
}));
vi.mock("@/features/apporteurs-reseau/changement-email", () => ({
  demanderChangementEmail: (...a: unknown[]) => h.ecritures.demanderChangementEmail(...a),
  annulerChangementEmail: (...a: unknown[]) => h.ecritures.annulerChangementEmail(...a),
}));
vi.mock("@/features/apporteurs-reseau/page-equipe", () => ({
  demanderMaPage: (...a: unknown[]) => h.ecritures.demanderMaPage(...a),
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-retrait", () => ({
  retirerPageEquipeDeLApporteur: (...a: unknown[]) => h.ecritures.retirerPage(...a),
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-apercu", () => ({
  validerApercu: (...a: unknown[]) => h.ecritures.validerApercu(...a),
  pageDejaEnvoyee: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-refus", () => ({
  enregistrerRefus: (...a: unknown[]) => h.ecritures.enregistrerRefus(...a),
  annulerRefus: (...a: unknown[]) => h.ecritures.annulerRefus(...a),
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-brouillon", () => ({
  enregistrerBrouillon: (...a: unknown[]) => h.ecritures.enregistrerBrouillon(...a),
  viderBrouillon: (...a: unknown[]) => h.ecritures.viderBrouillon(...a),
  lireBrouillon: async () => null,
  lirePhotoBrouillon: async () => null,
  codePhoto: () => "photo_format",
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  lireVuePageEquipe: async () => ({ aUnePhoto: false, etat: "aucune" }),
  pageEquipeDemandable: async () => true,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-photo-espace", () => ({
  CHAMP_PHOTO_ESPACE: "photo_espace",
  ficheAUnePhotoUtilisable: () => false,
  photoEspaceAReprendre: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({
  maPageV2Active: async () => true,
}));
vi.mock("@/server/equipe/chef/demander", () => ({
  demanderPreparation: (...a: unknown[]) => h.ecritures.demanderPreparation(...a),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { fenetreRappel: "equipe.fenetre_rappel" },
  interrupteurEquipeActif: async () => true,
}));
vi.mock("@/server/equipe/demandes/garde-clic", () => ({
  enregistrerClicGarde: (...a: unknown[]) => h.ecritures.clicGarde(...a),
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10", () => ({
  espaceV10Pour: () => true,
}));
vi.mock("@/server/equipe/photo-auto/circuit", () => ({
  changerPhotoApporteur: (...a: unknown[]) => h.ecritures.changerPhoto(...a),
  revenirPhotoPrecedente: (...a: unknown[]) => h.ecritures.revenirPhoto(...a),
  retirerPhotoParLaPersonne: (...a: unknown[]) => h.ecritures.retirerPhoto(...a),
}));
vi.mock("@/server/equipe/textes/ecrire", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/textes/ecrire")>()),
  ecrireTexte: (...a: unknown[]) => h.ecritures.ecrireTexte(...a),
}));
vi.mock("@/server/equipe/textes/lecture", () => ({
  lireTextesEnVigueur: async () => ({ presentation: { texte: "Texte d'avant." } }),
}));
vi.mock("@/server/equipe/textes/demander", () => ({
  demanderAmelioration: (...a: unknown[]) => h.ecritures.demanderAmelioration(...a),
}));

import { luhnValid } from "@/lib/siret";
import { PREFIXE_NOTE_ESSAI, SIREN_SOCIETE } from "@/features/apporteurs-reseau/dossier-essai";
import { JETON_EMPRUNT, signerEmprunt } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";
import { MESSAGE_ACTE_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/message-signature";

import { enregistrerActiviteAction } from "./actions";
import { annulerChangementCompteAction, demanderChangementCompteAction } from "./actions-compte";
import { annulerChangementEmailAction, demanderChangementEmailAction } from "./actions-email";
import {
  indiquerClicGardeAction,
  indiquerEssaiPersonneAction,
  indiquerRappelPersonneAction,
} from "./demandes/actions";
import {
  changerPhotoAction,
  retirerPhotoAction,
  revenirPhotoAction,
} from "./_v10/photo/actions-photo";
import { retirerPhotoCommuneAction } from "./_communs/retirer-photo-action";
import { demanderMaPageAction } from "./ma-page/actions";
import { redemanderAmeliorationAction } from "./ma-page/actions-amelioration";
import { corrigerTextesAction } from "./ma-page/actions-corriger";
import {
  annulerRefusAction,
  enregistrerBrouillonAction,
  preparerMaPageAction,
  refuserMaPageAction,
  retirerMaPageAction,
  validerApercuAction,
} from "./ma-page/actions-v2";
import { TEXTES_MA_PAGE_V2 as TEXTES_V2 } from "./ma-page/textes-v2";

const SIRET_TEST = (() => {
  for (let i = 0; i < 100000; i++) {
    const c = `732829320${String(i).padStart(5, "0")}`;
    if (luhnValid(c)) return c;
  }
  throw new Error("aucun SIRET de test");
})();

function formulaire(extra: Record<string, string | File> = {}): FormData {
  const fd = new FormData();
  const base: Record<string, string | File> = { id: ID, jeton: JETON_EMPRUNT, ...extra };
  for (const [k, v] of Object.entries(base)) fd.set(k, v);
  return fd;
}

const PHOTO = () => new File([new Uint8Array([1, 2, 3])], "p.jpg", { type: "image/jpeg" });
const RIB = () => new File([new Uint8Array([1, 2, 3])], "rib.pdf", { type: "application/pdf" });

/** Résultat normalisé : `refus` (message ou adresse de redirection) et `redirection`. */
async function lancer(
  f: () => Promise<unknown>,
): Promise<{ resultat: unknown; url: string | null }> {
  try {
    return { resultat: await f(), url: null };
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    if (m.startsWith("NEXT_REDIRECT ")) return { resultat: undefined, url: m.slice(14) };
    throw e;
  }
}

interface Cas {
  readonly nom: string;
  readonly acte: string;
  readonly statut: "dossier_en_cours" | "signe";
  readonly appeler: () => Promise<unknown>;
  /** La première couche qui écrit, atteinte quand l'acte est PERMIS (compte d'essai). */
  readonly premiereEcriture: () => { mock: { calls: unknown[] } };
}

const CAS: ReadonlyArray<Cas> = [
  {
    nom: "enregistrerActiviteAction (IBAN non vide)",
    acte: "iban_saisie",
    statut: "dossier_en_cours",
    appeler: () =>
      enregistrerActiviteAction(
        formulaire({
          siren: SIRET_TEST,
          denomination: "Ma société",
          adresse: "1 rue des Alpes 38000 Grenoble",
          statutJuridique: "micro_entrepreneur",
          regimeTva: "franchise_293b",
          iban: "FR7630006000011234567890189",
          telephone: "0612345678",
        }),
      ),
    premiereEcriture: () => h.ecritures.enregistrerActivite,
  },
  {
    nom: "enregistrerActiviteAction (SIREN de la Société)",
    acte: "siren_societe",
    statut: "dossier_en_cours",
    appeler: () =>
      enregistrerActiviteAction(
        formulaire({
          siren: `${SIREN_SOCIETE}00014`,
          denomination: "Ma société",
          adresse: "1 rue des Alpes 38000 Grenoble",
          statutJuridique: "micro_entrepreneur",
          regimeTva: "franchise_293b",
          telephone: "0612345678",
        }),
      ),
    // Le SIRET de test ci-dessus n'est pas celui de la Société : l'essai passe la garde puis s'arrête plus loin.
    premiereEcriture: () => h.ecritures.enregistrerActivite,
  },
  {
    nom: "demanderChangementCompteAction",
    acte: "changement_compte",
    statut: "signe",
    appeler: () =>
      demanderChangementCompteAction(
        formulaire({ iban: "FR7630006000011234567890189", rib: RIB() }),
      ),
    premiereEcriture: () => h.ecritures.demanderChangementIban,
  },
  {
    nom: "annulerChangementCompteAction",
    acte: "annulation_changement_compte",
    statut: "signe",
    appeler: () => annulerChangementCompteAction(formulaire({ demandeId: "d1" })),
    premiereEcriture: () => h.ecritures.annulerDemande,
  },
  {
    nom: "demanderChangementEmailAction (changement d'adresse e-mail)",
    acte: "changement_email",
    statut: "signe",
    appeler: () => demanderChangementEmailAction(formulaire({ email: "nouvelle@exemple.invalid" })),
    premiereEcriture: () => h.ecritures.demanderChangementEmail,
  },
  {
    nom: "annulerChangementEmailAction",
    acte: "annulation_changement_email",
    statut: "signe",
    appeler: () => annulerChangementEmailAction(formulaire({ demandeId: "d1" })),
    premiereEcriture: () => h.ecritures.annulerChangementEmail,
  },
  {
    nom: "preparerMaPageAction (pose l'accord de publication)",
    acte: "consentement_publication",
    statut: "signe",
    appeler: () => preparerMaPageAction(formulaire({ accord: "oui" })),
    premiereEcriture: () => h.ecritures.enregistrerBrouillon,
  },
  {
    nom: "demanderMaPageAction (ma-page/actions.ts)",
    acte: "consentement_publication",
    statut: "signe",
    appeler: () => demanderMaPageAction(formulaire({ accord: "oui", prenom: "Camille" })),
    premiereEcriture: () => h.ecritures.demanderMaPage,
  },
  {
    nom: "retirerMaPageAction",
    acte: "retrait_ma_page",
    statut: "signe",
    appeler: () => retirerMaPageAction(formulaire()),
    premiereEcriture: () => h.ecritures.retirerPage,
  },
  {
    nom: "validerApercuAction",
    acte: "validation_apercu",
    statut: "signe",
    appeler: () => validerApercuAction(formulaire()),
    premiereEcriture: () => h.ecritures.validerApercu,
  },
  {
    nom: "refuserMaPageAction",
    acte: "refus_ma_page",
    statut: "signe",
    appeler: () => refuserMaPageAction(formulaire()),
    premiereEcriture: () => h.ecritures.enregistrerRefus,
  },
  {
    nom: "annulerRefusAction",
    acte: "annulation_refus_ma_page",
    statut: "signe",
    appeler: () => annulerRefusAction(formulaire()),
    premiereEcriture: () => h.ecritures.annulerRefus,
  },
  {
    nom: "corrigerTextesAction",
    acte: "correction_ma_page",
    statut: "signe",
    appeler: () => corrigerTextesAction(formulaire({ q_presentation: "Texte changé." })),
    premiereEcriture: () => h.ecritures.ecrireTexte,
  },
  {
    nom: "redemanderAmeliorationAction",
    acte: "redemande_ma_page",
    statut: "signe",
    appeler: () => redemanderAmeliorationAction(formulaire()),
    premiereEcriture: () => h.ecritures.demanderAmelioration,
  },
  {
    nom: "indiquerRappelPersonneAction",
    acte: "geste_appel",
    statut: "signe",
    appeler: () => {
      h.regimeDemande = "garde_v3";
      return indiquerRappelPersonneAction(formulaire({ demandeId: DEMANDE }));
    },
    premiereEcriture: () => h.ecritures.clicGarde,
  },
  {
    nom: "indiquerEssaiPersonneAction",
    acte: "geste_appel",
    statut: "signe",
    appeler: () => indiquerEssaiPersonneAction(formulaire({ demandeId: DEMANDE })),
    premiereEcriture: () => h.ecritures.evenement,
  },
  {
    nom: "indiquerClicGardeAction",
    acte: "acceptation_offre",
    statut: "signe",
    appeler: () => indiquerClicGardeAction(formulaire({ demandeId: DEMANDE })),
    premiereEcriture: () => h.ecritures.clicGarde,
  },
  {
    nom: "changerPhotoAction",
    acte: "consentement_publication",
    statut: "signe",
    appeler: () => changerPhotoAction(formulaire({ photo: PHOTO() })),
    premiereEcriture: () => h.ecritures.changerPhoto,
  },
  {
    nom: "revenirPhotoAction",
    acte: "consentement_publication",
    statut: "signe",
    appeler: () => revenirPhotoAction(formulaire()),
    premiereEcriture: () => h.ecritures.revenirPhoto,
  },
  {
    nom: "retirerPhotoAction",
    acte: "consentement_publication",
    statut: "signe",
    appeler: () => retirerPhotoAction(formulaire()),
    premiereEcriture: () => h.ecritures.retirerPhoto,
  },
  {
    nom: "retirerPhotoCommuneAction",
    acte: "consentement_publication",
    statut: "signe",
    appeler: () => retirerPhotoCommuneAction(formulaire()),
    premiereEcriture: () => h.ecritures.retirerPhoto,
  },
];

function poser(mode: "consultation" | "action"): void {
  h.cookie = signerEmprunt({
    adminId: ADMIN,
    apporteurId: ID,
    mode,
    expireA: Math.floor(Date.now() / 1000) + 1800,
  })!;
}

function refuse(r: { resultat: unknown; url: string | null }): boolean {
  if (r.url !== null) return /[?&](?:e|email|n)=emprunt\b/.test(r.url);
  return (
    typeof r.resultat === "object" &&
    r.resultat !== null &&
    (r.resultat as { ok?: boolean; message?: string }).ok === false &&
    (r.resultat as { message?: string }).message === MESSAGE_ACTE_EMPRUNT
  );
}

const toutesLesEcritures = () => Object.values(h.ecritures);

afterEach(() => {
  vi.unstubAllEnvs();
});

beforeEach(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-de-plus-de-trente-deux-caracteres";
  // Les actions d'adresse e-mail sont fermées interrupteur éteint AVANT toute lecture (paquet B, B2) : on l'allume ici
  // pour tester la garde d'emprunt qui vient après.
  vi.stubEnv("APPORTEUR_CHANGEMENT_EMAIL_ENABLED", "true");
  delete process.env["DATABASE_URL"];
  vi.clearAllMocks();
  h.session = { user: { id: ADMIN, role: "admin" } };
  h.fiche = {
    statut: "signe",
    versionLien: 3,
    prenom: "Camille",
    nom: "Durand",
    siren: "123456789",
    noteInterne: null,
  };
  h.traces = [];
  h.prismaTouches = [];
  h.regimeDemande = null;
  h.cookie = undefined;
});

describe("apporteur RÉEL en emprunt, mode « Agir comme lui » : les actes de l'apporteur sont refusés", () => {
  it.each(CAS)("$nom : refus clair, rien écrit, aucun e-mail en file", async (cas) => {
    h.statut = cas.statut;
    poser("action");
    const r = await lancer(cas.appeler);
    expect(refuse(r)).toBe(true);
    for (const e of toutesLesEcritures()) expect(e).not.toHaveBeenCalled();
    expect(h.prismaTouches).toEqual([]);
    expect(h.traces).toEqual([
      expect.objectContaining({
        adminUserId: ADMIN,
        action: "apporteur_reseau.emprunt_acte_refuse",
        targetId: ID,
        changes: { mode: "action", acte: cas.acte },
      }),
    ]);
  });

  it("le message dit à qui revient l'action, et la page affiche ce même message", () => {
    expect(MESSAGE_ACTE_EMPRUNT).toBe("Cette action doit être faite par l'apporteur lui-même.");
    expect(TEXTES_V2.erreurs["emprunt"]).toBe(MESSAGE_ACTE_EMPRUNT);
  });

  it("un SIREN de la Société saisi seul ne fait PAS passer le dossier pour un essai", async () => {
    h.fiche = { ...h.fiche, siren: SIREN_SOCIETE };
    h.statut = "signe";
    poser("action");
    expect(refuse(await lancer(() => retirerMaPageAction(formulaire())))).toBe(true);
    expect(h.ecritures.retirerPage).not.toHaveBeenCalled();
  });
});

describe("compte ESSAI (note interne posée par l'équipe) : tout reste actif", () => {
  it.each(CAS)("$nom : permis, la couche d'écriture est atteinte", async (cas) => {
    h.fiche = { ...h.fiche, noteInterne: `${PREFIXE_NOTE_ESSAI}12/12/2026 : essai` };
    h.statut = cas.statut;
    poser("action");
    const r = await lancer(cas.appeler);
    expect(refuse(r)).toBe(false);
    if (cas.acte !== "siren_societe") expect(cas.premiereEcriture()).toHaveBeenCalled();
    expect(h.traces.some((t) => t["action"] === "apporteur_reseau.emprunt_acte_refuse")).toBe(
      false,
    );
  });

  it("les actes d'adresse e-mail permis sont nommés au journal comme actes d'argent", async () => {
    h.fiche = { ...h.fiche, noteInterne: `${PREFIXE_NOTE_ESSAI}12/12/2026 : essai` };
    h.statut = "signe";
    poser("action");
    await lancer(() => annulerChangementEmailAction(formulaire({ demandeId: "d1" })));
    expect(h.traces).toEqual([
      expect.objectContaining({
        action: "apporteur_reseau.emprunt_acte_argent",
        changes: { mode: "action", acte: "annulation_changement_email" },
      }),
    ]);
  });

  it("les actes d'argent permis sont nommés au journal", async () => {
    h.fiche = { ...h.fiche, noteInterne: `${PREFIXE_NOTE_ESSAI}12/12/2026 : essai` };
    h.statut = "signe";
    poser("action");
    await lancer(() => annulerChangementCompteAction(formulaire({ demandeId: "d1" })));
    expect(h.traces).toEqual([
      expect.objectContaining({
        action: "apporteur_reseau.emprunt_acte_argent",
        changes: { mode: "action", acte: "annulation_changement_compte" },
      }),
    ]);
  });
});

describe("contre-témoins", () => {
  it("le brouillon (texte) reste permis en emprunt réel : aucun accord n'est posé", async () => {
    h.statut = "signe";
    poser("action");
    const r = await lancer(() => enregistrerBrouillonAction(formulaire()));
    expect(r.url ?? "").not.toMatch(/e=emprunt/);
    expect(h.ecritures.enregistrerBrouillon).toHaveBeenCalledTimes(1);
    expect(h.ecritures.demanderMaPage).not.toHaveBeenCalled();
    expect(h.traces).toEqual([]);
  });

  it("le lien personnel de l'apporteur ne consulte jamais la garde de l'emprunt", async () => {
    h.statut = "signe";
    poser("action");
    const jeton = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";
    const r = await lancer(() => retirerMaPageAction(formulaire({ jeton })));
    expect(refuse(r)).toBe(false);
    expect(h.ecritures.retirerPage).toHaveBeenCalledTimes(1);
    expect(h.traces).toEqual([]);
  });

  it("base factice du build : refus par prudence, rien écrit", async () => {
    h.statut = "signe";
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    const r = await lancer(() => retirerMaPageAction(formulaire()));
    expect(refuse(r)).toBe(true);
    expect(h.ecritures.retirerPage).not.toHaveBeenCalled();
  });
});
