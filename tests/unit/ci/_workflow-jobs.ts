/**
 * Aides communes aux gardes de caches de ci.yml (pas un test : aucun describe ici).
 */

/** Découpe un workflow en jobs (clé à 2 espaces sous `jobs:`). */
export function jobsDe(yaml: string): Map<string, string> {
  const debut = yaml.search(/^jobs:\s*$/m);
  const corps = yaml.slice(debut).split("\n").slice(1).join("\n");
  const parts = corps.split(/^ {2}([A-Za-z0-9_-]+):\s*$/m);
  const jobs = new Map<string, string>();
  for (let i = 1; i < parts.length; i += 2) jobs.set(parts[i]!, parts[i + 1] ?? "");
  return jobs;
}

/** Vrai si la condition `if:` du job le fait tourner sur un push. */
export function tourneSurPush(job: string): boolean {
  const m = job.match(/^ {4}if:\s*([\s\S]*?)(?=^ {4}[a-z-]+:)/m);
  if (!m) return true; // pas de condition : tourne partout, push compris
  const cond = m[1]!;
  if (/github\.event_name\s*==\s*'push'/.test(cond)) return true;
  if (/github\.event_name\s*!=\s*'push'/.test(cond)) return false;
  // Condition positive sans `push` : une liste d'événements explicites (pull_request, merge_group…).
  return !/github\.event_name\s*==/.test(cond);
}

/**
 * Les étapes `uses: actions/cache@v4` (écriture) d'un job SANS garde d'étape `if: … == 'push'`.
 * Une étape gardée sur push (ex. « Cache pnpm (écriture sur push main) ») n'écrit que sur main.
 */
export function cachesEnEcriture(job: string): string[] {
  return job
    .split(/^ {6}- /m)
    .filter((etape) => /uses:\s*actions\/cache@[\w.-]+/.test(etape))
    .filter((etape) => !/^ {8}if:[^\n]*github\.event_name\s*==\s*'push'/m.test(etape))
    .map((etape) => etape.split("\n")[0]!);
}
