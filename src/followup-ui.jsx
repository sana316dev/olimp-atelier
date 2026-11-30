import React, { useState } from "react";
import {
  Bell,
  CalendarDays,
  Check,
  Copy,
  Mail,
  MessagesSquare,
  Star,
  UserRoundPlus,
  Eye,
  Printer,
} from "lucide-react";
import { Button, Field, Section, Empty, Modal } from "./ui";
import { reminderTasks, messageDraft, remaining, afterTask } from "./followup";
import { put, today, uid, euro, dateFr } from "./model";
import { addDaysISO } from "./voltis/format";
import { referralFile, reportPrintFile, safeReview } from "./document-files";
import { PdfPreview } from "./pdf-preview";
export function MessageEditor({ task, data, save, close }) {
  const original = messageDraft(task, data.settings),
    record = (data.followups || []).find((x) => x.id === task.id) || {
      id: task.id,
      history: [],
    };
  const finance = ["devis", "facture"].includes(task.type),
    [text, T] = useState(record.draft ?? original.text),
    [subject, S] = useState(record.subject ?? original.subject),
    [channel, C] = useState(record.channel || "E-mail"),
    [next, N] = useState(record.next || task.next || today()),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  async function write(action) {
    if (busy) return;
    B(true);
    try {
      if (!text.trim() || !subject.trim())
        throw Error("Renseigne un objet et un message.");
      if (action === "plan" && !next)
        throw Error("Choisis la date de relance.");
      const updated = { ...record, draft: text, subject, channel };
      if (action === "sent") {
        updated.history = [
          { id: uid(), date: today(), text, subject, channel },
          ...(record.history || []),
        ];
        if (finance) updated.next = addDaysISO(today(), 7);
      } else if (action === "plan") updated.next = next;
      await save({ ...data, followups: put(data.followups || [], updated) });
      if (action === "sent" || action === "plan") close();
      else M("Brouillon enregistré.");
    } catch (ex) {
      M(ex.message);
    } finally {
      B(false);
    }
  }
  const phone = task.client?.telephone?.replace(/[^+\d]/g, "") || "",
    email = task.client?.email || "";
  return (
    <Modal
      title={
        finance
          ? "Relancer le " + (task.type === "devis" ? "devis" : "règlement")
          : task.type === "avis"
            ? "Demander un avis"
            : "Demander une recommandation"
      }
      close={close}
    >
      <div className="form-body">
        <div className="recipient">
          <span>{task.client?.nom || "Client"}</span>
          <small>
            {task.job.title}
            {finance ? " · " + task.source.numero : ""}
          </small>
        </div>
        <Field
          label="Canal"
          value={channel}
          options={["E-mail", "SMS", "Téléphone"]}
          onChange={C}
        />
        <Field label="Objet" value={subject} onChange={S} />
        <Field
          label="Message à transmettre"
          area
          rows="7"
          value={text}
          onChange={T}
        />
        <div className="actions">
          {channel === "E-mail" && (
            <a
              className="btn"
              href={
                "mailto:" +
                encodeURIComponent(email) +
                "?subject=" +
                encodeURIComponent(subject) +
                "&body=" +
                encodeURIComponent(text)
              }
            >
              <Mail size={16} /> Préparer l’e-mail
            </a>
          )}
          {channel === "SMS" && (
            <a
              className="btn"
              href={"sms:" + phone + "?body=" + encodeURIComponent(text)}
            >
              <MessagesSquare size={16} /> Préparer le SMS
            </a>
          )}
          {channel === "Téléphone" && phone && (
            <a className="btn" href={"tel:" + phone}>
              Appeler le client
            </a>
          )}
          <Button
            icon={Copy}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text);
                M("Message copié.");
              } catch {
                M("Sélectionne le texte dans le champ pour le copier.");
              }
            }}
          >
            Copier
          </Button>
          <Button disabled={busy} onClick={() => write("draft")}>
            Enregistrer le message
          </Button>
        </div>
        <Button
          variant="primary"
          icon={Check}
          disabled={busy}
          onClick={() => write("sent")}
        >
          {channel === "Téléphone"
            ? "Consigner l’appel"
            : "Marquer comme envoyé"}
        </Button>
        {finance && (
          <div className="tools">
            <Field
              label="Date de la prochaine relance"
              type="date"
              value={next}
              onChange={N}
            />
            <Button
              icon={CalendarDays}
              disabled={busy}
              onClick={() => write("plan")}
            >
              Planifier
            </Button>
          </div>
        )}
        {!!record.history?.length && (
          <div className="history">
            <h3>Historique</h3>
            {record.history.map((entry) => (
              <details key={entry.id}>
                <summary>
                  {dateFr(entry.date)} · {entry.channel}
                </summary>
                <p className="preline">{entry.text}</p>
              </details>
            ))}
          </div>
        )}
        {msg && (
          <p role="status" className="notice">
            {msg}
          </p>
        )}
      </div>
    </Modal>
  );
}
export function Reminders({ data, onOpen, openDoc }) {
  const [filter, F] = useState("À relancer"),
    all = reminderTasks(data),
    tasks = all.filter(
      (t) => filter === "Tous" || (filter === "À relancer" ? t.due : !t.due),
    );
  return (
    <>
      <div className="tabs">
        {["À relancer", "À venir", "Tous"].map((t) => (
          <button
            className={filter === t ? "chosen" : ""}
            key={t}
            onClick={() => F(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <Section title="Suivi commercial">
        {tasks.length ? (
          tasks.map((t) => (
            <div className="task" key={t.id}>
              <span
                className={
                  "app-icon " + (t.type === "devis" ? "blue" : "green")
                }
              >
                <Bell size={18} />
              </span>
              <div className="grow">
                <b>
                  {t.client?.nom} · {t.source.numero}
                </b>
                <small>
                  {t.job.title} · {dateFr(t.next)}
                  {t.type === "facture"
                    ? " · " + euro(remaining(t.source)) + " à encaisser"
                    : ""}
                </small>
                {t.record?.history?.[0] && (
                  <small>
                    Dernier contact le {dateFr(t.record.history[0].date)}
                  </small>
                )}
              </div>
              <Button variant="subtle" onClick={() => openDoc(t.source)}>
                Document
              </Button>
              <Button onClick={() => onOpen(t)}>Relancer</Button>
            </div>
          ))
        ) : (
          <Empty>Aucune relance dans cette liste.</Empty>
        )}
      </Section>
    </>
  );
}
export function Aftercare({ r, job, data, example, onOpen }) {
  const [preview, P] = useState(null);
  return (
    <section className="aftercare">
      <h3>Avis et recommandations</h3>
      <p>
        À remettre avec le rapport ou à envoyer au client après les travaux.
      </p>
      <div className="actions">
        <Button
          icon={Eye}
          onClick={() =>
            P({
              name: "Après votre chantier",
              make: () =>
                referralFile(
                  r.delivery?.contactSettings || data.settings,
                  { title: r.delivery?.title || job.title },
                  example,
                ),
            })
          }
        >
          Aperçu du feuillet client
        </Button>
        {r.type === "Fin de travaux" && (
          <Button
            icon={Printer}
            onClick={() =>
              P({
                name:
                  "Rapport et feuillet · " + (r.delivery?.title || job.title),
                make: () => reportPrintFile(r, data, job, example),
              })
            }
          >
            Rapport et feuillet à imprimer
          </Button>
        )}
      </div>
      {!r.delivery && !safeReview(data.settings.review) && (
        <p>
          Pour ajouter le QR code d’avis au feuillet, renseigne le lien de ta
          fiche Google dans Réglages.
        </p>
      )}
      {r.remis &&
        ["avis", "recommandation"].map((type) => {
          const task = afterTask(type, r, job, data),
            Icon = type === "avis" ? Star : UserRoundPlus;
          return (
            <div className="task" key={type}>
              <span
                className={"app-icon " + (type === "avis" ? "amber" : "purple")}
              >
                <Icon size={17} />
              </span>
              <div className="grow">
                <b>
                  {type === "avis"
                    ? "Avis sur l’intervention"
                    : "Recommandation à un proche"}
                </b>
                <small>
                  {task.record?.history?.[0]
                    ? "Dernière demande le " +
                      dateFr(task.record.history[0].date)
                    : type === "avis"
                      ? data.settings.review
                        ? "Lien Google renseigné"
                        : "Retour par réponse au message"
                      : "Coordonnées à transmettre"}
                </small>
              </div>
              <Button onClick={() => onOpen(task)}>
                Préparer{" "}
                {type === "avis" ? "la demande d’avis" : "la recommandation"}
              </Button>
            </div>
          );
        })}
      {preview && (
        <PdfPreview
          name={preview.name}
          make={preview.make}
          close={() => P(null)}
        />
      )}
    </section>
  );
}
