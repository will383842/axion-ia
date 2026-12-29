// Les réglages des challenges au nouveau dessin (lot 6-H11) : mise en page seule. Droits, contrôles
// et formulaire sont ceux de la page.

import Link from "next/link";
import { PenLine } from "lucide-react";

import { AdminPageHeader } from "@/components/admin/ui";
import { Carte } from "@/components/admin/ui/console/Carte";
import { Repli } from "@/components/admin/ui/console/Repli";
import {
  CLES_REGLAGES,
  estCleReglage,
  MOTIF_MAX,
  REGLAGES_LUS,
  texteReglage,
  validerValeurReglage,
  type lireReglagesChallenges,
  type OrigineReglage,
} from "@/features/apporteurs-reseau/challenge-reglages";
import { DEFINITIONS_REGLAGES } from "@/features/apporteurs-reseau/challenge-reglages-defaut";

import { Retour } from "../primes/pieces";

export function VueReglages({
  base,
  reglages,
  peutModifier,
  retour,
  erreur,
  codeErreur,
  cle: cleDemandee,
  origines,
  action,
}: {
  base: string;
  reglages: Awaited<ReturnType<typeof lireReglagesChallenges>>;
  peutModifier: boolean;
  retour: string | null | undefined;
  erreur: string | null | undefined;
  codeErreur: string | undefined;
  cle: string | undefined;
  origines: Readonly<Record<OrigineReglage, string>>;
  action: (fd: FormData) => Promise<void>;
}) {
  const enErreur = cleDemandee !== undefined && estCleReglage(cleDemandee) ? cleDemandee : null;
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)] px-4">
      <Link href={base} className="inline-flex min-h-[44px] items-center self-start underline">
        ← Challenges
      </Link>
      <AdminPageHeader
        title="Réglages des challenges"
        description="Copiés sur un challenge à sa création. Un changement ne touche jamais un challenge publié ni une prime passée."
      />
      {retour ? <Retour ton="status">{retour}</Retour> : null}
      {erreur && !enErreur ? <Retour ton="alert">{erreur}</Retour> : null}
      {!peutModifier ? <p>Seul le super administrateur peut modifier ces réglages.</p> : null}
      <ul className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {CLES_REGLAGES.map((cle) => {
          const d = DEFINITIONS_REGLAGES[cle];
          const r = reglages[cle];
          const attendu = validerValeurReglage(cle, "");
          const faute =
            enErreur === cle && erreur
              ? codeErreur === "valeur" && !attendu.ok
                ? attendu.erreur
                : erreur
              : null;
          return (
            <li key={cle}>
              <Carte comme="article" className="flex flex-col gap-2">
                <h2 id={cle} className="scroll-mt-32">
                  {d.libelle}
                </h2>
                <p>
                  <strong className="grand text-[26px] break-words whitespace-normal">
                    {texteReglage(cle, r.valeur)}
                  </strong>
                  {origines[r.origine] ? (
                    <span className="doux block">({origines[r.origine]})</span>
                  ) : null}
                </p>
                <p className="doux">{d.aide}</p>
                {REGLAGES_LUS.includes(cle) ? null : (
                  <p className="font-semibold">
                    Enregistré, mais pas encore utilisé par l&apos;outil.
                  </p>
                )}
                {r.modifieLe ? (
                  <p className="doux break-words">
                    Modifié le{" "}
                    {r.modifieLe.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })} :{" "}
                    {r.motif}
                  </p>
                ) : null}
                {faute ? (
                  <p id={`${cle}-erreur`} role="alert" className="admin-alert admin-alert-error">
                    {faute}
                  </p>
                ) : null}
                {peutModifier ? (
                  <Repli icone={PenLine} titre="Changer" ouvert={faute !== null}>
                    <form action={action} className="flex flex-col gap-[var(--space-admin-3)]">
                      <input type="hidden" name="cle" value={cle} />
                      <label className="flex min-w-0 flex-col gap-1">
                        <span>
                          Nouvelle valeur<span className="sr-only"> : {d.libelle}</span>
                        </span>
                        <input
                          name="valeur"
                          autoFocus={faute !== null}
                          aria-invalid={faute !== null && codeErreur === "valeur"}
                          aria-describedby={faute ? `${cle}-erreur` : undefined}
                          type={d.type === "date" ? "date" : "text"}
                          inputMode={d.type === "date" ? undefined : "decimal"}
                          required
                          className="admin-input max-w-full"
                        />
                      </label>
                      <label className="flex min-w-0 flex-col gap-1">
                        <span>
                          Motif (gardé pour toujours : n&apos;écrivez aucun nom)
                          <span className="sr-only"> : {d.libelle}</span>
                        </span>
                        <input
                          name="motif"
                          type="text"
                          required
                          maxLength={MOTIF_MAX}
                          className="admin-input w-full"
                        />
                      </label>
                      <button type="submit" className="admin-button">
                        Enregistrer
                      </button>
                    </form>
                  </Repli>
                ) : null}
              </Carte>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
