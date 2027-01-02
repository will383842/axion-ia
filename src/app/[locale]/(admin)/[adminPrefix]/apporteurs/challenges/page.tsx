// Challenges d'apporteurs (invitation libre) — la liste : brouillons, en cours, à venir, passés.
// Rien n'est affiché d'un apporteur ici ; rien n'est visible des apporteurs tant qu'un challenge
// n'est pas publié.

import { libelleNiveaux } from "@/features/apporteurs-reseau/mots-reseau";
import Link from "next/link";

import { ChallengesEteints } from "@/components/admin/apporteurs/challenges/ChallengesEteints";
import { ListeDessin } from "@/components/admin/apporteurs/challenges/dessin/ListeDessin";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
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
import { lireComplementsAValider } from "@/features/apporteurs-reseau/complements-a-valider";
import { challengesPrimesActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-primes";
import { lireDernierPassage } from "@/features/apporteurs-reseau/surveillance-passages";
import { etatDuPassage } from "@/features/apporteurs-reseau/veille-annonce";
import { peutVoirLesEchanges } from "@/features/dossier-client/roles-echanges";
import { prisma } from "@/lib/prisma";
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
  const etatSeul =
    !liensProgramme && challengesPrimesActifs() && peutOuvrirRubriqueApporteurs(acces.role);
  // Combien de primes attendent, challenge par challenge : un nombre seul, jamais un nom.
  const voitLesPrimes = challengesPrimesActifs() && peutVoirLesEchanges(acces.role);
  // Même compte que la fiche : primes et compléments. `null` : panne, jamais montrée comme un zéro.
  const enAttente = voitLesPrimes ? await compterPrimesAValider().catch(() => null) : new Map();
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

  const maintenant = new Date();
  const passage = etatDuPassage(await lirePassageBorne(), maintenant);

  if (consoleDessinActif()) {
    const enJour = (d: string) => d.slice(0, 10);
    return (
      <>
        <EtatDuPassage {...passage} />
        <ListeDessin
          base={base}
          aujourdhui={aujourdhui}
          peutEcrire={peutEcrire}
          peutPublier={peutEngager(acces.role, "publier_challenge")}
          challenges={tous.map((c) => ({
            id: c.id,
            titre: c.reserve ? `${c.titre} · Réservé` : c.titre,
            produit: LIBELLE_PRODUIT[c.produit],
            statut: c.statut,
            suspendu: Boolean(c.suspendu),
            debutLe: enJour(c.debutLe),
            finLe: enJour(c.finLe),
            niveaux: niveaux.get(c.id) ?? [{ seuil: c.seuil, montantHtCents: c.primeHtCents }],
            primes: enAttente?.get(c.id),
          }))}
          liens={
            liensProgramme
              ? [
                  { libelle: "État du programme", href: `${base}/etat` },
                  { libelle: "Réglages", href: `${base}/reglages` },
                  ...(peutEcrire ? [{ libelle: "Budget des primes", href: `${base}/budget` }] : []),
                  ...(peutEngager(acces.role, "valider_prime")
                    ? [
                        {
                          libelle: "Origine des ventes",
                          href: `/fr/${adminPrefix}/apporteurs/ventes-origine`,
                        },
                      ]
                    : []),
                ]
              : etatSeul
                ? [{ libelle: "État du programme", href: `${base}/etat` }]
                : []
          }
          retour={messageRetour(sp.retour)}
          erreur={messageErreur(sp.erreur)}
          moisSansChallenge={moisSansChallenge}
          primesIndisponibles={enAttente === null}
        />
      </>
    );
  }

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
      <EtatDuPassage {...passage} />
      <AdminCard as="section">
        <p>
          Un challenge est une information mise à disposition. Aucune relance, aucun classement,
          aucun décompte, aucun objectif individuel.
        </p>
      </AdminCard>
      {etatSeul ? (
        <p className="text-[length:var(--text-admin-sm)]">
          <Link href={`${base}/etat`} className="underline">
            État du programme
          </Link>
        </p>
      ) : null}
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
      {enAttente === null ? (
        <p role="alert">
          Le nombre de primes à valider est indisponible : ouvrez les primes de chaque challenge.
        </p>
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
                  {c.reserve ? <AdminBadge>Réservé</AdminBadge> : null}
                  {c.suspendu ? <AdminBadge tone="warning">Suspendu</AdminBadge> : null}
                  {enAttente?.has(c.id) ? (
                    <Link
                      href={`${base}/${c.id}/primes`}
                      className="inline-flex min-h-[44px] items-center underline"
                    >
                      {enAttente.get(c.id)} prime(s) à valider
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          </AdminCard>
        );
      })}
    </div>
  );
}

/** Le passage du matin du worker a-t-il eu lieu ? C'est lui qui annonce et prévient. */
function EtatDuPassage({ texte, orange }: { texte: string; orange: boolean }) {
  return (
    <p className="text-[length:var(--text-admin-sm)]">
      {orange ? <AdminBadge tone="warning">{texte}</AdminBadge> : texte}
    </p>
  );
}

/** Redis muet ne retient pas la page : au-delà d'une seconde et demie, « inconnu ». */
async function lirePassageBorne(): Promise<Date | null> {
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  const delai = new Promise<null>((rendre) => {
    minuteur = setTimeout(rendre, 1500, null);
  });
  try {
    return await Promise.race([lireDernierPassage("reseau-quotidien"), delai]);
  } catch {
    return null;
  } finally {
    clearTimeout(minuteur);
  }
}

// Placée après la page : l'essai des gardes lit l'ordre du fichier (rôle consulté avant lecture).
async function compterPrimesAValider(): Promise<Map<string, number>> {
  const [primes, complements] = await Promise.all([
    prisma.challengePrime.groupBy({
      by: ["challengeId"],
      where: { statut: "a_valider" },
      _count: { _all: true },
    }),
    lireComplementsAValider(),
  ]);
  const nombres = new Map(primes.map((g) => [g.challengeId, g._count._all]));
  for (const c of complements) nombres.set(c.challengeId, (nombres.get(c.challengeId) ?? 0) + 1);
  return nombres;
}
