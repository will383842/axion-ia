// Server Actions Auth admin (Sprint 15 / M8).
//
// Pattern : toutes les mutations admin passent par des Server Actions
// (CLAUDE.md §6 + plan M8). Validation Zod server-side, rate-limit Redis,
// activity log systematique.

"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { signIn, signOut, auth, authActivation, unstable_update } from "@/auth";
import { demanderReconduite } from "@/lib/auth-reconduite";
import { oublierCompteAdmin } from "@/lib/auth-jeton-admin";
import { prisma } from "@/lib/prisma";
import QRCode from "qrcode";
import { generate2FASecret, otpauthUri } from "@/lib/auth-2fa";
import { chiffrerSecret2FA, lireSecret2FA, verifierCode2FAStocke } from "@/lib/auth-2fa-secret";
import { verifyPasswordSafe } from "@/lib/auth-password";
import { reserverCodeTotp } from "@/lib/auth-anti-rejeu-totp";
import { checkRateLimit, consulterRateLimit, enregistrerTentative } from "@/lib/rate-limit";
import {
  LIMITE_CONNEXION_COMPTE,
  LIMITE_CONFIRMATION_2FA,
  LIMITE_CONNEXION_IP,
  cleConfirmation2FA,
  cleConnexionCompte,
  cleConnexionIp,
} from "@/lib/limites-connexion-admin";
import { MSG_MOT_DE_PASSE_INCORRECT } from "./messages-identite";
import {
  idAppareilConnu,
  nomCookieAppareil,
  nouvelleValeurAppareil,
  optionsCookieAppareil,
} from "@/lib/appareil-connu";
import { getClientIp } from "@/lib/client-ip";
import {
  codeEchecMotDePasse,
  signalerDemandeSecondCode,
  signalerEchec,
} from "@/server/securite/journal-connexion";
import {
  champOptionnel,
  signInSchema,
  setup2FASchema,
  secondFacteurSchema,
} from "@/lib/schemas/auth";
import {
  consommerCodeSecours,
  formaterCodeSecours,
  genererCodesSecours,
  invaliderCodesSecours,
  MOTIF_CODE_SECOURS,
  normaliserCodeSecours,
  remplacerCodesSecours,
} from "@/lib/auth-codes-secours";
import { avecRelanceSerialisation } from "@/features/apporteurs-reseau/serialisation";
import { adminPath } from "@/lib/admin-path";

const MSG_ETAT_MODIFIE = "État du compte modifié, rechargez la page.";

// ============================================================
// signInAction — login email + password + (optionnel) TOTP
// ============================================================

export type SignInState = { ok: true } | { ok: false; error: string; requires2FA?: boolean };

/**
 * 🔴 2026-08-19 (`D66-02`) — le compteur de connexion refuse désormais quand
 * Redis est injoignable, au lieu de laisser passer sans limite. La contrepartie
 * est de le DIRE : annoncer « trop de tentatives » à un administrateur qui n'en
 * a fait aucune l'enverrait chercher un verrouillage inexistant, et l'attente
 * de quinze minutes ne changerait rien à son sort.
 */
function messageRefus(panne: boolean): string {
  return panne
    ? "Connexion momentanément indisponible : le compteur de tentatives ne répond pas. Réessayez dans quelques minutes."
    : "Trop de tentatives. Réessayez dans 15 minutes.";
}

/** Pose ou renouvelle le cookie d'appareil. Un échec est sans effet sur la connexion. */
async function retenirAppareil(email: string, appareil: string | null): Promise<void> {
  try {
    const nom = nomCookieAppareil(email);
    const valeur = nouvelleValeurAppareil(email, appareil, Date.now());
    if (nom && valeur) (await cookies()).set(nom, valeur, optionsCookieAppareil());
  } catch (err) {
    console.error(`[signInAction] cookie d'appareil : ${err instanceof Error ? err.name : "?"}`);
  }
}

export async function signInAction(_prev: SignInState, formData: FormData): Promise<SignInState> {
  return _signInActionInner(_prev, formData);
}

async function _signInActionInner(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const ip = await getClientIp();
  // 🔴 ON CONSULTE ICI, ON NE COMPTE PAS. Cette action appelle plus bas
  // `signIn("credentials")`, dont `authorize()` verifie les MEMES cles : une
  // connexion reussie consommait donc deux hits, et c'est l'utilisateur
  // legitime qui payait le double comptage (l'attaquant, lui, rend la main
  // avant `signIn` sur un mot de passe faux — voir `limites-connexion-admin.ts`).
  //
  // ⚠️ Consulter ne suffit pas : les chemins qui rendent la main SANS appeler
  //    `signIn` doivent enregistrer la tentative eux-memes, sinon la force
  //    brute par mot de passe passe sous le compteur. C'est fait plus bas, a
  //    chaque `return` d'echec d'identifiants.
  const rlIp = await consulterRateLimit(cleConnexionIp(ip), LIMITE_CONNEXION_IP);
  if (!rlIp.allowed) {
    if (!rlIp.panne) signalerEchec({ code: "refus_ip", ip });
    return { ok: false, error: messageRefus(rlIp.panne) };
  }

  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    totp: champOptionnel(formData.get("totp")),
    codeSecours: champOptionnel(formData.get("codeSecours")),
  });
  if (!parsed.success) {
    const champ = parsed.error.issues[0]?.path[0];
    if (champ === "totp")
      return { ok: false, error: "Code à 6 chiffres invalide.", requires2FA: true };
    if (champ === "codeSecours") {
      return {
        ok: false,
        error: "Code de secours invalide. Vérifiez-le et réessayez.",
        requires2FA: true,
      };
    }
    return { ok: false, error: "Email ou mot de passe invalide." };
  }
  const { email } = parsed.data;
  const appareil = idAppareilConnu((await headers()).get("cookie"), email, Date.now());
  const cleCompte = cleConnexionCompte(email, appareil);
  const rlEmail = await consulterRateLimit(cleCompte, LIMITE_CONNEXION_COMPTE);
  if (!rlEmail.allowed) {
    if (!rlEmail.panne) signalerEchec({ code: "refus_compte", ip, email });
    return { ok: false, error: messageRefus(rlEmail.panne) };
  }

  // Pre-check pour distinguer "2FA manquant" de "credentials invalides".
  // Sprint 15 fix Fork 3 W8-3 : verifyPasswordSafe avec dummy hash si user
  // absent → timing constant, oracle email closed.
  const user = await prisma.adminUser.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, twoFactorEnabled: true, status: true, role: true },
  });
  const passwordOk = await verifyPasswordSafe(user?.passwordHash, parsed.data.password);
  if (!user || user.status !== "active" || !passwordOk) {
    // 🔑 LE SEUL CHEMIN QUE LA FORCE BRUTE EMPRUNTE, et il rend la main sans
    //    jamais appeler `signIn` : c'est donc ICI que la tentative se compte.
    //    L'oublier rendrait le formulaire de connexion illimite tout en laissant
    //    les deux compteurs a l'air actifs.
    await Promise.all([
      enregistrerTentative(cleConnexionIp(ip), LIMITE_CONNEXION_IP),
      enregistrerTentative(cleCompte, LIMITE_CONNEXION_COMPTE),
    ]);
    signalerEchec({ code: codeEchecMotDePasse(user), ip, email, adminUserId: user?.id ?? null });
    return { ok: false, error: "Email ou mot de passe invalide." };
  }

  // Sprint Notif Infra fix 2026-05-27 — Will a explicitement demandé de
  // désactiver l'enforcement 2FA basée sur le rôle. La 2FA reste opt-in par
  // utilisateur via le flag `twoFactorEnabled` (chaque admin peut l'activer
  // manuellement via /2fa/setup s'il le souhaite).
  const requires2FA = user.twoFactorEnabled;
  if (requires2FA && !parsed.data.totp && !parsed.data.codeSecours) {
    signalerDemandeSecondCode({ adminUserId: user.id, ip });
    return { ok: false, error: "Code 2FA requis.", requires2FA: true };
  }

  // Delegue a Auth.js Credentials provider qui re-verifie tout + emet le JWT.
  // Pass `undefined` for missing totp (NOT empty string) so the inner Zod
  // schema in auth.ts accepts it via `.optional()`. Empty string fails the
  // regex and produces a silent CredentialsSignin throw.
  try {
    await signIn("credentials", {
      email,
      password: parsed.data.password,
      totp: parsed.data.totp ?? undefined,
      codeSecours: parsed.data.codeSecours ?? undefined,
      redirect: false,
    });
  } catch (err) {
    // Capture la VRAIE cause Auth.js (CredentialsSignin, RedirectError, etc.)
    // pour debug. Ne pas l'exposer à l'utilisateur (information leak), mais
    // la garder dans console.error pour Sentry/UptimeRobot ; le journal ne
    // reçoit que le nom de l'erreur. Exemple historique : un middleware mal
    // configuré redirect 307 /api/auth/* → Auth.js throw, l'ancien catch
    // retournait "Code 2FA invalide ou compte verrouille" trompeur.
    const cause = err instanceof Error ? err.message : String(err);
    const errorName = err instanceof Error ? err.name : "Unknown";
    console.error(`[signInAction] Auth.js failed: ${errorName}: ${cause}`);
    // `CredentialsSignin` : refus rendu par `authorize`, qui l'a déjà journalisé.
    if ((err as { type?: unknown } | null)?.type !== "CredentialsSignin") {
      signalerEchec({
        code: "auth_provider_throw",
        ip,
        email,
        adminUserId: user.id,
        erreur: errorName,
      });
    }
    return { ok: false, error: "Email, mot de passe ou code 2FA invalide." };
  }
  await retenirAppareil(email, appareil);

  // 🔴 2026-08-21 — CES DEUX REDIRECTIONS OUBLIAIENT LA LANGUE.
  //
  // Elles visaient `/<prefixe-admin>`, sans `/fr`. Le proxy rattrapait par un
  // 301, donc « ça marchait » — au prix d'un aller-retour supplémentaire à
  // chaque connexion et à chaque déconnexion, et d'une URL intermédiaire que
  // tout code attendant l'arrivée voit passer. Le fixture e2e `loginAsAdmin`
  // s'y est arrêté.
  //
  // 🔑 `adminPath()` existait DÉJÀ, à côté, et fait exactement ça. La sœur de
  // cette fonction (`login/page.tsx`) écrivait `/fr/${adminPrefix}` à la main.
  // Trois écritures pour un seul chemin : elles ont divergé, comme toujours.
  redirect(adminPath("fr"));
}

// ============================================================
// signOutAction
// ============================================================

export async function signOutAction(): Promise<void> {
  await signOut({ redirect: false });
  redirect(adminPath("fr", "login"));
}

// ============================================================
// setup2FAStartAction — genere secret + QR (avant validation)
// ============================================================

export type Setup2FAStartState =
  | { ok: true; secret: string; otpauthUrl: string; qrSvg: string }
  | { ok: false; error: string; dejaActive?: boolean };

export async function setup2FAStartAction(): Promise<Setup2FAStartState> {
  const session = await authActivation();
  if (!session?.user?.id) return { ok: false, error: "Session expirée." };
  const adminUserId = session.user.id;

  // Le secret en attente est RÉUTILISÉ à la réouverture ; il n'est régénéré
  // que s'il est absent ou illisible. L'écriture est conditionnée à la valeur
  // lue (deux onglets ne s'écrasent pas), puis on relit : c'est la valeur en
  // base qui est affichée.
  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.adminUser.findUnique({
      where: { id: adminUserId },
      select: { email: true, status: true, twoFactorEnabled: true, twoFactorSecret: true },
    });
    if (!user || user.status !== "active")
      return { ok: false as const, error: "Utilisateur introuvable." };
    if (user.twoFactorEnabled) {
      return { ok: false as const, error: "2FA déjà activée.", dejaActive: true };
    }

    let secret = lireSecret2FA(adminUserId, user.twoFactorSecret);
    if (!secret) {
      const neuf = generate2FASecret(user.email).secret;
      const ecrit = await tx.adminUser.updateMany({
        where: {
          id: adminUserId,
          status: "active",
          twoFactorEnabled: false,
          twoFactorSecret: user.twoFactorSecret ?? null,
        },
        data: { twoFactorSecret: chiffrerSecret2FA(adminUserId, neuf) },
      });
      const relu = await tx.adminUser.findUnique({
        where: { id: adminUserId },
        select: { twoFactorSecret: true, twoFactorEnabled: true },
      });
      if (relu?.twoFactorEnabled) return { ok: false as const, error: "2FA déjà activée." };
      secret = lireSecret2FA(adminUserId, relu?.twoFactorSecret);
      if (!secret) return { ok: false as const, error: "Préparation impossible, réessayez." };
      if (ecrit.count > 0 && secret === neuf) {
        await tx.activityLog.create({
          data: {
            adminUserId,
            action: "auth.2fa.setup_started",
            ipAddress: await getClientIp(),
          },
        });
      }
    }
    return { ok: true as const, secret, email: user.email };
  });
  if (!result.ok) return result;

  const otpauthUrl = otpauthUri(result.email, result.secret);
  const qrSvg = await QRCode.toString(otpauthUrl, {
    type: "svg",
    margin: 2,
    errorCorrectionLevel: "M",
  });
  return { ok: true, secret: result.secret, otpauthUrl, qrSvg };
}

/** La version vient d'augmenter : réémet le jeton de la session courante. */
async function reconduireSession(adminUserId: string): Promise<void> {
  try {
    oublierCompteAdmin(adminUserId);
    await demanderReconduite(adminUserId);
    await unstable_update({});
  } catch (err) {
    // Sans effet sur le changement fait : il faudra seulement se reconnecter.
    console.error(`[session] reconduite : ${err instanceof Error ? err.name : "?"}`);
  }
}

// ============================================================
// setup2FAConfirmAction — valide le 1er code TOTP et active 2FA
// ============================================================

/** `codes` : les codes de secours, rendus UNE seule fois (jamais relus ensuite). */
export type Setup2FAConfirmState = { ok: true; codes: string[] } | { ok: false; error: string };

export async function setup2FAConfirmAction(
  _prev: Setup2FAConfirmState,
  formData: FormData,
): Promise<Setup2FAConfirmState> {
  const session = await authActivation();
  if (!session?.user?.id) return { ok: false, error: "Session expirée." };

  // 10 essais par 15 minutes et par compte, comptés avant toute lecture du
  // code. Compteur muet : on refuse, et on le dit.
  const limite = await checkRateLimit(cleConfirmation2FA(session.user.id), LIMITE_CONFIRMATION_2FA);
  if (!limite.allowed) {
    return {
      ok: false,
      error: limite.panne
        ? "Vérification momentanément indisponible. Réessayez dans quelques minutes."
        : "Trop de tentatives. Réessayez dans 15 minutes.",
    };
  }

  const parsed = setup2FASchema.safeParse({ code: formData.get("code") });
  if (!parsed.success) return { ok: false, error: "Code invalide." };

  const user = await prisma.adminUser.findUnique({
    where: { id: session.user.id },
    select: { passwordHash: true, twoFactorSecret: true, twoFactorEnabled: true, status: true },
  });
  if (!user || user.status !== "active") return { ok: false, error: "Utilisateur introuvable." };
  if (!user.twoFactorSecret)
    return {
      ok: false,
      error: "Ouvrez d'abord la page d'activation pour obtenir votre code QR, puis réessayez.",
    };
  if (user.twoFactorEnabled) return { ok: false, error: "2FA déjà activée." };
  const motDePasse = String(formData.get("password") ?? "");
  if (!(await verifyPasswordSafe(user.passwordHash, motDePasse))) {
    return { ok: false, error: MSG_MOT_DE_PASSE_INCORRECT };
  }

  const verification = verifierCode2FAStocke(
    session.user.id,
    parsed.data.code,
    user.twoFactorSecret,
  );
  if (!verification.valide) {
    return { ok: false, error: "Code 2FA incorrect." };
  }

  // Écriture conditionnée à l'état lu : un seul des deux envois simultanés
  // active le compte et écrit le journal, l'autre est refusé.
  const adminUserId = session.user.id;
  const ip = await getClientIp();
  const codes = genererCodesSecours();
  let active = false;
  try {
    active = await prisma.$transaction(async (tx) => {
      const ecrit = await tx.adminUser.updateMany({
        where: {
          id: adminUserId,
          status: "active",
          twoFactorEnabled: false,
          twoFactorSecret: user.twoFactorSecret,
          sessionVersion: session.user.versionSession ?? 0,
        },
        data: {
          twoFactorEnabled: true,
          twoFactorVerified: true,
          sessionVersion: { increment: 1 },
          ...(verification.aReecrire ? { twoFactorSecret: verification.aReecrire } : {}),
        },
      });
      if (ecrit.count === 0) return false;
      // Les codes d'une ancienne activation ne servent plus ; le jeu neuf est
      // écrit dans la même transaction que l'activation (tout ou rien).
      await remplacerCodesSecours(tx, adminUserId, codes, new Date());
      await tx.activityLog.create({
        data: { adminUserId, action: "auth.2fa.enabled", ipAddress: ip },
      });
      return true;
    });
  } catch (err) {
    console.error("[setup2FAConfirm] activation en échec", {
      code: (err as { code?: unknown } | null)?.code,
    });
    return { ok: false, error: "Activation impossible pour le moment. Réessayez plus tard." };
  }
  if (!active) return { ok: false, error: MSG_ETAT_MODIFIE };
  await reconduireSession(adminUserId);

  return { ok: true, codes: codes.map(formaterCodeSecours) };
}

// ============================================================
// Changer de téléphone / régénérer les codes — mot de passe + un code
// ============================================================

export type SecondFacteurState = { ok: true; codes?: string[] } | { ok: false; error: string };

type CompteSecondFacteur = {
  passwordHash: string;
  twoFactorSecret: string;
  twoFactorEnabled: boolean;
  status: string;
};

type Verifie =
  | { ok: false; error: string }
  | { ok: true; compte: CompteSecondFacteur; adminUserId: string; code: string; ip: string };

/**
 * Garde commune : session, limite de tentatives, mot de passe, forme du code.
 * Le code lui-même (TOTP ou de secours) est vérifié par l'appelant, dans la
 * transaction qui écrit.
 */
async function verifierMotDePasseEtCode(formData: FormData): Promise<Verifie> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, error: "Session expirée." };
  const adminUserId = session.user.id;

  const limite = await checkRateLimit(cleConfirmation2FA(adminUserId), LIMITE_CONFIRMATION_2FA);
  if (!limite.allowed) {
    return {
      ok: false,
      error: limite.panne
        ? "Vérification momentanément indisponible. Réessayez dans quelques minutes."
        : "Trop de tentatives. Réessayez dans 15 minutes.",
    };
  }

  const parsed = secondFacteurSchema.safeParse({
    password: formData.get("password"),
    code: formData.get("code"),
  });
  if (!parsed.success) return { ok: false, error: "Champs invalides." };

  const compte = await prisma.adminUser.findUnique({
    where: { id: adminUserId },
    select: { passwordHash: true, twoFactorSecret: true, twoFactorEnabled: true, status: true },
  });
  if (!compte || compte.status !== "active") return { ok: false, error: MSG_ETAT_MODIFIE };
  if (!compte.twoFactorSecret || !compte.twoFactorEnabled) {
    return { ok: false, error: "2FA non activée." };
  }
  if (!(await verifyPasswordSafe(compte.passwordHash, parsed.data.password))) {
    return { ok: false, error: MSG_MOT_DE_PASSE_INCORRECT };
  }
  return {
    ok: true,
    compte: { ...compte, twoFactorSecret: compte.twoFactorSecret },
    adminUserId,
    code: parsed.data.code,
    ip: await getClientIp(),
  };
}

/**
 * Vérifie le code dans la transaction : six chiffres = TOTP du compte, sinon
 * code de secours, consommé ici (une ligne exactement).
 */
async function codeAccepte(
  db: Parameters<typeof consommerCodeSecours>[0],
  v: Extract<Verifie, { ok: true }>,
): Promise<boolean> {
  if (/^\d{6}$/.test(v.code)) {
    if (!verifierCode2FAStocke(v.adminUserId, v.code, v.compte.twoFactorSecret).valide) {
      return false;
    }
    // Anti-rejeu, comme à la connexion : le même code TOTP ne sert qu'une fois.
    return reserverCodeTotp(v.adminUserId, v.code);
  }
  const normalise = normaliserCodeSecours(v.code);
  if (!MOTIF_CODE_SECOURS.test(normalise)) return false;
  return consommerCodeSecours(db, v.adminUserId, normalise, new Date());
}

/**
 * « Changer de téléphone » : mot de passe + code TOTP ou de secours, remise à
 * zéro de la 2FA et des codes, déconnexion. On se reconnecte puis on réactive.
 */
export async function changerTelephone2FAAction(
  _prev: SecondFacteurState,
  formData: FormData,
): Promise<SecondFacteurState> {
  const v = await verifierMotDePasseEtCode(formData);
  if (!v.ok) return v;

  let fait: "ok" | "code" | "etat";
  try {
    fait = await avecRelanceSerialisation(() =>
      prisma.$transaction(
        async (tx): Promise<"ok" | "code" | "etat"> => {
          if (!(await codeAccepte(tx, v))) return "code";
          const maintenant = new Date();
          const ecrit = await tx.adminUser.updateMany({
            where: {
              id: v.adminUserId,
              status: "active",
              twoFactorEnabled: true,
              twoFactorSecret: v.compte.twoFactorSecret,
            },
            data: {
              twoFactorEnabled: false,
              twoFactorVerified: false,
              twoFactorSecret: null,
              sessionVersion: { increment: 1 },
            },
          });
          if (ecrit.count === 0) return "etat";
          await invaliderCodesSecours(tx, v.adminUserId, maintenant);
          return "ok";
        },
        { isolationLevel: "Serializable" },
      ),
    );
  } catch (err) {
    console.error("[changerTelephone2FA] transaction en échec", {
      code: (err as { code?: unknown } | null)?.code,
    });
    return { ok: false, error: "Changement impossible pour le moment. Réessayez plus tard." };
  }
  if (fait === "code") return { ok: false, error: "Code incorrect ou déjà utilisé." };
  if (fait === "etat") return { ok: false, error: MSG_ETAT_MODIFIE };

  oublierCompteAdmin(v.adminUserId);
  await prisma.activityLog.create({
    data: { adminUserId: v.adminUserId, action: "auth.2fa.disabled", ipAddress: v.ip },
  });
  await signOut({ redirect: false });
  redirect(adminPath("fr", "login"));
}

/** « Régénérer mes codes » : mot de passe + un code ; les anciens codes ne servent plus. */
export async function regenererCodesSecoursAction(
  _prev: SecondFacteurState,
  formData: FormData,
): Promise<SecondFacteurState> {
  const v = await verifierMotDePasseEtCode(formData);
  if (!v.ok) return v;

  const codes = genererCodesSecours();
  let fait: boolean;
  try {
    fait = await avecRelanceSerialisation(() =>
      prisma.$transaction(
        async (tx) => {
          if (!(await codeAccepte(tx, v))) return false;
          const maintenant = new Date();
          // Écriture conditionnelle sur l'état : une réinitialisation
          // concurrente (2FA éteinte) ne laisse pas de codes neufs.
          const etat = await tx.adminUser.updateMany({
            where: {
              id: v.adminUserId,
              status: "active",
              twoFactorEnabled: true,
              twoFactorSecret: v.compte.twoFactorSecret,
            },
            data: { twoFactorEnabled: true },
          });
          if (etat.count === 0) return false;
          await remplacerCodesSecours(tx, v.adminUserId, codes, maintenant);
          return true;
        },
        { isolationLevel: "Serializable" },
      ),
    );
  } catch (err) {
    console.error("[regenererCodesSecours] transaction en échec", {
      code: (err as { code?: unknown } | null)?.code,
    });
    return { ok: false, error: "Régénération impossible pour le moment. Réessayez plus tard." };
  }
  if (!fait) return { ok: false, error: "Code incorrect ou déjà utilisé." };

  await prisma.activityLog.create({
    data: {
      adminUserId: v.adminUserId,
      action: "auth.2fa.backup_codes_regenerated",
      ipAddress: v.ip,
    },
  });
  return { ok: true, codes: codes.map(formaterCodeSecours) };
}
