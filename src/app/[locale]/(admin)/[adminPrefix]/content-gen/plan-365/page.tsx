/**
 * Content Generator — Écran « Plan 365 » : aucun sujet du plan ne passe à la trappe. Montre ce qui
 * est reporté, repris automatiquement, bloqué (raison + « Remettre en jeu ») ou au titre périmé.
 * Un chiffre = un compte sur une table.
 */

import { gardePage } from "@/server/auth/garde-page";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";
import {
  getParJourPlan365,
  getVuePlan365,
  remettreEnJeuPlan365Action,
} from "@/server/actions/content-gen/plan-365";
import type { LigneJobVue, LigneSujetVue } from "@/server/content-gen/plan-365/vue-console";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
  searchParams: Promise<{ remis?: string; erreur?: string }>;
}

function BoutonRemise({
  type,
  id,
  retour,
}: {
  type: "job" | "perime";
  id: string;
  retour: string;
}): React.ReactElement {
  return (
    <form action={remettreEnJeuPlan365Action} className="admin-inline-form">
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="retour" value={retour} />
      <button type="submit" className="admin-button-ghost">
        Remettre en jeu
      </button>
    </form>
  );
}

function Titre({ s }: { s: LigneSujetVue }): React.ReactElement {
  return (
    <>
      <strong>{s.id}</strong> · prévu le {s.jourCible} · {s.question}
    </>
  );
}

function ListeJobs({
  lignes,
  retour,
  avecBouton,
}: {
  lignes: ReadonlyArray<LigneJobVue>;
  retour: string;
  avecBouton: boolean;
}): React.ReactElement {
  return (
    <ul>
      {lignes.map((l) => (
        <li key={l.jobId}>
          <Titre s={l} />
          <br />
          <span className="admin-meta-block">
            {l.raison} — essais {l.essais}/{l.essaisMax}
          </span>
          {avecBouton ? <BoutonRemise type="job" id={l.jobId} retour={retour} /> : null}
        </li>
      ))}
    </ul>
  );
}

export default async function Plan365Page({
  params,
  searchParams,
}: PageProps): Promise<React.ReactElement> {
  const { locale, adminPrefix } = await params;
  const acces = await gardePage("ecriture", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  }
  const sp = await searchParams;
  const retour = `/${locale}/${adminPrefix}/content-gen/plan-365`;
  const [vue, parJour] = await Promise.all([getVuePlan365(), getParJourPlan365()]);

  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Plan 365"
        description={`Au ${vue.jour} : aucun sujet n'est perdu. Ce qui est reporté part dans l'ordre, les plus anciens d'abord, sans jamais dépasser ${parJour} par jour ni les plafonds de coût.`}
      />
      {sp.remis ? (
        <p role="status">Sujet remis en jeu : il sera repris au prochain passage.</p>
      ) : null}
      {sp.erreur ? <p role="alert">{sp.erreur}</p> : null}

      <AdminCard>
        <h2>{`Bloqués, à décider (${vue.bloques.length})`}</h2>
        {vue.bloques.length === 0 ? (
          <p>Aucun.</p>
        ) : (
          <ListeJobs lignes={vue.bloques} retour={retour} avecBouton />
        )}
      </AdminCard>

      <AdminCard>
        <h2>{`En reprise automatique, en priorité (${vue.enReprise.length})`}</h2>
        {vue.enReprise.length === 0 ? (
          <p>Aucun.</p>
        ) : (
          <ListeJobs lignes={vue.enReprise} retour={retour} avecBouton={false} />
        )}
      </AdminCard>

      <AdminCard>
        <h2>{`Reportés, pas encore enfilés (${vue.reportes.length})`}</h2>
        {vue.reportes.length === 0 ? (
          <p>Aucun.</p>
        ) : (
          <ul>
            {vue.reportes.map((r) => (
              <li key={r.id}>
                <Titre s={r} /> — {r.joursDeRetard} jour(s) de retard
              </li>
            ))}
          </ul>
        )}
      </AdminCard>

      <AdminCard>
        <h2>{`Titre daté périmé (${vue.perimes.length})`}</h2>
        {vue.perimes.length === 0 ? (
          <p>Aucun.</p>
        ) : (
          <ul>
            {vue.perimes.map((p) => (
              <li key={p.id}>
                <Titre s={p} /> — date dépassée de {p.joursDeRetard} jour(s) : relire le titre avant
                de remettre en jeu.
                <BoutonRemise type="perime" id={p.id} retour={retour} />
              </li>
            ))}
          </ul>
        )}
      </AdminCard>
    </AdminPageShell>
  );
}
