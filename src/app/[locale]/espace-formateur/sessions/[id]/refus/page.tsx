/**
 * Espace formateur — confirmation d'un refus de mission (Y22, défaut G7).
 *
 * Le formateur qui refuse depuis la fiche de la session perd le droit de la lire : la
 * recharger donnait « page introuvable ». Cette page confirme, sans AUCUNE donnée de la
 * session (l'identifiant de l'adresse n'est pas lu), et ramène à l'accueil de l'espace.
 */

import type { Metadata } from "next";
import Link from "next/link";

import { pageNouvelle } from "@/lib/refonte/choix";
import { requireFormateur } from "@/server/formateur/guard";
import { FORMATEUR_BASE_PATH } from "@/server/formateur/routes";

import { CoquilleFormateur } from "../../../_coquille";
import { HabillageA } from "../../../_habillage-a";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: "Refus enregistré · Espace formateur · Axion-IA.com" },
  robots: { index: false, follow: false },
};

export default async function RefusEnregistrePage(): Promise<React.ReactElement> {
  await requireFormateur();
  const nouvelle = await pageNouvelle("espace-formateur", "fr");
  return (
    <CoquilleFormateur section="formations">
      <HabillageA actif={nouvelle} variante="dossier">
        <div role="status" className="border-border efa-carte rounded-lg border p-6">
          <h1 className="text-mocha text-xl font-semibold">Votre refus est enregistré</h1>
          <p className="text-fg-soft mt-2">
            Merci pour votre réponse. Vous n’avez rien d’autre à faire.
          </p>
          <Link
            href={FORMATEUR_BASE_PATH}
            className="border-border text-mocha efa-btn2 mt-4 inline-flex min-h-[44px] items-center rounded-md border px-5 text-sm font-semibold"
          >
            Retour à l’accueil de mon espace
          </Link>
        </div>
      </HabillageA>
    </CoquilleFormateur>
  );
}
