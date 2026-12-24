/**
 * Lot D (M11) — la décision de l'administrateur sur une mission fermée dont la
 * lettre est signée : « Écrire l'indemnité d'annulation ».
 *
 * Aucun calcul ici : l'aperçu et l'écriture sont dans
 * `paiement/indemnite-annulation-base.ts` (sources uniques `indemniteAnnulation`
 * et `totaliser`). Deux temps : « Voir l'aperçu » recalcule à l'instant SAISI
 * (rien n'est écrit), puis « Écrire » n'écrit que ce qui a été vu — instant,
 * case « vient d'Axion » et HT identiques (relecture lot D, défaut 3).
 * Confirmation exigée ; l'instant saisi est une heure de Paris et ne peut pas
 * être dans le futur. Éteint avec la page « Missions »
 * (`formateurs.missions_console`).
 */

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { logQualiopiActivity, requireHabilitation } from "@/server/actions/qualiopi/_guards";
import { instantParis } from "@/server/qualiopi/formateurs-independants/argent/dates";
import { interrupteurAllume } from "@/server/qualiopi/formateurs-independants/interrupteur-allume";
import { declarerAucuneIndemnite } from "@/server/qualiopi/formateurs-independants/paiement/aucune-indemnite";
import { remettreEmailIndemnite } from "@/server/qualiopi/formateurs-independants/paiement/emails-indemnite";
import { declarerIndemniteALaMain } from "@/server/qualiopi/formateurs-independants/paiement/indemnite-a-la-main";
import {
  ecrireIndemniteDecidee,
  instantProposeDeLaMission,
} from "@/server/qualiopi/formateurs-independants/paiement/indemnite-annulation-base";
import { saisieParis } from "@/server/qualiopi/formateurs-independants/paiement/instant-annulation";
import { montantEnTexte } from "@/server/qualiopi/formateurs-independants/paiement/virement-fait-envoi";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const LIBELLE: Record<string, string> = {
  non_due:
    "Aucune indemnité n'est due (annulation à plus de 72 heures, ou pas du fait d'Axion, ou aucune demi-journée annulée).",
  refusee: "Cette mission n'attend pas de décision d'indemnité.",
  deja_ecrite: "L'indemnité de cette mission est déjà écrite.",
  promesse_partie:
    "L'e-mail annonçant l'indemnité est déjà approuvé : l'indemnité ne peut plus être écartée ici.",
  a_la_main:
    "Honoraires ou régime de TVA non figés sur cette mission : l'indemnité est à traiter à la main.",
  releve_fige_a_la_main:
    "Le relevé de mission de ce mois est déjà validé : l'indemnité s'ajoute à la main, par une correction.",
  instant_anterieur_signature:
    "L'instant saisi précède une demi-journée que le formateur a contresignée : elle a eu lieu et se paie par son relevé. Saisissez l'instant réel de l'annulation, après la dernière demi-journée signée.",
  apercu_perime:
    "Le montant a changé depuis l'aperçu : relisez le nouvel aperçu avant de confirmer.",
  contract_non_fait:
    "Le schéma n'accepte pas encore un relevé de mission à côté du relevé mensuel : indemnité non écrite.",
};

function champ(fd: FormData, nom: string): string | undefined {
  const v = fd.get(nom);
  return typeof v === "string" && v !== "" ? v : undefined;
}

function retourSur(fd: FormData): string {
  const v = champ(fd, "retour") ?? "";
  return /^\/(fr|en)\/[A-Za-z0-9_-]+\/qualiopi\/formateurs\/missions$/.test(v) ? v : "/";
}

/** L'adresse de l'aperçu, pour une mission, à l'instant et avec la case saisis. */
function adresseApercu(base: string, missionId: string, saisi: string, parAxion: boolean): string {
  return `${base}?apercu=${missionId}&annuleeA=${encodeURIComponent(saisi)}&parAxion=${parAxion ? "oui" : "non"}`;
}

export async function ecrireIndemniteAnnulationFormAction(formData: FormData): Promise<void> {
  const base = retourSur(formData);
  const erreur = (m: string): never => redirect(`${base}?erreur=${encodeURIComponent(m)}`);
  const session = await requireHabilitation("remunerer_formateur");
  if (!(await interrupteurAllume("missions_console"))) erreur("La page « Missions » est éteinte.");
  const missionId = champ(formData, "missionId");
  if (missionId === undefined || !UUID.test(missionId)) erreur("Mission inconnue.");
  const brut = champ(formData, "annuleeA") ?? "";
  const saisi = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(brut);
  if (saisi === null) erreur("Instant de l'annulation illisible.");
  const parAxionSaisi = champ(formData, "parAxion") === "oui";
  // Premier temps : l'aperçu à l'instant saisi. Rien n'est écrit, rien n'est journalisé.
  if (champ(formData, "etape") === "apercu") {
    redirect(`${adresseApercu(base, missionId!, brut, parAxionSaisi)}#indemnite-${missionId}`);
  }
  // Second temps : n'écrire que ce qui a été vu.
  if (
    champ(formData, "vuAnnuleeA") !== brut ||
    (champ(formData, "vuParAxion") === "oui") !== parAxionSaisi
  ) {
    redirect(
      `${adresseApercu(base, missionId!, brut, parAxionSaisi)}&erreur=${encodeURIComponent(
        "L'instant ou la case ont changé depuis l'aperçu : relisez-le avant de confirmer.",
      )}#indemnite-${missionId}`,
    );
  }
  const vu = /^\d{1,9}$/.exec(champ(formData, "montantVuHtCents") ?? "");
  if (vu === null) erreur("Affichez l'aperçu avant de confirmer.");
  if (champ(formData, "confirmer") !== "oui") erreur("Cochez la confirmation de votre décision.");
  let annuleeA: Date;
  try {
    annuleeA = instantParis(saisi![1]!, saisi![2]!);
  } catch {
    return erreur("Instant de l'annulation illisible.");
  }
  // Saisie inchangée : l'instant EXACT proposé (secondes comprises). Le champ caché ne
  // fait pas foi : la proposition est recalculée ici.
  const cache = champ(formData, "instantPropose");
  if (cache !== undefined) {
    const vuExact = new Date(cache);
    if (!Number.isNaN(vuExact.getTime()) && saisieParis(vuExact) === brut) {
      const propose = await instantProposeDeLaMission(missionId!);
      if (propose === null || propose.getTime() !== vuExact.getTime()) {
        erreur("L'instant proposé a changé depuis l'affichage : relisez l'aperçu.");
      }
      annuleeA = propose!;
    }
  }
  if (annuleeA.getTime() > Date.now()) erreur("L'annulation ne peut pas être dans le futur.");
  const parAxion = parAxionSaisi;

  const r = await ecrireIndemniteDecidee({
    missionId: missionId!,
    annuleeA,
    parAxion,
    montantVuHtCents: Number(vu![0]),
  });
  await logQualiopiActivity({
    action: "formateurs.mission.indemnite_annulation_decidee",
    targetType: "MissionFormateur",
    targetId: missionId!,
    changes: {
      issue: r.issue,
      parAxion,
      annuleeA: annuleeA.toISOString(),
      ...("montantHtCents" in r ? { montantHtCents: r.montantHtCents } : {}),
    },
    session,
  });
  revalidatePath(base);
  if (r.issue === "apercu_perime") {
    redirect(
      `${adresseApercu(base, missionId!, brut, parAxion)}&erreur=${encodeURIComponent(
        LIBELLE.apercu_perime!,
      )}#indemnite-${missionId}`,
    );
  }
  if (r.issue !== "ecrite") erreur(LIBELLE[r.issue] ?? "Indemnité non écrite.");
  const m = r as { montantHtCents: number; totalTtcCents: number };
  redirect(
    `${base}?ok=${encodeURIComponent(
      `Indemnité écrite : ${montantEnTexte(m.montantHtCents)} € HT (${montantEnTexte(m.totalTtcCents)} € TTC), relevé « à valider ». Le relevé fait foi : sa TVA se calcule sur l'ensemble du mois, son TTC peut donc différer d'un centime de la somme des parties.`,
    )}`,
  );
}

/**
 * Lot L8-5 — « Aucune indemnité due », motif obligatoire : l'e-mail retenu est refusé,
 * la variante sans indemnité part à sa place, la mission sort de la liste.
 */
export async function aucuneIndemniteDueFormAction(formData: FormData): Promise<void> {
  const base = retourSur(formData);
  const erreur = (m: string): never => redirect(`${base}?erreur=${encodeURIComponent(m)}`);
  const session = await requireHabilitation("remunerer_formateur");
  if (!(await interrupteurAllume("missions_console"))) erreur("La page « Missions » est éteinte.");
  const missionId = champ(formData, "missionId");
  if (missionId === undefined || !UUID.test(missionId)) erreur("Mission inconnue.");
  const motif = (champ(formData, "motif") ?? "").trim().slice(0, 500);
  if (motif.length < 3) erreur("Écrivez le motif de votre décision.");

  const r = await declarerAucuneIndemnite({
    missionId: missionId!,
    motif,
    auteurId: session.userId,
  });
  await logQualiopiActivity({
    action: "formateurs.mission.aucune_indemnite_decidee",
    targetType: "MissionFormateur",
    targetId: missionId!,
    changes: { issue: r.issue, motif, ...("envoi" in r ? { envoi: r.envoi } : {}) },
    session,
  });
  revalidatePath(base);
  if (r.issue !== "faite") erreur(LIBELLE[r.issue] ?? "Décision non enregistrée.");
  const { envoi } = r as { envoi: string };
  const suite =
    envoi === "aucun"
      ? "Aucun e-mail n'était retenu : rien n'a été envoyé au formateur, prévenez-le à la main si besoin."
      : envoi === "deja_parti"
        ? "L'e-mail sans indemnité était déjà parti : il n'est pas renvoyé."
        : envoi === "envoye" || envoi === "en-validation"
          ? "L'e-mail sans indemnité est parti (ou attend sa validation)."
          : `L'e-mail sans indemnité n'est pas parti (${envoi}) : prévenez le formateur à la main, ou renvoyez-le depuis cette page.`;
  redirect(`${base}?ok=${encodeURIComponent(`Aucune indemnité : décision enregistrée. ${suite}`)}`);
}

/** « 1 234,50 » → 123450 centimes, ou `null`. */
function centimes(v: string): number | null {
  const lu = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(v.replace(/[\s€]/g, ""));
  return lu === null ? null : Number(lu[1]) * 100 + Number((lu[2] ?? "").padEnd(2, "0"));
}

/** Lot L8-5 — « Indemnité traitée à la main » : montant et référence obligatoires. */
export async function indemniteALaMainFormAction(formData: FormData): Promise<void> {
  const base = retourSur(formData);
  const erreur = (m: string): never => redirect(`${base}?erreur=${encodeURIComponent(m)}`);
  const session = await requireHabilitation("remunerer_formateur");
  if (!(await interrupteurAllume("missions_console"))) erreur("La page « Missions » est éteinte.");
  const missionId = champ(formData, "missionId");
  if (missionId === undefined || !UUID.test(missionId)) erreur("Mission inconnue.");
  const montantCents = centimes(champ(formData, "montant") ?? "");
  if (montantCents === null || montantCents <= 0) erreur("Écrivez le montant réglé, en euros.");
  const reference = (champ(formData, "reference") ?? "").trim().slice(0, 500);
  if (reference.length < 3) erreur("Écrivez la référence ou le motif du règlement.");

  const issue = await declarerIndemniteALaMain({
    missionId: missionId!,
    montantCents: montantCents!,
    reference,
    auteurId: session.userId,
  });
  await logQualiopiActivity({
    action: "formateurs.mission.indemnite_a_la_main_decidee",
    targetType: "MissionFormateur",
    targetId: missionId!,
    changes: { issue, montantTtcCents: montantCents, reference },
    session,
  });
  revalidatePath(base);
  if (issue !== "faite") erreur(LIBELLE[issue] ?? "Décision non enregistrée.");
  redirect(
    `${base}?ok=${encodeURIComponent(
      `Indemnité notée « traitée à la main » : ${montantEnTexte(montantCents!)} € TTC. Aucune ligne à payer n'a été créée : le règlement se fait hors de l'outil.`,
    )}`,
  );
}

/** Lot L8-5 — remettre en file un e-mail d'indemnité qui n'est pas parti. */
export async function remettreEmailIndemniteFormAction(formData: FormData): Promise<void> {
  const base = retourSur(formData);
  const erreur = (m: string): never => redirect(`${base}?erreur=${encodeURIComponent(m)}`);
  const session = await requireHabilitation("remunerer_formateur");
  if (!(await interrupteurAllume("missions_console"))) erreur("La page « Missions » est éteinte.");
  const missionId = champ(formData, "missionId");
  if (missionId === undefined || !UUID.test(missionId)) erreur("Mission inconnue.");

  const r = await remettreEmailIndemnite(missionId!);
  await logQualiopiActivity({
    action: "formateurs.mission.email_indemnite_remis",
    targetType: "MissionFormateur",
    targetId: missionId!,
    changes: { sorte: r.sorte, envoi: r.envoi },
    session,
  });
  revalidatePath(base);
  if (r.envoi === "rien" || r.envoi === "deja_parti") erreur("Aucun e-mail ne manque.");
  if (r.envoi === "texte-non-valide") {
    erreur("Le texte de cet e-mail n'est pas encore validé : validez-le, puis recommencez.");
  }
  if (r.envoi !== "envoye" && r.envoi !== "en-validation") {
    erreur(`L'e-mail n'est pas parti (${r.envoi}) : prévenez le formateur à la main.`);
  }
  redirect(
    `${base}?ok=${encodeURIComponent(
      r.envoi === "en-validation"
        ? "L'e-mail attend sa validation dans la file des e-mails."
        : "L'e-mail est parti.",
    )}`,
  );
}
