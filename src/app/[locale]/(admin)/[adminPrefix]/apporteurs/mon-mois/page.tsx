// Console › « Mon mois » : le rendez-vous mensuel. Trois gestes, dans l'ordre : valider les primes,
// envoyer les relevés, noter les virements. La page ne fait rien seule : elle lit avec les fonctions
// des pages d'origine et appelle LEURS actions. Chaque droit est celui de l'action.

import type { Metadata } from "next";
import Link from "next/link";
import * as Sentry from "@sentry/nextjs";

import { AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { changementIbanActif } from "@/features/apporteurs-reseau/interrupteur-changement-iban";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { challengesPrimesActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-primes";
import { versementMensuelActif } from "@/features/apporteurs-reseau/interrupteur-versement-mensuel";
import {
  lirePrimesDuMois,
  lireRelevesDuMois,
  lireVirementsDuMois,
  rienAFaire,
} from "@/features/apporteurs-reseau/mon-mois-lecture";
import { erreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { periodeEstClose } from "@/features/apporteurs-reseau/releve-mensuel/periode";
import { peutVoirLesEchanges } from "@/features/dossier-client/acces";
import { gardePage } from "@/server/auth/garde-page";
import { peutEngager, peutOuvrirDossierApporteur } from "@/server/auth/habilitations";

import { lirePrimesATraiter } from "../challenges/primes/donnees";
import { lireFichesDesFactures } from "../commissions/fiches-factures";
import { Bloc, EnPanne, LIEN } from "./Bloc";
import { BlocPrimes } from "./BlocPrimes";
import { BlocReleves } from "./BlocReleves";
import { BlocVirements } from "./BlocVirements";

export const metadata: Metadata = { title: "Mon mois | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

/** Corps à 18 px et zones de clic de 48 px, y compris dans les composants repris des autres pages. */
const LISIBLE = [
  "flex flex-col gap-[var(--space-admin-5)] text-[18px] [overflow-wrap:anywhere]",
  // « ! » : les boutons de la console fixent leur hauteur avec plus de poids que ces règles.
  "[&_button]:!min-h-[48px] [&_button]:!h-auto [&_button]:max-w-full [&_button]:!whitespace-normal",
  "[&_summary]:min-h-[48px] [&_summary]:content-center",
  "[&_h2]:!text-[22px]",
  "[&_input:not([type=checkbox]):not([type=hidden])]:min-h-[48px] [&_input]:max-w-full",
  "[&_select]:min-h-[48px] [&_a]:inline-flex [&_a]:min-h-[48px] [&_a]:items-center",
  "[&_label:has(input[type=checkbox])]:min-h-[48px]",
  "[&_input[type=checkbox]]:size-6 [&_input[type=radio]]:size-6",
].join(" ");

/** Les tailles de texte de la console, relevées ici. En style et non en classes : la feuille publique. */
const TAILLES = Object.fromEntries(
  ["xs", "sm", "md", "base"].map((t) => [`--text-admin-${t}`, "18px"]),
) as React.CSSProperties;

/** Une lecture en panne ne prive que son bloc ; elle est signalée. */
async function lire<T>(bloc: string, lecture: () => Promise<T>): Promise<T | null> {
  try {
    return await lecture();
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: `mon-mois-${bloc}` },
    });
    return null;
  }
}

export default async function MonMoisPage({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  const base = `/fr/${adminPrefix}`;
  const maintenant = new Date();
  // Les primes montrent des noms : même liste de rôles que « Primes à valider ».
  const voitPrimes = peutVoirLesEchanges(acces.role);
  const primesAllumees = challengesConsoleActifs() && challengesPrimesActifs();
  const peutValider = peutEngager(acces.role, "valider_prime");
  const peutFacturer = peutEngager(acces.role, "facturer");
  const mensuel = versementMensuelActif();

  const primes =
    voitPrimes && primesAllumees
      ? await lire("primes", async () =>
          lirePrimesDuMois(await lirePrimesATraiter(), { peutDecider: peutValider, maintenant }),
        )
      : null;
  const releves = await lire("releves", () =>
    lireRelevesDuMois(maintenant, peutOuvrirDossierApporteur(acces.role)),
  );
  const virements = mensuel
    ? await lire("virements", async () => {
        const lu = await lireVirementsDuMois(maintenant);
        // Encaissement manquant : le lien vers la facture client, lecture seule.
        const fiches = await lireFichesDesFactures(
          [...lu.lu.personnes.flatMap((p) => p.autres), ...lu.lu.aPart.map((x) => x.piece)].flatMap(
            (v) => v.facturesNonCouvertes ?? [],
          ),
        );
        return { ...lu, fiches };
      })
    : null;

  return (
    <div className={LISIBLE} style={TAILLES}>
      <AdminPageHeader
        title="Mon mois"
        description="Valider les primes, envoyer les relevés, noter les virements."
      />
      {rienAFaire({ primes, releves, virements }) ? (
        <p role="status" className="admin-alert admin-alert-success">
          Rien à valider, rien à envoyer, rien à virer. Dernière lecture :{" "}
          {maintenant.toLocaleString("fr-FR", {
            day: "numeric",
            month: "long",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Europe/Paris",
          })}
          .
        </p>
      ) : null}

      <Bloc id="mon-mois-primes" titre="1. Valider les primes">
        {!voitPrimes ? (
          <p>
            Les primes d&apos;un challenge montrent le nom des apporteurs : elles sont réservées à
            Williams et aux administrateurs.
          </p>
        ) : !primesAllumees ? (
          <p>La validation des primes est éteinte.</p>
        ) : primes ? (
          <BlocPrimes
            lu={primes}
            base={base}
            peutValider={peutValider}
            lotPossible={challengesPaliersActifs()}
          />
        ) : (
          <EnPanne />
        )}
      </Bloc>

      <Bloc id="mon-mois-releves" titre="2. Envoyer les relevés">
        {releves ? (
          <BlocReleves
            lu={releves}
            base={base}
            peutAgir={peutFacturer && periodeEstClose(releves.periode, maintenant)}
          />
        ) : (
          <EnPanne />
        )}
      </Bloc>

      <Bloc id="mon-mois-virements" titre="3. Faire les virements">
        <p className="font-semibold">
          Le virement se fait à votre banque. Ici, vous notez seulement qu&apos;il est fait.
        </p>
        {!mensuel ? (
          <>
            <p>
              Le versement mensuel est éteint : les virements se font depuis la page des
              commissions.
            </p>
            <Link href={`${base}/apporteurs/commissions`} className={LIEN}>
              Page des commissions
            </Link>
          </>
        ) : virements ? (
          <BlocVirements
            lu={virements}
            fichesFactures={virements.fiches}
            adminPrefix={adminPrefix}
            peutPayer={peutFacturer}
            controleFin4={changementIbanActif()}
          />
        ) : (
          <EnPanne />
        )}
      </Bloc>
    </div>
  );
}
