/** Redis en mémoire, réduit aux commandes des compteurs de connexion. Suit `Date.now()`. */
type Texte = { valeur: string; fin: number };

export class FauxRedis {
  enPanne = false;
  textes = new Map<string, Texte>();
  ensembles = new Map<string, Array<{ score: number; membre: string }>>();

  vider(): void {
    this.enPanne = false;
    this.textes.clear();
    this.ensembles.clear();
  }

  private verifier(): void {
    if (this.enPanne) throw new Error("redis muet");
  }

  private lire(cle: string): Texte | undefined {
    const t = this.textes.get(cle);
    if (t && t.fin <= Date.now()) {
      this.textes.delete(cle);
      return undefined;
    }
    return t;
  }

  get = async (cle: string): Promise<string | null> => {
    this.verifier();
    return this.lire(cle)?.valeur ?? null;
  };

  set = async (cle: string, valeur: string, ...options: unknown[]): Promise<"OK" | null> => {
    this.verifier();
    if (options.includes("NX") && this.lire(cle)) return null;
    const ex = options.indexOf("EX");
    const fin = ex >= 0 ? Date.now() + Number(options[ex + 1]) * 1000 : Infinity;
    this.textes.set(cle, { valeur, fin });
    return "OK";
  };

  incr = async (cle: string): Promise<number> => this.decrby(cle, -1);

  decrby = async (cle: string, n: number): Promise<number> => {
    this.verifier();
    const t = this.lire(cle);
    const valeur = Number(t?.valeur ?? 0) - n;
    this.textes.set(cle, { valeur: String(valeur), fin: t?.fin ?? Infinity });
    return valeur;
  };

  expire = async (cle: string, secondes: number): Promise<number> => {
    this.verifier();
    const t = this.lire(cle);
    if (!t) return 0;
    t.fin = Date.now() + secondes * 1000;
    return 1;
  };

  zrem = async (cle: string, membre: string): Promise<number> => {
    this.verifier();
    const avant = this.ensembles.get(cle) ?? [];
    const apres = avant.filter((e) => e.membre !== membre);
    this.ensembles.set(cle, apres);
    return avant.length - apres.length;
  };

  pipeline = () => {
    const file: Array<() => unknown> = [];
    const tri = (cle: string) =>
      (this.ensembles.get(cle) ?? []).slice().sort((a, b) => a.score - b.score);
    const chaine = {
      zremrangebyscore: (cle: string, _min: number, max: number) => {
        file.push(() =>
          this.ensembles.set(
            cle,
            tri(cle).filter((e) => e.score > max),
          ),
        );
        return chaine;
      },
      zremrangebyrank: (cle: string, debut: number, fin: number) => {
        file.push(() => {
          const l = tri(cle);
          const borne = fin < 0 ? l.length + fin : fin;
          this.ensembles.set(
            cle,
            l.filter((_, i) => i < debut || i > borne),
          );
        });
        return chaine;
      },
      zadd: (cle: string, score: number, membre: string) => {
        file.push(() => this.ensembles.set(cle, [...tri(cle), { score, membre }]));
        return chaine;
      },
      zcard: (cle: string) => {
        file.push(() => tri(cle).length);
        return chaine;
      },
      pexpire: () => {
        file.push(() => 1);
        return chaine;
      },
      exec: async (): Promise<Array<[null, unknown]>> => {
        this.verifier();
        return file.map((f) => [null, f()]);
      },
    };
    return chaine;
  };
}
