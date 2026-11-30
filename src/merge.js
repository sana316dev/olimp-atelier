// Les pièces jointes font partie du rapport. Deux modifications du même rapport
// demandent une décision explicite. Les documents indépendants se combinent.
export function mergeRecords(base, left, right) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function choose(b, l, r, label) {
    if (same(l, r) || same(b, r)) return l;
    if (same(b, l)) return r;
    throw Error(
      "Conflit sur " +
        label +
        ". Exporte ta copie locale avant de reprendre la version du serveur.",
    );
  }
  const result = { schema: 1 };
  for (const field of [
    "clients",
    "jobs",
    "docs",
    "reports",
    "catalog",
    "templates",
    "followups",
    "photos",
    "proReports",
    "appointments",
  ]) {
    const indexes = [base, left, right].map(
      (d) => new Map((d[field] || []).map((x) => [x.id, x])),
    );
    const ids = new Set([...indexes[1].keys(), ...indexes[2].keys()]);
    result[field] = [...ids]
      .map((id) =>
        choose(
          ...indexes.map((i) => i.get(id)),
          indexes[1].get(id)?.title ||
            indexes[1].get(id)?.numero ||
            indexes[1].get(id)?.nom ||
            field,
        ),
      )
      .filter(Boolean);
  }
  result.settings = choose(
    base.settings,
    left.settings,
    right.settings,
    "les réglages",
  );
  return result;
}
