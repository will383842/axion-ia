// Challenges d'apporteurs — RELIRE plusieurs brouillons cochés au calendrier, puis un seul accord.
// Un administrateur relit ; seul le super administrateur publie. Aucun nom d'apporteur ici. Éteint : la page n'existe pas.

import Link from "next/link";
import { notFound } from "next/navigation";

import { ChallengesEteints } from "@/components/admin/apporteurs/challenges/ChallengesEteints";
import { RelectureDuLot } from "@/components/admin/apporteurs/challenges/RelectureDuLot";
import { AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { lireRelectureAction } from "@/features/apporteurs-reseau/actions-calendrier-console";
import { montantEnLettres, periodeEnLettres } from "@/features/apporteurs-reseau/challenge-regles";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { gardePage } from "@/server/auth/garde-page";
import { peutEngager } from "@/server/auth/habilitations";

export const dynamic = "force-dynamic";

const dateFr = (iso: string) => iso.split("-").reverse().join("/");

export default async function RelectureDuLotPage({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams?: Promise<{ id?: string | string[] }>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_ecriture", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!challengesPaliersActifs()) notFound();
  if (!challengesConsoleActifs()) return <ChallengesEteints />;
  const calendrier = `/fr/${adminPrefix}/apporteurs/challenges/calendrier`;
  // La même porte que le calendrier d'où l'on vient.
  if (!peutEngager(acces.role, "facturer"))
    return <AccesRefuse motif="Réservé à la direction." retourHref={calendrier} />;
  const brut = (await searchParams)?.id;
  const ids = brut === undefined ? [] : [brut].flat();
  const relu = await lireRelectureAction(ids);

  return (
    <div className="flex min-w-0 flex-col gap-[var(--space-admin-4)]">
      <Link href={calendrier} className="inline-flex min-h-[48px] items-center underline">
        ← Calendrier
      </Link>
      <AdminPageHeader
        title="Relire avant de publier"
        titreSurPlusieursLignes
        description="Un seul accord : tout est publié, ou rien."
      />
      {!relu.ok ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {relu.message}
        </p>
      ) : (
        <RelectureDuLot
          controles={relu.controles}
          manquants={ids.length - relu.challenges.length}
          annonceDisponible={relu.annonceDisponible}
          lectureSeule={!peutEngager(acces.role, "publier_challenge")}
          lignes={relu.challenges.map((c) => ({
            id: c.id,
            version: c.version,
            titre: c.titre,
            annoncable: c.annoncable,
            jourAnnonce: c.jourAnnonce,
            destinataires: c.destinataires,
            dejaCommence: c.dejaCommence,
            cartes: c.cartes,
            fiche: (
              <div className="mt-2 flex flex-col gap-1 break-words">
                <p>{periodeEnLettres(c.debutLe, c.finLe)}</p>
                <p>
                  Date limite de paiement :{" "}
                  {c.paiementJusquAu ? dateFr(c.paiementJusquAu) : "aucune"}
                </p>
                <p>{c.reserve ? "Réservé à ceux qui ont fini « Premiers pas »" : "Non réservé"}</p>
                {c.niveaux ? (
                  <ul aria-label="Niveaux">
                    {c.niveaux.map((n) => (
                      <li key={n.seuil}>
                        À partir de {n.seuil} Journée(s) : {montantEnLettres(n.montantHtCents)} HT
                        en tout
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>Niveaux illisibles.</p>
                )}
                <details>
                  <summary className="flex min-h-[48px] cursor-pointer items-center underline">
                    Lire le règlement
                  </summary>
                  <p className="break-words whitespace-pre-line">{c.reglement}</p>
                </details>
              </div>
            ),
          }))}
        />
      )}
    </div>
  );
}
