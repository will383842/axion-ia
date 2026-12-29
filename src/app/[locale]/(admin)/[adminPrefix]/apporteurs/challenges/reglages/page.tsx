// Challenges d'apporteurs — les réglages. Lecture : rubrique « Apporteurs ». Écriture : super
// administrateur. Éteint (`APPORTEUR_CHALLENGES_PALIERS_ENABLED`) : la page n'existe pas.
// Aucun nom d'apporteur ici.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { ChallengesEteints } from "@/components/admin/apporteurs/challenges/ChallengesEteints";
import { AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import {
  CLES_REGLAGES,
  ecrireReglageChallenge,
  estCleReglage,
  lireReglagesChallenges,
  MOTIF_MAX,
  REGLAGES_LUS,
  texteReglage,
  validerValeurReglage,
  type OrigineReglage,
} from "@/features/apporteurs-reseau/challenge-reglages";
import { DEFINITIONS_REGLAGES } from "@/features/apporteurs-reseau/challenge-reglages-defaut";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { erreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { adminPath } from "@/lib/admin-path";
import { gardePage } from "@/server/auth/garde-page";
import { peutEngager } from "@/server/auth/habilitations";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";

import { VueReglages } from "./VueReglages";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Réglages des challenges | Axion-IA.com Admin" };

// Table fermée : un lien forgé n'affiche jamais un texte libre.
const RETOURS: Record<string, string> = {
  enregistre: "Réglage enregistré. Aucun challenge publié ne change.",
  inchange: "La valeur est déjà enregistrée : rien de plus à écrire.",
};
const ERREURS: Record<string, string> = {
  role: "Modifier un réglage est réservé au super administrateur.",
  valeur: "La valeur saisie n'est pas acceptée.",
  motif: `Le motif est obligatoire (${MOTIF_MAX} caractères au plus).`,
  echec: "Enregistrement impossible. Réessayez.",
};
const ORIGINES: Record<OrigineReglage, string> = {
  console: "posé dans la console",
  serveur: "réglage du serveur",
  depart: "valeur de départ",
  absent: "",
};

const chemin = () => adminPath("fr", "apporteurs/challenges/reglages");

async function enregistrerReglageAction(fd: FormData): Promise<void> {
  "use server";
  if (!challengesPaliersActifs() || !challengesConsoleActifs()) notFound();
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user?.id || !peutEngager(role, "publier_challenge"))
    redirect(`${chemin()}?erreur=role`);
  const texte = (k: string): string => {
    const v = fd.get(k);
    return typeof v === "string" ? v : "";
  };
  const cle = texte("cle");
  if (!estCleReglage(cle)) redirect(`${chemin()}?erreur=valeur`);
  const valeur = validerValeurReglage(cle, texte("valeur"));
  if (!valeur.ok) redirect(`${chemin()}?erreur=valeur&cle=${cle}#${cle}`);
  const motif = texte("motif").trim();
  if (!motif || motif.length > MOTIF_MAX) redirect(`${chemin()}?erreur=motif&cle=${cle}#${cle}`);
  let change = false;
  let echec = false;
  try {
    ({ change } = await ecrireReglageChallenge({
      cle,
      valeur: valeur.valeur,
      auteur: session.user.id,
      motif,
    }));
  } catch (err) {
    echec = true;
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-challenge-reglage" },
    });
  }
  if (echec) redirect(`${chemin()}?erreur=echec`);
  revalidatePath(chemin());
  redirect(`${chemin()}?retour=${change ? "enregistre" : "inchange"}`);
}

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function ReglagesChallengesPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!challengesPaliersActifs()) notFound();
  if (!challengesConsoleActifs()) return <ChallengesEteints />;
  const peutModifier = peutEngager(acces.role, "publier_challenge");
  const sp = await searchParams;
  const reglages = await lireReglagesChallenges();
  const message = (table: Record<string, string>, code: string | undefined) =>
    code !== undefined && Object.hasOwn(table, code) ? table[code] : null;
  const retour = message(RETOURS, sp.retour);
  const enErreur = sp.cle !== undefined && estCleReglage(sp.cle) ? sp.cle : null;
  const erreur = message(ERREURS, sp.erreur);

  if (consoleDessinActif()) {
    return (
      <VueReglages
        base={`/fr/${adminPrefix}/apporteurs/challenges`}
        reglages={reglages}
        peutModifier={peutModifier}
        retour={retour}
        erreur={erreur}
        codeErreur={sp.erreur}
        cle={sp.cle}
        origines={ORIGINES}
        action={enregistrerReglageAction}
      />
    );
  }

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link
        href={`/fr/${adminPrefix}/apporteurs/challenges`}
        className="text-[length:var(--text-admin-sm)] underline"
      >
        ← Challenges
      </Link>
      <AdminPageHeader
        title="Réglages des challenges"
        description="Copiés sur un challenge à sa création. Un changement ne touche jamais un challenge publié ni une prime passée."
      />
      {retour ? (
        <p role="status" className="admin-alert admin-alert-success">
          {retour}
        </p>
      ) : null}
      {erreur && !enErreur ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {erreur}
        </p>
      ) : null}
      {!peutModifier ? <p>Seul le super administrateur peut modifier ces réglages.</p> : null}
      {CLES_REGLAGES.map((cle) => {
        const d = DEFINITIONS_REGLAGES[cle];
        const r = reglages[cle];
        const attendu = validerValeurReglage(cle, "");
        const faute =
          enErreur === cle && erreur
            ? sp.erreur === "valeur" && !attendu.ok
              ? attendu.erreur
              : erreur
            : null;
        return (
          <AdminCard as="section" key={cle}>
            <h2 id={cle} className="scroll-mt-32 font-semibold">
              {d.libelle}
            </h2>
            <p>
              <strong>{texteReglage(cle, r.valeur)}</strong>
              {ORIGINES[r.origine] ? ` (${ORIGINES[r.origine]})` : ""}
            </p>
            <p className="text-[length:var(--text-admin-sm)]">{d.aide}</p>
            {REGLAGES_LUS.includes(cle) ? null : (
              <p className="text-[length:var(--text-admin-sm)] font-semibold">
                Enregistré, mais pas encore utilisé par l&apos;outil.
              </p>
            )}
            {r.modifieLe ? (
              <p className="text-[length:var(--text-admin-sm)] break-words">
                Modifié le {r.modifieLe.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })} :{" "}
                {r.motif}
              </p>
            ) : null}
            {faute ? (
              <p id={`${cle}-erreur`} role="alert" className="admin-alert admin-alert-error">
                {faute}
              </p>
            ) : null}
            {peutModifier ? (
              <form
                action={enregistrerReglageAction}
                className="mt-[var(--space-admin-3)] flex flex-wrap items-end gap-[var(--space-admin-3)]"
              >
                <input type="hidden" name="cle" value={cle} />
                <label className="flex min-w-0 flex-col gap-1">
                  <span>
                    Nouvelle valeur<span className="sr-only"> : {d.libelle}</span>
                  </span>
                  <input
                    name="valeur"
                    autoFocus={faute !== null}
                    aria-invalid={faute !== null && sp.erreur === "valeur"}
                    aria-describedby={faute ? `${cle}-erreur` : undefined}
                    type={d.type === "date" ? "date" : "text"}
                    inputMode={d.type === "date" ? undefined : "decimal"}
                    required
                    className="max-w-full rounded border px-2 py-1"
                  />
                </label>
                <label className="flex min-w-0 grow flex-col gap-1">
                  <span>
                    Motif (gardé pour toujours : n&apos;écrivez aucun nom)
                    <span className="sr-only"> : {d.libelle}</span>
                  </span>
                  <input
                    name="motif"
                    type="text"
                    required
                    maxLength={MOTIF_MAX}
                    className="w-full rounded border px-2 py-1"
                  />
                </label>
                <button type="submit" className="admin-button">
                  Enregistrer
                </button>
              </form>
            ) : null}
          </AdminCard>
        );
      })}
    </div>
  );
}
