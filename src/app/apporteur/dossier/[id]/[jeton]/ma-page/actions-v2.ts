/**
 * Les actions de l'écran « Ma page web » v2 : enregistrer le brouillon, préparer la page (fiche `en_apercu`).
 *
 * Le brouillon est enregistré AVANT toute validation : rien n'est jamais perdu. Les erreurs reviennent par
 * l'adresse (`?e=code1,code2`) ; aucune donnée personnelle dans Sentry ni dans les journaux.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { captureException } from "@sentry/nextjs";
import { redirect } from "next/navigation";

import { getClientIp, getClientUserAgent } from "@/lib/client-ip";
import { lireDossierParLien, type DossierVue } from "@/features/apporteurs-reseau/donnees";
import { refusActeEnEmprunt } from "@/features/apporteurs-reseau/emprunt/garde-acte";
import type { ActeInterditEnEmprunt } from "@/features/apporteurs-reseau/emprunt/verification";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { maPageV2Active } from "@/features/apporteurs-reseau/interrupteur-ma-page-v2";
import { retirerPageEquipeDeLApporteur } from "@/features/apporteurs-reseau/page-equipe-retrait";
import { demanderMaPage } from "@/features/apporteurs-reseau/page-equipe";
import {
  codePhoto,
  enregistrerBrouillon,
  lireBrouillon,
  lirePhotoBrouillon,
  viderBrouillon,
} from "@/features/apporteurs-reseau/page-equipe-brouillon";
import {
  lireVuePageEquipe,
  pageEquipeDemandable,
} from "@/features/apporteurs-reseau/page-equipe-lecture";
import {
  CHAMP_PHOTO_ESPACE,
  ficheAUnePhotoUtilisable,
  photoEspaceAReprendre,
} from "@/features/apporteurs-reseau/page-equipe-photo-espace";
import { pageDejaEnvoyee, validerApercu } from "@/features/apporteurs-reseau/page-equipe-apercu";
import { annulerRefus, enregistrerRefus } from "@/features/apporteurs-reseau/page-equipe-refus";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import {
  QUESTIONS_APPORTEUR_V2,
  QUESTIONS_COMMUNES_APPORTEUR_V2,
  controlerGroupesV2,
  deriverSecteurs,
  joindreSecteurs,
  schemaReponse,
} from "@/lib/equipe/donnees/questionnaires";
import { IDS_CHOIX_REDACTION, joindreChoix } from "@/lib/equipe/donnees/choix-redaction";
import { questionsAmeliorables } from "@/lib/equipe/sections-page";
import { prisma } from "@/lib/prisma";
import { demanderPreparation } from "@/server/equipe/chef/demander";
import { checkRateLimit } from "@/lib/rate-limit";
import { ecrireTexte, type ClientTextes } from "@/server/equipe/textes/ecrire";

const IDS_COMMUNS = new Set(QUESTIONS_COMMUNES_APPORTEUR_V2.map((q) => q.id));
const CODES_CONNUS = new Set([
  "prenom",
  "presenteeComme",
  "lieu",
  "intitule",
  "presentation",
  "langues",
  "etape",
  "etape_courte",
  "secteur",
  "secteur_autre",
  "secteurs_nombre",
  "chemin_ia",
  "pourquoi_axion",
]);

const txt = (fd: FormData, nom: string): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim() : "";
};

/** Les réponses du formulaire, à plat par identifiant de question (champs `q_<id>`). */
function reponsesDuFormulaire(
  fd: FormData,
  ancien: Record<string, string> = {},
): Record<string, string> {
  const r: Record<string, string> = {};
  for (const q of [...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2]) {
    if (q.id === "secteurs_choix") {
      const coches = joindreSecteurs(fd.getAll(`q_${q.id}`).map((v) => String(v)));
      if (coches) r[q.id] = coches;
      continue;
    }
    const v = txt(fd, `q_${q.id}`);
    if (v) r[q.id] = v;
  }
  // Lot 2b : choix à cliquer. Valeurs hors liste écartées ; listes non affichées (interrupteur éteint) : l'ancien choix reste.
  const afficheesChoix = fd.get("choix_redaction_present") === "oui";
  for (const id of IDS_CHOIX_REDACTION) {
    const v = afficheesChoix
      ? joindreChoix(
          id,
          fd.getAll(`q_${id}`).map((x) => String(x)),
        )
      : (ancien[id] ?? "");
    if (v) r[id] = v;
  }
  // Ancien brouillon (noms de secteur libres, sans case cochée) : le formulaire ne les rend plus, on les garde.
  if (!r["secteurs_choix"] && !ancien["secteurs_choix"]) {
    for (let n = 1; n <= 5; n += 1) {
      const v = ancien[`secteur_${n}_nom`];
      if (v) r[`secteur_${n}_nom`] = v;
    }
  }
  return deriverSecteurs(r);
}

async function photoDuFormulaire(fd: FormData): Promise<Buffer | null> {
  const f = fd.get("photo");
  if (!(f instanceof File) || f.size === 0) return null;
  // La taille se teste avant la copie en mémoire (plafond Next 28 Mo > 5 Mo) : un trop gros fichier n'est jamais lu.
  if (f.size > TAILLE_MAX_PHOTO) return Buffer.alloc(TAILLE_MAX_PHOTO + 1);
  return Buffer.from(await f.arrayBuffer());
}

const TAILLE_MAX_PHOTO = 5 * 1024 * 1024;

const segment = (v: string): string => encodeURIComponent(v.slice(0, 200));

interface Contexte {
  readonly dossier: DossierVue;
  readonly base: string;
}

/** Relit le lien, l'éligibilité et l'interrupteur. `null` : rien n'est écrit, la page neutre s'affiche. */
async function contexte(
  fd: FormData,
  { exigerInterrupteur = true }: { exigerInterrupteur?: boolean } = {},
): Promise<{ ctx: Contexte | null; retour: string }> {
  const id = txt(fd, "id");
  const jeton = txt(fd, "jeton");
  // `?e=indisponible` : un lien qui ne mène à rien affiche un message, jamais une page muette.
  const retour = `/apporteur/dossier/${segment(id)}/${segment(jeton)}/ma-page?e=indisponible`;
  if (!id || !jeton || id.toLowerCase() === ID_DOSSIER_EXEMPLE) return { ctx: null, retour };
  const dossier = await lireDossierParLien(id, jeton);
  if (!dossier || etatDeLaPage(dossier.statut) !== "signe" || dossier.restreint) {
    return { ctx: null, retour };
  }
  if (!(await pageEquipeDemandable(dossier))) return { ctx: null, retour };
  // Le retrait ne dépend pas de l'interrupteur : un retour arrière ne prive jamais la personne de son retrait.
  if (exigerInterrupteur && !(await maPageV2Active())) {
    return { ctx: null, retour };
  }
  return { ctx: { dossier, base: `/apporteur/dossier/${dossier.id}/${segment(jeton)}` }, retour };
}

/**
 * « Voir en tant que » sur un apporteur RÉEL : ces actes (consentement de publication, retrait, envoi
 * de l'aperçu, refus) sont ceux de l'apporteur, même en « Agir comme lui ». Rend l'adresse de retour
 * (code `?e=emprunt`, message clair) SANS rien écrire ; `null` : l'acte est permis.
 */
async function refusEmprunt(
  ctx: Contexte,
  fd: FormData,
  acte: ActeInterditEnEmprunt,
): Promise<string | null> {
  const refus = await refusActeEnEmprunt(ctx.dossier.id, txt(fd, "jeton"), acte);
  return refus ? `${ctx.base}/ma-page?e=emprunt` : null;
}

/**
 * La photo à enregistrer : le fichier déposé, sinon (choix « garder ») la photo de l'espace relue côté serveur pour CE
 * dossier. `reprise` dit que la photo vient de l'espace : un refus de contrôle devient alors « photo_espace ».
 */
async function photoAEnregistrer(
  fd: FormData,
  dossier: DossierVue,
  brouillonAUnePhoto: boolean,
): Promise<{ photo: Buffer | null; reprise: boolean }> {
  const deposee = await photoDuFormulaire(fd);
  if (deposee !== null) return { photo: deposee, reprise: false };
  const vue = await lireVuePageEquipe(dossier);
  const espace = await photoEspaceAReprendre({
    apporteurId: dossier.id,
    choix: fd.get(CHAMP_PHOTO_ESPACE),
    photoDeposee: null,
    brouillonAUnePhoto,
    ficheAUnePhoto: ficheAUnePhotoUtilisable(vue),
  });
  return { photo: espace, reprise: espace !== null };
}

/**
 * Brouillon manuel : une panne du limiteur laisse passer (jamais de réponses perdues). La préparation de la page,
 * elle, garde « refuser » (elle écrit une fiche).
 */
async function limiteBrouillonAtteinte(
  dossierId: string,
  surPanne: "laisser-passer" | "refuser" = "laisser-passer",
): Promise<boolean> {
  const r = await checkRateLimit(`apporteur-page-brouillon:id:${dossierId}`, {
    limit: 30,
    windowSec: 3600,
    surPanne,
  });
  return !r.allowed;
}

/** Limiteur propre à l'enregistrement automatique (une frappe arrêtée = un envoi) : 240 par heure. */
async function limiteAutoAtteinte(dossierId: string): Promise<boolean> {
  const r = await checkRateLimit(`apporteur-page-auto:${dossierId}`, {
    limit: 240,
    windowSec: 3600,
    surPanne: "laisser-passer",
  });
  return !r.allowed;
}

const HEURE_PARIS = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  hour: "numeric",
  minute: "2-digit",
  hourCycle: "h23",
});

/** « 14 h 32 », heure de Paris. */
function heureAffichee(d: Date): string {
  const p = HEURE_PARIS.formatToParts(d);
  const h = p.find((x) => x.type === "hour")?.value ?? "0";
  const mn = p.find((x) => x.type === "minute")?.value ?? "00";
  return `${h} h ${mn}`;
}

function signalerErreur(): void {
  // Aucune donnée personnelle dans Sentry : ni l'erreur d'origine, ni jeton, ni identifiant.
  captureException(new Error("apporteur-page-equipe : ma page v2 échouée"), {
    tags: { service: "apporteur-page-equipe" },
  });
}

async function traiterBrouillon(fd: FormData): Promise<string> {
  const { ctx, retour } = await contexte(fd);
  if (!ctx) return retour;
  try {
    if (await limiteBrouillonAtteinte(ctx.dossier.id)) return `${ctx.base}/ma-page?e=limite`;
    const ancien = await lireBrouillon(ctx.dossier.id);
    const { photo, reprise } = await photoAEnregistrer(fd, ctx.dossier, ancien?.aUnePhoto === true);
    const r = await enregistrerBrouillon(ctx.dossier.id, {
      reponses: reponsesDuFormulaire(fd, ancien?.reponses ?? {}),
      afficherVille: fd.get("afficherVille") === "oui",
      photo,
    });
    if (!r.ok) return `${ctx.base}/ma-page?e=${reprise ? "photo_espace" : r.code}#groupe-photo`;
    // « Modifier mes réponses » : on reste dans le formulaire (sinon l'ancien aperçu réapparaît).
    return `${ctx.base}/ma-page?ok=brouillon${fd.get("modifier") === "1" ? "&modifier=1" : ""}`;
  } catch {
    signalerErreur();
    return `${ctx.base}/ma-page?e=erreur`;
  }
}

export async function enregistrerBrouillonAction(fd: FormData): Promise<void> {
  redirect(await traiterBrouillon(fd));
}

/**
 * Enregistrement AUTOMATIQUE (composant `EnregistrementAuto`) : mêmes réponses que « Enregistrer et revenir plus tard »,
 * sans redirection. Ne lit JAMAIS la photo (ni celle du formulaire, ni celle de l'espace), ni l'accord, ni le
 * consentement, ni l'IP : le texte seul est écrit, la photo du brouillon reste celle qui y est.
 */
export async function enregistrerBrouillonAutoAction(
  fd: FormData,
): Promise<{ ok: true; heure: string } | { ok: false }> {
  try {
    const { ctx } = await contexte(fd);
    if (!ctx) return { ok: false };
    if (await limiteAutoAtteinte(ctx.dossier.id)) return { ok: false };
    const ancien = await lireBrouillon(ctx.dossier.id);
    const r = await enregistrerBrouillon(ctx.dossier.id, {
      reponses: reponsesDuFormulaire(fd, ancien?.reponses ?? {}),
      afficherVille: fd.get("afficherVille") === "oui",
      photo: null,
    });
    return r.ok ? { ok: true, heure: heureAffichee(new Date()) } : { ok: false };
  } catch {
    signalerErreur();
    return { ok: false };
  }
}

/** Codes d'erreur d'un champ refusé par le schéma v2 (jamais de contenu). */
function codesDuSchema(reponses: Record<string, string>, avecPhoto: boolean): string[] {
  const commun: Record<string, unknown> = {};
  const categorie: Record<string, string> = {};
  for (const [id, v] of Object.entries(reponses)) {
    if (id === "langues") continue;
    if (IDS_COMMUNS.has(id)) commun[id] = v;
    else categorie[id] = v;
  }
  commun["langues"] = (reponses["langues"] ?? "")
    .split(",")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 8);
  const parse = schemaReponse("apporteur", "v2").safeParse({
    commun,
    categorie,
    consentements: { publication: true, photo: avecPhoto, linkedin: false },
  });
  const codes: string[] = [];
  const ajouter = (c: string) => {
    if (!codes.includes(c)) codes.push(c);
  };
  if (!parse.success) {
    for (const issue of parse.error.issues) {
      const champ = String(issue.path[1] ?? issue.path[0] ?? "");
      if (
        /^etape_\d_texte$/.test(champ) &&
        issue.code === "too_small" &&
        (reponses[champ] ?? "").trim() !== ""
      )
        ajouter("etape_courte");
      else if (/^etape_/.test(champ)) ajouter("etape");
      else if (/^secteur_/.test(champ)) ajouter("secteur");
      else if (CODES_CONNUS.has(champ)) ajouter(champ);
      else ajouter("erreur");
    }
  }
  for (const c of controlerGroupesV2(categorie)) ajouter(c);
  return codes;
}

/** Les textes de réponse des questions améliorables (clé = identifiant de question B2a). */
function textesAmeliorables(reponses: Record<string, string>): Array<[string, string]> {
  const sortie: Array<[string, string]> = [];
  for (const id of questionsAmeliorables()) {
    const t = reponses[id];
    if (typeof t === "string" && t.trim() !== "") sortie.push([id, t]);
  }
  return sortie;
}

async function ecrireLesOrigines(
  memberId: string,
  textes: ReadonlyArray<[string, string]>,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const t = tx as unknown as ClientTextes;
    for (const [section, texte] of textes) {
      // Nouvelle soumission : une origine identique à la dernière n'est pas réécrite.
      const derniere = await t.teamMemberTexte.findFirst({
        where: { memberId, section, version: "origine" },
        orderBy: { creeLe: "desc" },
        select: { texte: true },
      });
      if (derniere?.texte === texte) continue;
      await ecrireTexte({ memberId, section, version: "origine", texte, auteur: "personne" }, t);
    }
  });
}

/** Statut actuel de la fiche du dossier (`null` : aucune, ou lecture impossible). Ne lève jamais. */
async function statutDeLaFiche(apporteurId: string): Promise<string | null> {
  try {
    const f = await prisma.teamMember.findUnique({
      where: { apporteurReseauId: apporteurId },
      select: { status: true },
    });
    return f?.status ?? null;
  } catch {
    return null;
  }
}

/** Trace « l'apporteur a repris sa page pendant la relecture », visible en console. Ne lève jamais. */
async function tracerReprisePendantRelecture(memberId: string): Promise<void> {
  try {
    await prisma.teamMemberEvent.create({
      data: {
        memberId,
        action: "reprise_par_apporteur",
        actor: "espace_apporteur",
        details: { texte: "L'apporteur a repris sa page pendant la relecture" },
      },
    });
  } catch {
    // La trace ne bloque jamais la reprise.
  }
}

async function traiterPreparation(fd: FormData): Promise<string> {
  const { ctx, retour } = await contexte(fd);
  if (!ctx) return retour;
  const { dossier, base } = ctx;
  const jeton = txt(fd, "jeton");
  // L'accord de publication et de photo est l'accord de l'apporteur (consentement daté, avec l'IP de
  // l'auteur de la requête) : jamais posé par l'administrateur. Le brouillon (texte), lui, reste permis.
  const interdit = await refusEmprunt(ctx, fd, "consentement_publication");
  if (interdit) return interdit;
  try {
    if (await limiteBrouillonAtteinte(dossier.id, "refuser")) return `${base}/ma-page?e=limite`;
    const ancien = await lireBrouillon(dossier.id);
    const reponses = reponsesDuFormulaire(fd, ancien?.reponses ?? {});
    const afficherVille = fd.get("afficherVille") === "oui";
    const { photo, reprise } = await photoAEnregistrer(fd, dossier, ancien?.aUnePhoto === true);
    // 1. D'ABORD le brouillon : rien n'est jamais perdu.
    const sauve = await enregistrerBrouillon(dossier.id, { reponses, afficherVille, photo });
    // 2. Validation : toutes les erreurs d'un coup.
    const octets = await lirePhotoBrouillon(dossier.id);
    const vue = await lireVuePageEquipe(dossier);
    const photoDeLaFiche =
      vue.aUnePhoto && vue.etat !== "retiree" && vue.etat !== "photo_a_refaire";
    const codes = codesDuSchema(reponses, octets !== null || photoDeLaFiche);
    if (!sauve.ok) codes.push(reprise ? "photo_espace" : sauve.code);
    else if (octets === null && !photoDeLaFiche) codes.push("photo_manque");
    if (fd.get("accord") !== "oui") codes.push("accord");
    if (codes.length > 0) return `${base}/ma-page?e=${codes.join(",")}#erreurs`;

    // 3. La fiche, à l'état « en_apercu ».
    const commun = {
      prenom: reponses["prenom"] ?? "",
      presenteeComme: reponses["presenteeComme"] ?? "",
      lieu: reponses["lieu"] ?? "",
      intitule: reponses["intitule"] ?? "",
      presentation: reponses["presentation"] ?? "",
      langues: (reponses["langues"] ?? "")
        .split(",")
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 8),
    };
    const categorie: Record<string, string> = {};
    for (const q of QUESTIONS_APPORTEUR_V2) {
      const v = reponses[q.id];
      if (v) categorie[q.id] = v;
    }
    for (const id of IDS_CHOIX_REDACTION) {
      const v = reponses[id];
      if (v) categorie[id] = v;
    }
    const statutAvant = await statutDeLaFiche(dossier.id);
    const r = await demanderMaPage({
      apporteurId: dossier.id,
      jeton,
      reponse: { commun, categorie },
      accord: true,
      photo: octets,
      afficherVille,
      versionAccord: "v2",
      questionnaire: "v2",
      statutApresEnvoi: "en_apercu",
      ip: await getClientIp(),
      userAgent: await getClientUserAgent(),
    });
    if (!r.ok) {
      const motifs: Record<string, string> = {
        prenom: "prenom",
        limite: "limite",
        accord: "accord",
        invalide: "erreur",
        indisponible: "indisponible",
        erreur: "erreur",
      };
      if (r.motif === "photo") {
        const code = r.message.includes("5 Mo")
          ? "photo_lourde"
          : r.message.includes("Ajoutez votre photo")
            ? "photo_manque"
            : codePhoto(r.message);
        return `${base}/ma-page?e=${code}`;
      }
      return `${base}/ma-page?e=${motifs[r.motif] ?? "erreur"}`;
    }
    // Dépôt de la photo en échec : la fiche est revenue en arrière ; le brouillon reste.
    if (r.photo === "echec") return `${base}/ma-page?e=erreur`;
    // Fiche déjà en ligne : rien n'a été modifié.
    if (!r.appliquee) return `${base}/ma-page`;

    // Reprise pendant la relecture : la page quitte la file « à relire » ; l'équipe le voit dans l'historique
    // de la fiche (aucun e-mail à l'apporteur).
    if (statutAvant === "a_valider") await tracerReprisePendantRelecture(r.memberId);

    // 4. Les textes d'origine (une seule transaction), puis le brouillon est vidé.
    try {
      await ecrireLesOrigines(r.memberId, textesAmeliorables({ ...reponses }));
    } catch {
      console.error("[ma-page-v2] textes d'origine non écrits");
      return `${base}/ma-page?e=erreur`;
    }
    await viderBrouillon(dossier.id);
    // Lot 5 « Ma page web » : fiche avec accord v3 (lu en base) ET `equipe.preparation_auto` allumé = l'équipe d'agents
    // IA la prépare. Éteint ou accord v2 : rien ne change (aperçu, puis Will). Ne lève jamais, ne publie jamais.
    await demanderPreparation({
      memberId: r.memberId,
      origine: "preparation_apporteur",
      demandePar: "personne",
    }).catch(() => undefined);
    return `${base}/ma-page`;
  } catch {
    signalerErreur();
    return `${base}/ma-page?e=erreur`;
  }
}

export async function preparerMaPageAction(fd: FormData): Promise<void> {
  redirect(await traiterPreparation(fd));
}

/** « Oui, retirer ma page web » : la fonction unique de retrait, motif « personne » (immédiat). */
export async function retirerMaPageAction(fd: FormData): Promise<void> {
  const { ctx, retour } = await contexte(fd, { exigerInterrupteur: false });
  if (!ctx) redirect(retour);
  const interdit = await refusEmprunt(ctx, fd, "retrait_ma_page");
  if (interdit) redirect(interdit);
  try {
    const r = await retirerPageEquipeDeLApporteur(ctx.dossier.id, "personne");
    if (r.etat === "retiree" || r.etat === "aucune_fiche")
      redirect(`${ctx.base}/ma-page?ok=retiree`);
  } catch (e) {
    if (typeof e === "object" && e !== null && "digest" in e) throw e; // la redirection de Next
    signalerErreur();
  }
  redirect(`${ctx.base}/ma-page?e=erreur`);
}

/**
 * Après un refus ou son annulation : la page générique (404, point de carte) suit tout de suite, cache rafraîchi.
 * Jamais bloquant : le refus est déjà écrit ; le passage quotidien reprend en cas d'échec.
 */
async function rafraichirPageGenerique(apporteurId: string): Promise<void> {
  try {
    const { masquerPagesProvisoiresInvisibles, revalidateurApplication } =
      await import("@/features/apporteurs-reseau/page-provisoire");
    await masquerPagesProvisoiresInvisibles(new Date(), revalidateurApplication, apporteurId);
  } catch {
    signalerErreur();
  }
}

/** La version publiée part du site (accords retirés, cache rafraîchi, moteurs prévenus). Lève si le retrait échoue. */
async function retirerSiEnLigne(apporteurId: string): Promise<void> {
  const f = await prisma.teamMember.findUnique({
    where: { apporteurReseauId: apporteurId },
    select: { status: true },
  });
  if (f?.status !== "publie") return;
  const r = await retirerPageEquipeDeLApporteur(apporteurId, "personne");
  if (r.etat === "erreur") throw new Error("retrait");
}

/**
 * « Je ne souhaite pas de page » : le refus est écrit ; une page déjà en ligne est retirée (le brouillon est gardé
 * tant qu'aucune page n'est en ligne, aucun e-mail).
 */
export async function refuserMaPageAction(fd: FormData): Promise<void> {
  const { ctx, retour } = await contexte(fd);
  if (!ctx) redirect(retour);
  const interdit = await refusEmprunt(ctx, fd, "refus_ma_page");
  if (interdit) redirect(interdit);
  try {
    await enregistrerRefus(ctx.dossier.id, "espace");
    // Page en ligne (mise en ligne entre l'affichage de l'écran et le clic) : le refus la retire du site par le
    // retrait existant. Une page pas encore en ligne n'est pas touchée.
    await retirerSiEnLigne(ctx.dossier.id);
  } catch {
    signalerErreur();
    redirect(`${ctx.base}/ma-page?e=erreur`);
  }
  await rafraichirPageGenerique(ctx.dossier.id);
  redirect(`${ctx.base}/ma-page`);
}

/** « Finalement, je souhaite créer ma page web » : le refus n'est plus actif ; le brouillon réapparaît. */
export async function annulerRefusAction(fd: FormData): Promise<void> {
  const { ctx, retour } = await contexte(fd);
  if (!ctx) redirect(retour);
  const interdit = await refusEmprunt(ctx, fd, "annulation_refus_ma_page");
  if (interdit) redirect(interdit);
  try {
    await annulerRefus(ctx.dossier.id);
  } catch {
    signalerErreur();
    redirect(`${ctx.base}/ma-page?e=erreur`);
  }
  await rafraichirPageGenerique(ctx.dossier.id);
  redirect(`${ctx.base}/ma-page`);
}

/**
 * « C'est bon pour moi, envoyer à Axion-IA.com » : SEUL endroit où `en_apercu` devient `a_valider`.
 * Un second clic ne fait rien (pas de seconde alerte).
 */
export async function validerApercuAction(fd: FormData): Promise<void> {
  const { ctx, retour } = await contexte(fd);
  if (!ctx) redirect(retour);
  const interdit = await refusEmprunt(ctx, fd, "validation_apercu");
  if (interdit) redirect(interdit);
  let envoyee = false;
  try {
    const r = await validerApercu(ctx.dossier);
    // Double clic : le premier a envoyé, le second ne fait rien. On ne dit « envoyée » que si la base le confirme.
    envoyee = r.appliquee || (await pageDejaEnvoyee(ctx.dossier));
  } catch {
    signalerErreur();
    redirect(`${ctx.base}/ma-page?e=erreur`);
  }
  // Pas envoyée et pas en erreur (par ex. la fiche est passée « en préparation » entre l'affichage et le clic) :
  // on revient à l'écran, qui montre l'état réel, sans code d'erreur.
  redirect(envoyee ? `${ctx.base}/ma-page?ok=envoye` : `${ctx.base}/ma-page`);
}
