import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Church,
  Copy,
  Link,
  LogOut,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { Dialog } from "./dialog";
import {
  activeChurch,
  churchApi,
  ChurchError,
  type Selection,
} from "./church-client";
import {
  roleLabel,
  invitationCode,
  roles,
  type Account,
  type ChurchSummary,
  type Role,
  type ChurchMember,
  type Invitation,
} from "./church-model";
import { clearChurchCache } from "./storage";
import { Profile } from "./Profile";

export function ChurchCenter({
  close,
  select,
  exit,
  selected,
  initialCode,
  initialJoin,
  googleReturn,
  openPlan,
}: {
  close: () => void;
  select: (s: Selection) => void;
  exit: () => void;
  selected: Selection | null;
  initialCode: string;
  initialJoin: boolean;
  googleReturn?: string;
  openPlan: () => void;
}) {
  const [account, setAccount] = useState<Account | null>(null),
    [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState<"login" | "register" | "recover">("login"),
    [user, setUser] = useState(""),
    [pass, setPass] = useState(""),
    [name, setName] = useState(""),
    [recoveryInput, setRecoveryInput] = useState(""),
    [recovery, setRecovery] = useState("");
  const [churchName, setChurchName] = useState(""),
    [invite, setInvite] = useState(initialCode),
    [joining, setJoining] = useState(initialJoin || Boolean(initialCode)),
    [managed, setManaged] = useState<ChurchSummary | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [google, setGoogle] = useState(false);
  useEffect(() => {
    let active = true;
    churchApi
      .account()
      .then((a) => {
        if (active) {
          setAccount(a);
          setLoaded(true);
          if (a && selected && a.user.id !== selected.userId) exit();
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    churchApi
      .features()
      .then((features) => {
        if (active) setGoogle(features.google);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  async function perform(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function accountAction() {
    const result = await churchApi.auth(mode, {
      username: user,
      password: pass,
      name,
      code: recoveryInput.trim(),
    });
    if (result.recovery) setRecovery(result.recovery);
    setPass("");
    setRecoveryInput("");
    const fresh = await churchApi.account();
    setAccount(fresh);
    if (fresh && activeChurch()?.userId !== fresh.user.id) {
      await clearChurchCache().catch(() => {});
      exit();
    }
  }
  async function enter(action: Promise<{ id: string }>) {
    const { id } = await action;
    select({ id, userId: account!.user.id });
  }
  return (
    <Dialog title="Iglesias" close={close}>
      {googleReturn && googleReturn !== "sesion" && (
        <p role="status" className="message">
          {googleReturn === "vinculado"
            ? "Google quedó vinculado a tu cuenta."
            : googleReturn === "no-vinculado"
              ? "Entra con tu usuario de Sonorama y vincula Google desde tu perfil."
              : googleReturn === "ya-vinculado"
                ? "La cuenta de Google ya está vinculada a otro perfil o tu perfil ya tiene una cuenta vinculada."
                : "No se completó la conexión con Google. Intenta de nuevo."}
        </p>
      )}
      {error && (
        <p role="alert" className="message">
          {error}
        </p>
      )}
      {recovery && (
        <section className="tool">
          <h3>Código de recuperación</h3>
          <p>
            Guárdalo en un lugar seguro. Si olvidas tu contraseña, podrás
            restablecerla una vez con este código.
          </p>
          <label>
            Código
            <input
              readOnly
              value={recovery}
              autoFocus
              onFocus={(e) => e.target.select()}
            />
          </label>
          <button onClick={() => setRecovery("")}>Ya guardé el código</button>
        </section>
      )}
      {!loaded && !error && <p role="status">Comprobando tu sesión…</p>}
      {loaded && !account && (
        <>
          <p>
            {joining
              ? "Inicia sesión o crea una cuenta para aceptar la invitación."
              : "Crea tu cuenta para empezar. Cuando crees una iglesia, serás su administrador."}
          </p>
          {joining && (
            <label>
              Código de invitación de tu iglesia
              <input
                maxLength={256}
                value={invite}
                autoComplete="off"
                onChange={(e) => setInvite(e.target.value)}
              />
            </label>
          )}
          {!joining && mode !== "recover" && (
            <button type="button" onClick={() => setJoining(true)}>
              Tengo un código de invitación
            </button>
          )}
          {mode !== "recover" && (
            <button
              className={google ? "primary" : ""}
              type="button"
              disabled={busy || !google}
              onClick={() =>
                void perform(async () => {
                  const code = joining
                    ? invite.trim().split("#invitacion=").at(-1)
                    : undefined;
                  location.assign((await churchApi.google("login", code)).url);
                })
              }
            >
              Entrar con Google
            </button>
          )}
          {mode !== "recover" && !google && (
            <small>
              El acceso con Google se habilita al configurar OAuth en el
              servidor.
            </small>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void perform(accountAction);
            }}
          >
            {mode === "register" && (
              <label>
                Nombre visible
                <input
                  required
                  maxLength={80}
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
            <label>
              Usuario
              <input
                required
                autoComplete="username"
                minLength={3}
                maxLength={40}
                value={user}
                onChange={(e) => setUser(e.target.value)}
              />
            </label>
            {mode === "recover" && (
              <label>
                Código de recuperación
                <input
                  required
                  autoComplete="off"
                  value={recoveryInput}
                  onChange={(e) => setRecoveryInput(e.target.value)}
                />
              </label>
            )}
            <label>
              {mode === "recover" ? "Nueva contraseña" : "Contraseña"}
              <input
                required
                minLength={mode === "login" ? 1 : 12}
                maxLength={128}
                type="password"
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                value={pass}
                onChange={(e) => setPass(e.target.value)}
              />
            </label>
            <div className="row">
              <button className="primary" disabled={busy}>
                {mode === "register"
                  ? "Crear cuenta"
                  : mode === "recover"
                    ? "Cambiar contraseña"
                    : "Iniciar sesión"}
              </button>
              {mode === "login" ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("register");
                      setError("");
                    }}
                  >
                    Crear una cuenta
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("recover");
                      setError("");
                    }}
                  >
                    Recuperar contraseña
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError("");
                  }}
                >
                  Volver al inicio de sesión
                </button>
              )}
            </div>
          </form>
        </>
      )}
      {account && !recovery && !managed && (
        <>
          <div className="sectionHead">
            <div>
              <strong>{account.user.name}</strong>
              <p>
                {account.user.username.startsWith("google:")
                  ? "Cuenta de Google"
                  : "@" + account.user.username}
              </p>
            </div>
            <button
              disabled={busy}
              onClick={() =>
                void perform(async () => {
                  await churchApi.logout();
                  await clearChurchCache().catch(() => {});
                  setAccount(null);
                  exit();
                })
              }
            >
              <LogOut /> Cerrar sesión
            </button>
            <button onClick={openPlan}>Mi plan de Sonorama</button>
          </div>
          <Profile />
          {!joining && (
            <form
              className="tool"
              onSubmit={(e) => {
                e.preventDefault();
                void perform(() => enter(churchApi.create(churchName)));
              }}
            >
              <h3>
                <Church /> Crear una iglesia
              </h3>
              <p>
                Tu cuenta quedará a cargo de los cultos, los integrantes y las
                invitaciones.
              </p>
              <label>
                Nombre de la iglesia
                <input
                  required
                  maxLength={90}
                  value={churchName}
                  onChange={(e) => setChurchName(e.target.value)}
                />
              </label>
              <button className="primary" disabled={busy}>
                <Plus /> Crear iglesia
              </button>
            </form>
          )}
          {joining ? (
            <form
              className="tool"
              onSubmit={(e) => {
                e.preventDefault();
                void perform(async () => {
                  const code = invitationCode(
                    invite.trim().split("#invitacion=").at(-1) || "",
                  );
                  if (!code)
                    throw Error(
                      "Revisa el código o el enlace que te compartieron.",
                    );
                  await enter(churchApi.join(code));
                });
              }}
            >
              <h3>
                <Link /> Unirse con una invitación
              </h3>
              <label>
                Enlace o código de invitación
                <input
                  required
                  value={invite}
                  autoComplete="off"
                  onChange={(e) => setInvite(e.target.value)}
                />
              </label>
              <button className="primary" disabled={busy}>
                Unirme <ArrowRight />
              </button>
            </form>
          ) : (
            <button type="button" onClick={() => setJoining(true)}>
              Unirme con una invitación
            </button>
          )}
          {joining && (
            <button type="button" onClick={() => setJoining(false)}>
              Quiero crear mi iglesia
            </button>
          )}
          {account.churches.map((c) => (
            <div className="churchRow" key={c.id}>
              <button
                className="trackTitle"
                onClick={() => select({ id: c.id, userId: account.user.id })}
              >
                <strong>
                  {c.name}
                  {selected?.id === c.id ? " · Abierta" : ""}
                </strong>
                <small>{roleLabel[c.role]}</small>
              </button>
              {c.role === "owner" && (
                <button onClick={() => setManaged(c)}>Gestionar acceso</button>
              )}
            </div>
          ))}
          {selected && (
            <button
              onClick={() => {
                exit();
                close();
              }}
            >
              Volver a mi espacio local
            </button>
          )}
        </>
      )}
      {account && managed && (
        <ChurchAccess
          key={managed.id}
          church={managed}
          back={() => setManaged(null)}
        />
      )}
    </Dialog>
  );
}

function ChurchAccess({
  church,
  back,
}: {
  church: ChurchSummary;
  back: () => void;
}) {
  const [members, setMembers] = useState<ChurchMember[]>([]),
    [invites, setInvites] = useState<Invitation[]>([]),
    [role, setRole] = useState<Role>("musician"),
    [link, setLink] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [removing, setRemoving] = useState<string>();
  const roleOptions = roles.filter((r) => r !== "owner");
  const visibleCode = link
    ? new URLSearchParams(new URL(link).hash.slice(1)).get("invitacion") || ""
    : "";
  async function copyInvitation(value: string, feedback: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(feedback);
    } catch {
      setNotice("Selecciona y copia el texto del campo.");
    }
  }
  async function refresh() {
    const a = await churchApi.access(church.id);
    setMembers(a.members);
    setInvites(a.invitations);
  }
  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh().catch((e) => setError(e.message));
  }, [church.id]);
  return (
    <>
      <button onClick={back}>Volver a mis iglesias</button>
      <h3 className="spaced">{church.name}</h3>
      {error && <p role="alert">{error}</p>}
      <section className="tool">
        <h3>
          <Users /> Integrantes y funciones
        </h3>
        {members.map((m) => (
          <div className="churchRow" key={m.id}>
            <strong>{m.name}</strong>
            {m.role === "owner" ? (
              <small>Administrador</small>
            ) : (
              <>
                <select
                  aria-label={"Función de " + m.name}
                  value={m.role}
                  disabled={busy}
                  onChange={(e) =>
                    void act(() =>
                      churchApi.change(church.id, m.id, e.target.value as Role),
                    )
                  }
                >
                  {roleOptions.map((r) => (
                    <option key={r} value={r}>
                      {roleLabel[r]}
                    </option>
                  ))}
                </select>
                {removing === m.id ? (
                  <>
                    <button
                      disabled={busy}
                      onClick={() =>
                        void act(async () => {
                          await churchApi.remove(church.id, m.id);
                          setRemoving(undefined);
                        })
                      }
                    >
                      Confirmar revocación
                    </button>
                    <button onClick={() => setRemoving(undefined)}>
                      Cancelar
                    </button>
                  </>
                ) : (
                  <button
                    aria-label={"Revocar acceso de " + m.name}
                    disabled={busy}
                    onClick={() => setRemoving(m.id)}
                  >
                    <Trash2 />
                  </button>
                )}
              </>
            )}
          </div>
        ))}
      </section>
      <section className="tool">
        <h3>
          <Link /> Invitar al equipo
        </h3>
        <p>
          El código y el enlace sirven una vez y vencen en 24 horas. Compártelos
          con la persona que quieres incorporar.
        </p>
        <div className="row">
          <label>
            Función de la invitación
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
            >
              {roleOptions.map((r) => (
                <option key={r} value={r}>
                  {roleLabel[r]}
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              void act(async () => {
                const created = await churchApi.invite(church.id, role);
                const url = new URL(location.pathname, location.origin);
                url.hash = "invitacion=" + created.code;
                setLink(url.href);
                setNotice("");
              })
            }
          >
            <Plus /> Crear invitación
          </button>
        </div>
        {link && (
          <div>
            <label>
              Código de la familia
              <input
                value={visibleCode}
                readOnly
                onFocus={(e) => e.target.select()}
              />
            </label>
            <button
              onClick={() =>
                void copyInvitation(visibleCode, "Código copiado.")
              }
            >
              <Copy /> Copiar código
            </button>
            <label>
              Enlace de invitación
              <input value={link} readOnly onFocus={(e) => e.target.select()} />
            </label>
            <button
              onClick={() => void copyInvitation(link, "Enlace copiado.")}
            >
              <Copy /> Copiar enlace
            </button>
            <p role="status">{notice}</p>
          </div>
        )}
        {invites.map((i) => (
          <div className="churchRow" key={i.id}>
            <span>
              {roleLabel[i.role]} · vence{" "}
              {new Date(i.expires).toLocaleString("es-CO")}
            </span>
            <button
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  await churchApi.cancel(church.id, i.id);
                  setLink("");
                })
              }
            >
              Cancelar invitación
            </button>
          </div>
        ))}
      </section>
    </>
  );
}
