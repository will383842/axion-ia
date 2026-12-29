// L'état du programme au nouveau dessin (lot 6-H11) : lecture seule, mêmes données que la page.

import Link from "next/link";
import { Check, Clock, X } from "lucide-react";

import { AdminBadge, AdminPageHeader } from "@/components/admin/ui";
import { Bandeau } from "@/components/admin/ui/console/Bandeau";
import { Carte } from "@/components/admin/ui/console/Carte";
import { Repli } from "@/components/admin/ui/console/Repli";
import {
  dateEtHeureDeParis,
  JOURS_ETAPES_EN_ERREUR,
  type EtatCondition,
  type EtatProgramme,
} from "@/features/apporteurs-reseau/challenge-etat-programme";
import { LIBELLE_CONTENEUR } from "@/features/apporteurs-reseau/console/interrupteurs-registre";

const TONS = { ok: "success", manque: "warning", inconnu: "neutral" } as const;
const jourFr = (iso: string) => iso.split("-").reverse().join("/");

export function VueEtat({
  base,
  etat,
  libelles,
}: {
  base: string;
  etat: EtatProgramme;
  libelles: Readonly<Record<EtatCondition, string>>;
}) {
  const prets = etat.conditions.filter((c) => c.etat === "ok").length;
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)] px-4">
      <Link href={base} className="inline-flex min-h-[44px] items-center self-start underline">
        ← Challenges
      </Link>
      <AdminPageHeader
        title="État du programme"
        description="Lecture seule : cet écran ne change rien."
      />
      {etat.passageEnRetard ? (
        <Bandeau
          ton="alerte"
          icone={Clock}
          titre="En retard : un passage est attendu chaque jour. Vérifiez le worker."
        />
      ) : null}

      <Carte aria-label="Passage quotidien" className="flex flex-col gap-3">
        <h2>Passage quotidien</h2>
        <p className="flex items-center gap-3 font-semibold">
          {etat.passageEnRetard ? <X aria-hidden="true" /> : <Check aria-hidden="true" />}
          {etat.dernierPassage
            ? `Dernier passage sans erreur : ${dateEtHeureDeParis(etat.dernierPassage)}.`
            : "Aucun passage sans erreur connu, ou l’information ne se lit pas."}
        </p>
        {etat.etapesEnErreur === null ? (
          <p>Les étapes en erreur ne se lisent pas.</p>
        ) : etat.etapesEnErreur.length === 0 ? (
          <p className="doux">
            Aucune alerte d’arrêt du passage ou du constat des primes depuis{" "}
            {JOURS_ETAPES_EN_ERREUR} jours.
          </p>
        ) : (
          <ul>
            {etat.etapesEnErreur.map((e) => (
              <li key={e.etape} className="break-words">
                Alerte « {e.etape} » : {e.jours.map(jourFr).join(", ")}
              </li>
            ))}
          </ul>
        )}
      </Carte>

      <Carte aria-label="Conditions d’allumage" className="flex flex-col gap-3">
        <h2 className="flex flex-wrap items-center justify-between gap-3">
          Pour allumer
          <AdminBadge tone={prets === etat.conditions.length ? "success" : "warning"}>
            {prets} sur {etat.conditions.length}
          </AdminBadge>
        </h2>
        <p>
          {prets === etat.conditions.length
            ? "Rien ne manque parmi ce que cet écran sait vérifier."
            : `${etat.conditions.length - prets} point(s) à régler ou à vérifier.`}
        </p>
        <ul className="divide-y divide-[color:var(--cd-trait)]">
          {etat.conditions.map((c) => (
            <li key={c.cle} className="flex flex-wrap items-start gap-3 py-3 break-words">
              <span className="flex-1 basis-[60%]">
                <strong>{c.libelle}</strong>
                <span className="doux block">{c.detail}</span>
              </span>
              <AdminBadge tone={TONS[c.etat]}>{libelles[c.etat]}</AdminBadge>
            </li>
          ))}
        </ul>
      </Carte>

      <Repli titre="Réglages">
        <ul className="divide-y divide-[color:var(--cd-trait)]">
          {etat.reglages.map((r) => (
            <li key={r.nom} className="py-3 break-words">
              <strong>
                {r.libelle} : {r.actif ? "allumé" : "éteint"}
              </strong>
              <span className="doux block">
                {r.effet} {r.conteneur ? LIBELLE_CONTENEUR[r.conteneur] : "État lu sur le site."}
              </span>
            </li>
          ))}
        </ul>
        <p className="doux mt-3 break-words">
          Un réglage ne se change pas ici.{" "}
          <a
            className="underline"
            href="https://github.com/will383842/axion-ia/actions/workflows/coolify-drapeau.yml"
          >
            Ouvrir l’outil de bascule
          </a>
        </p>
      </Repli>
    </div>
  );
}
