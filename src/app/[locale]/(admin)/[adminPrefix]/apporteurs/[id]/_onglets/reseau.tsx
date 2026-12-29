// Fiche apporteur : onglet « Réseau » et carte « Parrainage et note » (sorti tel quel de `page.tsx`).
import { contratDejaSigne } from "@/features/apporteurs-reseau/contrat-deja-signe";
import Link from "next/link";
import { AdminCard } from "@/components/admin/ui";
import { ParrainEtNote } from "@/components/admin/apporteurs/fiche/BlocsFiche";
import { BlocSyncCrm } from "@/components/admin/apporteurs/fiche/BlocSyncCrm";
import { type SuiviReseau } from "@/server/crm-sync/suivi-reseau";
import { LienCrm } from "@/components/admin/apporteurs/fiche/LienCrm";
import {
  CumulVigilance,
  SoldeNegatifFiche,
} from "@/components/admin/apporteurs/fiche/FinDeVieEtVigilance";
import { lireSoldeNegatif } from "@/features/apporteurs-reseau/solde-negatif";
import { type Fiche } from "./communs";

// ───────────────────────── Onglet « Réseau » ─────────────────────────
export async function OngletReseau({
  fiche,
  base,
  adminPrefix,
  suiviCrm,
  lienCrm,
  peutAgir,
}: {
  fiche: Fiche;
  base: string;
  adminPrefix: string;
  suiviCrm: SuiviReseau | null;
  lienCrm: string | null;
  peutAgir: boolean;
}) {
  const solde = await lireSoldeNegatif(fiche.dossier.id);
  return (
    <div className="grid gap-[var(--space-admin-4)] lg:grid-cols-2">
      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-2)] font-semibold">Parrainage et note</h2>
        {fiche.filleuls.length > 0 ? (
          <p className="mb-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
            Filleuls :{" "}
            {fiche.filleuls.map((f, i) => (
              <span key={f.id}>
                {i > 0 ? ", " : ""}
                <Link href={`${base}/${f.id}`} className="underline">
                  {f.nom}
                </Link>
              </span>
            ))}
          </p>
        ) : null}
        {fiche.submissionId ? (
          <p className="mb-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
            <Link
              href={`/fr/${adminPrefix}/contacts/messages/${fiche.submissionId}`}
              className="underline"
            >
              Voir la fiche contact
            </Link>
          </p>
        ) : null}
        <ParrainEtNote
          apporteurId={fiche.dossier.id}
          parrainId={fiche.parrainId}
          parrainsPossibles={fiche.parrainsPossibles}
          note={fiche.noteInterne}
          peutModifier={peutAgir}
          contratSigne={contratDejaSigne(fiche.dossier)}
        />
        <BlocSyncCrm suivi={suiviCrm} />
        <LienCrm href={lienCrm} />
      </AdminCard>
      <CumulVigilance v={fiche.vigilance} />
      {solde ? <SoldeNegatifFiche s={solde} /> : null}
    </div>
  );
}

// ───────────────────────── Carte « Parrainage et note » (ex-onglet « Réseau ») ─────────────────────────
export function CarteParrainage({
  fiche,
  base,
  adminPrefix,
  suiviCrm,
  lienCrm,
  peutAgir,
}: {
  fiche: Fiche;
  base: string;
  adminPrefix: string;
  suiviCrm: SuiviReseau | null;
  lienCrm: string | null;
  peutAgir: boolean;
}) {
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-2)] font-semibold">Parrainage et note</h2>
      {fiche.filleuls.length > 0 ? (
        <p className="mb-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
          Filleuls :{" "}
          {fiche.filleuls.map((f, i) => (
            <span key={f.id}>
              {i > 0 ? ", " : ""}
              <Link href={`${base}/${f.id}`} className="underline">
                {f.nom}
              </Link>
            </span>
          ))}
        </p>
      ) : null}
      {fiche.submissionId ? (
        <p className="mb-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
          <Link
            href={`/fr/${adminPrefix}/contacts/messages/${fiche.submissionId}`}
            className="underline"
          >
            Voir la fiche contact
          </Link>
        </p>
      ) : null}
      <ParrainEtNote
        apporteurId={fiche.dossier.id}
        parrainId={fiche.parrainId}
        parrainsPossibles={fiche.parrainsPossibles}
        note={fiche.noteInterne}
        peutModifier={peutAgir}
        contratSigne={contratDejaSigne(fiche.dossier)}
      />
      <BlocSyncCrm suivi={suiviCrm} />
      <LienCrm href={lienCrm} />
    </AdminCard>
  );
}
