// Challenges d'apporteurs — l'origine des ventes (lot 5-D7). Super administrateur seul : l'origine
// décide si une Journée compte pour une prime. Éteint avec `APPORTEUR_CHALLENGES_PALIERS_ENABLED`.

import Link from "next/link";
import { notFound } from "next/navigation";

import { AdminBadge, AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { Anneau } from "@/components/admin/ui/console/Anneau";
import { Carte } from "@/components/admin/ui/console/Carte";
import { listerJourneesEcarteesAction } from "@/features/apporteurs-reseau/actions-origine-console";
import { jourParis } from "@/features/apporteurs-reseau/autofacture-donnees";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { gardeLectureEchanges } from "@/features/dossier-client/acces";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";
import { peutEngager } from "@/server/auth/habilitations";

import { BoutonReprise, FormulaireOrigine, ZoneVentes } from "./FormulaireOrigine";
import { lireVentes, nomsApporteurs, numerosDesCibles, type Vente } from "./lecture";
import {
  dateFr,
  libelleEvenement,
  libelleOrigine,
  MOTIFS_ECART,
  PRIME_A_VERIFIER,
  RAISONS,
} from "./libelles";

export const dynamic = "force-dynamic";

const PAR_PAGE = 25;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const petit = "text-[length:var(--text-admin-sm)]";
const discret = `${petit} text-[color:var(--color-admin-fg-muted)]`;

function CarteVente({ v }: { v: Vente }) {
  return (
    <AdminCard
      as="section"
      className="flex min-w-0 flex-col gap-[var(--space-admin-3)] break-words"
    >
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-admin-2)]">
        <h2 className="font-semibold">
          {v.numeros.join(", ")}
          {v.jour ? ` · ${dateFr(v.jour)}` : ""}
        </h2>
        <AdminBadge tone={v.raisons.length ? "warning" : "success"}>
          {v.raisons.length ? "À vérifier" : "Vérifiée"}
        </AdminBadge>
      </div>
      <p className={petit}>
        {v.journee ? "Journée IA" : "Autre vente"}
        {v.entreprise ? ` · ${v.entreprise}` : ""} · Apporteur : {v.apporteurs.join(", ")}
      </p>
      <p>
        <strong>
          {v.origine === null
            ? v.journee
              ? "Aucune origine enregistrée : comptée comme trouvée par l'apporteur"
              : "Aucune origine enregistrée"
            : libelleOrigine(v.origine)}
        </strong>
      </p>
      {v.raisons.length ? (
        <ul className={`${petit} list-disc pl-5`}>
          {v.raisons.map((r) => (
            <li key={r}>{RAISONS[r]}</li>
          ))}
        </ul>
      ) : null}
      {v.poseePar && v.poseeLe ? (
        <p className={discret}>
          {v.poseePar}, le {dateFr(v.poseeLe)}
          {v.preuve ? ` · Preuve : ${v.preuve}` : ""}
          {v.motif ? ` · Motif : ${v.motif}` : ""}
        </p>
      ) : null}
      {v.historique.length ? (
        <details className={petit}>
          <summary className="cursor-pointer">Historique ({v.historique.length})</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {v.historique.map((h, i) => (
              <li key={i}>
                {dateFr(h.le)} · {libelleEvenement(h.evenement, h.avant, h.apres)} par {h.auteur} :{" "}
                {h.avant && h.avant !== h.apres ? `${libelleOrigine(h.avant)} → ` : ""}
                {h.apres ? libelleOrigine(h.apres) : "À vérifier"}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {v.primeAVerifier ? (
        <p className="admin-alert admin-alert-warning">{PRIME_A_VERIFIER}</p>
      ) : null}
      <FormulaireOrigine
        key={`${v.factureId}-${v.historique.length}`}
        factureId={v.factureId}
        posee={v.posee}
        actuelle={v.uniforme ? v.origine : null}
        confirmable={v.confirmable}
        journee={v.journee}
        ecrituresVues={v.historique.length}
      />
    </AdminCard>
  );
}

/** Nouveau dessin : la part des ventes vérifiées, en anneau. Les nombres sont ceux des onglets. */
function ResumeVentes({ total, aVerifier }: { total: number; aVerifier: number }) {
  return (
    <Carte aria-label="Origine des ventes" className="flex flex-wrap items-center gap-5">
      <Anneau
        valeur={total - aVerifier}
        max={total}
        couleur="var(--cd-vert)"
        taille={110}
        dit={`${total - aVerifier} vente(s) vérifiée(s), ${aVerifier} à vérifier`}
      >
        <span className="grand text-[30px]">{total}</span>
      </Anneau>
      <p>
        <strong>{total - aVerifier}</strong> vérifiée(s)
        <br />
        <strong>{aVerifier}</strong> à vérifier
      </p>
    </Carte>
  );
}

async function JourneesEcartees({ challengeId }: { challengeId: string }) {
  const r = await listerJourneesEcarteesAction(challengeId);
  if (!r.ok)
    return (
      <p role="alert" className="admin-alert admin-alert-error">
        {r.message}
      </p>
    );
  if (r.ecartees.length === 0) return <p className={petit}>Aucune Journée écartée.</p>;
  const numeros = await numerosDesCibles(r.ecartees.map((e) => e.cibleId));
  const noms = await nomsApporteurs(
    r.ecartees.map((e) => e.apporteurId).filter((a): a is string => !!a),
  );
  return (
    <ul className={`${petit} flex flex-col gap-2 break-words`}>
      {r.ecartees.map((e) => (
        <li key={`${e.cibleId}-${e.motif}`}>
          <strong>{numeros.get(e.cibleId) ?? "Pièce introuvable"}</strong> · {dateFr(e.jourFacture)}
          {e.apporteurId ? ` · ${noms.get(e.apporteurId) ?? "Apporteur"}` : ""} :{" "}
          {MOTIFS_ECART[e.motif]}
        </li>
      ))}
    </ul>
  );
}

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function OrigineDesVentesPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const motifRefus = "L'origine des ventes est réservée au super administrateur.";
  const acces = await gardeLectureEchanges(`/fr/${adminPrefix}/login`, () => motifRefus);
  const retourHref = `/fr/${adminPrefix}`;
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={retourHref} />;
  // Le réglage d'abord : éteint, la page n'existe pour personne.
  if (!challengesConsoleActifs() || !challengesPaliersActifs()) notFound();
  if (!peutEngager(acces.role, "valider_prime"))
    return <AccesRefuse motif={motifRefus} retourHref={retourHref} />;

  const dessin = consoleDessinActif();
  const sp = await searchParams;
  const base = `/fr/${adminPrefix}/apporteurs/ventes-origine`;
  const toutes = sp.vue === "toutes";
  const ventes = await lireVentes();
  const aVerifier = ventes.filter((v) => v.raisons.length > 0);
  const primesAVerifier = ventes.filter((v) => v.primeAVerifier);
  const liste = toutes ? ventes : aVerifier;
  const pages = Math.max(1, Math.ceil(liste.length / PAR_PAGE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1));
  const lien = (n: number) => `${base}?vue=${toutes ? "toutes" : "verifier"}&page=${n}`;
  // Ni un brouillon mis à l'écart, ni un challenge archivé avant son début : rien n'y a compté.
  const challenges = (
    await prisma.challengeApporteur.findMany({
      where: { statut: { in: ["publie", "archive"] }, publieAt: { not: null } },
      select: { id: true, titre: true, debutLe: true, archiveAt: true },
      orderBy: { debutLe: "desc" },
    })
  ).filter((c) => !c.archiveAt || jourParis(c.archiveAt) >= c.debutLe.toISOString().slice(0, 10));
  const choisi = sp.challenge && UUID.test(sp.challenge) ? sp.challenge : null;

  // Un challenge choisi : sa réponse vient avant les ventes, pas après 25 cartes.
  const ecartees = (
    <AdminCard as="section" className="flex min-w-0 flex-col gap-[var(--space-admin-3)]">
      <h2 className="font-semibold">Journées qui ne comptent pas dans un challenge</h2>
      {challenges.length === 0 ? (
        <p className={petit}>Aucun challenge publié.</p>
      ) : (
        <form method="get" action={base} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="vue" value={toutes ? "toutes" : "verifier"} />
          <label className={`${petit} flex max-w-full min-w-0 flex-col gap-1`}>
            Challenge
            <select
              name="challenge"
              defaultValue={choisi ?? ""}
              required
              className="admin-input max-w-full"
            >
              <option value="">Choisir</option>
              {challenges.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.titre}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="admin-button">
            Afficher
          </button>
        </form>
      )}
      {choisi ? <JourneesEcartees challengeId={choisi} /> : null}
    </AdminCard>
  );

  return (
    <div className={cn("flex flex-col gap-[var(--space-admin-5)]", dessin && "px-4")}>
      <AdminPageHeader
        title="Origine des ventes"
        description="Qui a trouvé chaque vente. Quand le règlement d'un challenge le dit, une Journée trouvée par Axion-IA.com n'y compte pas. Les commissions ne changent pas."
      />
      {primesAVerifier.length ? (
        <p role="status" className="admin-alert admin-alert-warning break-words">
          {PRIME_A_VERIFIER} Ventes concernées :{" "}
          {primesAVerifier.map((v) => v.numeros.join(", ")).join(" ; ")}.
        </p>
      ) : null}
      <BoutonReprise />
      {choisi ? ecartees : null}
      {dessin ? <ResumeVentes total={ventes.length} aVerifier={aVerifier.length} /> : null}
      <nav
        aria-label="Ventes affichées"
        className={cn(
          petit,
          "flex flex-wrap gap-4",
          dessin && "[&>a]:inline-flex [&>a]:min-h-[44px] [&>a]:items-center",
        )}
      >
        <Link
          href={`${base}?vue=verifier`}
          aria-current={toutes ? undefined : "page"}
          className="underline"
        >
          Ventes à vérifier ({aVerifier.length})
        </Link>
        <Link
          href={`${base}?vue=toutes`}
          aria-current={toutes ? "page" : undefined}
          className="underline"
        >
          Toutes les ventes ({ventes.length})
        </Link>
      </nav>
      {/* Toujours rendue : le message doit rester quand la dernière vente quitte la liste. */}
      <ZoneVentes>
        {liste.length === 0 ? (
          <p>{toutes ? "Aucune vente avec commission." : "Aucune vente à vérifier."}</p>
        ) : (
          liste
            .slice((page - 1) * PAR_PAGE, page * PAR_PAGE)
            .map((v) => <CarteVente key={v.factureId} v={v} />)
        )}
      </ZoneVentes>
      {pages > 1 ? (
        <nav aria-label="Pages" className={`${petit} flex gap-4`}>
          {page > 1 ? (
            <Link href={lien(page - 1)} className="underline">
              Précédente
            </Link>
          ) : null}
          <span>
            Page {page} sur {pages}
          </span>
          {page < pages ? (
            <Link href={lien(page + 1)} className="underline">
              Suivante
            </Link>
          ) : null}
        </nav>
      ) : null}
      {choisi ? null : ecartees}
    </div>
  );
}
