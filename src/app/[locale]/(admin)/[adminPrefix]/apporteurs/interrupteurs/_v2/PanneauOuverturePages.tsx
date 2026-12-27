// Ouverture automatique des pages d'apporteurs : état et boutons « Arrêter » / « Reprendre ».

import { AdminBadge, AdminCard } from "@/components/admin/ui";
import { PAGES_OUVERTES } from "@/features/pages-apporteurs/interrupteurs";
import { VAGUES_PAGES } from "@/features/pages-apporteurs/vagues/config";
import { etatOuverturePages, type EtatOuverturePages } from "@/server/pages-apporteurs/ouverture";

import { BoutonsOuverturePages } from "./BoutonsOuverturePages";

const TOTAL = PAGES_OUVERTES.length + VAGUES_PAGES.reduce((n, v) => n + v.slugs.length, 0);

const instant = (i: string) =>
  new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Paris",
  }).format(new Date(i));

const jour = (j: string) =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${j}T12:00:00Z`),
  );

function attente(etat: EtatOuverturePages): string {
  const p = etat.prochaine;
  if (!p) return "Plus aucune page à ouvrir pour le moment.";
  const suite =
    "attendre" in p.decision
      ? `Elle attend : ${p.decision.attendre}.`
      : "Les conditions sont réunies : elle s'ouvrira au prochain passage.";
  return `Prochaine : ${p.nom.replace("-", " ")}, ${p.slugs.length} pages. ${suite}`;
}

function google(etat: EtatOuverturePages): string {
  const g = etat.google;
  if (!g || g.etat !== "ok")
    return g?.derniereReussite
      ? `Google : non mesuré (dernière mesure réussie le ${jour(g.derniereReussite)}).`
      : "Google : non mesuré.";
  const mesurees = etat.ouvertes.flatMap((p) => g.pages[p.slug] ?? []);
  const indexees = mesurees.filter((m) => m.verdict === "PASS").length;
  const explorees = mesurees.filter((m) => m.passage !== null).length;
  return `Google, le ${jour(g.jour)} : ${indexees} pages indexées et ${explorees} explorées sur ${etat.ouvertes.length}.`;
}

export async function PanneauOuverturePages({
  peutModifier,
}: {
  peutModifier: boolean;
}): Promise<React.ReactElement> {
  let etat: EtatOuverturePages | null = null;
  try {
    etat = await etatOuverturePages();
  } catch (err) {
    console.error("[pages-apporteurs] panneau : état illisible", err);
  }
  const mode = etat?.mode ?? "marche";
  return (
    <AdminCard as="section" className="mb-[var(--space-admin-5)]">
      <div className="flex flex-col gap-[var(--space-admin-3,8px)]" data-ouverture-pages>
        <h2 className="font-semibold">
          Ouverture automatique des pages{" "}
          {etat ? (
            <AdminBadge tone={mode === "marche" ? "success" : "neutral"}>
              {mode === "marche" ? "En marche" : "Arrêtée"}
            </AdminBadge>
          ) : null}
        </h2>
        {!etat ? (
          <p role="alert">La base n&apos;a pas répondu : l&apos;état n&apos;est pas connu.</p>
        ) : (
          <>
            <p>
              Pages ouvertes : {etat.ouvertes.length} sur {TOTAL}.
            </p>
            <p>{attente(etat)}</p>
            <p>{google(etat)}</p>
            <p>
              {etat.controle
                ? `Dernier contrôle : ${instant(etat.controle.fin)}, ${etat.controle.pages} pages lues, ${
                    etat.controle.vert
                      ? "tout est bon."
                      : `${etat.controle.defauts.length} défaut(s).`
                  }`
                : "Aucun contrôle enregistré pour le moment."}
            </p>
            {etat.controle && etat.controle.defauts.length > 0 ? (
              <ul>
                {etat.controle.defauts.map((d, i) => (
                  <li key={`${d.url}-${i}`}>
                    {d.url} : {d.motif}
                  </li>
                ))}
              </ul>
            ) : null}
            <p>Contrat actif : {etat.contrat}.</p>
            {etat.droitEnAttente.length > 0 ? (
              <details>
                <summary className="cursor-pointer">
                  Pages de droit en attente de relecture : {etat.droitEnAttente.length}
                </summary>
                <ul>
                  {etat.droitEnAttente.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </details>
            ) : null}
          </>
        )}
        <p className="admin-meta-small">Arrêter ne ferme aucune page déjà en ligne.</p>
        {peutModifier ? <BoutonsOuverturePages mode={mode} /> : null}
      </div>
    </AdminCard>
  );
}
