// Aides du parcours « demandes reçues depuis la page d'un collaborateur » (bac à sable local, données fictives).
// Les écrans sont toujours pilotés par le navigateur ; ces aides ne font que poser le décor en base locale
// (via `monde-demandes.ts`, qui refuse toute base non locale) et relire l'état pour le comparer à l'écran.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";

import { expect, type Page } from "@playwright/test";
import Redis from "ioredis";

export interface Collab {
  id: string;
  memberId: string;
  slug: string;
  email: string;
  /** `/apporteur/dossier/<id>/<jeton>` : le lien personnel de l'espace. */
  lien: string;
}

export interface LigneDemande {
  id: string;
  informe: string;
  siret: string | null;
  rappelSouhaite: boolean;
  transmiseAt: string | null;
  fenetreRappelFinAt: string | null;
  rappelPersonneAt: string | null;
  repriseAt: string | null;
  repriseMotif: string | null;
  regime: string | null;
}

/** Une commande de `monde-demandes.ts` ; sortie : la dernière ligne JSON. */
export function mondeDemandes<T>(commande: string, arg: Record<string, unknown> = {}): T {
  const sortie = execFileSync(
    "npx",
    ["tsx", "tests/e2e/apporteurs-ui/outillage/monde-demandes.ts", commande, JSON.stringify(arg)],
    { encoding: "utf8" },
  );
  return JSON.parse(sortie.trim().split("\n").pop()!) as T;
}

export const creerCollab = (arg: Record<string, unknown> = {}): Collab =>
  mondeDemandes<Collab>("collab", arg);

/** L'avenant de l'option d'appel, accepté et notifié avant maintenant : la réception « appel » peut jouer. */
export const accepterAvenantAppel = (apporteurId: string): void => {
  mondeDemandes("avenant_appel", { apporteurId });
};

export const demandesDe = (apporteurId: string): LigneDemande[] =>
  mondeDemandes<LigneDemande[]>("demandes", { apporteurId });

export const siretFictif = (): { siren: string; siret: string } =>
  mondeDemandes<{ siren: string; siret: string }>("siret");

/** Les trois interrupteurs du parcours « fenêtre de rappel » (le régime « offre de priorité » reste éteint). */
export const PARCOURS_ALLUME = {
  contact_page: true,
  informer_collaborateur: true,
  fenetre_rappel: true,
  garde_demandes: false,
} as const;

/** Les interrupteurs sont lus avec un cache de 30 s côté serveur : on attend qu'il expire. */
export async function poserInterrupteurs(
  valeurs: Record<string, boolean>,
  page?: Page,
): Promise<void> {
  mondeDemandes("interr", valeurs);
  await (page ? page.waitForTimeout(31_000) : new Promise((r) => setTimeout(r, 31_000)));
}

/** Relève la valeur actuelle des interrupteurs cités (absente = null), pour les remettre en fin de tranche. */
export const lireInterrupteurs = (cles: string[]): Record<string, unknown> =>
  mondeDemandes<Record<string, unknown>>("interr_lire", { cles });

/** Remet les interrupteurs relevés par `lireInterrupteurs` (une valeur null : la ligne est retirée). */
export const restaurerInterrupteurs = (avant: Record<string, unknown>): void => {
  mondeDemandes("interr_restaurer", { avant });
};

const CLE_VERROU = "e2e:interrupteurs-demandes:verrou";
/** Un verrou orphelin (processus tué) se libère seul ; le détenteur vivant le renouvelle. */
const BAIL_MS = 90_000;
/** Attente la plus longue : un parcours entier, reprises comprises. */
const ATTENTE_VERROU_MS = 25 * 60_000;
/** Budget du `beforeAll` qui prend le verrou : l'attente, puis la préparation du parcours. */
export const DELAI_AVEC_VERROU_MS = ATTENTE_VERROU_MS + 240_000;
// Comparer puis agir en UN seul appel : sinon le verrou pourrait changer de main entre les deux.
const PROLONGER = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("pexpire", KEYS[1], ARGV[2]) else return 0 end`;
const LIBERER = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`;

/**
 * UN SEUL parcours à la fois pose les interrupteurs des demandes : ils sont globaux (lignes `settings`), alors que
 * Playwright joue les fichiers en parallèle sur la même base. Sans ce verrou, un parcours change l'écran de la console
 * ou retire les réglages pendant qu'un autre les utilise. Rend la fonction qui libère, à appeler dans `afterAll`.
 */
export async function prendreVerrouInterrupteurs(): Promise<() => Promise<void>> {
  const redis = new Redis(process.env["REDIS_URL"] ?? "redis://127.0.0.1:6379");
  const jeton = randomUUID();
  const limite = Date.now() + ATTENTE_VERROU_MS;
  try {
    while ((await redis.set(CLE_VERROU, jeton, "PX", BAIL_MS, "NX")) !== "OK") {
      if (Date.now() > limite) throw new Error("verrou des interrupteurs : attente trop longue");
      await new Promise((r) => setTimeout(r, 1_000));
    }
  } catch (e) {
    redis.disconnect();
    throw e;
  }
  const renouvellement = setInterval(() => {
    void redis.eval(PROLONGER, 1, CLE_VERROU, jeton, String(BAIL_MS)).catch(() => undefined);
  }, 10_000);
  return async () => {
    clearInterval(renouvellement);
    await redis.eval(LIBERER, 1, CLE_VERROU, jeton).catch(() => undefined);
    redis.disconnect();
  };
}

/**
 * Pose des interrupteurs sous le verrou, et rend la fonction qui remet les valeurs d'avant puis libère.
 * Pour un parcours qui en a besoin pendant tout le fichier (`beforeAll` / `afterAll`).
 */
export async function allumerInterrupteurs(
  valeurs: Record<string, boolean>,
): Promise<() => Promise<void>> {
  const liberer = await prendreVerrouInterrupteurs();
  try {
    const avant = lireInterrupteurs(Object.keys(valeurs));
    // CI, serveur V10 : les valeurs sont posées en base AVANT son démarrage, son cache est donc vide et les 31 s
    // d'attente ne servent à rien. Hors de ce cas (variable absente ou valeur différente), on pose et on attend.
    const dejaPoses =
      process.env["E2E_INTERRUPTEURS_POSES"] === "1" &&
      Object.entries(valeurs).every(
        ([cle, actif]) => (avant[cle] as { actif?: boolean } | null)?.actif === actif,
      );
    if (!dejaPoses) await poserInterrupteurs(valeurs);
    return async () => {
      try {
        restaurerInterrupteurs(avant);
      } finally {
        await liberer();
      }
    };
  } catch (e) {
    await liberer();
    throw e;
  }
}

/** Une demande de rappel dont la fenêtre est ouverte (heure limite à venir) pour un apporteur déjà semé. */
export const demandeAvecFenetre = (apporteurId: string): { entreprise: string } =>
  mondeDemandes<{ entreprise: string }>("fenetre", { apporteurId });

/** La carte d'une demande dans l'espace de l'apporteur : l'élément de liste qui porte le nom de l'entreprise. */
export const carteEspace = (page: Page, entreprise: string) =>
  page.getByRole("listitem").filter({ hasText: entreprise });

/**
 * La carte d'une demande dans la console : l'élément `article` qui porte le nom de l'entreprise. Les demandes terminées
 * sont dans un bloc replié (« Terminées ») : on le déplie d'abord, sinon leurs cartes sont masquées aux rôles.
 */
export async function carteConsole(page: Page, entreprise: string) {
  const termine = page.getByText(/^Terminées \(/);
  if (await termine.count()) {
    const bloc = page.locator("details").filter({ has: termine });
    if ((await bloc.getAttribute("open")) === null) await termine.click();
  }
  return page.getByRole("article").filter({ hasText: entreprise });
}

/** Vide les compteurs de débit du formulaire « Écrire à … » du Redis LOCAL (jamais les files `bull:*`). */
export async function viderLimites(): Promise<void> {
  const adresse = process.env["REDIS_URL"] ?? "redis://127.0.0.1:6379";
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(new URL(adresse).hostname))
    throw new Error("Redis non local : refus");
  const redis = new Redis(adresse);
  try {
    for (const motif of ["unified-contact:*", "unified-contact-pieces:*"]) {
      const cles = await redis.keys(motif);
      if (cles.length > 0) await redis.del(...cles);
    }
  } finally {
    redis.disconnect();
  }
}

export interface Demande {
  nom?: string;
  entreprise?: string;
  siret?: string;
  email?: string;
  telephone?: string;
  message?: string;
  rappel?: boolean;
}

let compteur = 0;
/** Un message tout neuf (e-mail et entreprise uniques) : chaque scénario retrouve SA demande. */
export function demandeNeuve(extra: Demande = {}): Required<Omit<Demande, "siret">> & {
  siret?: string;
} {
  compteur += 1;
  const u = `${Date.now()}${compteur}`;
  return {
    nom: "Alice Fictive",
    entreprise: `Boulangerie Fictive ${u}`,
    email: `client.${u}@exemple.invalid`,
    telephone: "0612345678",
    message: `Bonjour, j'aimerais en savoir plus (essai ${u}).`,
    rappel: true,
    ...extra,
  };
}

/** Remplit le formulaire « Écrire à … » de la page d'un collaborateur, sans l'envoyer. */
export async function remplirFormulaireEcrire(page: Page, d: ReturnType<typeof demandeNeuve>) {
  await page.locator("#ecrire-nom").fill(d.nom);
  await page.locator("#ecrire-entreprise").fill(d.entreprise);
  if (d.siret) await page.locator("#ecrire-siret").fill(d.siret);
  await page.locator("#ecrire-email").fill(d.email);
  await page.locator("#ecrire-telephone").fill(d.telephone);
  if (d.rappel) await page.locator("#ecrire-rappel").check();
  await page.locator("#ecrire-message").fill(d.message);
  await page.locator("#ecrire-consent").check();
}

export const ENVOI = /Envoyer à Axion-IA\.com/;

/** Ouvre la page de contact d'un collaborateur, remplit et envoie ; attend l'écran de succès. */
export async function ecrireEtEnvoyer(
  page: Page,
  slug: string,
  d: ReturnType<typeof demandeNeuve>,
): Promise<void> {
  await viderLimites(); // la limite de fréquence du formulaire (par IP) est celle du site : le bac à sable la remet à zéro
  await page.goto(`/fr/equipe/${slug}/contact`, { waitUntil: "networkidle" });
  await remplirFormulaireEcrire(page, d);
  await page.getByRole("button", { name: ENVOI }).click();
  await expect(page.getByText("C'est envoyé, merci.")).toBeVisible({ timeout: 60_000 });
}

/** Attend qu'une demande de plus soit écrite pour cet apporteur (la ligne naît juste après l'écran de succès). */
export async function attendreDemandes(apporteurId: string, n: number): Promise<LigneDemande[]> {
  let l: LigneDemande[] = [];
  await expect
    .poll(
      () => {
        l = demandesDe(apporteurId);
        return l.length;
      },
      { timeout: 30_000, message: `${n} demande(s) attendue(s) en base` },
    )
    .toBeGreaterThanOrEqual(n);
  return l;
}

/** Envoie une demande par l'écran et rend la ligne NOUVELLEMENT écrite pour cet apporteur. */
export async function envoyerEtLire(
  page: Page,
  apporteurId: string,
  slug: string,
  d: ReturnType<typeof demandeNeuve>,
): Promise<LigneDemande> {
  const avant = new Set(demandesDe(apporteurId).map((l) => l.id));
  await ecrireEtEnvoyer(page, slug, d);
  let nouvelle: LigneDemande | undefined;
  await expect
    .poll(
      () => {
        nouvelle = demandesDe(apporteurId).find((l) => !avant.has(l.id));
        return nouvelle !== undefined;
      },
      { timeout: 30_000, message: "une nouvelle demande est attendue en base" },
    )
    .toBe(true);
  return nouvelle!;
}

/** Aucun débordement horizontal à la largeur courante. */
export async function debordement(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

export interface EtatAttribution {
  affectations: number;
  presentations: number;
  presentationsToutes: number;
  demandeLiee: boolean;
}
/** Ce que l'attribution a écrit pour une demande, un apporteur et un SIREN (comptes seulement). */
export const etatAttribution = (arg: {
  demandeId: string;
  apporteurId: string;
  siren: string;
}): EtatAttribution => mondeDemandes<EtatAttribution>("attribution_etat", arg);
