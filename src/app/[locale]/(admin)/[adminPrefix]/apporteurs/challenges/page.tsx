// Challenges d'apporteurs (invitation libre) — la liste : brouillons, en cours, à venir, passés.
// Rien n'est affiché d'un apporteur ici ; rien n'est visible des apporteurs tant qu'un challenge
// n'est pas publié.

import { libelleNiveaux } from "@/features/apporteurs-reseau/mots-reseau";
import Link from "next/link";

import { ChallengesEteints } from "@/components/admin/apporteurs/challenges/ChallengesEteints";
import { AdminBadge, AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { jourParis } from "@/features/apporteurs-reseau/autofacture-donnees";
import { listerChallenges, lireChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import {
  etatDansLaListe,
  LIBELLE_PRODUIT,
  montantEnLettres,
  type EtatListe,
} from "@/features/apporteurs-reseau/challenge-regles";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { messageErreur, messageRetour } from "@/features/apporteurs-reseau/challenge-messages";
import { moisSuivantSansChallenge } from "@/features/apporteurs-reseau/challenge-mois-suivant";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { peutEngager, peutOuvrirRubriqueApporteurs } from "@/server/auth/habilitations";
import { gardePage } from "@/server/auth/garde-page";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

const GROUPES: ReadonlyArray<{ cle: EtatListe; titre: string }> = [
  { cle: "brouillon", titre: "Brouillons" },
  { cle: "en_cours", titre: "En cours" },
  { cle: "a_venir", titre: "À venir" },
  { cle: "passe", titre: "Passés" },
  { cle: "archive", titre: "Archivés" },
];

const dateFr = (iso: string) => iso.split("-").reverse().join("/");

export default async function ChallengesPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!challengesConsoleActifs()) return <ChallengesEteints />;
  const peutEcrire = peutEngager(acces.role, "facturer");
  // La liste est ouverte plus largement que ces deux pages : ne pas montrer un lien qui refuse.
  const liensProgramme = challengesPaliersActifs() && peutOuvrirRubriqueApporteurs(acces.role);
  const sp = await searchParams;
  const base = `/fr/${adminPrefix}/apporteurs/challenges`;
  const aujourdhui = jourParis(new Date());
  const tous = await listerChallenges();
  // Challenges à niveaux : la liste dit du premier au dernier, comme l'apporteur. Panne : un montant.
  const niveaux = new Map(
    challengesPaliersActifs()
      ? await Promise.all(
          tous.map(async (c) => {
            const lu = await lireChallenge(c.id).catch(() => null);
            return [c.id, lu?.niveaux ?? null] as const;
          }),
        )
      : [],
  );
  // Carte réservée aux administrateurs.
  const moisSansChallenge = peutEcrire ? await moisSuivantSansChallenge() : null;

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      {peutOuvrirRubriqueApporteurs(acces.role) ? (
        <Link
          href={`/fr/${adminPrefix}/apporteurs`}
          className="text-[length:var(--text-admin-sm)] underline"
        >
          ← Apporteurs
        </Link>
      ) : null}
      <AdminPageHeader
        title="Challenges des apporteurs"
        description="Une invitation libre, jamais un objectif."
        actions={
          peutEcrire ? (
            <Link href={`${base}/nouveau`} className="admin-button">
              Nouveau challenge
            </Link>
          ) : null
        }
      />
      <AdminCard as="section">
        <p>
          Un challenge est une information mise à disposition. Aucune relance, aucun classement,
          aucun décompte, aucun objectif individuel.
        </p>
      </AdminCard>
      {liensProgramme ? (
        <p className="flex flex-wrap gap-[var(--space-admin-4)] text-[length:var(--text-admin-sm)]">
          <Link href={`${base}/etat`} className="underline">
            État du programme
          </Link>
          <Link href={`${base}/reglages`} className="underline">
            Réglages
          </Link>
          {peutEcrire ? (
            <Link href={`${base}/budget`} className="underline">
              Budget des primes
            </Link>
          ) : null}
          {peutEngager(acces.role, "valider_prime") ? (
            <Link href={`/fr/${adminPrefix}/apporteurs/ventes-origine`} className="underline">
              Origine des ventes
            </Link>
          ) : null}
        </p>
      ) : null}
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
      {moisSansChallenge ? (
        <AdminCard as="section">
          <p>
            Le 1er {moisSansChallenge}, la page publique ne montrera aucun challenge. Pour
            qu&apos;elle en montre un, publiez un challenge qui couvre ce jour.
          </p>
        </AdminCard>
      ) : null}
      {tous.length === 0 ? <p>Aucun challenge pour l&apos;instant.</p> : null}
      {GROUPES.map(({ cle, titre }) => {
        const lignes = tous.filter((c) => etatDansLaListe(c, aujourdhui) === cle);
        if (lignes.length === 0) return null;
        return (
          <AdminCard as="section" key={cle}>
            <h2 className="mb-[var(--space-admin-3)] font-semibold">
              {titre} ({lignes.length})
            </h2>
            <ul className="flex flex-col gap-[var(--space-admin-3)]">
              {lignes.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
                  <Link href={`${base}/${c.id}`} className="underline">
                    {c.titre}
                  </Link>
                  <span>
                    {LIBELLE_PRODUIT[c.produit]} · du {dateFr(c.debutLe)} au {dateFr(c.finLe)} ·{" "}
                    {niveaux.get(c.id)
                      ? libelleNiveaux(
                          niveaux.get(c.id)!.map((n) => montantEnLettres(n.montantHtCents)),
                        )
                      : `${montantEnLettres(c.primeHtCents)} HT`}
                  </span>
                  {c.statut === "brouillon" ? (
                    <AdminBadge>Non visible des apporteurs</AdminBadge>
                  ) : null}
                  {c.suspendu ? <AdminBadge tone="warning">Suspendu</AdminBadge> : null}
                </li>
              ))}
            </ul>
          </AdminCard>
        );
      })}
    </div>
  );
}
