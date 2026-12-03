import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Activity,
  Bell,
  BookMarked,
  BookOpen,
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  Church,
  CircleHelp,
  ClipboardList,
  Download,
  ExternalLink,
  Folder,
  Headphones,
  Home,
  Library,
  Menu,
  Monitor,
  Moon,
  Music2,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Users,
  UserRound,
  WifiOff,
  X,
  Pencil,
  Copy,
} from "lucide-react";
import { Bible } from "./Bible";
import { Dialog } from "./dialog";
import { Editor, Reader } from "./Score";
import {
  PlanForm,
  SongsTable,
  dateLabel,
  exportOrder,
  timeLabel,
} from "./Plans";
import { Metronome } from "./transport";
import { useOutput } from "./output";
import { ProjectionControls } from "./ProjectionControls";
import { ChurchCenter } from "./ChurchCenter";
import {
  activeChurch,
  rememberChurch,
  urlInvite,
  type Selection,
} from "./church-client";
import { canEdit, canProject, type ChurchSummary, type LiveState } from "./church-model";
import { useChurchWorkspace } from "./useChurchWorkspace";
import { SonoramaIcon } from "../components/CfaLogo";
import { ChurchSchedule } from "./ChurchSchedule";
import { Family, type FamilyTab } from "./Family";
import { SectionHeading } from "./SectionHeading";
import { WeeklyAgenda } from "./WeeklyAgenda";
import { SongFinder } from "./SongFinder";
import { SongbookImport } from "./SongbookImport";
import { SharedCatalog } from "./SharedCatalog";
import { useHymnbooks } from "./hymnbooks";
import { Clock3, CreditCard, Heart, HeartHandshake, Music } from "lucide-react";
import { BillingDialog } from "./BillingDialog";
import { useActivity } from "./activity";
import { Live } from "./Live";
import { commit, download, loadDesk, type Space } from "./storage";
import {
  dateKey,
  effectiveService,
  fold,
  isChorus,
  matches,
  nextSunday,
  schedulePreviewServiceId,
  seed,
  songIndex,
  uid,
  validDesk,
  type Desk,
  type Entry,
  type Score,
  type Service,
} from "./model";
import { providers } from "./providers";
import { restoreLegacy } from "./recover-legacy";

const nav = [
  { id: "home", name: "Inicio", icon: Home },
  { id: "plan", name: "Mi repertorio", icon: ClipboardList },
  { id: "services", name: "Cultos de la Iglesia", icon: CalendarDays },
  { id: "library", name: "Canciones", icon: Library },
  { id: "practice", name: "Ensayos", icon: Headphones },
  { id: "team", name: "Mi equipo", icon: Users },
  { id: "tools", name: "Herramientas", icon: SlidersHorizontal },
  { id: "bible", name: "Biblia", icon: BookOpen },
  { id: "live", name: "Proyección", icon: Monitor },
  { id: "settings", name: "Configuración", icon: Settings2 },
  { id: "billing", name: "Plan Sonorama", icon: CreditCard },
  { id: "favorites", name: "Favoritos", icon: Heart },
  { id: "history", name: "Historial", icon: Clock3 },
];
const navigation = Object.fromEntries(nav.map((item) => [item.id, item]));
const tabNames = Object.fromEntries(nav.map((n) => [n.id, n.name]));
const workspaceTabs = [
  "home",
  "services",
  "library",
  "plan",
  "team",
  "practice",
  "favorites",
  "history",
];
const mobileTabs = ["home", "services", "plan", "library", "team"];
const shortTab: Record<string, string> = {
  services: "Cultos",
  plan: "Repertorio",
  team: "Equipo",
};
const numberOfSongs = (count: number) =>
  count === 1 ? "1 canción" : count + " canciones";
const readPref = (k: string, f: string) => {
  try {
    return localStorage.getItem(k) || f;
  } catch {
    return f;
  }
};
type OpenSong = {
  score: Score;
  serviceId?: string;
  entryId?: string;
  from: string;
};
function Logo() {
  return (
    <span className="sonoramaBrand">
      <SonoramaIcon useGradient={false} />
      <span>
        <strong>Sonorama</strong>
        <small>Alabanza &amp; Adoración</small>
      </span>
    </span>
  );
}
export function Workspace() {
  const sample = new URLSearchParams(location.search).get("muestra");
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  const schedulePreview = sample === "cultos" && (
    local || /^ais-dev-[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/.test(location.hostname)
  );
  const reviewMode =
    local && sample === "1";
  const [space, setSpace] = useState<Space>(() => {
    if (schedulePreview) return "schedule-preview";
    return reviewMode && readPref("sonorama.space", "demo") !== "personal"
      ? "demo"
      : "personal";
  });
  const [selected, setSelected] = useState(() =>
    schedulePreview ? null : activeChurch(),
  );
  const [invite, setInvite] = useState(urlInvite);
  const [googleReturn] = useState(
    () => new URLSearchParams(location.search).get("google") || "",
  );
  const [accessRequested] = useState(
    () => new URLSearchParams(location.search).get("acceso") === "1",
  );
  const [center, setCenter] = useState(() =>
    Boolean(urlInvite() || googleReturn || accessRequested),
  );
  const [centerJoin, setCenterJoin] = useState(Boolean(urlInvite()));
  function showCenter(intent?: "join") {
    setCenterJoin(intent === "join" || Boolean(invite));
    setCenter(true);
  }
  useEffect(() => {
    if (!googleReturn && !accessRequested) return;
    const url = new URL(location.href);
    url.searchParams.delete("google");
    url.searchParams.delete("acceso");
    url.searchParams.set("panel", "1");
    history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [googleReturn, accessRequested]);
  const [paymentReturn] = useState(
    () => new URLSearchParams(location.search).get("suscripcion") === "volver",
  );
  const [planOpen, setPlanOpen] = useState(paymentReturn);
  const openPlan = () => {
    setCenter(false);
    setPlanOpen(true);
  };
  useEffect(() => {
    if (!paymentReturn) return;
    const url = new URL(location.href);
    url.searchParams.delete("suscripcion");
    url.searchParams.set("panel", "1");
    history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [paymentReturn]);
  function openChurch(selection: Selection | null) {
    rememberChurch(selection);
    setSelected(selection);
    if (selection && invite) {
      const url = new URL(location.href);
      url.searchParams.set("panel", "1");
      history.replaceState(null, "", url.pathname + url.search);
      setInvite("");
    }
    if (selection) setCenter(false);
  }
  function switchSpace() {
    if (!reviewMode) return;
    const next = space === "demo" ? "personal" : "demo";
    try {
      localStorage.setItem("sonorama.space", next);
    } catch {}
    setSpace(next);
  }
  return (
    <>
      {selected ? (
        <SharedWorkspace
          key={selected.userId + ":" + selected.id}
          selection={selected}
          openCenter={showCenter}
          openPlan={openPlan}
          exit={() => openChurch(null)}
        />
      ) : (
        <StoredWorkspace
          key={space}
          space={space}
          switchSpace={switchSpace}
          openCenter={showCenter}
          openPlan={openPlan}
        />
      )}
      {center && (
        <ChurchCenter
          close={() => setCenter(false)}
          select={openChurch}
          exit={() => openChurch(null)}
          selected={selected}
          initialCode={invite}
          initialJoin={centerJoin}
          googleReturn={googleReturn}
          openPlan={openPlan}
        />
      )}
      {planOpen && (
        <BillingDialog
          close={() => setPlanOpen(false)}
          signIn={() => {
            setPlanOpen(false);
            showCenter();
          }}
          returned={paymentReturn}
        />
      )}
    </>
  );
}

type Collaboration = {
  church: ChurchSummary;
  userId: string;
  online: boolean;
  writable: boolean;
  unreadMessages: number;
  live: LiveState | null;
  mark: (service: Service, entry: Entry) => Promise<void>;
  attendance: (
    serviceId: string,
    status: "Confirmado" | "No disponible",
  ) => Promise<void>;
  cue: (serviceId: string, entryId: string, fragment: number) => Promise<void>;
  endLive: () => Promise<void>;
  enableOffline: () => Promise<void>;
  clearOffline: () => Promise<void>;
};
function SharedWorkspace({
  selection,
  openCenter,
  openPlan,
  exit,
}: {
  selection: Selection;
  openCenter: (intent?: "join") => void;
  openPlan: () => void;
  exit: () => void;
}) {
  const sync = useChurchWorkspace(selection);
  if (!sync.view)
    return (
      <main className="loading">
        <Logo />
        <p role="status">
          {sync.error || "Abriendo el repertorio de la iglesia…"}
        </p>
        <div className="row">
          <button onClick={() => openCenter()}>Abrir mis iglesias</button>
          <button onClick={exit}>Volver a mi espacio local</button>
          {sync.state === "offline" && (
            <button onClick={sync.retry}>Reconectar</button>
          )}
        </div>
      </main>
    );
  return (
    <DeskView
      desk={sync.view.desk}
      space={"iglesia-" + selection.userId + "-" + selection.id}
      save={sync.save}
      switchSpace={exit}
      openCenter={openCenter}
      openPlan={openPlan}
      collaboration={{
        church: sync.view.church,
        userId: selection.userId,
        online: sync.state === "online",
        writable: sync.view.planAllowsWrites !== false,
        unreadMessages: sync.view.unreadMessages || 0,
        live: sync.view.live,
        mark: sync.mark,
        attendance: sync.attendance,
        cue: sync.cue,
        endLive: sync.endLive,
        enableOffline: sync.enableOffline,
        clearOffline: sync.clearOffline,
      }}
    />
  );
}

function StoredWorkspace({
  space,
  switchSpace,
  openCenter,
  openPlan,
}: {
  space: Space;
  switchSpace: () => void;
  openCenter: (intent?: "join") => void;
  openPlan: () => void;
}) {
  const [desk, setDesk] = useState<Desk>();
  const [loadError, setLoadError] = useState("");
  const [round, reload] = useState(0);

  useEffect(() => {
    let on = true;
    setLoadError("");
    setDesk(undefined);
    loadDesk(space)
      .then((x) => {
        if (on) setDesk(x);
      })
      .catch((e) => {
        if (on) setLoadError(e.message);
      });
    return () => {
      on = false;
    };
  }, [space, round]);
  const save = useCallback(
    async (next: Desk) => {
      const saved = await commit(space, next.rev, next);
      setDesk(saved);
    },
    [space],
  );
  if (!desk)
    return (
      <main className="loading">
        <Logo />
        <p role="status">{loadError || "Abriendo tu espacio musical…"}</p>
        {loadError && (
          <button onClick={() => reload((n) => n + 1)}>
            Volver a intentar
          </button>
        )}
      </main>
    );
  return (
    <DeskView
      desk={desk}
      space={space}
      save={save}
      switchSpace={switchSpace}
      openCenter={openCenter}
      openPlan={openPlan}
    />
  );
}
function DeskView({
  desk,
  space,
  save,
  switchSpace,
  collaboration,
  openCenter,
  openPlan,
}: {
  desk: Desk;
  space: string;
  save: (next: Desk) => Promise<void>;
  switchSpace: () => void;
  collaboration?: Collaboration;
  openCenter: (intent?: "join") => void;
  openPlan: () => void;
}) {
  const editable =
    !collaboration ||
    (collaboration.online &&
      collaboration.writable &&
      canEdit(collaboration.church.role));
  const role = collaboration?.church.role;
  const projectable = !role || canProject(role);
  const audiovisual = role === "operator";
  const pastoral = role === "pastor";
  const personalMusic = !audiovisual && !pastoral;
  const [following, setFollowing] = useState(false);
  const [editingRevision, setEditingRevision] = useState(0);
  const activity = useActivity(space);
  const [localTransfer, setLocalTransfer] = useState<Desk>();
  const [tab, setTab] = useState(() => {
      const view = new URLSearchParams(location.search).get("vista");
      return space === "schedule-preview" || view === "cultos"
        ? "services"
        : view === "familia"
          ? "team"
          : "home";
    }),
    [chosen, choose] = useState(space === "schedule-preview" ? schedulePreviewServiceId : ""),
    [open, setOpen] = useState<OpenSong | null>(null),
    [theme, setTheme] = useState(() =>
      readPref(
        "sonorama_web_theme",
        readPref("sonorama_schedule_theme", "light"),
      ) === "dark"
        ? "dark"
        : "light",
    ),
    [menu, setMenu] = useState(false),
    [modal, setModal] = useState(""),
    [edit, setEdit] = useState<Score>(),
    [editPlan, setEditPlan] = useState<Service>(),
    [query, setQuery] = useState(""),
    [global, setGlobal] = useState(""),
    [bibleQuery, setBibleQuery] = useState(""),
    [page, setPage] = useState(0),
    [notice, setNotice] = useState(""),
    [member, setMember] = useState(""),
    [instrument, setInstrument] = useState("Guitarra"),
    [prepared, setPrepared] = useState(""),
    [backup, setBackup] = useState<Desk>();
  const [offline, setOffline] = useState(!navigator.onLine);
  const [catalogOrder, setCatalogOrder] = useState("featured");
  const [songShelf, setSongShelf] = useState<"all" | "choruses" | "saved">(
    "all",
  );
  const [addingSong, setAddingSong] = useState(false);
  const songPhotoPicker = useRef<HTMLInputElement>(null);
  const [songPhotos, setSongPhotos] = useState<File[]>([]);
  const {
    books: hymnbooks,
    loading: hymnbooksLoading,
    partial: hymnbooksPartial,
  } = useHymnbooks(["library", "choirs", "favorites", "history"].includes(tab));
  const [catalogKey, setCatalogKey] = useState("");
  const [catalogCategory, setCatalogCategory] = useState("");
  const [webQuery, setWebQuery] = useState("");
  const [familyTab, setFamilyTab] = useState<FamilyTab>("members");
  const proj = useOutput(collaboration?.church.id);
  useEffect(() => {
    if (!projectable) {
      proj.close();
      setTab((current) => current === "live" ? "home" : current);
    }
  }, [projectable]);
  const backRef = useRef<HTMLElement>(null);
  const ordered = useMemo(
    () =>
      desk.services
        .map((s) => effectiveService(s))
        .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
    [desk.services],
  );
  const next = ordered.find((s) => s.date >= dateKey() && s.published);
  const service =
    ordered.find((s) => s.id === chosen) ||
    next ||
    ordered.find((s) => s.date >= dateKey()) ||
    ordered.at(-1);
  const sourceService = ordered.find((s) => s.id === open?.serviceId),
    currentEntry = sourceService?.entries.find((e) => e.id === open?.entryId);
  const index = useMemo(
    () =>
      desk.songs.map((s) => ({ s, index: songIndex(s), title: fold(s.title) })),
    [desk.songs],
  );
  const savedSongIds = useMemo(
    () => new Set(desk.songs.map((song) => song.id)),
    [desk.songs],
  );
  const catalogIndex = useMemo(
    () => [
      ...index,
      ...hymnbooks
        .filter((song) => !savedSongIds.has(song.id))
        .map((s) => ({
          s,
          index: songIndex(s),
          title: fold(s.title),
        })),
    ],
    [index, hymnbooks, savedSongIds],
  );
  const results = useMemo(
    () =>
      catalogIndex
        .filter(
          (i) =>
            (songShelf !== "saved" || savedSongIds.has(i.s.id)) &&
            (songShelf !== "choruses" ||
              isChorus(i.s) ||
              i.s.sections.some((section) => /^coro\b/i.test(section.name))) &&
            (!catalogKey || (!i.s.textOnly && i.s.key === catalogKey)) &&
            (!catalogCategory ||
              tab === "choirs" ||
              i.s.category === catalogCategory) &&
            matches(i.index, i.title, query) &&
            (tab !== "choirs" || isChorus(i.s)),
        )
        .sort(
          (a, b) =>
            (catalogOrder === "tempo"
              ? (a.s.textOnly ? 301 : a.s.bpm) - (b.s.textOnly ? 301 : b.s.bpm)
              : catalogOrder === "featured" &&
                  !query.trim() &&
                  songShelf !== "saved"
                ? Number(savedSongIds.has(b.s.id)) -
                    Number(savedSongIds.has(a.s.id)) ||
                  Number(b.s.id.startsWith("himnario-es-")) -
                    Number(a.s.id.startsWith("himnario-es-"))
                : 0) || a.title.localeCompare(b.title, "es"),
        ),
    [
      query,
      catalogIndex,
      tab,
      catalogKey,
      catalogCategory,
      catalogOrder,
      songShelf,
      savedSongIds,
    ],
  );
  const report = (e: unknown) =>
    setNotice(e instanceof Error ? e.message : String(e));
  async function addCatalogSongs(picked: Score[]) {
    const additional = picked.filter((song) => !savedSongIds.has(song.id));
    if (additional.length)
      await save({ ...desk, songs: [...desk.songs, ...additional] });
  }
  function searchOnline(text = "") {
    setWebQuery(text);
    setModal("song-finder");
  }
  function navigate(id: string, familySection?: FamilyTab) {
    if (id === "billing") {
      setModal("");
      setMenu(false);
      openPlan();
      return;
    }
    setFollowing(false);
    setOpen(null);
    setTab(id);
    if (familySection) setFamilyTab(familySection);
    setMenu(false);
    setModal("");
    setNotice("");
    setPrepared("");
    setBibleQuery("");
    if (id === "library" || id === "choirs") {
      setPage(0);
      setQuery("");
    }
    backRef.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle("dark", theme === "dark");
    const canvas = getComputedStyle(document.documentElement)
      .getPropertyValue("--canvas")
      .trim();
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", canvas);
    try {
      localStorage.setItem("sonorama_web_theme", theme);
    } catch {}
  }, [theme]);
  useEffect(() => {
    const on = () => setOffline(!navigator.onLine);
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setGlobal("");
        setModal("search");
      }
    };
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
      window.removeEventListener("keydown", key);
    };
  }, []);
  function showSong(score: Score, s?: Service, e?: Entry) {
    activity.visit(score.id);
    setOpen({ score, serviceId: s?.id, entryId: e?.id, from: tab });
    setModal("");
    setMenu(false);
    setNotice("");
    backRef.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }
  function choosePlan(s: Service, target: string) {
    navigate(target);
    choose(s.id);
  }
  function newPlan(s?: Service) {
    if (!editable) return;
    setEditingRevision(desk.rev);
    setEditPlan(s);
    setModal("service");
  }
  function songEditor(s?: Score) {
    if (!editable) return;
    setEditingRevision(desk.rev);
    setEdit(s);
    setModal("song");
  }
  async function savePlan(p: Service) {
    if (collaboration && editingRevision !== desk.rev)
      throw Error(
        "El repertorio cambió mientras editabas. Cierra y vuelve a abrir este culto.",
      );
    await save({
      ...desk,
      services: desk.services.some((s) => s.id === p.id)
        ? desk.services.map((s) => (s.id === p.id ? p : s))
        : [...desk.services, p],
    });
    choose(p.id);
  }
  function mark(s: Service, e: Entry) {
    if (collaboration) {
      void collaboration.mark(s, e).catch(report);
      return;
    }
    void savePlan({
      ...s,
      entries: s.entries.map((t) =>
        t.id === e.id ? { ...t, practiced: !t.practiced } : t,
      ),
    }).catch(report);
  }
  async function prepare() {
    try {
      setPrepared(
        "Preparando el repertorio y las Biblias para usar sin internet…",
      );
      if (
        location.hostname === "appassets.androidplatform.net" &&
        window.SonoramaLocal
      ) {
        const response = await fetch("./biblia/libros.json");
        if (!response.ok) throw Error("No se pudo abrir la Biblia instalada.");
        setPrepared(
          "El APK incluye la Biblia y el atril. Tus canciones y cultos están guardados en el dispositivo.",
        );
        return;
      }
      if (!("serviceWorker" in navigator) || !isSecureContext)
        throw Error(
          "Para preparar el modo sin internet, abre la edición instalada o una dirección HTTPS.",
        );
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<never>((_, reject) =>
          setTimeout(
            () =>
              reject(
                Error(
                  "Abre la compilación de distribución para preparar el uso sin internet.",
                ),
              ),
            6500,
          ),
        ),
      ]);
      const channel = new MessageChannel();
      const result = await new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => {
          channel.port1.close();
          resolve(false);
        }, 60_000);
        channel.port1.onmessage = (e) => {
          clearTimeout(timer);
          channel.port1.close();
          resolve(e.data === true);
        };
        reg.active?.postMessage({ kind: "check" }, [channel.port2]);
      });
      if (!result)
        throw Error(
          "Faltan archivos locales. Abre de nuevo con conexión para prepararlos.",
        );
      if (collaboration) {
        await collaboration.enableOffline();
        setPrepared(
          "El repertorio publicado queda en este dispositivo durante 48 horas.",
        );
        return;
      }
      setPrepared(
        "Disponible sin internet: repertorio, acordes y Biblia. Los enlaces externos requieren conexión.",
      );
    } catch (e) {
      setPrepared((e as Error).message);
    }
  }
  function renderEntries(s: Service, practice = false) {
    return (
      <SongsTable
        entries={s.entries}
        open={(e) => showSong(e.score, s, e)}
        practice={
          practice &&
          (!collaboration ||
            (collaboration.online && collaboration.writable && s.published))
            ? (e) => mark(s, e)
            : undefined
        }
      />
    );
  }
  function mainPlan(s: Service) {
    const practiced = s.entries.filter((e) => e.practiced).length;
    const rehearsal = s.rehearsal ? new Date(s.rehearsal) : null;
    return (
      <>
        <section className="homeBanner">
          <div>
            <span className="homeBannerLabel">
              <CalendarDays /> Próximo culto
            </span>
            <h2>{s.name}</h2>
            <p>
              <CalendarDays /> {dateLabel(s.date)} <span>·</span> <Clock3 />{" "}
              {timeLabel(s.time)}
            </p>
            <div className="row">
              <button onClick={() => choosePlan(s, "plan")}>
                Ver repertorio <ChevronRight />
              </button>
              {personalMusic && s.entries[0] && (
                <button
                  className="heroSecondary"
                  onClick={() => showSong(s.entries[0].score, s, s.entries[0])}
                >
                  <Play /> Comenzar ensayo
                </button>
              )}
              {editable && (desk.role === "Director" || collaboration) && (
                <button className="heroSecondary" onClick={() => newPlan(s)}>
                  <Pencil /> Editar próximo culto
                </button>
              )}
              {(desk.role === "Operador" ||
                collaboration?.church.role === "operator") && (
                <button
                  className="heroSecondary"
                  onClick={() => choosePlan(s, "live")}
                >
                  <Monitor /> Preparar proyección
                </button>
              )}
            </div>
          </div>
          <div className="homeBannerDate" aria-hidden="true">
            <span>
              {new Date(s.date + "T12:00").toLocaleDateString("es-CO", {
                weekday: "long",
              })}
            </span>
            <strong>{s.date.slice(-2)}</strong>
            <span>
              {new Date(s.date + "T12:00").toLocaleDateString("es-CO", {
                month: "long",
              })}
            </span>
          </div>
        </section>
        <div className="homeGrid">
          <section className="homePanel homeRepertoire">
            <div className="sectionHead">
              <h2>
                <Music2 /> Repertorio del culto
              </h2>
              <small>{numberOfSongs(s.entries.length)}</small>
            </div>
            {renderEntries(s)}
          </section>
          <aside className="homePanel homeRehearsal">
            <h2>
              <Headphones /> Mi ensayo
            </h2>
            <p>
              {rehearsal
                ? rehearsal.toLocaleDateString("es-CO", {
                    weekday: "long",
                    day: "numeric",
                    month: "short",
                  })
                : "Ensayo individual a tu ritmo"}
              {rehearsal && " · " + timeLabel(rehearsal)}
            </p>
            <div className="progressTitle">
              <small>Practicadas</small>
              <b>
                {practiced} / {s.entries.length}
              </b>
            </div>
            <progress
              aria-label="Canciones practicadas"
              value={practiced}
              max={s.entries.length || 1}
            />
            <button
              className="textButton"
              onClick={() => choosePlan(s, "practice")}
            >
              Abrir ensayo <ChevronRight />
            </button>
          </aside>
        </div>
      </>
    );
  }
  const empty = (
    <div className="empty">
      <CalendarDays />
      <h2>
        {editable ? "Prepara tu primer culto" : "Aún no hay un culto publicado"}
      </h2>
      <p>
        {editable
          ? "Guarda tus canciones y elige el orden para el próximo ensayo."
          : "El repertorio aparecerá aquí cuando el equipo de dirección lo publique."}
      </p>
      {editable && (
        <button className="primary" onClick={() => newPlan()}>
          <Plus /> Crear culto
        </button>
      )}
    </div>
  );
  const saveSong = async (s: Score) => {
    if (collaboration && editingRevision !== desk.rev)
      throw Error(
        "La biblioteca cambió mientras editabas. Vuelve a abrir la canción para seguir.",
      );
    if (
      edit &&
      desk.songs.find((t) => t.id === edit.id)?.version !== edit.version
    )
      throw Error("Esta canción cambió durante la edición.");
    await save({
      ...desk,
      songs: edit
        ? desk.songs.map((t) => (t.id === s.id ? s : t))
        : [...desk.songs, s],
    });
  };
  const ordinal =
    sourceService?.entries.findIndex((e) => e.id === currentEntry?.id) ?? -1;
  const goEntry = (i: number) => {
    const e = sourceService?.entries[i];
    if (e) showSong(e.score, sourceService, e);
  };
  const currentScore =
    open &&
    (currentEntry?.score ??
      (collaboration
        ? !open.serviceId
          ? (desk.songs.find((s) => s.id === open.score.id) ??
            hymnbooks.find((s) => s.id === open.score.id))
          : undefined
        : open.score));
  useEffect(() => {
    if (!projectable) proj.close();
    if (open && !currentScore) setOpen(null);
    if ((modal === "service" || modal === "song") && !editable) setModal("");
  }, [projectable, editable, currentScore, open, modal]);
  const live = collaboration?.live;
  const accountName = collaboration
    ? desk.members.find((member) => member.id === collaboration.userId)?.name
    : undefined;
  const accountInitials = accountName
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toLocaleUpperCase("es-CO");
  const currentSection = open ? "Atril" : tabNames[tab];
  const SectionIcon = open ? Music2 : navigation[tab].icon;
  useEffect(() => {
    if (!following || !live) return;
    const event = ordered.find((s) => s.id === live.serviceId);
    const entry = event?.entries.find((e) => e.id === live.entryId);
    if (event && entry) {
      choose(event.id);
      setOpen({
        score: entry.score,
        serviceId: event.id,
        entryId: entry.id,
        from: tab,
      });
    }
  }, [following, live?.updatedAt, live?.seq, live?.entryId]);
  return (
    <div className="shell">
      <header className="topbar">
        <button
          className="mobileOnly icon"
          aria-label="Abrir menú"
          onClick={() => setMenu(true)}
        >
          <Menu />
        </button>
        <button
          className="headerBrand"
          onClick={() => navigate("home")}
          aria-label="Sonorama, volver al inicio"
        >
          <Logo />
        </button>
        <span className="topContext">
          <SectionIcon aria-hidden="true" />
          <strong>{currentSection}</strong>
        </span>
        <button
          className="quickSearch"
          aria-label="Buscar"
          onClick={() => {
            setModal("search");
            setGlobal("");
          }}
        >
          <Search />
          <span>Buscar en Sonorama</span>
          <kbd>Ctrl K</kbd>
        </button>
        <div className="topActions">
          {collaboration && (
            <button
              className="icon churchAlerts"
              aria-label="Avisos de la iglesia"
              aria-description={
                collaboration.unreadMessages
                  ? collaboration.unreadMessages + " mensajes sin leer"
                  : undefined
              }
              onClick={() => navigate("team", "chat")}
            >
              <Bell />
              {Boolean(collaboration.unreadMessages) && <i />}
            </button>
          )}
          <button
            className="churchButton"
            aria-label="Iglesias"
            aria-description={
              accountName
                ? `${accountName} · ${desk.role}`
                : "Abre tu cuenta y tus iglesias"
            }
            onClick={() => openCenter()}
          >
            <span className="headerAvatar" aria-hidden="true">
              {accountInitials || <UserRound />}
            </span>
            <span className="headerAccount">
              <strong>{accountName ?? "Mi cuenta"}</strong>
              <small>{collaboration ? desk.role : "Perfil e iglesias"}</small>
            </span>
            <ChevronRight className="headerAccountArrow" aria-hidden="true" />
          </button>
          {!collaboration && offline && (
            <span
              className="connectionNotice"
              role="status"
              title="Sin conexión"
            >
              <WifiOff aria-hidden="true" /> <span>Sin conexión</span>
            </span>
          )}
          <button
            className="icon themeToggle"
            aria-label="Cambiar tema"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Sun /> : <Moon />}
          </button>
        </div>
      </header>
      <aside className={"sidebar" + (menu ? " revealed" : "")}>
        <div className="brandRow mobileOnly">
          <Logo />
          <button
            className="mobileOnly icon"
            aria-label="Cerrar menú"
            onClick={() => setMenu(false)}
          >
            <X />
          </button>
        </div>
        {collaboration && (
          <button
            className="spaceSwitch"
            onClick={() => openCenter()}
            aria-label={`Cambiar iglesia. ${collaboration.church.name}`}
          >
            <span className="spaceIcon">
              <Church aria-hidden="true" />
            </span>
            <span className="spaceIdentity">
              <span className="spaceLabel">Iglesia activa</span>
              <strong>{collaboration.church.name}</strong>
              {collaboration.church.administrator && (
                <small>
                  <UserRound aria-hidden="true" />
                  {collaboration.church.administrator}
                </small>
              )}
            </span>
            <ChevronRight aria-hidden="true" />
          </button>
        )}
        <div className="sidebarNavigation">
          <div className="navLabel">Espacio de trabajo</div>
          <nav aria-label="Espacio de trabajo">
            {workspaceTabs
              .filter(
                (id) =>
                  personalMusic ||
                  !["practice", "favorites", "history"].includes(id),
              )
              .map((id) => navigation[id])
              .map((n) => (
                <button
                  key={n.id}
                  aria-label={n.name}
                  aria-current={tab === n.id ? "page" : undefined}
                  aria-description={
                    n.id === "team" && collaboration?.unreadMessages
                      ? collaboration.unreadMessages + " mensajes sin leer"
                      : undefined
                  }
                  className={tab === n.id ? "active" : ""}
                  onClick={() => navigate(n.id)}
                >
                  <n.icon />
                  {shortTab[n.id] || n.name}
                  {n.id === "team" &&
                    Boolean(collaboration?.unreadMessages) && (
                      <span className="unreadCount" aria-hidden="true">
                        {Math.min(collaboration.unreadMessages, 99)}
                      </span>
                    )}
                </button>
              ))}
          </nav>
          <div className="navLabel">Cabina</div>
          <nav aria-label="Cabina">
            {nav
              .slice(6, 9)
              .filter((n) => projectable || n.id !== "live")
              .map((n) => (
                <button
                  key={n.id}
                  className={tab === n.id ? "active" : ""}
                  aria-current={tab === n.id ? "page" : undefined}
                  onClick={() => navigate(n.id)}
                >
                  <n.icon />
                  {n.name}
                </button>
              ))}
          </nav>
        </div>
        <div className="sideEnd">
          <button onClick={openPlan}>
            <CreditCard /> Plan Sonorama
          </button>
          <button
            className={tab === "settings" ? "active" : ""}
            aria-current={tab === "settings" ? "page" : undefined}
            onClick={() => navigate("settings")}
          >
            <Settings2 /> Configuración
          </button>
        </div>
      </aside>
      {menu && (
        <button
          className="scrim"
          aria-label="Cerrar navegación"
          onClick={() => setMenu(false)}
        />
      )}
      <div className="workspace">
        <main className="content" ref={backRef}>
          {collaboration?.online && collaboration.writable === false && (
            <div className="outputBar">
              <span>Repertorio publicado en modo lectura.</span>
              <button onClick={openPlan}>Ver plan</button>
            </div>
          )}
          {collaboration && !collaboration.online && (
            <p className="message" role="status">
              Sin conexión · Repertorio disponible en modo lectura.
            </p>
          )}
          {collaboration?.online && (live || following) && (
            <div className="outputBar">
              <span>
                {live
                  ? "Culto en vivo"
                  : "Esperando una indicación de dirección"}
              </span>
              <button onClick={() => setFollowing(!following)}>
                {following ? "Dejar de seguir" : "Seguir culto en vivo"}
              </button>
            </div>
          )}
          {(proj.active || proj.error) && (
            <div className="outputBar" role="status">
              {proj.error || "Salida de congregación abierta"}
              {proj.active && (
                <>
                  <button onClick={proj.blackout}>
                    {proj.blank ? "Restaurar letra" : "Pantalla negra"}
                  </button>
                  <button onClick={proj.close}>Cerrar salida</button>
                </>
              )}
            </div>
          )}
          {notice && (
            <p role="alert" className="message">
              {notice}
            </p>
          )}
          {open && currentScore ? (
            <Reader
              key={
                (open.entryId || currentScore.id) + ":" + currentScore.version
              }
              song={currentScore}
              sounding={currentEntry?.key || currentScore.key}
              space={space}
              instrument={desk.instrument}
              back={() => {
                setFollowing(false);
                setOpen(null);
              }}
              next={
                sourceService && ordinal + 1 < sourceService.entries.length
                  ? () => {
                      setFollowing(false);
                      goEntry(ordinal + 1);
                    }
                  : undefined
              }
              prev={
                ordinal > 0
                  ? () => {
                      setFollowing(false);
                      goEntry(ordinal - 1);
                    }
                  : undefined
              }
              project={projectable ? proj.show : undefined}
              favorite={activity.favorites.includes(currentScore.id)}
              toggleFavorite={() => activity.toggle(currentScore.id)}
              liveFragment={
                following && live?.entryId === currentEntry?.id
                  ? live?.fragment
                  : undefined
              }
              cueSequence={following ? live?.seq : undefined}
              practice={
                personalMusic &&
                currentEntry &&
                (!collaboration ||
                  (collaboration.online &&
                    collaboration.writable &&
                    sourceService?.published))
                  ? () => mark(sourceService!, currentEntry)
                  : undefined
              }
              practiced={currentEntry?.practiced}
            />
          ) : (
            <>
              {tab === "home" && (
                <div className="homePage">
                  <SectionHeading
                    icon={Home}
                    title={
                      collaboration?.church.name ??
                      (desk.role === "Director"
                        ? "Planificación musical"
                        : desk.role === "Operador"
                          ? "Cabina de proyección"
                          : "Mi espacio musical")
                    }
                    description={audiovisual ? "Cabina, Biblia y repertorio publicado" : pastoral ? "Agenda y actividad de la iglesia" : space === "demo" ? "Estudio de muestra" : "Cultos, repertorio y equipo"}
                    action={
                      space === "demo" && (
                        <button onClick={switchSpace}>
                          Usar mi espacio <ChevronRight />
                        </button>
                      )
                    }
                  />
                  <div className="quickActions">
                    <button
                      className="primary shortcutPrimary"
                      onClick={() => audiovisual ? navigate("live") : pastoral ? navigate("team", "chat") : navigate("services")}
                    >
                      {audiovisual ? <><Monitor /> Abrir cabina</> : pastoral ? <><Users /> Ver conversación del equipo</> : <><CalendarDays /> Ver cultos</>}
                    </button>
                    {audiovisual ? <button onClick={() => navigate("bible")}><BookOpen /> Preparar un pasaje</button> : <button onClick={() => navigate(pastoral ? "services" : "library")}>
                      {pastoral ? <><CalendarDays /> Ver cultos</> : <><Music2 /> Explorar canciones</>}
                    </button>}
                    <button onClick={() => navigate("team", pastoral ? "members" : undefined)}>
                      <HeartHandshake /> Abrir equipo
                    </button>
                    {editable && (
                      <button onClick={() => songEditor()}>
                        <Plus /> Nueva canción
                      </button>
                    )}
                  </div>
                  <div
                    className="workspaceStats"
                    aria-label="Resumen de mi espacio"
                  >
                    <button onClick={() => navigate("services")}>
                      <CalendarDays />
                      <span>
                        <strong>{ordered.length}</strong>
                        <small>Cultos en agenda</small>
                      </span>
                    </button>
                    <button onClick={() => navigate("library")}>
                      <Music2 />
                      <span>
                        <strong>{desk.songs.length}</strong>
                        <small>Canciones</small>
                      </span>
                    </button>
                    {personalMusic && <button onClick={() => navigate("practice")}>
                      <Headphones />
                      <span>
                        <strong>
                          {next?.entries.filter((entry) => entry.practiced)
                            .length || 0}
                        </strong>
                        <small>Canciones ensayadas</small>
                      </span>
                    </button>}
                  </div>
                  {next ? mainPlan(next) : empty}
                  {!collaboration && (
                    <div className="homeConnect catalogPanel">
                      <HeartHandshake />
                      <div>
                        <h2>Tu equipo de iglesia</h2>
                        <p>
                          Comparte repertorios y turnos con alabanza y
                          audiovisual.
                        </p>
                      </div>
                      <button onClick={() => openCenter()}>
                        Crear iglesia o unirme con código <ChevronRight />
                      </button>
                    </div>
                  )}
                </div>
              )}
              {(tab === "favorites" || tab === "history") && (
                <>
                  <SectionHeading
                    icon={navigation[tab].icon}
                    title={tabNames[tab]}
                    description="Mi espacio musical"
                    action={
                      tab === "history" &&
                      activity.recent.length > 0 && (
                        <button onClick={activity.clear}>
                          Limpiar historial de este dispositivo
                        </button>
                      )
                    }
                  />
                  {(tab === "favorites"
                    ? activity.favorites
                    : activity.recent
                  ).flatMap((id) => {
                    const s =
                      desk.songs.find((song) => song.id === id) ??
                      hymnbooks.find((song) => song.id === id);
                    if (!s) return [];
                    return [
                      <div className="libraryRow" key={id}>
                        <Music />
                        <button
                          className="trackTitle"
                          onClick={() => showSong(s)}
                        >
                          <strong>{s.title}</strong>
                          <small>{s.artist || s.meter}</small>
                        </button>
                        <span className="key">{s.key}</span>
                        <button
                          aria-label={
                            (activity.favorites.includes(id)
                              ? "Quitar de favoritos "
                              : "Guardar en favoritos ") + s.title
                          }
                          aria-pressed={activity.favorites.includes(id)}
                          onClick={() => activity.toggle(id)}
                        >
                          <Heart
                            fill={
                              activity.favorites.includes(id)
                                ? "currentColor"
                                : "none"
                            }
                          />
                        </button>
                      </div>,
                    ];
                  })}
                  {!(
                    tab === "favorites" ? activity.favorites : activity.recent
                  ).some((id) => catalogIndex.some(({ s }) => s.id === id)) && (
                    <p>
                      {tab === "favorites"
                        ? "Guarda canciones desde el atril para verlas aquí."
                        : "Aquí aparecen las canciones que abras en este dispositivo."}
                    </p>
                  )}
                </>
              )}
              {["library", "choirs"].includes(tab) && (
                <>
                  <SectionHeading
                    icon={navigation[tab].icon}
                    title={tabNames[tab]}
                    description={
                      hymnbooksLoading && songShelf !== "saved"
                        ? "Cargando cancioneros…"
                        : numberOfSongs(results.length) +
                          (songShelf === "saved"
                            ? " en mi biblioteca"
                            : " disponibles")
                    }
                    action={
                      editable && (
                        <button
                          className="primary"
                          onClick={() => songEditor()}
                        >
                          <Plus /> Nueva canción
                        </button>
                      )
                    }
                  />
                  <section
                    className="catalogPanel"
                    aria-label="Biblioteca musical"
                  >
                    <div className="catalogTools">
                      <div className="searchRow">
                        <Search />
                        <input
                          value={query}
                          onChange={(e) => {
                            setQuery(e.target.value);
                            setPage(0);
                          }}
                          placeholder="Título, letra, autor, tonalidad o BPM"
                          aria-label="Buscar canción"
                        />
                      </div>
                      <button
                        className="primary"
                        onClick={() => searchOnline(query)}
                      >
                        <Sparkles /> Buscar con IA
                      </button>
                    </div>
                    <div
                      className="row libraryActions"
                      aria-label="Acciones de la biblioteca"
                    >
                      <button
                        className="catalogGoogle"
                        onClick={() => setModal("shared-catalog")}
                      >
                        <BookOpen /> Catálogo compartido
                      </button>
                      {editable && (
                        <>
                          <button
                            className="catalogGoogle"
                            onClick={() => {
                              setSongPhotos([]);
                              setModal("songbook-import");
                            }}
                          >
                            <Plus /> Importar cancionero
                          </button>
                          <button
                            onClick={() => songPhotoPicker.current?.click()}
                          >
                            <Camera /> Escanear foto con IA
                          </button>
                          <input
                            ref={songPhotoPicker}
                            hidden
                            type="file"
                            accept="image/jpeg,image/png"
                            multiple
                            aria-label="Fotos del cancionero"
                            onChange={(event) => {
                              const files = Array.from(
                                event.currentTarget.files ?? [],
                              );
                              event.currentTarget.value = "";
                              if (!files.length) return;
                              setSongPhotos(files);
                              setModal("songbook-import");
                            }}
                          />
                        </>
                      )}
                    </div>
                    <div
                      className="row"
                      role="group"
                      aria-label="Ver canciones"
                    >
                      {(
                        [
                          ["all", "Todas"],
                          ["choruses", "Coros"],
                          ["saved", "Mi biblioteca"],
                        ] as const
                      ).map(([shelf, label]) => (
                        <button
                          key={shelf}
                          aria-pressed={songShelf === shelf}
                          className={songShelf === shelf ? "primary" : ""}
                          onClick={() => {
                            setSongShelf(shelf);
                            setPage(0);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {hymnbooksPartial && songShelf !== "saved" && (
                      <p role="status">
                        Algunos cancioneros no se pudieron abrir.
                      </p>
                    )}
                    <div className="catalogFilters">
                      <label>
                        Ordenar
                        <select
                          value={catalogOrder}
                          onChange={(event) => {
                            setCatalogOrder(event.target.value);
                            setPage(0);
                          }}
                        >
                          <option value="featured">
                            Mi biblioteca y español primero
                          </option>
                          <option value="title">Título A–Z</option>
                          <option value="tempo">Tempo</option>
                        </select>
                      </label>
                      <label>
                        Tonalidad
                        <select
                          value={catalogKey}
                          onChange={(event) => {
                            setCatalogKey(event.target.value);
                            setPage(0);
                          }}
                        >
                          <option value="">Todas las tonalidades</option>
                          {Array.from(
                            new Set(
                              catalogIndex
                                .filter(({ s }) => !s.textOnly)
                                .map(({ s }) => s.key),
                            ),
                          )
                            .sort()
                            .map((key) => (
                              <option key={key}>{key}</option>
                            ))}
                        </select>
                      </label>
                      {tab !== "choirs" && (
                        <label>
                          Categoría
                          <select
                            value={catalogCategory}
                            onChange={(event) => {
                              setCatalogCategory(event.target.value);
                              setPage(0);
                            }}
                          >
                            <option value="">Todas las categorías</option>
                            {Array.from(
                              new Set(
                                catalogIndex.flatMap(({ s }) =>
                                  s.category ? [s.category] : [],
                                ),
                              ),
                            )
                              .sort()
                              .map((category) => (
                                <option key={category}>{category}</option>
                              ))}
                          </select>
                        </label>
                      )}
                    </div>
                    <div className="catalogCards">
                      {results
                        .slice(page * 40, (page + 1) * 40)
                        .map(({ s }, i) => (
                          <div className="libraryRow" key={s.id}>
                            <span className="num">
                              {String(page * 40 + i + 1).padStart(2, "0")}
                            </span>
                            <button
                              className="trackTitle"
                              onClick={() => showSong(s)}
                            >
                              <strong>{s.title}</strong>
                              <small>
                                {s.artist || "Autor sin registrar"} ·{" "}
                                {s.textOnly
                                  ? "Datos musicales por confirmar"
                                  : (s.meterSuggested
                                      ? "Compás por confirmar"
                                      : s.meter) +
                                    " · " +
                                    s.bpm +
                                    " BPM"}{" "}
                                {s.category && " · " + s.category}
                                {!savedSongIds.has(s.id) && " · Cancionero"}
                              </small>
                            </button>
                            <span className="key">
                              {s.textOnly ? "Por confirmar" : s.key}
                            </span>
                            {editable && !savedSongIds.has(s.id) && (
                              <button
                                aria-label={
                                  "Añadir " + s.title + " a mi biblioteca"
                                }
                                disabled={addingSong}
                                onClick={async () => {
                                  setAddingSong(true);
                                  try {
                                    await addCatalogSongs([s]);
                                  } catch (error) {
                                    report(error);
                                  } finally {
                                    setAddingSong(false);
                                  }
                                }}
                              >
                                <Plus />
                              </button>
                            )}
                            {editable && savedSongIds.has(s.id) && (
                              <button
                                aria-label={"Editar " + s.title}
                                onClick={() => songEditor(s)}
                              >
                                <Pencil />
                              </button>
                            )}
                          </div>
                        ))}
                    </div>
                    {!results.length &&
                      (!hymnbooksLoading || songShelf === "saved") && (
                        <p>
                          {query || catalogKey || catalogCategory
                            ? "No se encontraron canciones con estos filtros."
                            : songShelf === "saved"
                              ? "Usa el botón Añadir junto a una canción para guardarla aquí."
                              : "No hay canciones disponibles para esta selección."}
                        </p>
                      )}
                    {results.length > 40 && (
                      <div className="row">
                        <button
                          disabled={!page}
                          onClick={() => setPage(page - 1)}
                        >
                          Anterior
                        </button>
                        <span>Página {page + 1}</span>
                        <button
                          disabled={(page + 1) * 40 >= results.length}
                          onClick={() => setPage(page + 1)}
                        >
                          Siguiente
                        </button>
                      </div>
                    )}
                  </section>
                  {query.trim() && (
                    <section className="tool">
                      <h3>Consultar fuentes externas</h3>
                      <p>
                        Abre la versión del proveedor. Para importarla, registra
                        su procedencia y tus derechos de uso.
                      </p>
                      <div className="row">
                        {providers.map((p) => (
                          <a
                            className="button"
                            key={p.name}
                            href={p.search(query)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {p.name}
                            <ExternalLink />
                          </a>
                        ))}
                      </div>
                    </section>
                  )}
                </>
              )}
              {tab === "services" && (
                <ChurchSchedule
                  desk={desk}
                  services={ordered}
                  selected={service}
                  select={choose}
                  editable={editable}
                  live={live}
                  projectable={projectable}
                  open={(service, entry) =>
                    showSong(entry.score, service, entry)
                  }
                  edit={newPlan}
                  openPlan={(service) => choosePlan(service, "plan")}
                  openStage={(service, entry) =>
                    projectable
                      ? choosePlan(service, "live")
                      : entry
                        ? showSong(entry.score, service, entry)
                        : choosePlan(service, "plan")
                  }
                  cue={collaboration?.cue}
                  save={(services) => save({ ...desk, services })}
                />
              )}
              {(["plan", "practice"].includes(tab) ||
                (projectable && tab === "live")) && (
                <>
                  <SectionHeading
                    icon={navigation[tab].icon}
                    title={tabNames[tab]}
                    description={
                      tab === "live"
                        ? "Prepara el contenido y envíalo cuando esté listo."
                        : tab === "practice"
                          ? "Practica las canciones del próximo culto y marca las que ya tienes listas."
                          : "Consulta el orden de las canciones, las tonalidades y los responsables de cada culto."
                    }
                  />
                  {tab === "live" && projectable ? (
                    <ProjectionControls
                      output={proj}
                      openBible={() => navigate("bible")}
                      openSongs={() => navigate("library")}
                    />
                  ) : (
                    <div className="row">
                      <button onClick={() => navigate("services")}>
                        <CalendarDays /> Ir a Cultos
                      </button>
                      {tab === "plan" && service && (
                        <button onClick={() => choosePlan(service, "practice")}>
                          <Headphones /> Ensayar este repertorio
                        </button>
                      )}
                    </div>
                  )}
                  {service ? (
                    <>
                      <div className="serviceWorkspace">
                        <WeeklyAgenda
                          services={ordered}
                          selected={service.id}
                          select={choose}
                        />
                        <div className="serviceWorkDetail">
                          <section className="serviceWorkBanner">
                            <span className="eyebrow">
                              {tab === "practice"
                                ? "Ensayo"
                                : "Culto seleccionado"}
                            </span>
                            <h2>{service.name}</h2>
                            <p>
                              {dateLabel(service.date)} ·{" "}
                              {timeLabel(service.time)} ·{" "}
                              {numberOfSongs(service.entries.length)}
                            </p>
                          </section>
                          <div className="serviceCredits">
                            <div className="catalogPanel">
                              <Users />
                              <span>
                                <strong>Líder de alabanza</strong>
                                <small>
                                  {service.culto?.leader || "Por asignar"}
                                </small>
                              </span>
                            </div>
                            {collaboration?.church.administrator && (
                              <div className="catalogPanel">
                                <UserRound />
                                <span>
                                  <strong>Administrador</strong>
                                  <small>
                                    {collaboration.church.administrator}
                                  </small>
                                </span>
                              </div>
                            )}
                            {tab === "practice" && (
                              <div className="catalogPanel">
                                <Headphones />
                                <span>
                                  <strong>Práctica completada</strong>
                                  <small>
                                    {
                                      service.entries.filter(
                                        (entry) => entry.practiced,
                                      ).length
                                    }{" "}
                                    de {service.entries.length} canciones
                                  </small>
                                </span>
                              </div>
                            )}
                          </div>
                          <div className="row planControls">
                            {editable && (
                              <button onClick={() => newPlan(service)}>
                                <Pencil /> Editar culto
                              </button>
                            )}
                            {editable && tab === "plan" && (
                              <button
                                onClick={() =>
                                  newPlan({
                                    ...structuredClone(service),
                                    id: uid(),
                                    name: service.name + " (copia)",
                                    published: false,
                                    entries: service.entries.map((e) => ({
                                      ...e,
                                      id: uid(),
                                      practiced: false,
                                    })),
                                  })
                                }
                              >
                                <Copy /> Duplicar culto
                              </button>
                            )}
                          </div>
                          {tab === "live" ? (
                            <Live
                              key={service.id}
                              service={service}
                              open={(entry) =>
                                showSong(entry.score, service, entry)
                              }
                              project={proj.show}
                              cue={
                                editable && collaboration && service.published
                                  ? (entry, fragment) =>
                                      collaboration
                                        .cue(service.id, entry.id, fragment)
                                        .catch(report)
                                  : undefined
                              }
                              end={
                                editable &&
                                collaboration &&
                                live?.serviceId === service.id
                                  ? () =>
                                      void collaboration.endLive().catch(report)
                                  : undefined
                              }
                            />
                          ) : (
                            <section className="catalogPanel repertoirePanel">
                              <h3 className="eyebrow">
                                <Music2 />{" "}
                                {tab === "practice"
                                  ? "Canciones para el ensayo"
                                  : "Orden del repertorio"}
                              </h3>
                              {renderEntries(service, tab === "practice")}
                            </section>
                          )}
                          {service.notes && (
                            <div className="tool">
                              <h3>Notas del director</h3>
                              <p>{service.notes}</p>
                            </div>
                          )}
                          {collaboration?.online &&
                            service.published &&
                            service.team.some(
                              (a) => a.memberId === collaboration.userId,
                            ) && (
                              <section className="tool">
                                <h3>Mi participación</h3>
                                <p>
                                  {
                                    service.team.find(
                                      (a) =>
                                        a.memberId === collaboration.userId,
                                    )?.status
                                  }
                                </p>
                                <div className="row">
                                  <button
                                    onClick={() =>
                                      void collaboration
                                        .attendance(service.id, "Confirmado")
                                        .catch(report)
                                    }
                                  >
                                    Confirmar asistencia
                                  </button>
                                  <button
                                    onClick={() =>
                                      void collaboration
                                        .attendance(service.id, "No disponible")
                                        .catch(report)
                                    }
                                  >
                                    No estoy disponible
                                  </button>
                                </div>
                              </section>
                            )}
                          {editable && !service.entries.length && (
                            <button onClick={() => newPlan(service)}>
                              <Plus /> Añadir canciones
                            </button>
                          )}
                          <div className="row spaced">
                            <button onClick={() => exportOrder(service)}>
                              <Download /> Exportar orden
                            </button>
                            {(!collaboration || collaboration.online) && (
                              <button onClick={prepare}>
                                <WifiOff /> Preparar este culto para usar sin
                                internet
                              </button>
                            )}
                          </div>
                          {prepared && <p role="status">{prepared}</p>}
                        </div>
                      </div>
                    </>
                  ) : (
                    empty
                  )}
                </>
              )}
              {tab === "tools" && (
                <>
                  <SectionHeading
                    icon={SlidersHorizontal}
                    title="Herramientas musicales"
                    description="Práctica y ensayo"
                  />
                  <Metronome />
                </>
              )}
              {tab === "team" && (
                <Family
                  tab={familyTab}
                  selectTab={setFamilyTab}
                  unread={collaboration?.unreadMessages ?? 0}
                  writable={
                    !collaboration ||
                    (collaboration.online && collaboration.writable)
                  }
                  openBilling={openPlan}
                  church={collaboration?.church}
                  userId={collaboration?.userId}
                  services={ordered}
                  openService={(service) => choosePlan(service, "plan")}
                  openCenter={openCenter}
                  localRoster={
                    !collaboration && (
                      <section
                        className="familyPanel"
                        aria-label="Equipo musical"
                      >
                        <h2>
                          <Users /> Integrantes de este dispositivo
                        </h2>
                        <form
                          className="row"
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (!member.trim()) return;
                            try {
                              await save({
                                ...desk,
                                members: [
                                  ...desk.members,
                                  {
                                    id: uid(),
                                    name: member.trim(),
                                    instrument: instrument.trim(),
                                  },
                                ],
                              });
                              setMember("");
                            } catch (e) {
                              report(e);
                            }
                          }}
                        >
                          <label>
                            Nombre
                            <input
                              required
                              value={member}
                              onChange={(e) => setMember(e.target.value)}
                            />
                          </label>
                          <label>
                            Instrumento o función
                            <input
                              required
                              value={instrument}
                              onChange={(e) => setInstrument(e.target.value)}
                            />
                          </label>
                          <button className="primary">
                            <Plus /> Añadir integrante
                          </button>
                        </form>

                        {desk.members.map((m) => (
                          <div className="libraryRow" key={m.id}>
                            <Users />
                            <div>
                              <strong>{m.name}</strong>
                              <p>{m.instrument}</p>
                            </div>
                            <small>
                              {
                                desk.services.filter((s) =>
                                  s.team.some((a) => a.memberId === m.id),
                                ).length
                              }{" "}
                              cultos asignados
                            </small>
                          </div>
                        ))}
                        {!desk.members.length && (
                          <p>Añade a los músicos que vas a asignar al culto.</p>
                        )}
                      </section>
                    )
                  }
                  attendance={collaboration?.attendance}
                />
              )}
              {tab === "bible" && (
                <Bible
                  project={projectable ? proj.show : undefined}
                  prepareScreen={projectable ? proj.prepareScreen : undefined}
                  initial={bibleQuery}
                  space={space}
                />
              )}
              {tab === "settings" && (
                <>
                  <SectionHeading icon={Settings2} title="Configuración" />
                  <section className="tool">
                    <h3>Apariencia y pantallas</h3>
                    <label>
                      Tema de Sonorama
                      <select
                        value={theme}
                        onChange={(event) =>
                          setTheme(
                            event.target.value === "dark" ? "dark" : "light",
                          )
                        }
                      >
                        <option value="light">Claro</option>
                        <option value="dark">Oscuro</option>
                      </select>
                    </label>
                    {projectable && (
                      <button onClick={() => navigate("live")}>
                        <Monitor /> Configurar proyección
                      </button>
                    )}
                  </section>
                  {collaboration ? (
                    <section className="tool">
                      <h3>Mi iglesia</h3>
                      <p>
                        {collaboration.church.name} · {desk.role}
                      </p>
                      <div className="row">
                        <button onClick={() => openCenter()}>
                          Administrar mi cuenta y mis iglesias
                        </button>
                        <button onClick={switchSpace}>
                          Volver a mi espacio local
                        </button>
                        {editable && (
                          <button
                            onClick={async () => {
                              try {
                                const local = await loadDesk("personal");
                                if (
                                  !local.songs.length &&
                                  !local.services.length
                                ) {
                                  setNotice(
                                    "Tu biblioteca personal está vacía.",
                                  );
                                  return;
                                }
                                setLocalTransfer(local);
                                setModal("local-transfer");
                              } catch (error) {
                                report(error);
                              }
                            }}
                          >
                            Copiar mi repertorio local
                          </button>
                        )}
                        <button
                          onClick={() =>
                            void collaboration
                              .clearOffline()
                              .then(() =>
                                setNotice(
                                  "Se eliminó la copia sin conexión de este dispositivo.",
                                ),
                              )
                              .catch(report)
                          }
                        >
                          Eliminar copia sin conexión
                        </button>
                      </div>
                    </section>
                  ) : (
                    <>
                      <section className="tool">
                        <h3>Mi espacio</h3>
                        <p>
                          {space === "demo"
                            ? "Estás explorando el repertorio de demostración. Tu biblioteca personal tiene su propio espacio."
                            : "Tus canciones, cultos y músicos se guardan en este dispositivo."}
                        </p>
                        {space === "demo" ? (
                          <button onClick={switchSpace}>
                            Abrir mi espacio personal
                          </button>
                        ) : (
                          <button onClick={() => openCenter()}>
                            Abrir mi cuenta y mis iglesias
                          </button>
                        )}
                      </section>
                      <section className="tool">
                        <h3>Perfil en este dispositivo</h3>
                        <div className="row">
                          <label>
                            Función
                            <select
                              value={desk.role}
                              onChange={(e) =>
                                void save({
                                  ...desk,
                                  role: e.target.value,
                                }).catch(report)
                              }
                            >
                              {["Músico", "Director", "Operador"].map((n) => (
                                <option key={n}>{n}</option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Instrumento
                            <select
                              value={desk.instrument}
                              onChange={(e) =>
                                void save({
                                  ...desk,
                                  instrument: e.target.value,
                                }).catch(report)
                              }
                            >
                              {[
                                "Guitarra",
                                "Teclado",
                                "Bajo",
                                "Batería",
                                "Cantante",
                                "Corista",
                                "Otro",
                              ].map((n) => (
                                <option key={n}>{n}</option>
                              ))}
                            </select>
                          </label>
                        </div>
                      </section>
                      <section className="tool">
                        <h3>Copias y recuperación</h3>
                        <p>
                          La copia incluye canciones, arreglos, equipo y cultos.
                          Guarda los archivos de audio por separado.
                        </p>
                        <div className="row">
                          <button
                            onClick={() =>
                              download(
                                "sonorama-" + space + ".json",
                                JSON.stringify(desk),
                                "application/json",
                              )
                            }
                          >
                            <Download /> Exportar copia
                          </button>
                          <label className="fileButton">
                            Abrir copia
                            <input
                              type="file"
                              accept=".json"
                              onChange={async (e) => {
                                try {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  if (f.size > 32e6)
                                    throw Error("El archivo supera 32 MB.");
                                  const x = JSON.parse(await f.text());
                                  if (!validDesk(x))
                                    throw Error(
                                      "La copia no tiene el formato de Sonorama.",
                                    );
                                  setBackup(x);
                                  setModal("restore");
                                } catch (e) {
                                  report(e);
                                }
                              }}
                            />
                          </label>
                        </div>
                      </section>
                      {space === "personal" && (
                        <Legacy desk={desk} save={save} report={report} />
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </main>
        <nav className="bottomNav" aria-label="Navegación principal">
          {(audiovisual ? ["home", "services", "live", "bible", "team"] : mobileTabs)
            .map((id) => navigation[id])
            .map((n) => (
              <button
                className={tab === n.id ? "active" : ""}
                key={n.id}
                aria-current={tab === n.id ? "page" : undefined}
                aria-description={
                  n.id === "team" && collaboration?.unreadMessages
                    ? collaboration.unreadMessages + " mensajes sin leer"
                    : undefined
                }
                onClick={() => navigate(n.id)}
              >
                <n.icon />
                {shortTab[n.id] || n.name}
                {n.id === "team" && Boolean(collaboration?.unreadMessages) && (
                  <i aria-hidden="true" />
                )}
              </button>
            ))}
        </nav>
      </div>
      {editable && modal === "song" && (
        <Editor
          song={edit}
          churchId={collaboration?.church.id}
          space={space}
          shared={Boolean(collaboration)}
          songs={desk.songs}
          close={() => setModal("")}
          save={saveSong}
        />
      )}
      {editable && modal === "service" && (
        <PlanForm
          service={editPlan}
          desk={desk}
          shared={Boolean(collaboration)}
          save={savePlan}
          close={() => setModal("")}
        />
      )}
      {editable &&
        collaboration &&
        modal === "local-transfer" &&
        localTransfer && (
          <Dialog title="Copiar a mi iglesia" close={() => setModal("")}>
            <p>
              Copia las canciones autorizadas y los cultos de tu espacio
              personal a {collaboration.church.name}. Los cultos se guardarán
              como borradores.
            </p>
            <p>
              La copia omite las asignaciones personales, las notas privadas y
              los archivos de audio.
            </p>
            <footer>
              <button onClick={() => setModal("")}>Cancelar</button>
              <button
                className="primary"
                onClick={async () => {
                  const songs = localTransfer.songs
                    .filter(
                      (s) =>
                        !desk.songs.some((existing) => existing.id === s.id),
                    )
                    .map((s) => ({ ...s, notes: "" }));
                  const services = localTransfer.services
                    .filter(
                      (s) =>
                        !desk.services.some((existing) => existing.id === s.id),
                    )
                    .map((s) => ({
                      ...s,
                      published: false,
                      team: [],
                      notes: "",
                      entries: s.entries.map((e) => ({
                        ...e,
                        score: { ...e.score, notes: "" },
                        practiced: false,
                      })),
                    }));
                  try {
                    if (songs.length || services.length)
                      await save({
                        ...desk,
                        songs: [...desk.songs, ...songs],
                        services: [...desk.services, ...services],
                      });
                    setModal("");
                    setLocalTransfer(undefined);
                    setNotice(
                      songs.length +
                        " canciones y " +
                        services.length +
                        " cultos añadidos.",
                    );
                  } catch (e) {
                    setModal("");
                    report(e);
                  }
                }}
              >
                Copiar a la iglesia
              </button>
            </footer>
          </Dialog>
        )}
      {modal === "restore" && backup && (
        <Dialog title="Restaurar copia" close={() => setModal("")}>
          <p>
            Esta copia reemplazará las canciones, cultos e integrantes de este
            espacio con {backup.songs.length} canciones y{" "}
            {backup.services.length} cultos.
          </p>
          <button
            onClick={() =>
              download(
                "antes-de-restaurar.json",
                JSON.stringify(desk),
                "application/json",
              )
            }
          >
            Guardar copia actual
          </button>
          <footer>
            <button onClick={() => setModal("")}>Cancelar</button>
            <button
              className="primary"
              onClick={async () => {
                try {
                  await save({ ...backup, rev: desk.rev });
                  setModal("");
                  setBackup(undefined);
                  setNotice("Copia restaurada.");
                } catch (e) {
                  report(e);
                }
              }}
            >
              Restaurar este espacio
            </button>
          </footer>
        </Dialog>
      )}
      {modal === "search" && (
        <Dialog title="Buscar en mi espacio" close={() => setModal("")}>
          <div className="searchRow">
            <Search />
            <input
              autoFocus
              placeholder="Canciones, cultos, personas o acciones"
              aria-label="Búsqueda universal"
              value={global}
              onChange={(e) => setGlobal(e.target.value)}
            />
          </div>
          {global.trim() && (
            <button onClick={() => searchOnline(global)}>
              <Sparkles /> Buscar esta canción en Google
            </button>
          )}
          {[
            ...nav
              .filter((n) => projectable || n.id !== "live")
              .map((n) => ({
                name: n.name,
                detail: "Ir a módulo",
                action: () => navigate(n.id),
              })),
            {
              name: "Metrónomo",
              detail: "Herramienta",
              action: () => navigate("tools"),
            },
            {
              name: "Próximo ensayo",
              detail: "Ensayos",
              action: () => navigate("practice"),
            },
            {
              name: "Repertorio del domingo",
              detail: "Próximo culto",
              action: () =>
                next ? choosePlan(next, "plan") : navigate("services"),
            },
            {
              name: "Buscar coro",
              detail: "Biblioteca",
              action: () => navigate("library"),
            },
            ...desk.services.map((s) => ({
              name: s.name,
              detail: s.date,
              action: () => choosePlan(s, "plan"),
            })),
            ...desk.members.map((m) => ({
              name: m.name,
              detail: m.instrument,
              action: () => navigate("team"),
            })),
            ...desk.songs.map((s) => ({
              name: s.title,
              detail: "Canción · " + s.key,
              action: () => showSong(s),
            })),
          ]
            .filter((x) => fold(x.name).includes(fold(global)))
            .slice(0, 20)
            .map((x, i) => (
              <button className="result" key={i} onClick={x.action}>
                <strong>{x.name}</strong>
                <small>{x.detail}</small>
              </button>
            ))}
          {global && (
            <button
              className="result"
              onClick={() => {
                navigate("bible");
                setBibleQuery(global);
              }}
            >
              <BookOpen /> Buscar «{global}» en la Biblia
            </button>
          )}
        </Dialog>
      )}
      {editable && modal === "songbook-import" && (
        <SongbookImport
          initialFiles={songPhotos}
          churchId={collaboration?.church.id}
          songs={desk.songs}
          add={addCatalogSongs}
          close={() => {
            setSongPhotos([]);
            setModal("");
          }}
          openCenter={openCenter}
          openCatalog={() => {
            setSongPhotos([]);
            setModal("shared-catalog");
          }}
        />
      )}
      {modal === "shared-catalog" && (
        <SharedCatalog
          songs={desk.songs}
          church={collaboration?.church.id}
          close={() => setModal("")}
          add={editable ? addCatalogSongs : undefined}
        />
      )}
      {modal === "song-finder" && (
        <SongFinder
          initial={webQuery}
          churchId={collaboration?.church.id}
          close={() => setModal("")}
          openCenter={openCenter}
          library={desk.songs}
          add={editable ? (score) => addCatalogSongs([score]) : undefined}
        />
      )}
    </div>
  );
}
function Legacy({
  desk,
  save,
  report,
}: {
  desk: Desk;
  save: (d: Desk) => Promise<void>;
  report: (e: unknown) => void;
}) {
  const [cached] = useState(() => {
    function read(key: string) {
      try {
        return JSON.parse(localStorage.getItem(key) || "null");
      } catch {
        return null;
      }
    }
    return {
      songs: read("sonorama_cached_songs"),
      cultos: read("sonorama_cached_cultos"),
    };
  });
  const detected =
    (Array.isArray(cached.songs) && Boolean(cached.songs.length)) ||
    (cached.cultos &&
      typeof cached.cultos === "object" &&
      Object.keys(cached.cultos).length > 0);
  async function recover(source: unknown) {
    try {
      const result = restoreLegacy(desk, source);
      if (result.songs || result.cultos) await save(result.desk);
      report(
        "Recuperación local: " +
          result.songs +
          " canciones y " +
          result.cultos +
          " cultos. " +
          (result.missing
            ? result.missing +
              " canciones de cultos necesitan la biblioteca original. "
            : "") +
          (result.skipped
            ? result.skipped + " registros requieren revisión."
            : ""),
      );
    } catch (e) {
      report(e);
    }
  }
  return (
    <section className="tool">
      <h3>Recuperar cultos y canciones anteriores</h3>
      <p>
        Recupera el material que tienes autorización para usar. Los cultos
        recuperados llegan como borradores al espacio personal.
      </p>
      <div className="row">
        {Boolean(detected) && (
          <button onClick={() => void recover(cached)}>
            Recuperar datos de este navegador
          </button>
        )}
        <label className="fileButton">
          Importar respaldo anterior
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                if (file.size > 32e6) throw Error("El respaldo supera 32 MB.");
                await recover(JSON.parse(await file.text()));
              } catch (error) {
                report(error);
              }
            }}
          />
        </label>
      </div>
    </section>
  );
}
