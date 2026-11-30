import { totauxDocument } from "./voltis/types";
import { todayISO, addDaysISO, formatEUR, formatDate } from "./voltis/format";
export const followLabels = {
  devis: "Devis",
  facture: "Facture",
  avis: "Avis client",
  recommandation: "Recommandation",
};
export function remaining(doc) {
  const t = totauxDocument(
    doc.lignes,
    doc.tax !== "" && doc.tax !== "exonere",
    Number(doc.tax) || 0,
  );
  return Math.max(
    0,
    Math.round(
      (t.totalTTC -
        (Number(doc.acompteVerse) || 0) -
        (doc.payments || []).reduce((s, p) => s + p.amount, 0)) *
        100,
    ) / 100,
  );
}
export function reminderTasks(data, date = todayISO()) {
  const tasks = [];
  for (const d of data.docs) {
    let due;
    if (d.kind === "devis" && d.statut === "envoye")
      due = addDaysISO(d.sentOn || d.dateCreation, 7);
    else if (
      d.kind === "facture" &&
      d.statut === "envoyee" &&
      d.subtype !== "avoir" &&
      d.dateEcheance &&
      remaining(d) > 0 &&
      !data.docs.some((c) => c.creditOf === d.id && c.statut !== "brouillon")
    )
      due = addDaysISO(d.dateEcheance, 1);
    else continue;
    const id = d.kind + "-" + d.id,
      record = (data.followups || []).find((x) => x.id === id);
    if (record?.paused) continue;
    const next = record?.next || due;
    tasks.push({
      id,
      type: d.kind,
      source: d,
      record,
      next,
      due: next <= date,
      client:
        d.snapshot?.client || data.clients.find((x) => x.id === d.clientId),
      job: data.jobs.find((x) => x.id === d.jobId),
    });
  }
  return tasks.sort((a, b) => a.next.localeCompare(b.next));
}
export function afterTask(type, report, job, data) {
  const id = type + "-" + report.id;
  return {
    id,
    type,
    source: report,
    client:
      report.delivery?.client ||
      data.clients.find((x) => x.id === job.clientId),
    job,
    record: (data.followups || []).find((x) => x.id === id),
  };
}
export function messageDraft(task, settings) {
  const { type, source, client, job } = task;
  const intro = "Bonjour" + (client?.nom ? " " + client.nom : "") + ",\n\n";
  const signature = "\n\nOlimpio De Azevedo\nOlimp’Toitures";
  const contact = [
    settings.entreprise.telephone,
    settings.entreprise.email,
    [
      settings.entreprise.adresse,
      settings.entreprise.codePostal,
      settings.entreprise.ville,
    ]
      .filter(Boolean)
      .join(" "),
  ]
    .filter(Boolean)
    .join("\n");
  const subject = {
    devis: "Suivi de votre devis " + source.numero,
    facture: "Suivi du règlement de la facture " + source.numero,
    avis: "Votre avis après notre intervention",
    recommandation: "Les coordonnées d’Olimp’Toitures",
  }[type];
  const text = {
    devis:
      "Je reviens vers vous au sujet du devis " +
      source.numero +
      " pour " +
      job.title +
      ". Souhaitez-vous une précision sur les travaux ou un échange sur la suite à donner ?",
    facture:
      "Sauf erreur de ma part, le solde de la facture " +
      source.numero +
      " pour " +
      job.title +
      " s’élève à " +
      (type === "facture" ? formatEUR(remaining(source)) : "") +
      ". L’échéance indiquée est le " +
      formatDate(source.dateEcheance) +
      ". Pourriez-vous me confirmer votre règlement ? Si vous venez de l’effectuer, merci de me l’indiquer.",
    avis:
      "Merci de nous avoir confié les travaux de " +
      job.title +
      ". Votre retour sur notre intervention est le bienvenu." +
      (settings.review?.startsWith("https://")
        ? " Vous pouvez le partager ici : " + settings.review
        : " Vous pouvez répondre directement à ce message."),
    recommandation:
      "Si quelqu’un de votre entourage cherche un couvreur dans le Forez, vous pouvez lui transmettre mes coordonnées. Merci pour votre confiance.\n\n" +
      contact,
  }[type];
  return { subject, text: intro + text + signature };
}
