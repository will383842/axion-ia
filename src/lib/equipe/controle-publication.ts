// PUB-3 : squelette (comportement à venir). Les tests rougissent tant que ce n'est pas implémenté.
export function analyserPage(
  _html: string,
  _url: string,
  _attenduIndexable: boolean,
): { robotsLu: string | null; robotsOk: boolean; canoniqueOk: boolean } {
  return { robotsLu: null, robotsOk: false, canoniqueOk: false };
}

export async function controlerPagesPubliees(
  _maintenant: Date,
  _deps?: { fetch: typeof fetch; alerter: (a: Record<string, unknown>) => Promise<boolean> },
): Promise<{ controlees: number; echecs: number }> {
  return { controlees: 0, echecs: 0 };
}
