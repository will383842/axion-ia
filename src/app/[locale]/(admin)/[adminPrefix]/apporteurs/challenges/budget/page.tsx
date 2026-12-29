// Challenges d'apporteurs — le budget des primes, lu sur tout le réseau. Aucun nom d'apporteur.
// Lecture : administrateurs. Enveloppes : super administrateur. Le budget avertit, il ne bloque
// aucune prime. Éteint (`APPORTEUR_CHALLENGES_PALIERS_ENABLED`) : la page n'existe pas.

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { ChallengesEteints } from "@/components/admin/apporteurs/challenges/ChallengesEteints";
import { AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import {
  auDessus,
  BLOCS_ENVELOPPE,
  ecrireEnveloppe,
  estBlocEnveloppe,
  LIBELLES_BLOCS,
  lireBudgetChallenges,
  MOTIF_ENVELOPPE_MAX,
} from "@/features/apporteurs-reseau/challenge-budget";
import { jourParisDe, montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { erreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { adminPath } from "@/lib/admin-path";
import { gardePage } from "@/server/auth/garde-page";
import { peutEngager } from "@/server/auth/habilitations";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";

import { VueBudget } from "./VueBudget";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

// Tables fermées : un lien forgé n'affiche jamais un texte libre.
const RETOURS: Record<string, string> = {
  enregistre: "Enveloppe enregistrée.",
  inchange: "Le montant est déjà enregistré : rien de plus à écrire.",
};
const ERREURS: Record<string, string> = {
  role: "Modifier une enveloppe est réservé au super administrateur.",
  valeur: "Le montant saisi n'est pas accepté.",
  motif: `Le motif est obligatoire (${MOTIF_ENVELOPPE_MAX} caractères au plus).`,
  echec: "Enregistrement impossible. Réessayez.",
};
const MONTANT_MAX_CENTS = 1_000_000_000;

/** Montant d'enveloppe en centimes : 0 accepté ; `null` si illisible. */
function montantEnveloppe(brut: string): number | null {
  const s = brut.replace(/\s/g, "").replace(/€$/, "").replace(",", ".");
  return /^\d+(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : null;
}

const chemin = () => adminPath("fr", "apporteurs/challenges/budget");

/** Une année lisible, sinon l'année en cours à Paris. */
function anneeDe(brut: string | undefined): number {
  const n = brut && /^20\d\d$/.test(brut) ? Number(brut) : 0;
  return n >= 2026 ? n : Number(jourParisDe(new Date()).slice(0, 4));
}

async function enregistrerEnveloppeAction(fd: FormData): Promise<void> {
  "use server";
  if (!challengesPaliersActifs() || !challengesConsoleActifs()) notFound();
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const texte = (k: string): string => {
    const v = fd.get(k);
    return typeof v === "string" ? v : "";
  };
  const an = anneeDe(texte("annee"));
  const retour = (q: string): never => redirect(`${chemin()}?annee=${an}&${q}`);
  if (!session?.user?.id || !peutEngager(role, "publier_challenge")) retour("erreur=role");
  const bloc = texte("bloc");
  const cents = montantEnveloppe(texte("montant"));
  if (!estBlocEnveloppe(bloc) || cents === null || cents > MONTANT_MAX_CENTS)
    return retour("erreur=valeur");
  const motif = texte("motif").trim();
  if (!motif || motif.length > MOTIF_ENVELOPPE_MAX) retour("erreur=motif");
  let change = false;
  let echec = false;
  try {
    ({ change } = await ecrireEnveloppe({
      annee: an,
      bloc,
      montantHtCents: cents,
      auteur: session!.user!.id!,
      motif,
    }));
  } catch (err) {
    echec = true;
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-challenge-enveloppe" },
    });
  }
  if (echec) retour("erreur=echec");
  revalidatePath(chemin());
  retour(`retour=${change ? "enregistre" : "inchange"}`);
}

const euros = (c: number): string => `${montantEnLettres(c)} HT`;
const pct = (v: number | null): string =>
  v === null ? "—" : `${v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;

function Seuil({ valeur, seuil }: { valeur: number | null; seuil: number | null }) {
  if (seuil === null) return <p>Aucun seuil réglé.</p>;
  return auDessus(valeur, seuil) ? (
    <p role="alert" className="admin-alert admin-alert-error">
      Au-dessus du seuil réglé ({seuil} %). Aucune prime gagnée n&apos;est bloquée.
    </p>
  ) : (
    <p>Seuil réglé : {seuil} %.</p>
  );
}

export default async function BudgetChallengesPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!peutEngager(acces.role, "facturer"))
    return (
      <AccesRefuse
        motif="Le budget des primes est réservé aux administrateurs."
        retourHref={`/fr/${adminPrefix}`}
      />
    );
  if (!challengesPaliersActifs()) notFound();
  if (!challengesConsoleActifs()) return <ChallengesEteints />;
  const sp = await searchParams;
  const an = anneeDe(sp.annee);
  const budget = await lireBudgetChallenges(an);
  const { chiffres: c } = budget;
  const peutModifier = peutEngager(acces.role, "publier_challenge");
  const rien =
    c.encaisseHtCents === 0 &&
    c.primesCents === 0 &&
    c.apporteursCents === 0 &&
    budget.enveloppes.every((e) => e.consommeCents === 0);
  const sansEnveloppe = budget.enveloppes.every((e) => e.montantCents === null);
  const base = `/fr/${adminPrefix}/apporteurs/challenges`;

  if (consoleDessinActif()) {
    return (
      <VueBudget
        an={an}
        base={base}
        budget={budget}
        peutModifier={peutModifier}
        retour={RETOURS[sp.retour ?? ""]}
        erreur={ERREURS[sp.erreur ?? ""]}
        action={enregistrerEnveloppeAction}
      />
    );
  }

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link href={base} className="text-[length:var(--text-admin-sm)] underline">
        ← Challenges
      </Link>
      <AdminPageHeader
        title={`Budget des primes ${an}`}
        description="Tout le réseau, aucun nom. Le budget avertit, il ne bloque aucune prime."
      />
      <nav className="flex flex-wrap gap-4" aria-label="Année">
        {an > 2026 ? (
          <Link href={`${base}/budget?annee=${an - 1}`} className="underline">
            Année {an - 1}
          </Link>
        ) : null}
        <Link href={`${base}/budget?annee=${an + 1}`} className="underline">
          Année {an + 1}
        </Link>
      </nav>
      {RETOURS[sp.retour ?? ""] ? (
        <p role="status" className="admin-alert admin-alert-success">
          {RETOURS[sp.retour ?? ""]}
        </p>
      ) : null}
      {ERREURS[sp.erreur ?? ""] ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {ERREURS[sp.erreur ?? ""]}
        </p>
      ) : null}
      {rien ? (
        <p>Aucune vente encaissée ni prime engagée sur les clients apportés en {an}.</p>
      ) : null}

      <AdminCard as="section">
        <h2 className="font-semibold">Primes sur chiffre d&apos;affaires encaissé</h2>
        <p className="text-2xl">{pct(budget.primesSurEncaissePct)}</p>
        <p>
          Primes validées : {euros(c.primesCents)}. Encaissé auprès des clients apportés :{" "}
          {euros(c.encaisseHtCents)}.
        </p>
        <Seuil valeur={budget.primesSurEncaissePct} seuil={budget.seuilPrimesPct} />
      </AdminCard>

      <AdminCard as="section">
        <h2 className="font-semibold">Total dû ou versé sur chiffre d&apos;affaires encaissé</h2>
        <p className="text-2xl">{pct(budget.verseSurEncaissePct)}</p>
        <p>
          Commissions et primes dues ou versées, reprises déduites : {euros(c.apporteursCents)}.
        </p>
        {c.nbAQualifier > 0 ? (
          <p>
            Montant provisoire : {c.nbAQualifier} commission(s) encore sans montant, à qualifier.
          </p>
        ) : null}
        <Seuil valeur={budget.verseSurEncaissePct} seuil={budget.seuilVersePct} />
      </AdminCard>

      <AdminCard as="section">
        <h2 className="font-semibold">Ventes complémentaires des clients apportés</h2>
        <p className="text-2xl">{euros(c.complementairesHtCents)}</p>
        <p>
          Prestations encaissées hors Journée IA, soit {pct(budget.complementairesSurEncaissePct)}{" "}
          de l&apos;encaissé. Une vente sans commission (conférence, accompagnement individuel,
          vente hors délai) n&apos;est pas comptée.
        </p>
      </AdminCard>

      <AdminCard as="section">
        <h2 className="font-semibold">Marge par Journée</h2>
        {budget.coutJourneeCents === null ? (
          <p>
            Coût de production non réglé.{" "}
            <Link href={`${base}/reglages`} className="underline">
              Le régler
            </Link>
          </p>
        ) : c.margeParJourneeCents === null ? (
          <p>Aucune Journée encaissée en {an}.</p>
        ) : (
          <>
            <p className="text-2xl">{euros(c.margeParJourneeCents)}</p>
            <p>
              Sur {c.nbJournees} Journée(s) encaissée(s), après les commissions de ces ventes, les
              primes et un coût de production de {euros(budget.coutJourneeCents)} par Journée.
            </p>
          </>
        )}
      </AdminCard>

      <AdminCard as="section">
        <h2 className="font-semibold">Enveloppes</h2>
        <p>
          Primes engagées, promises comprises, l&apos;année où le seuil a été atteint. Plus haut,
          une prime compte l&apos;année de sa validation.
        </p>
        {sansEnveloppe ? <p>Aucune enveloppe posée pour {an}.</p> : null}
        <ul className="flex flex-col gap-[var(--space-admin-3)]">
          {BLOCS_ENVELOPPE.map((bloc) => {
            const e = budget.enveloppes.find((x) => x.bloc === bloc)!;
            return (
              <li key={bloc} className="min-w-0">
                <h3 className="font-medium">{LIBELLES_BLOCS[bloc]}</h3>
                <p>
                  Engagé : {euros(e.consommeCents)} · Enveloppe :{" "}
                  {e.montantCents === null ? "non posée" : euros(e.montantCents)}
                </p>
                {e.palier !== null ? (
                  <p role="alert" className="admin-alert admin-alert-error">
                    {e.palier} % de l&apos;enveloppe atteint.
                  </p>
                ) : null}
                {peutModifier ? (
                  <form
                    aria-label={`Enveloppe « ${LIBELLES_BLOCS[bloc]} »`}
                    action={enregistrerEnveloppeAction}
                    className="flex flex-wrap items-end gap-[var(--space-admin-3)]"
                  >
                    <input type="hidden" name="annee" value={an} />
                    <input type="hidden" name="bloc" value={bloc} />
                    <label className="flex min-w-0 flex-col gap-1">
                      <span>Montant HT en euros</span>
                      <input
                        name="montant"
                        type="text"
                        inputMode="decimal"
                        required
                        className="max-w-full rounded border px-2 py-1"
                      />
                    </label>
                    <label className="flex min-w-0 grow flex-col gap-1">
                      <span>Motif (n&apos;écrivez aucun nom)</span>
                      <input
                        name="motif"
                        type="text"
                        required
                        maxLength={MOTIF_ENVELOPPE_MAX}
                        className="w-full rounded border px-2 py-1"
                      />
                    </label>
                    <button type="submit" className="admin-button">
                      Enregistrer
                    </button>
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>
      </AdminCard>
    </div>
  );
}
