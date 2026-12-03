import React, { useRef, useState, type ReactNode } from "react";
import {
  CalendarDays,
  CalendarClock,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Clock3,
  ListFilter,
  Music2,
  Plus,
  Radio,
  Users,
  UserRound,
  StickyNote,
  Pencil,
  MoreHorizontal,
  Check,
} from "lucide-react";
import { mergeClassicService } from "./culto-bridge";
import {
  dateKey,
  fold,
  matches,
  mondayFirst,
  songIndex,
  weekdays,
  weeklyOrder,
  type Desk,
  type Entry,
  type Service,
} from "./model";
import type { LiveState } from "./church-model";
import { Dialog } from "./dialog";
import { timeLabel } from "./Plans";
import { SectionHeading } from "./SectionHeading";
import { suggestedServices, WeeklySchedule } from "./WeeklySchedule";

type Props = {
  desk: Desk;
  services: Service[];
  name: string;
  administrator?: string;
  editable: boolean;
  projectable: boolean;
  live?: LiveState | null;
  selected?: Service;
  select: (id: string) => void;
  open: (service: Service, entry: Entry) => void;
  openPlan: (service: Service) => void;
  openStage: (service: Service, entry?: Entry) => void;
  edit: (service?: Service) => void;
  save: (services: Service[]) => Promise<void>;
  cue?: (serviceId: string, entryId: string, fragment: number) => Promise<void>;
};
const dates = new Intl.DateTimeFormat("es-CO", {
  weekday: "short",
  day: "numeric",
  month: "long",
});
const weekday = new Intl.DateTimeFormat("es-CO", { weekday: "short" });
const month = new Intl.DateTimeFormat("es-CO", { month: "short" });
const dateValue = (date: string) => new Date(date + "T12:00:00");
const simple = (value: string) => value.replace(/\.$/, "").toUpperCase();
const numberOfSongs = (count: number) =>
  count + (count === 1 ? " canción" : " canciones");

function Status({ published }: { published: boolean }) {
  return (
    <span className={"schedule-pill " + (published ? "green" : "quiet")}>
      {published ? <Check /> : <Pencil />}
      {published ? "Publicado" : "Borrador"}
    </span>
  );
}

function Section({
  title,
  icon,
  action,
  children,
}: {
  title: ReactNode;
  icon: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = React.useId();
  return (
    <section className={"schedule-panel" + (expanded ? " expanded" : "")}>
      <div className="schedule-panel-header">
        <h2>
          {icon}
          {title}
        </h2>
        {action}
      </div>
      <button
        className="schedule-panel-toggle"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded(!expanded)}
      >
        {icon}
        <strong>{title}</strong>
        <ChevronRight className="schedule-chevron" />
      </button>
      <div id={id} className="schedule-panel-body">
        {children}
      </div>
    </section>
  );
}

export function ChurchSchedule({
  desk,
  services,
  name,
  administrator,
  editable,
  projectable,
  live,
  selected: service,
  select,
  open,
  openPlan,
  openStage,
  edit,
  save,
  cue,
}: Props) {
  const [agenda, setAgenda] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [schedule, setSchedule] = useState<"weekly" | "suggested" | false>(
    false,
  );
  const [picker, setPicker] = useState(false);
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const agendaRef = useRef<HTMLElement>(null);
  const serviceHeading = useRef<HTMLHeadingElement>(null);
  const members = new Map(desk.members.map((member) => [member.id, member]));
  const songs = new Map(desk.songs.map((song) => [song.id, song]));
  const upcoming = services.find(
    (item) => item.published && item.date >= dateKey(),
  );
  const visible = weeklyOrder(
    services.filter(
      (item) =>
        filter === "all" ||
        (filter === "published" && item.published) ||
        (filter === "draft" && !item.published),
    ),
  );
  const week = mondayFirst.map((day) => ({
    day,
    items: visible.filter(
      (item) => (item.culto?.weekday ?? dateValue(item.date).getDay()) === day,
    ),
  }));
  const visibleSongs = desk.songs
    .filter((song) => matches(songIndex(song), fold(song.title), query))
    .slice(0, 40);
  const active =
    service?.entries.find(
      (entry) => live?.serviceId === service.id && live.entryId === entry.id,
    ) ??
    service?.entries[service.culto?.activeIndex ?? 0] ??
    service?.entries[0];
  const team =
    service?.team.flatMap((assignment) => {
      const member = members.get(assignment.memberId);
      return member ? [{ member, status: assignment.status }] : [];
    }) ?? [];
  const rehearsal = service?.rehearsal ? new Date(service.rehearsal) : null;
  const rehearsalDate =
    rehearsal && !Number.isNaN(rehearsal.getTime())
      ? dates.format(rehearsal)
      : service?.culto?.rehearsalLabel || "Por confirmar";
  async function change(action: () => Promise<void>, whenDone?: () => void) {
    setPending(true);
    setError("");
    setMessage("");
    try {
      await action();
      whenDone?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  async function update(ids: string[]) {
    if (!service || !editable) return;
    const raw = desk.services.find((s) => s.id === service.id) ?? service;
    const result = mergeClassicService(raw, { songIds: ids }, songs);
    await save(
      desk.services.map((item) => (item.id === service.id ? result : item)),
    );
  }
  function move(index: number, shift: number) {
    if (!service) return;
    const ids = service.entries.map((entry) => entry.id);
    const next = index + shift;
    if (next < 0 || next >= ids.length) return;
    [ids[index], ids[next]] = [ids[next], ids[index]];
    void change(
      () => update(ids),
      () => setMessage("Orden actualizado."),
    );
  }
  function openRoster() {
    if (service) (editable ? edit : openPlan)(service);
  }
  function openPicker() {
    setQuery("");
    setError("");
    setPicker(true);
  }
  const add = (
    <button className="schedule-add" onClick={openPicker}>
      <Plus /> Añadir
    </button>
  );

  return (
    <div className="schedule-page">
      <SectionHeading
        icon={CalendarDays}
        title="Cultos de la Iglesia"
        description={
          administrator
            ? name + " · Administración: " + administrator
            : "Programa el servicio, elige sus canciones, asigna al equipo y publícalo."
        }
      />

      <div className="quickActions">
        {editable && (
          <>
            <button
              className="primary shortcutPrimary"
              aria-label="Nuevo culto"
              onClick={() => edit()}
            >
              <Plus />
              <span className="desktopLabel">Nuevo culto</span>
              <span className="mobileLabel">Nuevo</span>
            </button>
            <button
              aria-label="Configurar horarios"
              onClick={() => {
                setError("");
                setSchedule("weekly");
              }}
            >
              <CalendarClock />
              <span className="desktopLabel">Configurar horarios</span>
              <span className="mobileLabel">Horarios</span>
            </button>
          </>
        )}
        {service && (
          <>
            <button aria-label="Turnos y asistencia" onClick={openRoster}>
              <Users />
              <span className="desktopLabel">Turnos y asistencia</span>
              <span className="mobileLabel">Turnos</span>
            </button>
            {projectable ? (
              <button
                className="liveButton"
                aria-label="Modo en vivo"
                onClick={() => openStage(service, active)}
              >
                <Radio />
                <span className="desktopLabel">Modo en vivo</span>
                <span className="mobileLabel">En vivo</span>
              </button>
            ) : (
              active && (
                <button onClick={() => open(service, active)}>
                  <Music2 /> Abrir atril
                </button>
              )
            )}
          </>
        )}
      </div>
      {message && (
        <p className="schedule-message" role="status">
          {message}
        </p>
      )}
      {error && !picker && (
        <p className="schedule-message" role="alert">
          {error}
        </p>
      )}
      {editable &&
        !suggestedServices.every((slot) =>
          services.some((service) => service.culto?.weekday === slot.day),
        ) && (
          <aside className="schedule-suggestion" aria-label="Horario sugerido">
            <div className="row">
              {suggestedServices.map(({ day, time }) => (
                <span key={day}>
                  {weekdays[day]} <strong>{timeLabel(time)}</strong>
                </span>
              ))}
            </div>
            <button onClick={() => setSchedule("suggested")}>
              Usar horario sugerido
            </button>
          </aside>
        )}
      <nav className="schedule-week-mobile" aria-label="Días de culto">
        {week.map(({ day, items }) => (
          <button
            key={day}
            type="button"
            onClick={() => {
              setAgenda(true);
              requestAnimationFrame(() =>
                document.getElementById(`cultos-dia-${day}`)?.focus(),
              );
            }}
          >
            {weekdays[day]}
            <small>
              {items.length
                ? items.map((item) => timeLabel(item.time)).join(" · ")
                : "—"}
            </small>
          </button>
        ))}
      </nav>
      <div className="schedule-grid">
        <aside
          className={"schedule-agenda" + (agenda ? " agenda-open" : "")}
          id="cultos-agenda"
          aria-labelledby="cultos-agenda-title"
          ref={agendaRef}
          tabIndex={-1}
        >
          <header>
            <h2 id="cultos-agenda-title">
              <CalendarDays /> Agenda de cultos
            </h2>
            <button
              className="schedule-icon"
              aria-label="Filtrar cultos"
              aria-expanded={filterOpen}
              onClick={() => setFilterOpen(!filterOpen)}
            >
              <ListFilter />
            </button>
          </header>
          {filterOpen && (
            <label>
              Mostrar cultos
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="all">Todos</option>
                <option value="published">Publicados</option>
                <option value="draft">Borradores</option>
              </select>
            </label>
          )}
          <div className="schedule-agenda-list">
            {week.map(({ day, items }) => (
              <section key={day} aria-labelledby={`cultos-dia-${day}`}>
                <h3
                  className="schedule-agenda-day"
                  id={`cultos-dia-${day}`}
                  tabIndex={-1}
                >
                  {weekdays[day]}
                </h3>
                {items.map((item) => {
                  const d = dateValue(item.date);
                  return (
                    <button
                      key={item.id}
                      aria-label={item.name}
                      aria-pressed={item.id === service?.id}
                      className="schedule-agenda-item"
                      onClick={() => {
                        select(item.id);
                        setAgenda(false);
                        setError("");
                        setMessage("");
                        if (agenda) {
                          requestAnimationFrame(() =>
                            serviceHeading.current?.focus(),
                          );
                        }
                      }}
                    >
                      <span className="schedule-date" aria-hidden="true">
                        <span>{simple(weekday.format(d))}</span>
                        <strong>{d.getDate()}</strong>
                        <span>{simple(month.format(d))}</span>
                      </span>
                      <span className="schedule-agenda-title">
                        <strong>{item.name}</strong>
                        <small>{timeLabel(item.time)}</small>
                        {item.culto?.leader && (
                          <small className="agendaLeader">
                            <UserRound /> {item.culto.leader}
                          </small>
                        )}
                        <span className="schedule-badges">
                          {item.culto?.badge && (
                            <span className="schedule-pill purple">
                              {item.culto.badge}
                            </span>
                          )}
                          <Status published={item.published} />
                        </span>
                      </span>
                      <ChevronRight className="schedule-chevron" />
                    </button>
                  );
                })}
              </section>
            ))}
            {!visible.length && (
              <p>
                {services.length
                  ? "No hay cultos con este filtro."
                  : "Aquí aparecerán los cultos cuando se agreguen."}
              </p>
            )}
          </div>
        </aside>

        <div className="schedule-detail">
          {service ? (
            <>
              <div className="schedule-banner">
                {service.id === upcoming?.id && (
                  <span className="schedule-next">
                    <CalendarDays /> Próximo culto
                  </span>
                )}
                <div className="schedule-banner-title">
                  <h2 ref={serviceHeading} tabIndex={-1}>
                    {service.name}
                  </h2>
                  <Status published={service.published} />
                  <details className="schedule-menu banner-menu">
                    <summary aria-label="Acciones del culto">
                      <MoreHorizontal />
                    </summary>
                    <div className="schedule-menu-items">
                      <button onClick={() => openPlan(service)}>
                        Ver repertorio
                      </button>
                      {editable && (
                        <button onClick={() => edit(service)}>
                          Editar culto
                        </button>
                      )}
                    </div>
                  </details>
                </div>
                <div className="schedule-banner-meta">
                  <span>
                    <CalendarDays />
                    {dates.format(dateValue(service.date))}
                  </span>
                  <span>
                    <Clock3 />
                    {timeLabel(service.time)}
                  </span>
                  {service.culto?.badge && (
                    <span className="schedule-category">
                      {service.culto.badge}
                    </span>
                  )}
                </div>
                <button
                  className="schedule-select-mobile"
                  aria-controls="cultos-agenda"
                  aria-expanded={agenda}
                  onClick={() => {
                    setAgenda(!agenda);
                    if (!agenda) {
                      requestAnimationFrame(() => agendaRef.current?.focus());
                    }
                  }}
                >
                  {agenda ? "Cerrar agenda" : "Cambiar culto"}
                  <ChevronRight />
                </button>
              </div>

              <div className="schedule-info">
                <div>
                  <CalendarClock />
                  <div>
                    <strong>Ensayo</strong>
                    <span>{rehearsalDate}</span>
                    {rehearsal && !Number.isNaN(rehearsal.getTime()) && (
                      <span>{timeLabel(rehearsal)}</span>
                    )}
                  </div>
                </div>
                <div>
                  <UserRound />
                  <div>
                    <strong>Líder de alabanza</strong>
                    <span>{service.culto?.leader || "Por asignar"}</span>
                  </div>
                </div>
                <button className="schedule-participants" onClick={openRoster}>
                  <Users />
                  <div>
                    <strong>Participantes</strong>
                    <span>
                      {service.team.length}{" "}
                      {service.team.length === 1 ? "integrante" : "integrantes"}
                    </span>
                  </div>
                </button>
              </div>

              <div className="schedule-columns">
                <Section
                  title={
                    <>
                      Repertorio{" "}
                      <small>({numberOfSongs(service.entries.length)})</small>
                    </>
                  }
                  icon={<Music2 />}
                  action={editable ? add : undefined}
                >
                  {!service.entries.length && (
                    <p>Este culto aún no tiene canciones.</p>
                  )}
                  {service.entries.length > 0 && (
                    <ol className="schedule-songs">
                      {service.entries.map((entry, index) => (
                        <li key={entry.id}>
                          <span className="schedule-song-index">
                            {index + 1}
                          </span>
                          <button
                            className="schedule-song-name"
                            onClick={() => open(service, entry)}
                          >
                            {entry.score.title}
                          </button>
                          <span className="schedule-pill purple">
                            {entry.key}
                          </span>
                          <span className="schedule-tempo">
                            {entry.score.bpm} BPM
                          </span>
                          {editable && (
                            <details className="schedule-menu">
                              <summary
                                aria-label={"Opciones de " + entry.score.title}
                              >
                                <MoreHorizontal />
                              </summary>
                              <div
                                className="schedule-menu-items"
                                onClick={(event) => {
                                  if (
                                    !(event.target as Element).closest("button")
                                  )
                                    return;
                                  const menu =
                                    event.currentTarget.closest("details");
                                  if (menu) {
                                    menu.open = false;
                                    menu.querySelector("summary")?.focus();
                                  }
                                }}
                              >
                                <button
                                  disabled={pending || index === 0}
                                  onClick={() => move(index, -1)}
                                >
                                  <ChevronUp /> Subir en el orden
                                </button>
                                <button
                                  disabled={
                                    pending ||
                                    index === service.entries.length - 1
                                  }
                                  onClick={() => move(index, 1)}
                                >
                                  <ChevronDown /> Bajar en el orden
                                </button>
                                {cue && service.published && (
                                  <button
                                    disabled={pending}
                                    onClick={() =>
                                      void change(
                                        () => cue(service.id, entry.id, 0),
                                        () =>
                                          setMessage(
                                            "Canción marcada para el equipo.",
                                          ),
                                      )
                                    }
                                  >
                                    <Radio /> Enviar en vivo
                                  </button>
                                )}
                                <button
                                  disabled={pending}
                                  onClick={() =>
                                    void change(
                                      () =>
                                        update(
                                          service.entries
                                            .filter((e) => e.id !== entry.id)
                                            .map((e) => e.id),
                                        ),
                                      () =>
                                        setMessage(
                                          "Canción retirada del repertorio.",
                                        ),
                                    )
                                  }
                                >
                                  Quitar del repertorio
                                </button>
                              </div>
                            </details>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                  {editable && <div className="schedule-mobile-add">{add}</div>}
                </Section>
                <div className="schedule-side">
                  <Section
                    title={
                      <>
                        Turnos y equipo <small>({service.team.length})</small>
                      </>
                    }
                    icon={<Users />}
                    action={
                      <button
                        className="schedule-icon"
                        aria-label="Abrir turnos del culto"
                        onClick={openRoster}
                      >
                        <ChevronRight />
                      </button>
                    }
                  >
                    {!team.length && <p>Por ahora no hay turnos asignados.</p>}
                    {team.map(({ member, status }) => (
                      <div className="schedule-person" key={member.id}>
                        <UserRound />
                        <span>
                          <strong>{member.name}</strong>
                          <small>{member.instrument}</small>
                        </span>
                        <span
                          className={
                            "schedule-pill " +
                            (status === "Confirmado" ? "green" : "quiet")
                          }
                        >
                          {status}
                        </span>
                      </div>
                    ))}
                    <button
                      className="schedule-mobile-add"
                      onClick={openRoster}
                    >
                      {editable ? "Gestionar turnos" : "Ver mi participación"}
                    </button>
                  </Section>
                  <Section
                    title="Notas del culto"
                    icon={<StickyNote />}
                    action={
                      editable ? (
                        <button
                          className="schedule-icon"
                          aria-label="Editar notas del culto"
                          onClick={() => edit(service)}
                        >
                          <Pencil />
                        </button>
                      ) : undefined
                    }
                  >
                    <p className="schedule-notes">
                      {service.notes || "Aún no hay notas para este culto."}
                    </p>
                    {editable && (
                      <button
                        className="schedule-mobile-add"
                        onClick={() => edit(service)}
                      >
                        Editar notas del culto
                      </button>
                    )}
                  </Section>
                </div>
              </div>
            </>
          ) : (
            <section className="schedule-empty">
              <CalendarDays />
              <h2>Aún no hay cultos</h2>
              <p>
                {editable
                  ? "Crea el primero para preparar su repertorio y sus turnos."
                  : "Cuando se publique un culto, aparecerá en esta agenda."}
              </p>
            </section>
          )}
        </div>
      </div>
      {picker && service && (
        <Dialog title="Añadir al repertorio" close={() => setPicker(false)}>
          <label>
            Buscar canción
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          {visibleSongs.map((song) => (
            <button
              className="result"
              key={song.id}
              disabled={pending}
              onClick={() =>
                void change(
                  () =>
                    update([
                      ...service.entries.map((entry) => entry.id),
                      song.id,
                    ]),
                  () => {
                    setPicker(false);
                    setMessage("Canción añadida al repertorio.");
                  },
                )
              }
            >
              <strong>{song.title}</strong>
              <small>
                {song.key} · {song.bpm} BPM
              </small>
            </button>
          ))}
          {!visibleSongs.length && (
            <p>No se encontraron canciones en la biblioteca.</p>
          )}
        </Dialog>
      )}
      {schedule && editable && (
        <WeeklySchedule
          desk={desk}
          useSuggestion={schedule === "suggested"}
          close={() => setSchedule(false)}
          save={async (items) => {
            await save(items);
            setMessage("Horarios guardados.");
          }}
        />
      )}
    </div>
  );
}
