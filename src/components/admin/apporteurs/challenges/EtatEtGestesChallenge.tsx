// L'état du challenge en clair, et les gestes permis dans cet état : modifier, dépublier, remplacer
// (personne ne l'a vu), suspendre ou reprendre (déjà annoncé). Monté seulement réglage des niveaux
// allumé. Aucune donnée d'apporteur.

import { AdminCard } from "@/components/admin/ui";
import type { ChallengeConsole } from "@/features/apporteurs-reseau/challenge-donnees";
import { lireReglagesChallenges } from "@/features/apporteurs-reseau/challenge-reglages";
import {
  LIBELLES_RECOMPENSE,
  niveauxAProposer,
  TYPES_CREABLES,
} from "@/features/apporteurs-reseau/challenge-reglement-genere";
import { textesDesRegles } from "@/features/apporteurs-reseau/challenge-regles-propres";
import type { EtatConsoleChallenge } from "@/features/apporteurs-reseau/challenge-suspension";
import { challengesCooptationActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-cooptation";

import { FormulaireChallenge } from "./FormulaireChallenge";
import { FormulaireChallengePaliers } from "./FormulaireChallengePaliers";
import { GesteChallenge } from "./GestesChallenge";

const dateFr = (d: Date) => d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });

export function phraseDEtat(c: ChallengeConsole, e: EtatConsoleChallenge): string {
  if (e.suspendu)
    return `${c.statut === "archive" ? "Archivé, et suspendu" : "Suspendu"} depuis le ${dateFr(e.suspendu.le)} : plus aucune annonce. Seul ce qui a été facturé et payé avant la suspension compte pour les primes. Raison : ${e.suspendu.raison}`;
  if (c.statut === "brouillon")
    return "Brouillon : aucun apporteur ne le voit, vous pouvez tout modifier.";
  if (c.statut === "archive") return "Archivé : il ne se modifie plus.";
  if (e.etat === "publie_non_vu")
    return "Publié, aucun apporteur ne l'a vu : vous pouvez tout modifier, le dépublier ou le remplacer.";
  return "Annoncé : il ne peut plus être modifié, dépublié ni remplacé. En cas d'erreur, suspendez-le.";
}

export async function Modifier({ c, e }: { c: ChallengeConsole; e: EtatConsoleChallenge }) {
  const modification = {
    version: c.version,
    publie: c.statut === "publie",
    cartes: (c.affiche?.cartes.length ?? 0) > 0,
  };
  if (!e.aNiveaux) {
    const virement = c.affiche?.cartes.find((x) => x.cle === "virement")?.params;
    return (
      <FormulaireChallenge
        key={c.version}
        modification={modification}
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
          ...Object.fromEntries((c.affiche?.cartes ?? []).map((x) => [`carte_${x.cle}`, "oui"])),
          virementJours: String(virement?.jours ?? ""),
          virementRepere: virement?.repere ?? "",
        }}
      />
    );
  }
  const reglages = await lireReglagesChallenges();
  return (
    <FormulaireChallengePaliers
      key={c.version}
      modification={{ ...modification, id: c.id }}
      marchesMax={Number(reglages.marches_max.valeur ?? 1)}
      // Son propre type reste dans la liste, même réglage éteint : l'enregistrement le refuse et le dit.
      niveaux={niveauxAProposer(challengesCooptationActifs() || e.niveau === "cooptation")}
      types={TYPES_CREABLES.map((t) => ({ value: t, label: LIBELLES_RECOMPENSE[t] }))}
      initial={{
        textes: {
          titre: c.titre,
          niveau: e.niveau ?? "mensuel",
          debutLe: c.debutLe,
          finLe: c.finLe,
          paiementJusquAu: c.paiementJusquAu ?? "",
          theme: e.theme ?? "",
          saison: e.saison ?? "",
          couleurFamille: e.couleurFamille ?? "",
          accrocheEmail: e.accrocheEmail ?? "",
          reglement: c.reglement,
          ...(e.propres ? textesDesRegles(e.propres) : {}),
        },
        marches: e.paliers.map((p) => ({
          seuil: String(p.seuilJournees),
          montant: String(p.montantHtCents / 100),
          type: p.typeRecompense,
          libelle: p.libelleRecompense ?? "",
        })),
      }}
    />
  );
}

export function EtatEtGestesChallenge({
  c,
  e,
  peutPublier,
}: {
  c: ChallengeConsole;
  e: EtatConsoleChallenge;
  /** Modifier, dépublier, remplacer, suspendre : super administrateur seul. */
  peutPublier: boolean;
}) {
  const nonVu = c.statut === "publie" && e.etat === "publie_non_vu" && !e.suspendu;
  const annonce = c.statut === "publie" && e.etat === "annonce";
  // Un brouillon à niveaux n'a pas d'autre écran de correction.
  const modifiable = nonVu || (c.statut === "brouillon" && e.aNiveaux);
  return (
    <>
      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-3)] font-semibold">État</h2>
        <p data-testid="etat-challenge" className="break-words">
          {phraseDEtat(c, e)}
        </p>
      </AdminCard>
      {peutPublier && modifiable ? (
        <AdminCard as="section">
          <h2 className="mb-[var(--space-admin-3)] font-semibold">Modifier</h2>
          <Modifier c={c} e={e} />
        </AdminCard>
      ) : null}
      {peutPublier && (nonVu || annonce || e.suspendu) ? (
        <AdminCard as="section">
          <h2 className="mb-[var(--space-admin-3)] font-semibold">Autres gestes</h2>
          <div className="flex flex-col gap-[var(--space-admin-5)]">
            {e.suspendu ? (
              <GesteChallenge geste="reprendre" id={c.id} version={c.version} />
            ) : nonVu ? (
              <>
                <GesteChallenge geste="depublier" id={c.id} version={c.version} />
                <GesteChallenge geste="remplacer" id={c.id} version={c.version} />
              </>
            ) : (
              <GesteChallenge geste="suspendre" id={c.id} version={c.version} />
            )}
          </div>
        </AdminCard>
      ) : null}
    </>
  );
}
