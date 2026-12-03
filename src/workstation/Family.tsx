import React, { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  CalendarCheck,
  Heart,
  HeartHandshake,
  Megaphone,
  MessageSquare,
  Pin,
  Plus,
  Send,
  Trash2,
  Users,
} from "lucide-react";
import { churchApi, ChurchError } from "./church-client";
import {
  canEdit,
  roleLabel,
  type ChurchSummary,
  type CommunityFeed,
  type PrivateNote,
} from "./church-model";
import type { Service } from "./model";
import { Dialog } from "./dialog";
import { dateLabel, timeLabel } from "./Plans";
import { SectionHeading } from "./SectionHeading";
import { Profile } from "./Profile";

export type FamilyTab = "chat" | "notes" | "members" | "shifts";
type Props = {
  tab: FamilyTab;
  selectTab: (tab: FamilyTab) => void;
  unread: number;
  writable: boolean;
  openBilling: () => void;
  church?: ChurchSummary;
  userId?: string;
  services: Service[];
  openService: (s: Service) => void;
  openCenter: (intent?: "join") => void;
  localRoster?: React.ReactNode;
  attendance?: (
    serviceId: string,
    status: "Confirmado" | "No disponible",
  ) => Promise<void>;
};
export function Family({
  tab,
  selectTab,
  unread,
  church,
  userId,
  services,
  openService,
  openCenter,
  writable,
  openBilling,
  attendance,
  localRoster,
}: Props) {
  return (
    <div className="familyPage">
      <SectionHeading
        icon={HeartHandshake}
        title="Mi equipo"
        description={church?.name || "Organiza quién participa en tus cultos."}
      />
      <nav
        className="quickActions familyTabs"
        aria-label="Secciones del equipo"
      >
        <button
          aria-pressed={tab === "members"}
          onClick={() => selectTab("members")}
        >
          <Users /> Integrantes
        </button>
        {church && (
          <button
            aria-pressed={tab === "shifts"}
            onClick={() => selectTab("shifts")}
          >
            <CalendarCheck /> Mis turnos
          </button>
        )}
        {church && (
          <button
            aria-pressed={tab === "chat"}
            onClick={() => selectTab("chat")}
            aria-description={
              unread ? unread + " mensajes sin leer" : undefined
            }
          >
            <MessageSquare /> Chat y anuncios
            {Boolean(unread) && (
              <span className="unreadCount" aria-hidden="true">
                {Math.min(unread, 99)}
              </span>
            )}
          </button>
        )}
        <button
          aria-pressed={tab === "notes"}
          onClick={() => selectTab("notes")}
        >
          <BookOpen /> Mis notas
        </button>
      </nav>
      {!church && (
        <div className="familyJoin">
          <p>Únete a una iglesia para ver sus integrantes, turnos y avisos.</p>
          <button className="primary" onClick={() => openCenter("join")}>
            Unirme con un código
          </button>
        </div>
      )}
      {!church && tab === "members" && localRoster}
      {tab === "notes" ? (
        <Notes openCenter={openCenter} openBilling={openBilling} />
      ) : tab === "shifts" ? (
        <Shifts
          services={services}
          userId={userId!}
          openService={openService}
          attendance={writable ? attendance : undefined}
        />
      ) : (
        church && (
          <Community
            key={church.id}
            church={church}
            userId={userId!}
            services={services}
            openService={openService}
            directory={tab === "members"}
            writable={writable}
            openBilling={openBilling}
            openCenter={openCenter}
          />
        )
      )}
    </div>
  );
}

function Shifts({
  services,
  userId,
  openService,
  attendance,
}: {
  services: Service[];
  userId: string;
  openService: (s: Service) => void;
  attendance?: Props["attendance"];
}) {
  const [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const mine = services.flatMap((service) => {
    const assignment = service.team.find((row) => row.memberId === userId);
    return service.published && assignment ? [{ service, assignment }] : [];
  });
  async function answer(
    serviceId: string,
    status: "Confirmado" | "No disponible",
  ) {
    if (!attendance) return;
    setBusy(serviceId);
    setError("");
    try {
      await attendance(serviceId, status);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  return (
    <section className="familyPanel">
      <h2>
        <CalendarCheck /> Mis turnos de servicio
      </h2>
      {error && <p role="alert">{error}</p>}
      {!mine.length && (
        <p>Cuando te asignen un culto publicado, aparecerá aquí.</p>
      )}
      {mine.map(({ service, assignment }) => (
        <article className="familyMessage familyShift" key={service.id}>
          <div className="sectionHead">
            <h3>{service.name}</h3>
            <span
              className="pill"
              data-confirmed={assignment.status === "Confirmado"}
            >
              {assignment.status}
            </span>
          </div>
          <p>
            {dateLabel(service.date)} · {timeLabel(service.time)}
          </p>
          <div className="familyShiftActions">
            <button onClick={() => openService(service)}>
              <BookOpen /> Ver repertorio
            </button>
            {attendance && (
              <>
                <button
                  className="primary"
                  disabled={!!busy || assignment.status === "Confirmado"}
                  onClick={() => void answer(service.id, "Confirmado")}
                >
                  Confirmar asistencia
                </button>
                <button
                  disabled={!!busy || assignment.status === "No disponible"}
                  onClick={() => void answer(service.id, "No disponible")}
                >
                  No estoy disponible
                </button>
              </>
            )}
          </div>
        </article>
      ))}
    </section>
  );
}

function Community({
  church,
  userId,
  services,
  openService,
  directory,
  writable,
  openBilling,
  openCenter,
}: {
  writable: boolean;
  openBilling: () => void;
  openCenter: () => void;
  church: ChurchSummary;
  userId: string;
  services: Service[];
  openService: (s: Service) => void;
  directory: boolean;
}) {
  const [feed, setFeed] = useState<CommunityFeed>(),
    [history, setHistory] = useState<CommunityFeed["messages"]>([]);
  const [body, setBody] = useState(""),
    [kind, setKind] = useState<"message" | "announcement">("message"),
    [service, setService] = useState("");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState("");
  const latestRequest = useRef(0);
  const zone = useRef<HTMLDivElement>(null);
  const seen = useRef(0);
  const churchId = church.id;
  async function reload() {
    const version = ++latestRequest.current;
    try {
      const data = await churchApi.community(churchId);
      if (version !== latestRequest.current) return;
      setFeed(data);
      setError("");
    } catch (error) {
      if (version === latestRequest.current) setError((error as Error).message);
    }
  }
  useEffect(() => {
    void reload();
    const stream = churchApi.events(churchId);
    stream.addEventListener("refresh", reload);
    return () => {
      latestRequest.current++;
      stream.close();
    };
  }, [churchId]);
  useEffect(() => {
    const seq = feed?.messages.at(-1)?.sequence;
    if (!directory && seq && seq > seen.current) {
      seen.current = seq;
      void churchApi.seen(churchId, seq).catch(() => {
        seen.current = 0;
      });
    }
  }, [feed, directory, churchId]);
  useEffect(() => {
    const box = zone.current;
    if (box && !history.length) box.scrollTop = box.scrollHeight;
  }, [feed, history.length, directory]);
  async function act(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      await reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const editable = canEdit(church.role);
  if (directory)
    return (
      <section className="familyPanel">
        <h2>
          <Users /> Integrantes de {church.name}
        </h2>
        {error && <p role="alert">{error}</p>}
        <div className="familyDirectoryActions">
          <Profile onSaved={reload} />
          {church.role === "owner" && (
            <button className="primary" onClick={openCenter}>
              Invitar al equipo
            </button>
          )}
        </div>
        {!feed && !error && <p role="status">Cargando integrantes…</p>}
        {feed &&
          [
            { title: "Administración", roles: ["owner"] },
            { title: "Alabanza y ensayo", roles: ["director", "musician"] },
            { title: "Equipo audiovisual", roles: ["operator"] },
          ].map((group) => {
            const people = feed.members.filter((member) =>
              group.roles.includes(member.role),
            );
            return (
              <section className="familyGroup" key={group.title}>
                <h3 className="eyebrow">{group.title}</h3>
                {people.length ? (
                  <div className="familyDirectory">
                    {people.map((m) => (
                      <div className="familyMember" key={m.id}>
                        <span className="familyAvatar">
                          {m.hasPhoto ? (
                            <img
                              src={
                                "/api/church/churches/" +
                                churchId +
                                "/photos/" +
                                m.id +
                                "?v=" +
                                m.photoVersion
                              }
                              alt=""
                            />
                          ) : (
                            m.name[0]?.toUpperCase()
                          )}
                        </span>
                        <div>
                          <strong>
                            {m.name}
                            {m.id === userId ? " · Tú" : ""}
                          </strong>
                          <small>
                            {roleLabel[m.role]}
                            {m.instrument ? " · " + m.instrument : ""}
                          </small>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p>Aún no hay integrantes asignados.</p>
                )}
              </section>
            );
          })}
      </section>
    );
  const messages = [
    ...new Map(
      [...history, ...(feed?.messages || [])].map((message) => [
        message.id,
        message,
      ]),
    ).values(),
  ];
  return (
    <section className="familyPanel familyFeed">
      <h2>
        <MessageSquare /> Chat y anuncios
      </h2>
      {error && (
        <p className="message" role="alert">
          {error}
        </p>
      )}
      {!feed && !error && <p role="status">Cargando mensajes…</p>}
      {feed && !messages.length && (
        <p>Comparte una indicación de ensayo o saluda al equipo.</p>
      )}
      {messages.length >= 50 && (
        <button
          disabled={busy}
          onClick={() =>
            void act(async () => {
              const older = await churchApi.community(
                churchId,
                messages[0].sequence,
              );
              setHistory((existing) => [
                ...older.messages,
                ...existing,
                ...(feed?.messages || []),
              ]);
            })
          }
        >
          Cargar mensajes anteriores
        </button>
      )}
      <div className="messageList" ref={zone}>
        {messages.map((m) => {
          const attached = services.find((s) => s.id === m.serviceId);
          return (
            <article
              className={
                "familyMessage " +
                (m.kind === "announcement" ? "announcement" : "")
              }
              key={m.id}
            >
              <header>
                <span className="familyAvatar">
                  {m.authorName[0]?.toUpperCase()}
                </span>
                <div>
                  <strong>{m.authorName}</strong>
                  <small>
                    {m.instrument ||
                      new Date(m.created).toLocaleString("es-CO", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                  </small>
                </div>
                {m.kind === "announcement" && (
                  <span className="pill">
                    <Megaphone /> Anuncio
                  </span>
                )}
              </header>
              <p>{m.body}</p>
              {attached && (
                <button onClick={() => openService(attached)}>
                  <BookOpen /> {attached.name}
                </button>
              )}
              <div className="messageActions">
                <button
                  aria-label={m.liked ? "Quitar me gusta" : "Me gusta"}
                  aria-pressed={m.liked}
                  disabled={busy || !writable}
                  onClick={() =>
                    void act(() => churchApi.react(churchId, m.id, !m.liked))
                  }
                >
                  <Heart fill={m.liked ? "currentColor" : "none"} />{" "}
                  {m.likes || ""}
                </button>
                {(m.authorId === userId || church.role === "owner") &&
                  (confirm === m.id ? (
                    <>
                      <button
                        onClick={() =>
                          void act(async () => {
                            await churchApi.removeMessage(churchId, m.id);
                            setHistory((h) => h.filter((v) => v.id !== m.id));
                            setConfirm("");
                          })
                        }
                      >
                        Eliminar mensaje
                      </button>
                      <button onClick={() => setConfirm("")}>Cancelar</button>
                    </>
                  ) : (
                    <button
                      aria-label="Retirar mensaje"
                      onClick={() => setConfirm(m.id)}
                    >
                      <Trash2 />
                    </button>
                  ))}
              </div>
            </article>
          );
        })}
      </div>
      {writable ? (
        <form
          className="familyComposer"
          onSubmit={(e) => {
            e.preventDefault();
            if (!body.trim()) return;
            void act(async () => {
              await churchApi.post(churchId, {
                body: body.trim(),
                kind: editable ? kind : "message",
                serviceId: service || undefined,
              });
              setBody("");
              setService("");
            });
          }}
        >
          <label>
            {editable && kind === "announcement"
              ? "Escribe un anuncio"
              : "Escribe un mensaje"}
            <textarea
              rows={2}
              maxLength={3000}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
          <div className="familyComposerActions">
            {editable && (
              <label>
                Tipo
                <select
                  aria-label="Tipo de mensaje"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as typeof kind)}
                >
                  <option value="message">Mensaje</option>
                  <option value="announcement">Anuncio</option>
                </select>
              </label>
            )}
            {services.some((s) => s.published) && (
              <label>
                Enlazar culto
                <select
                  aria-label="Enlazar culto"
                  value={service}
                  onChange={(e) => setService(e.target.value)}
                >
                  <option value="">Sin enlace</option>
                  {services
                    .filter((s) => s.published)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <button className="primary" disabled={busy || !body.trim()}>
              <Send /> Enviar
            </button>
          </div>
        </form>
      ) : (
        <p className="message">
          El chat está en modo lectura.{" "}
          <button onClick={openBilling}>Ver plan</button>
        </p>
      )}
    </section>
  );
}

function Notes({
  openCenter,
  openBilling,
}: {
  openCenter: () => void;
  openBilling: () => void;
}) {
  const [notes, setNotes] = useState<PrivateNote[]>([]),
    [error, setError] = useState(""),
    [signed, setSigned] = useState(true),
    [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<{
    id?: string;
    title: string;
    body: string;
    pinned: boolean;
  }>();
  const [removing, setRemoving] = useState<string>(),
    [search, setSearch] = useState(""),
    [busy, setBusy] = useState(false);
  async function reload() {
    try {
      setNotes(await churchApi.notes());
      setSigned(true);
      setError("");
    } catch (e) {
      if (e instanceof ChurchError && e.status === 401) setSigned(false);
      else setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void reload();
  }, []);
  return (
    <section className="familyPanel">
      <div className="sectionHead">
        <h2>
          <BookOpen /> Mis notas privadas
        </h2>
        {signed && !loading && (
          <button
            className="primary"
            onClick={() => setDraft({ title: "", body: "", pinned: false })}
          >
            <Plus /> Nueva nota
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {loading ? (
        <p role="status">Cargando notas…</p>
      ) : !signed ? (
        <>
          <p>Inicia sesión para sincronizar tus notas en tus dispositivos.</p>
          <button onClick={openCenter}>Iniciar sesión en Sonorama</button>
        </>
      ) : (
        <>
          {notes.length > 0 ? (
            <label>
              Buscar en mis notas
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          ) : (
            <p>Guarda aquí tus acordes, entradas y recordatorios.</p>
          )}
          {notes
            .filter((n) =>
              (n.title + " " + n.body)
                .toLowerCase()
                .includes(search.toLowerCase()),
            )
            .map((n) => (
              <div className="familyNote" key={n.id}>
                <button className="trackTitle" onClick={() => setDraft(n)}>
                  <strong>
                    {n.pinned && "Fijada · "}
                    {n.title}
                  </strong>
                  <small>{n.body.slice(0, 120)}</small>
                </button>
                {removing === n.id ? (
                  <>
                    <button
                      onClick={async () => {
                        try {
                          await churchApi.removeNote(n.id);
                          setRemoving(undefined);
                          await reload();
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }}
                    >
                      Confirmar
                    </button>
                    <button onClick={() => setRemoving(undefined)}>
                      Cancelar
                    </button>
                  </>
                ) : (
                  <button
                    aria-label={"Retirar nota " + n.title}
                    onClick={() => setRemoving(n.id)}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            ))}
        </>
      )}
      {draft && (
        <Dialog
          title={draft.id ? "Editar nota" : "Nueva nota"}
          close={() => setDraft(undefined)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await churchApi.writeNote(draft, draft.id);
                setDraft(undefined);
                await reload();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {error && <p role="alert">{error}</p>}
            <label>
              Título
              <input
                required
                maxLength={140}
                autoFocus
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              Nota
              <textarea
                required
                rows={7}
                maxLength={12000}
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={draft.pinned}
                onChange={(e) =>
                  setDraft({ ...draft, pinned: e.target.checked })
                }
              />{" "}
              Fijar nota
            </label>
            <footer>
              <button type="button" onClick={() => setDraft(undefined)}>
                Cancelar
              </button>
              <button disabled={busy} className="primary">
                <Pin /> Guardar nota
              </button>
            </footer>
          </form>
        </Dialog>
      )}
    </section>
  );
}
