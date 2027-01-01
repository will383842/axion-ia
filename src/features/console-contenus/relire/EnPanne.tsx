// Section `#en-panne` de « À relire » (cible de la cloche) : titre, raison, « Relancer » un par un,
// avec confirmation (le brouillon est remplacé et une nouvelle dépense a lieu).

import Link from "next/link";
import { FormulaireAvecRefus } from "@/components/admin/content-gen/FormulaireAvecRefus";
import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import { cleFiche, lienConsole, lienFiche, lienReglage } from "../liens";
import { relancerDepuisConsole } from "./actions-panne";
import type { EnPanne as Donnees } from "./panne";

export const CONFIRMATION_RELANCE =
  "Relancer cette génération ? Le brouillon actuel sera remplacé et une nouvelle dépense aura lieu.";

export function EnPanne({
  adminPrefix,
  donnees,
  info,
  campagne,
}: {
  adminPrefix: string;
  /** `null` : le rôle ne permet pas de voir cette liste. */
  donnees: Donnees | null;
  /** Retour d'une relance réussie. */
  info?: string;
  /** Liste limitée à cette campagne. */
  campagne?: string | undefined;
}) {
  return (
    <section id="en-panne" aria-labelledby="titre-en-panne">
      <h2 id="titre-en-panne">
        En <em>panne</em>
      </h2>
      {campagne ? (
        <p className="cc-meta">
          Seulement cette campagne.{" "}
          <Link href={lienConsole(adminPrefix, "relire", undefined, "en-panne")}>Tout voir</Link>
        </p>
      ) : null}
      {info ? (
        <p role="status" className="cc-relire-message cc-ok">
          {info.slice(0, 300)}
        </p>
      ) : null}
      {donnees === null ? (
        <p className="cc-meta">Votre rôle ne permet pas de voir cette liste.</p>
      ) : donnees.indisponible ? (
        <p role="alert" className="cc-relire-message cc-ko">
          Liste indisponible pour le moment. Rechargez la page.
        </p>
      ) : donnees.lignes.length === 0 ? (
        <div className="cc-vide-carte">
          <span className="cc-vide-ico" aria-hidden="true">
            ✓
          </span>
          <span className="cc-vide-txt">
            {campagne ? "Rien en panne pour cette campagne" : "Rien en panne ces derniers jours"}
          </span>
        </div>
      ) : (
        <>
          <p className="cc-meta">{donnees.total} en panne.</p>
          <ul className="cc-liste cc-relire-liste cc-relire-panne">
            {donnees.lignes.map((l) => (
              <li key={l.id} className="cc-ligne">
                <span className="cc-note cc-n-bas" aria-hidden="true">
                  !
                </span>
                <div>
                  <h3 className="cc-une-ligne" title={l.titre ?? undefined}>
                    {l.titre ? (
                      <Link href={lienFiche(adminPrefix, cleFiche("j", l.id))}>{l.titre}</Link>
                    ) : (
                      "Article sans titre"
                    )}
                  </h3>
                  <p className="cc-relire-porte">{l.raison}</p>
                  <p className="cc-meta">
                    Le{" "}
                    {l.le.toLocaleDateString("fr-FR", {
                      timeZone: "Europe/Paris",
                      day: "numeric",
                      month: "long",
                    })}
                  </p>
                  {l.detail ? (
                    <details className="cc-relire-refus-detail">
                      <summary>Détail</summary>
                      <p>{l.detail}</p>
                    </details>
                  ) : null}
                </div>
                <div className="cc-act">
                  {l.sujetDuPlan ? (
                    <Link
                      className="cc-btn cc-btn-s cc-sm cc-relire-btn"
                      href={lienReglage(adminPrefix, "rythme")}
                    >
                      Voir les sujets bloqués
                      <span className="cc-sr">
                        {" "}
                        (Réglages, Rythme) pour « {l.titre ?? "Article sans titre"} »
                      </span>
                    </Link>
                  ) : (
                    <FormulaireAvecRefus action={relancerDepuisConsole}>
                      <input type="hidden" name="adminPrefix" value={adminPrefix} />
                      <input type="hidden" name="id" value={l.id} />
                      <ConfirmSubmitButton
                        className="cc-btn cc-btn-s cc-sm cc-relire-btn"
                        confirmMessage={CONFIRMATION_RELANCE}
                        ariaLabel={`Relancer « ${l.titre ?? "Article sans titre"} »`}
                      >
                        Relancer
                      </ConfirmSubmitButton>
                    </FormulaireAvecRefus>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {donnees.pages > 1 ? (
            <nav aria-label="Pages des articles en panne" className="cc-filtres">
              {donnees.page > 1 ? (
                <Link
                  className="cc-filtre"
                  href={lienConsole(
                    adminPrefix,
                    "relire",
                    { campagne, panne: donnees.page - 1 },
                    "en-panne",
                  )}
                >
                  ← Précédents
                </Link>
              ) : null}
              {donnees.page < donnees.pages ? (
                <Link
                  className="cc-filtre"
                  href={lienConsole(
                    adminPrefix,
                    "relire",
                    { campagne, panne: donnees.page + 1 },
                    "en-panne",
                  )}
                >
                  Suivants →
                </Link>
              ) : null}
            </nav>
          ) : null}
        </>
      )}
    </section>
  );
}
