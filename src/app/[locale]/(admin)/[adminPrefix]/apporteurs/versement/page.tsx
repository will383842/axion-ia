// Console › Argent › « Versement du mois » (nouveau dessin seulement, lot 6-H8). La liste, les
// montants et les gestes sont ceux de la page des commissions ; aucun calcul ni écriture neufs.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import * as Sentry from "@sentry/nextjs";

import { AttenteExamen } from "@/components/admin/apporteurs/commissions/AttenteExamen";
import { VersementDuMoisDessin } from "@/components/admin/apporteurs/commissions/VersementDuMoisDessin";
import { deMois, nomDuMois } from "@/components/admin/apporteurs/commissions/VersementDuMois";
import { AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { Bandeau } from "@/components/admin/ui/console/Bandeau";
import { Carte } from "@/components/admin/ui/console/Carte";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { changementIbanActif } from "@/features/apporteurs-reseau/interrupteur-changement-iban";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { versementMensuelActif } from "@/features/apporteurs-reseau/interrupteur-versement-mensuel";
import { erreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import {
  lireVersementsEnExamen,
  type VersementEnExamen,
} from "@/features/apporteurs-reseau/versements-en-examen";
import { gardePage } from "@/server/auth/garde-page";
import { peutEngager } from "@/server/auth/habilitations";
import { Lock, Snowflake } from "lucide-react";
import { lireFichesDesFactures } from "../commissions/fiches-factures";

export const metadata: Metadata = { title: "Versement du mois | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

export default async function VersementPage({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  // Après la garde : un rôle refusé l'est, réglage allumé ou non.
  if (!consoleDessinActif()) notFound();
  const commissions = `/fr/${adminPrefix}/apporteurs/commissions`;
  const maintenant = new Date();

  if (!versementMensuelActif()) {
    return (
      <div className="flex flex-col gap-[var(--space-admin-5)]">
        <AdminPageHeader title="Versement du mois" />
        <Bandeau
          icone={Lock}
          titre="Le versement mensuel est éteint"
          geste={
            <Link href={commissions} className="admin-button">
              Virements à faire
            </Link>
          }
        >
          Les virements se font depuis la page des commissions.
        </Bandeau>
      </div>
    );
  }

  const [lu, enExamen] = await Promise.all([
    import("@/features/apporteurs-reseau/versement-du-mois")
      .then((m) => m.lireVersementDuMois(maintenant))
      .catch((err: unknown) => {
        Sentry.captureException(erreurNeutre(err, "apporteurs"), {
          tags: { action: "versement-du-mois" },
        });
        return null;
      }),
    // Lecture seule d'affichage : une panne ne casse jamais la page.
    lireVersementsEnExamen(maintenant).catch((err: unknown) => {
      Sentry.captureException(erreurNeutre(err, "apporteurs"), {
        tags: { action: "versement-en-examen" },
      });
      return [] as VersementEnExamen[];
    }),
  ]);
  const affiches = new Set(
    lu
      ? [
          ...lu.personnes.flatMap((p) => [...p.groupees, ...p.autres]),
          ...lu.aPart.map((x) => x.piece),
        ].map((v) => v.numero)
      : [],
  );
  const seules = enExamen.filter((x) => !affiches.has(x.numero));
  // Encaissement manquant : le lien vers la facture client, lecture seule.
  const fichesFactures = await lireFichesDesFactures(
    lu
      ? [...lu.personnes.flatMap((p) => p.autres), ...lu.aPart.map((x) => x.piece)].flatMap(
          (v) => v.facturesNonCouvertes ?? [],
        )
      : [],
  );
  const peutPayer = peutEngager(acces.role, "facturer");

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <AdminPageHeader
        title={lu ? `Versement ${deMois(lu.moisVersement)}` : "Versement du mois"}
        {...(lu ? { description: `Clients payés en ${nomDuMois(lu.mois)}.` } : {})}
      />
      <VersementDuMoisDessin
        lu={lu}
        fichesFactures={fichesFactures}
        examens={enExamen.length}
        adminPrefix={adminPrefix}
        peutPayer={peutPayer}
        controleFin4={changementIbanActif()}
        hrefPrimes={
          challengesConsoleActifs() ? `/fr/${adminPrefix}/apporteurs/challenges` : undefined
        }
      />
      {seules.length > 0 ? (
        <Carte aria-label="Virements en attente d'un examen">
          <h2 className="flex items-center gap-2">
            <Snowflake size={20} aria-hidden="true" />
            Virements en attente d&apos;un examen
          </h2>
          <ul className="flex flex-col divide-y divide-[color:var(--cd-trait)]">
            {seules.map((x) => (
              <li key={x.numero} className="py-[var(--space-admin-3)]">
                <Link
                  href={`/fr/${adminPrefix}/apporteurs/${x.apporteurId}`}
                  className="font-medium"
                >
                  {x.apporteur}
                </Link>
                <AttenteExamen x={x} base={commissions} />
              </li>
            ))}
          </ul>
        </Carte>
      ) : null}
    </div>
  );
}
