// Challenges d'apporteurs — « Primes à valider », tous challenges (nouveau dessin, lot 6-H11).
// Lecture seule : chaque geste se fait sur la page des primes du challenge, inchangée. Mêmes droits
// qu'elle (les noms des apporteurs). Réglage du nouveau dessin éteint : la page n'existe pas.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Trophy } from "lucide-react";

import { ChallengesEteints } from "@/components/admin/apporteurs/challenges/ChallengesEteints";
import { AdminBadge, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { Avatar } from "@/components/admin/ui/console/Avatar";
import { Carte } from "@/components/admin/ui/console/Carte";
import { EtatVide } from "@/components/admin/ui/console/Etats";
import { montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { challengesPrimesActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-primes";
import { gardeLectureEchanges } from "@/features/dossier-client/acces";
import { peutEngager } from "@/server/auth/habilitations";

import { lirePrimesATraiter, type PrimeListee } from "./donnees";

export const metadata: Metadata = { title: "Primes à valider | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

const LIBELLE_CAS = {
  a_valider: "À valider",
  complement: "Niveau supérieur",
  a_reprendre: "À reprendre",
} as const;

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function PrimesAValiderPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardeLectureEchanges(
    `/fr/${adminPrefix}/login`,
    () =>
      "Les primes d'un challenge montrent le nom des apporteurs : elles sont réservées à Williams et aux administrateurs.",
  );
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!consoleDessinActif()) notFound();
  if (!challengesConsoleActifs() || !challengesPrimesActifs()) return <ChallengesEteints />;

  const peutDecider = peutEngager(acces.role, "valider_prime");
  const autres = (await searchParams).vue === "autres";
  const toutes = await lirePrimesATraiter();
  const aValider = toutes.filter((p) => p.cas !== "a_reprendre");
  const aReprendre = toutes.filter((p) => p.cas === "a_reprendre");
  const liste = autres ? aReprendre : aValider;
  const base = `/fr/${adminPrefix}/apporteurs/challenges`;
  // Un montant inconnu : pas de total, plutôt qu'un total faux.
  const connus = aValider.every((p) => p.montantCents !== null);
  const total = aValider.reduce((s, p) => s + (p.montantCents ?? 0), 0);
  const paliers = challengesPaliersActifs();
  const onglet =
    "inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-admin-md)] border px-4 font-semibold";

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <AdminPageHeader
        title="Primes à valider"
        description="Tous les challenges, triés par nom. Chaque décision se prend sur la page des primes du challenge."
      />
      <nav aria-label="Primes affichées" className="flex flex-wrap gap-3">
        {[
          { href: `${base}/primes`, mot: "À valider", n: aValider.length, ici: !autres },
          {
            href: `${base}/primes?vue=autres`,
            mot: "À reprendre",
            n: aReprendre.length,
            ici: autres,
          },
        ].map((o) => (
          <Link
            key={o.mot}
            href={o.href}
            {...(o.ici ? { "aria-current": "page" as const } : {})}
            className={`${onglet} ${o.ici ? "border-[color:var(--cd-mocha)] bg-[color:var(--cd-mocha)] text-white" : "border-[color:var(--cd-controle)] bg-white"}`}
          >
            {o.mot} ({o.n})
          </Link>
        ))}
      </nav>
      {!autres && connus && total > 0 ? (
        <Carte aria-label="Total">
          <p className="text-[16px] font-semibold">À valider, HT</p>
          <p className="grand text-[42px] text-[color:var(--cd-brique)]">
            {montantEnLettres(total)}
          </p>
        </Carte>
      ) : null}
      {liste.length === 0 ? (
        <EtatVide
          icone={Trophy}
          mot={autres ? "Aucune prime à reprendre" : "Aucune prime à valider"}
        />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {liste.map((p) => (
            <UnePrime key={p.cle} p={p} base={base} paliers={paliers} peutDecider={peutDecider} />
          ))}
        </ul>
      )}
    </div>
  );
}

function UnePrime({
  p,
  base,
  paliers,
  peutDecider,
}: {
  p: PrimeListee;
  base: string;
  paliers: boolean;
  peutDecider: boolean;
}) {
  const page = `${base}/${p.challengeId}/primes`;
  const bouton = "admin-button-ghost min-h-[48px]";
  return (
    <li>
      <Carte
        comme="article"
        lisere={p.cas === "a_reprendre" ? "brique" : "ambre"}
        aria-label={`Prime de ${p.nom}`}
        className="flex h-full flex-col gap-3"
      >
        <div className="flex items-center gap-3">
          <Avatar nom={p.nom} taille={48} />
          <h2 className="flex-1 leading-tight [overflow-wrap:anywhere]">
            {p.nom}
            {p.precision ? <span className="doux block font-normal">{p.precision}</span> : null}
            <span className="doux block font-normal">{p.challenge}</span>
          </h2>
          <AdminBadge tone={p.cas === "a_reprendre" ? "destructive" : "warning"}>
            {LIBELLE_CAS[p.cas]}
          </AdminBadge>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <p className="grand text-[34px]">
            {p.montantCents === null ? (
              <span className="text-[18px] tracking-normal">Montant inconnu</span>
            ) : (
              <>
                {montantEnLettres(p.montantCents)} <span className="text-[18px]">HT</span>
              </>
            )}
          </p>
          <p className="text-[16px] font-semibold">{p.nbJournees} Journée(s) retenue(s)</p>
        </div>
        <p className="doux">Seuil atteint le {p.atteintLe}.</p>
        <div className="mt-auto flex flex-wrap gap-3">
          {paliers ? (
            <Link
              href={`${page}?pourquoi=${p.id}#pourquoi`}
              aria-label={`Pourquoi ce montant ? ${p.nom}`}
              className={`${bouton} flex-1`}
            >
              Pourquoi ?
            </Link>
          ) : null}
          <Link
            href={`${page}?prime=${p.id}#prime-${p.id}`}
            aria-label={`${peutDecider ? "Décider" : "Voir"} : ${p.nom}, ${p.challenge}`}
            className="admin-button min-h-[48px] flex-1"
          >
            {peutDecider ? "Décider" : "Voir"}
          </Link>
        </div>
      </Carte>
    </li>
  );
}
