import {
  normalise,
  clientBlank,
  jobBlank,
  quoteBlank,
  reportBlank,
  parseClient,
  parseLines,
  put,
  today,
  euro,
} from "./model";
import { addDaysISO, formatDate } from "./voltis/format";
import { reminderTasks, remaining } from "./followup";
const clean = (s) => s.trim().replace(/^[,;:.\s]+|[,;:.\s]+$/g, "");
const tokens = (s) =>
  normalise(s)
    .match(/[a-z0-9]+/g)
    ?.filter(
      (x) =>
        x.length > 1 &&
        ![
          "du",
          "des",
          "la",
          "le",
          "les",
          "de",
          "au",
          "aux",
          "sur",
          "pour",
          "chantier",
          "client",
        ].includes(x),
    ) || [];
export function matches(text, items, label) {
  const words = new Set(tokens(text));
  if (!words.size) return [];
  const ranked = items
    .map((x) => ({
      x,
      score: tokens(label(x)).filter((w) => words.has(w)).length,
    }))
    .filter((o) => o.score)
    .sort((a, b) => b.score - a.score);
  return ranked.filter((e) => e.score === ranked[0]?.score).map((e) => e.x);
}
const dateWords = [
  "dimanche",
  "lundi",
  "mardi",
  "mercredi",
  "jeudi",
  "vendredi",
  "samedi",
];
function dateFrom(text) {
  const s = normalise(text),
    base = today();
  if (s.includes("apres-demain") || s.includes("apres demain"))
    return addDaysISO(base, 2);
  if (s.includes("demain")) return addDaysISO(base, 1);
  if (/aujourd.hui/.test(s)) return base;
  const match = s.match(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/);
  if (match) {
    const d =
      match[3] +
      "-" +
      match[2].padStart(2, "0") +
      "-" +
      match[1].padStart(2, "0");
    return new Date(d + "T12:00Z").toJSON()?.startsWith(d) ? d : null;
  }
  const day = dateWords.findIndex((w) => s.includes(w));
  return day < 0
    ? null
    : addDaysISO(
        base,
        (day - new Date(base + "T12:00:00").getDay() + 7) % 7 || 7,
      );
}
const prefix = /^(?:(?:s.il te pla[iî]t|merci de)\s+)?/i;
const verbs =
  "(?:cr[ée]e(?:r)?|ajout(?:e|er)|note(?:r)?|pr[ée]par(?:e|er)|planifi(?:e|er)|programm(?:e|er)|r[ée]dig(?:e|er)|ouvr(?:e|ir)|affich(?:e|er)|dicte|fais)";
const splitActions = new RegExp(
  "(?:[,;]\\s*|\\s+(?:puis|ensuite|et)\\s+)(?=" + verbs + "\\b)",
  "i",
);
function extractActions(text) {
  return text
    .replace(prefix, "")
    .split(splitActions)
    .map(clean)
    .filter(Boolean);
}
export function prepareCommand(text, data, selected = {}) {
  let phrase = clean(text);
  if (!phrase) throw Error("Dicte une commande ou écris-la.");
  const simple = normalise(phrase);
  if (
    /^(?:lis|quelles? sont|affiche|donne.moi|qu.ai.je).*relances?/.test(simple)
  ) {
    const due = reminderTasks(data).filter((t) => t.due);
    return {
      read: true,
      summary: due.length
        ? due.length +
          " relance" +
          (due.length > 1 ? "s" : "") +
          " à faire. " +
          due
            .slice(0, 3)
            .map(
              (t) =>
                t.client?.nom +
                ", " +
                (t.type === "devis"
                  ? "devis " + t.source.numero
                  : "facture " + euro(remaining(t.source))),
            )
            .join(". ")
        : "Les relances sont à jour.",
      page: "Relances",
    };
  }
  if (
    /^(?:lis|affiche|donne.moi|qu.ai.je).*?(?:visites?|planning|rendez.vous)/.test(
      simple,
    )
  ) {
    const date = dateFrom(phrase) || today(),
      jobs = data.jobs.filter((j) => j.date === date && j.status !== "Terminé");
    return {
      read: true,
      summary:
        "Le " +
        formatDate(date) +
        ", " +
        (jobs.length
          ? jobs.map((j) => j.title + ", " + j.address).join(". ")
          : "aucune visite prévue."),
      page: "Chantiers",
    };
  }
  if (
    /^(?:programme|planifie|prepare)\s+(?:(?:une|la)\s+)?relance/.test(simple)
  ) {
    const tasks = reminderTasks(data);
    const type = /facture/.test(simple)
      ? "facture"
      : /devis/.test(simple)
        ? "devis"
        : null;
    const eligible = tasks.filter((t) => !type || t.type === type);
    const matching = eligible.filter((t) =>
      simple.includes(normalise(t.source.numero)),
    );
    const onJob = matches(text, eligible, (t) => t.job.title);
    const candidates = matching.length
      ? matching
      : onJob.length
        ? onJob
        : eligible;
    const task =
      eligible.find((t) => t.id === selected.taskId) ||
      (candidates.length === 1 ? candidates[0] : null);
    if (!task)
      return {
        choose: "task",
        choices: candidates.map((t) => [
          t.id,
          t.source.numero + " · " + t.job.title,
        ]),
        summary: candidates.length
          ? "Quel document veux-tu relancer ?"
          : "Aucun document à relancer pour cette demande.",
      };
    if (simple.startsWith("prepare"))
      return {
        original: data,
        task,
        summary:
          "Préparer le message de relance pour " +
          task.client.nom +
          ", " +
          task.source.numero +
          ".",
      };
    const date = dateFrom(text);
    if (!date) throw Error("Précise la date de relance.");
    return {
      original: data,
      page: "Relances",
      next: {
        ...data,
        followups: put(data.followups || [], {
          ...task.record,
          id: task.id,
          next: date,
        }),
      },
      summary:
        "Programmer la relance de " +
        task.source.numero +
        " le " +
        formatDate(date) +
        ".",
    };
  }
  const front = phrase.match(
    /^(?:pour|sur)\s+(?:le chantier\s+)?(.+?)(?:[,;:]\s*|\s+(?=(?:ajoute|note|prépare|crée|rédige|programme|planifie|ouvre)\s))/i,
  );
  const tail = phrase.match(/\s+(?:sur|pour) le chantier\s+([^,;]+)$/i);
  const target = front?.[1] || tail?.[1] || "";
  if (front) phrase = phrase.slice(front[0].length);
  else if (tail) phrase = phrase.slice(0, tail.index);
  const actions = extractActions(phrase).map((s) => {
    let m;
    if (
      (m = s.match(
        /^(?:crée|créer|ajoute|ajouter)\s+(?:(?:un|une|le|la|nouveau|nouvelle)\s+)*client[e]?\s+(.+)/i,
      ))
    )
      return { type: "client", value: m[1] };
    if (
      (m = s.match(
        /^(?:crée|créer|ouvre|ajoute)\s+(?:(?:un|nouveau|le)\s+)*chantier\s+(.+)/i,
      )) &&
      !/^ouvre le chantier/i.test(s)
    )
      return { type: "newJob", value: m[1] };
    if (
      (m = s.match(
        /^(?:prépare|crée|rédige|fais|ajoute|dicte)\s+(?:(?:un|le|nouveau)\s+)*devis\s*(?:pour |de |avec |:)?(.*)$/i,
      ))
    )
      return { type: "quote", value: m[1] };
    if (
      (m = s.match(
        /^(?:prépare|crée|rédige|fais|dicte)\s+(?:(?:un|le)\s+)*(?:rapport|diagnostic)\s*(de fin de (?:chantier|travaux)|de fuite)?\s*[,;:]?\s*(.*)/i,
      ))
    )
      return { type: "report", value: m[2], end: !!m[1]?.includes("fin") };
    if (
      (m = s.match(
        /^(?:ajoute(?:r)?\s+(?:une?\s+)?(?:note|constat)|note(?:r)?|dicte une note)\s*[:,-]?\s*(.+)/i,
      ))
    )
      return { type: "note", value: m[1] };
    if (
      /^(?:programme|planifie|ajoute|prévois)\s+.*(?:visite|rendez.vous)/i.test(
        s,
      )
    )
      return { type: "visit", value: s };
    if (
      (m = s.match(
        /^(?:ouvre|affiche)\s+(?:(?:le|mon)\s+)?(?:chantier|dossier)\s*(.*)/i,
      ))
    )
      return { type: "open", value: m[1] };
    throw Error(
      "Commande à préciser : " +
        s +
        ". Tu peux créer un client, un chantier, un devis, un rapport, noter un constat ou programmer une visite.",
    );
  });
  if (
    actions.filter((a) => a.type === "newJob").length > 1 ||
    actions.filter((a) => a.type === "client").length > 1
  )
    throw Error("Traite un client et un nouveau chantier à la fois.");
  const next = { ...data },
    summary = [];
  let client = null,
    job = null;
  const newC = actions.find((a) => a.type === "client"),
    newJ = actions.find((a) => a.type === "newJob");
  if (newC) {
    const fields = parseClient(newC.value);
    if (!fields.nom) throw Error("Précise le nom du client.");
    const exact = data.clients.filter(
      (c) => normalise(c.nom) === normalise(fields.nom),
    );
    if (exact.length)
      throw Error(
        "Ce client existe déjà. Pour un nouveau chantier, précise son nom après « pour le client ».",
      );
    client = { ...clientBlank(), ...fields };
    next.clients = put(data.clients, client);
    summary.push("Créer la fiche de " + client.nom + ".");
  }
  if (newJ) {
    const info = newJ.value.match(
      /^(.*?)(?:\s*,?\s+pour (?:le |la )?client[e]?\s+([^,;]+))?(?:\s*,?\s+(?:adresse|situé à)\s+(.+))?$/i,
    );
    if (!client) {
      const candidates = matches(info[2] || "", data.clients, (c) => c.nom);
      client = selected.clientId
        ? data.clients.find((c) => c.id === selected.clientId)
        : candidates.length === 1
          ? candidates[0]
          : null;
      if (!client)
        return {
          choose: "client",
          choices: data.clients.map((c) => [c.id, c.nom]),
          summary: data.clients.length
            ? "Pour quel client faut-il créer le chantier ?"
            : "Crée le client dans la même commande, puis indique le nom du chantier.",
        };
    }
    job = {
      ...jobBlank(client.id),
      title: clean(info[1]),
      address:
        clean(info[3] || "") ||
        [client.adresse, client.codePostal, client.ville]
          .filter(Boolean)
          .join(" "),
    };
    if (!job.title || !job.address)
      throw Error("Précise le nom du chantier et son adresse.");
    next.jobs = put(data.jobs, job);
    summary.push("Créer le chantier " + job.title + ", " + job.address + ".");
  }
  if (!job && actions.some((a) => !["client", "newJob"].includes(a.type))) {
    const mentioned =
      target || actions.find((a) => a.type === "open")?.value || "";
    const candidates = mentioned
      ? matches(mentioned, data.jobs, (j) => j.title)
      : data.jobs;
    job =
      (!selected.choice && mentioned && candidates.length === 1
        ? candidates[0]
        : null) ||
      ((selected.choice || !mentioned) &&
        selected.jobId &&
        data.jobs.find((j) => j.id === selected.jobId)) ||
      (candidates.length === 1 ? candidates[0] : null);
    if (!job)
      return {
        choose: "job",
        choices: (candidates.length ? candidates : data.jobs).map((j) => [
          j.id,
          j.title,
        ]),
        summary: data.jobs.length
          ? "De quel chantier s’agit-il ?"
          : "Crée d’abord un chantier avec son client et son adresse.",
      };
  }
  if (client && job && client.id !== job.clientId)
    throw Error(
      "Le chantier choisi appartient à un autre client. Précise le nouveau chantier ou dicte les deux dossiers séparément.",
    );
  for (const action of actions) {
    const value = clean(action.value);
    if (action.type === "quote") {
      const q = quoteBlank(job);
      if (!value)
        throw Error("Indique les travaux à chiffrer après « devis ».");
      q.conditions = data.settings.defauts.conditionsPaiement;
      q.lignes = value
        .split(/\s+et\s+|[;\n]/i)
        .filter(Boolean)
        .flatMap((part) => {
          const price = part.match(
            /\s+à\s+(\d+(?:[,.]\d+)?)\s*(?:euros?|€)(?:\s+HT)?/i,
          );
          const parsed = parseLines(
            price ? part.slice(0, price.index) : part,
            data.catalog,
          );
          return parsed.map((l) =>
            price
              ? { ...l, prixUnitaireHT: Number(price[1].replace(",", ".")) }
              : l,
          );
        });
      next.docs = put(next.docs, q);
      summary.push(
        "Préparer un devis pour " +
          job.title +
          " avec " +
          q.lignes
            .map(
              (l) =>
                l.quantite +
                " " +
                l.unite +
                " de " +
                l.designation +
                (l.prixUnitaireHT !== ""
                  ? " à " + euro(Number(l.prixUnitaireHT)) + " HT"
                  : " à chiffrer"),
            )
            .join(" et ") +
          ".",
      );
    } else if (action.type === "report") {
      if (!value) throw Error("Dicte un constat après « rapport ».");
      const r = {
        ...reportBlank(job.id),
        type: action.end ? "Fin de travaux" : "Diagnostic de fuite",
        observations: value,
      };
      next.reports = put(next.reports, r);
      summary.push(
        "Préparer le rapport pour " +
          job.title +
          " avec le constat « " +
          value +
          " ».",
      );
    } else if (action.type === "note" || action.type === "visit") {
      if (action.type === "note") {
        job = { ...job, notes: [job.notes, value].filter(Boolean).join("\n") };
        summary.push("Ajouter à " + job.title + " la note « " + value + " ».");
      } else {
        const date = dateFrom(value);
        if (!date)
          throw Error(
            "Indique demain, un jour de la semaine ou une date en JJ/MM/AAAA.",
          );
        job = { ...job, date };
        summary.push(
          "Programmer la visite de " +
            job.title +
            " le " +
            formatDate(date) +
            ".",
        );
      }
      next.jobs = put(next.jobs, job);
    } else if (action.type === "open")
      summary.push("Ouvrir " + job.title + ".");
  }
  return {
    next,
    jobId: job?.id,
    clientId: client?.id,
    summary: summary.join(" "),
    original: data,
  };
}
