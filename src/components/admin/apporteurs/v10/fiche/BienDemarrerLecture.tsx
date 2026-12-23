/**
 * Console V10, fiche apporteur : « Bien démarrer » en LECTURE.
 *
 * Le parcours que la personne coche elle-même dans son espace. Ici : l'état de chaque étape en
 * mots, un anneau sans chiffre, ni jugement ni relance. Rien ne s'envoie, rien ne se modifie.
 * Le bloc ne rend rien tant que la page ne lui donne aucune étape (interrupteur éteint).
 */
export type EtatEtape = "fait" | "deja" | "pas_encore" | "pas_pour_moi";

export interface EtapeLecture {
  cle: string;
  libelle: string;
  etat: EtatEtape;
}

const MOT: Readonly<Record<EtatEtape, string>> = {
  fait: "Fait",
  deja: "Déjà en place",
  pas_encore: "Pas encore",
  pas_pour_moi: "Mis de côté",
};

const R = 28;
const CIRCONFERENCE = 2 * Math.PI * R;

export function BienDemarrerLecture({
  etapes,
}: {
  etapes: ReadonlyArray<EtapeLecture>;
}): React.ReactElement | null {
  if (etapes.length === 0) return null;
  const comptees = etapes.filter((e) => e.etat !== "pas_pour_moi");
  const faites = comptees.filter((e) => e.etat === "fait" || e.etat === "deja").length;
  const part = comptees.length === 0 ? 0 : faites / comptees.length;
  return (
    <section
      aria-labelledby="bien-demarrer-lecture"
      className="rounded-[var(--radius-admin-xl,16px)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)]"
    >
      <div className="flex items-center gap-[var(--space-admin-4)]">
        <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
          <circle
            cx="32"
            cy="32"
            r={R}
            fill="none"
            stroke="var(--color-admin-border)"
            strokeWidth="6"
          />
          <circle
            cx="32"
            cy="32"
            r={R}
            fill="none"
            stroke="var(--color-admin-accent)"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={`${(part * CIRCONFERENCE).toFixed(1)} ${CIRCONFERENCE.toFixed(1)}`}
            transform="rotate(-90 32 32)"
          />
        </svg>
        <div>
          <h2 id="bien-demarrer-lecture" className="font-semibold">
            Bien démarrer
          </h2>
          <p className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]">
            Son parcours de préparation, que la personne coche elle-même dans son espace. Aucun
            message n&apos;en part.
          </p>
        </div>
      </div>
      <ul className="mt-[var(--space-admin-4)] flex flex-col">
        {etapes.map((e) => (
          <li
            key={e.cle}
            className="flex min-h-[44px] flex-wrap items-center justify-between gap-2 border-t border-[color:var(--color-admin-border)] py-2 text-[length:var(--text-admin-md)]"
          >
            <span>{e.libelle}</span>
            <span className="font-medium">{MOT[e.etat]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
