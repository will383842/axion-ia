// Challenges d'apporteurs — la fiche d'un challenge : brouillon (modifiable, publiable), publié
// (règlement figé, archivable) ou archivé. Aucune donnée d'apporteur n'est lue ici.

import Link from "next/link";
import { notFound } from "next/navigation";

import { ChallengesEteints } from "@/components/admin/apporteurs/challenges/ChallengesEteints";
import { EncartApercu } from "@/components/admin/apporteurs/challenges/EncartApercu";
import { FormulaireChallenge } from "@/components/admin/apporteurs/challenges/FormulaireChallenge";
import { AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import {
  archiverChallengeAction,
  publierChallengeAction,
} from "@/features/apporteurs-reseau/actions-challenges-console";
import { jourParis } from "@/features/apporteurs-reseau/autofacture-donnees";
import { lireChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { vueDeChallenge } from "@/features/apporteurs-reseau/challenge-vue-console";
import {
  LIBELLE_CRITERE,
  LIBELLE_PRODUIT,
  montantEnLettres,
} from "@/features/apporteurs-reseau/challenge-regles";
import { messageErreur, messageRetour } from "@/features/apporteurs-reseau/challenge-messages";
import { modeleAffiche } from "@/features/apporteurs-reseau/challenge-affiche";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { challengesPrimesActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-primes";
import { AfficheChallenge } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/AfficheChallenge";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";
import { gardePage } from "@/server/auth/garde-page";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const dateFr = (iso: string) => iso.split("-").reverse().join("/");

interface PageProps {
  params: Promise<{ adminPrefix: string; id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function ChallengePage({ params, searchParams }: PageProps) {
  const { adminPrefix, id } = await params;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!challengesConsoleActifs()) return <ChallengesEteints />;
  if (!UUID.test(id)) notFound();
  const c = await lireChallenge(id);
  if (!c) notFound();
  const peutEcrire = peutEngager(acces.role, "facturer");
  const sp = await searchParams;
  const aujourdhui = jourParis(new Date());
  const retour = `/fr/${adminPrefix}/apporteurs/challenges`;
  // Les primes n'existent que pour un challenge publié ; la page des primes a ses propres gardes.
  const lienPrimes = c.statut !== "brouillon" && challengesPrimesActifs();
  const nbPrimes = lienPrimes
    ? await prisma.challengePrime
        .count({ where: { challengeId: c.id, statut: "a_valider" } })
        .catch(() => 0)
    : 0;

  const vue = vueDeChallenge(c);
  // Aperçu de l'affiche : la dernière version enregistrée, liens inertes (rien vers l'espace).
  const apercuAffiche = (
    <section aria-label="Aperçu de l'affiche">
      <AfficheChallenge
        modele={modeleAffiche(vue)}
        liens={{ reglement: null, a4: null }}
        idTitre="titre-apercu-affiche"
      />
      <p className="mt-[var(--space-admin-2)]">
        <a href={`${retour}/${c.id}/affiche`} className="underline" target="_blank" rel="noopener">
          Ouvrir l&apos;affiche A4
        </a>
      </p>
    </section>
  );

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link href={retour} className="text-[length:var(--text-admin-sm)] underline">
        ← Challenges
      </Link>
      <AdminPageHeader
        title={c.titre}
        description={`${LIBELLE_PRODUIT[c.produit]} · du ${dateFr(c.debutLe)} au ${dateFr(c.finLe)} · ${montantEnLettres(c.primeHtCents)} HT`}
        actions={
          lienPrimes ? (
            <Link href={`${retour}/${c.id}/primes`} className="admin-button-secondary">
              {nbPrimes > 0 ? `Primes à valider (${nbPrimes})` : "Primes"}
            </Link>
          ) : null
        }
      />
      {messageRetour(sp.retour) ? (
        <p role="status" className="admin-alert admin-alert-success">
          {messageRetour(sp.retour)}
        </p>
      ) : null}
      {messageErreur(sp.erreur) ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {messageErreur(sp.erreur)}
        </p>
      ) : null}

      {c.statut === "brouillon" && peutEcrire ? (
        <>
          <AdminCard as="section">
            <h2 className="mb-[var(--space-admin-3)] font-semibold">Brouillon</h2>
            <FormulaireChallenge
              initial={{
                id: c.id,
                titre: c.titre,
                debutLe: c.debutLe,
                finLe: c.finLe,
                paiementJusquAu: c.paiementJusquAu ?? "",
                produit: c.produit,
                critere: c.critere,
                seuil: String(c.seuil),
                primeHt: String(c.primeHtCents / 100),
                reglement: c.reglement,
                ...Object.fromEntries(
                  (c.affiche?.cartes ?? []).map((x) => [`carte_${x.cle}`, "oui"]),
                ),
                virementJours: String(
                  c.affiche?.cartes.find((x) => x.cle === "virement")?.params?.jours ?? "",
                ),
                virementRepere:
                  c.affiche?.cartes.find((x) => x.cle === "virement")?.params?.repere ?? "",
              }}
            />
          </AdminCard>
          <AdminCard as="section">
            <h2 className="mb-[var(--space-admin-3)] font-semibold">Publier</h2>
            <p className="mb-[var(--space-admin-3)]">
              Voici ce que verront les apporteurs. Enregistrez d&apos;abord toute modification.
            </p>
            {c.paiementJusquAu === null ? (
              <p role="alert" className="mb-[var(--space-admin-3)] font-semibold">
                Indiquez la date limite de paiement du client avant de publier.
              </p>
            ) : null}
            {apercuAffiche}
            <EncartApercu vue={vue} />
            <pre className="mt-[var(--space-admin-3)] max-h-80 overflow-auto rounded-lg border p-3 whitespace-pre-wrap">
              {c.reglement}
            </pre>
            <form
              action={publierChallengeAction}
              className="mt-[var(--space-admin-4)] flex flex-col gap-[var(--space-admin-2)]"
            >
              <input type="hidden" name="id" value={c.id} />
              <input type="hidden" name="version" value={c.version} />
              <label className="flex items-start gap-2">
                <input type="checkbox" name="case1" value="oui" required />
                <span>J&apos;ai relu la règle et le règlement.</span>
              </label>
              <label className="flex items-start gap-2">
                <input type="checkbox" name="case2" value="oui" required />
                <span>Je sais qu&apos;ils ne pourront plus être modifiés.</span>
              </label>
              <label className="flex items-start gap-2">
                <input type="checkbox" name="case3" value="oui" required />
                <span>Les conditions sont les mêmes pour tous les apporteurs.</span>
              </label>
              {c.affiche ? (
                <label className="flex items-start gap-2">
                  <input type="checkbox" name="case5" value="oui" required />
                  <span>Chaque carte de l&apos;affiche correspond à un article du règlement.</span>
                </label>
              ) : null}
              {c.debutLe < aujourdhui ? (
                <label className="flex items-start gap-2">
                  <input type="checkbox" name="case4" value="oui" required />
                  <span>Je publie un challenge déjà commencé.</span>
                </label>
              ) : null}
              <div>
                <button type="submit" className="admin-button">
                  Publier le challenge
                </button>
              </div>
            </form>
          </AdminCard>
        </>
      ) : (
        <AdminCard as="section">
          <p>
            {c.statut === "publie"
              ? "Ce challenge est publié. Son règlement ne peut plus être modifié. Pour corriger une erreur avant le premier jour, archivez-le et créez-en un nouveau."
              : c.statut === "archive"
                ? c.archiveLe && c.archiveLe < c.debutLe
                  ? "Archivé avant son premier jour : aucune prime n'est due."
                  : c.archiveLe
                    ? `Ce challenge est archivé : il n'est plus visible des apporteurs. Les Journées facturées jusqu'au ${dateFr(c.archiveLe)} inclus comptent encore ; les primes nées restent dues.`
                    : "Ce challenge est archivé : il n'est plus visible des apporteurs. Les droits déjà nés restent acquis."
                : "Ce challenge est un brouillon : seul un administrateur peut le modifier."}
          </p>
          <dl className="mt-[var(--space-admin-3)] grid gap-1">
            <dt className="font-semibold">Condition</dt>
            <dd>
              {LIBELLE_CRITERE[c.critere]}, seuil : {c.seuil}
            </dd>
            {c.paiementJusquAu ? (
              <>
                <dt className="font-semibold">Dernier jour de paiement client</dt>
                <dd>{dateFr(c.paiementJusquAu)}</dd>
              </>
            ) : null}
            {c.reglementSha256 ? (
              <>
                <dt className="font-semibold">Empreinte du règlement (SHA-256)</dt>
                <dd className="break-all">{c.reglementSha256}</dd>
              </>
            ) : null}
          </dl>
          <pre className="mt-[var(--space-admin-3)] max-h-80 overflow-auto rounded-lg border p-3 whitespace-pre-wrap">
            {c.reglement}
          </pre>
          {c.statut !== "brouillon" ? (
            <>
              {apercuAffiche}
              <EncartApercu vue={vue} />
            </>
          ) : null}
        </AdminCard>
      )}
      {c.statut === "publie" && peutEcrire ? (
        <AdminCard as="section">
          <h2 className="mb-[var(--space-admin-3)] font-semibold text-[color:var(--color-admin-accent)]">
            Zone sensible
          </h2>
          <form
            action={archiverChallengeAction}
            className="flex flex-col gap-[var(--space-admin-2)]"
          >
            <input type="hidden" name="id" value={c.id} />
            <label className="flex items-start gap-2">
              <input type="checkbox" name="confirmer" value="oui" required />
              <span>
                Je confirme l&apos;archivage : le challenge disparaît de l&apos;espace des
                apporteurs.
              </span>
            </label>
            <div>
              <button type="submit" className="admin-button-danger">
                Archiver le challenge
              </button>
            </div>
          </form>
        </AdminCard>
      ) : null}
    </div>
  );
}
