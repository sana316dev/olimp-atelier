import React, { useState } from "react";
import {
  Bell,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Hammer,
  MapPin,
  Plus,
} from "lucide-react";
import { Field, Button, Modal, Section } from "./ui";
import { today, uid, put } from "./model";
import { reminderTasks } from "./followup";
import { FieldTools } from "./field-tools";
const kinds = {
  visite: { name: "Visite", icon: MapPin },
  devis: { name: "Devis", icon: ClipboardList },
  relance: { name: "Relance", icon: Bell },
  chantier: { name: "Chantier", icon: Hammer },
  autre: { name: "Rendez-vous", icon: CalendarDays },
};
const localDay = (d) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
function EditAppointment({ initial, data, save, done }) {
  const [v, set] = useState(initial),
    [err, E] = useState(""),
    [busy, B] = useState(false);
  const change = (key, value) => set({ ...v, [key]: value });
  const wasSaved = initial.saved;
  async function changeList(remove) {
    if (busy) return;
    B(true);
    E("");
    try {
      const existing = data.appointments || [];
      if (wasSaved && existing.find((x) => x.id === v.id) !== initial)
        throw Error("Ce rendez-vous a changé. Rouvre sa dernière version.");
      await save({
        ...data,
        appointments: remove
          ? existing.filter((x) => x.id !== v.id)
          : put(existing, { ...v, saved: true }),
      });
      done(v.date);
    } catch (ex) {
      E(ex.message);
    } finally {
      B(false);
    }
  }
  return (
    <Modal
      title={wasSaved ? "Modifier le rendez-vous" : "Ajouter au calendrier"}
      close={() => done()}
      dirty={v !== initial}
    >
      <form
        className="form-body"
        onSubmit={(e) => {
          e.preventDefault();
          changeList(false);
        }}
      >
        <Field
          required
          label="Intitulé"
          value={v.title}
          onChange={(x) => change("title", x)}
        />
        <Field
          label="Catégorie"
          options={Object.entries(kinds).map(([k, kind]) => [k, kind.name])}
          value={v.kind}
          onChange={(x) => change("kind", x)}
        />
        <div className="pair">
          <Field
            required
            label="Jour"
            type="date"
            value={v.date}
            onChange={(x) => change("date", x)}
          />
          <Field
            label="Heure (facultative)"
            type="time"
            value={v.time}
            onChange={(x) => change("time", x)}
          />
        </div>
        <Field
          label="Chantier associé"
          options={[["", "Aucun"], ...data.jobs.map((j) => [j.id, j.title])]}
          value={v.jobId}
          onChange={(x) => change("jobId", x)}
        />
        <div className="actions">
          <Button type="submit" variant="primary" disabled={busy}>
            Enregistrer le rendez-vous
          </Button>
          {wasSaved && (
            <Button
              disabled={busy}
              type="button"
              onClick={() => {
                if (confirm("Supprimer ce rendez-vous ?")) changeList(true);
              }}
            >
              Supprimer le rendez-vous
            </Button>
          )}
        </div>
        {err && <p role="alert">{err}</p>}
      </form>
    </Modal>
  );
}
export function Planning({ data, save, openJob, onTask }) {
  const [day, setDay] = useState(today),
    [edit, setEdit] = useState(null);
  const now = new Date(day + "T12:00:00");
  const year = now.getFullYear(),
    month = now.getMonth();
  const dayDate = (d) => new Date(year, month, d, 12);
  const monthName = now.toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
  });
  const first = (dayDate(1).getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  const appointments = data.appointments || [];
  const events = [
    ...appointments.map((a) => ({ ...a, run: () => setEdit(a) })),
    ...data.jobs
      .filter((j) => j.date)
      .map((j) => ({
        id: "job-" + j.id,
        date: j.date,
        kind: "visite",
        title: j.title,
        run: () => openJob(j.id),
      })),
    ...reminderTasks(data).map((t) => ({
      id: "follow-" + t.id,
      date: t.next,
      kind: "relance",
      title: t.source.numero + " · " + (t.job?.title || "Relance"),
      run: () => onTask(t),
    })),
  ];
  const onDay = events
    .filter((e) => e.date === day)
    .sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  return (
    <div className="planning-layout">
      <Section
        title="Calendrier"
        action={
          <Button
            icon={Plus}
            onClick={() =>
              setEdit({
                id: uid(),
                title: "",
                kind: "visite",
                date: day,
                time: "",
                jobId: "",
              })
            }
          >
            Ajouter
          </Button>
        }
      >
        <div className="month-nav">
          <button
            type="button"
            aria-label="Mois précédent"
            onClick={() => setDay(localDay(new Date(year, month - 1, 1, 12)))}
          >
            <ChevronLeft />
          </button>
          <b aria-live="polite">{monthName}</b>
          <button
            type="button"
            aria-label="Mois suivant"
            onClick={() => setDay(localDay(new Date(year, month + 1, 1, 12)))}
          >
            <ChevronRight />
          </button>
          <Button onClick={() => setDay(today())}>Aujourd’hui</Button>
        </div>
        <div className="month-grid">
          {["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"].map((d) => (
            <small key={d}>{d}</small>
          ))}
          {Array.from({ length: first }, (_, i) => (
            <span key={"space" + i} />
          ))}
          {Array.from({ length: count }, (_, i) => {
            const date = localDay(dayDate(i + 1));
            const current = events.filter((e) => e.date === date);
            const labels = [...new Set(current.map((e) => e.kind))];
            return (
              <button
                key={date}
                type="button"
                aria-pressed={date === day}
                aria-label={date + " · " + current.length + " rendez-vous"}
                onClick={() => setDay(date)}
              >
                <b>{i + 1}</b>
                <span>
                  {labels.map((k) => {
                    const Icon = kinds[k].icon;
                    return (
                      <Icon
                        aria-hidden="true"
                        key={k}
                        className={"event-" + k}
                        size={11}
                      />
                    );
                  })}
                </span>
              </button>
            );
          })}
        </div>
        <div className="day-list">
          <h3>
            {now.toLocaleDateString("fr-FR", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </h3>
          {onDay.length === 0 && <p>Aucun rendez-vous prévu.</p>}
          {onDay.map((ev) => {
            const Icon = kinds[ev.kind].icon;
            return (
              <button key={ev.id} type="button" onClick={ev.run}>
                <Icon className={"event-" + ev.kind} />
                <span>
                  <small>
                    {kinds[ev.kind].name}
                    {ev.time ? " · " + ev.time : ""}
                  </small>
                  <b>{ev.title}</b>
                </span>
              </button>
            );
          })}
        </div>
      </Section>
      <FieldTools seuils={data.settings?.meteo} />
      {edit && (
        <EditAppointment
          initial={edit}
          data={data}
          save={save}
          done={(date) => {
            setEdit(null);
            if (date) setDay(date);
          }}
        />
      )}
    </div>
  );
}
