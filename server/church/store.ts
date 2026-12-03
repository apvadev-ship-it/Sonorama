import { createHash, randomBytes } from "node:crypto";
import type { Database } from "bun:sqlite";
import {
  seed,
  validDesk,
  type Desk,
  type Entry,
  type Score,
} from "../../src/workstation/model";
import {
  canEdit,
  invitationCode,
  roleLabel,
  type Account,
  type ChurchMember,
  type ChurchSummary,
  type ChurchView,
  type Identity,
  type Invitation,
  type Role,
  type LiveState,
} from "../../src/workstation/church-model";
import { publicSlides } from "../../src/workstation/chart";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const token = () => randomBytes(32).toString("base64url");
const day = 86400_000;
export const sessionAge = 30 * day;
const arrangement = (entry: Entry) =>
  JSON.stringify([entry.score.id, entry.score.version, entry.key]);
type Session = Identity & { session: string };
type AccountRow = Identity & { password: string; recovery: string };
type ChurchRow = { id: string; name: string; rev: number; desk: string };
type Grant = Invitation & { church_id: string };
type PracticeRow = {
  service_id: string;
  entry_id: string;
  arrangement: string;
};
type MemberRow = { user_id: string; role: Role };

export function cleanScore(s: Score, withNotes: boolean): Score {
  return {
    id: s.id,
    title: s.title,
    artist: s.artist,
    key: s.key,
    bpm: s.bpm,
    meter: s.meter,
    rights: s.rights,
    source: s.source,
    category: s.category,
    textOnly: s.textOnly,
    meterSuggested: s.meterSuggested,
    version: s.version,
    notes: withNotes ? s.notes : "",
    sections: s.sections.map((h) => ({
      name: h.name,
      lines: h.lines.map((l) =>
        l.map((t) => ({ text: t.text, chord: t.chord })),
      ),
    })),
  };
}

export function churchStore(db: Database) {
  const sql = <T>(query: string) => db.query<T, any>(query);
  const person = sql<AccountRow>(
    "SELECT id,username,name,password,recovery FROM accounts WHERE username=?",
  );
  const findSession = sql<Session>(
    "SELECT a.id,a.username,a.name,s.digest AS session FROM sessions s JOIN accounts a ON a.id=s.user_id WHERE s.digest=? AND s.expires>?",
  );
  const findChurch = sql<ChurchRow>(
    "SELECT id,name,rev,desk FROM churches WHERE id=?",
  );
  const member = sql<MemberRow>(
    "SELECT user_id,role FROM memberships WHERE church_id=? AND user_id=?",
  );
  const list = sql<ChurchMember & { instrument: string }>(
    "SELECT a.id,a.name,m.role,a.instrument FROM memberships m JOIN accounts a ON a.id=m.user_id WHERE m.church_id=? ORDER BY a.name",
  );
  const findInv = sql<Grant>(
    "SELECT id,church_id,role,expires FROM invitations WHERE digest=? AND expires>?",
  );
  const practices = sql<PracticeRow>(
    "SELECT service_id,entry_id,arrangement FROM practice WHERE church_id=? AND user_id=?",
  );
  const currentLive = sql<LiveState>(
    "SELECT service_id AS serviceId,entry_id AS entryId,fragment,seq,updated_at AS updatedAt FROM live WHERE church_id=?",
  );

  function issue(userId: string) {
    const session = token(),
      now = Date.now();
    sql("DELETE FROM sessions WHERE expires<=?").run(now);
    sql("INSERT INTO sessions (digest,user_id,expires) VALUES (?,?,?)").run(
      digest(session),
      userId,
      now + sessionAge,
    );
    return session;
  }
  function access(id: string, uid: string) {
    const grant = member.get(id, uid);
    if (!grant) throw new HttpError(404, "No tienes acceso a esta iglesia.");
    return grant.role;
  }
  function owner(id: string, uid: string) {
    if (access(id, uid) !== "owner")
      throw new HttpError(
        403,
        "Solo el administrador puede gestionar el acceso.",
      );
  }
  function getView(id: string, user: Identity): ChurchView {
    const role = access(id, user.id),
      row = findChurch.get(id)!;
    const visible = JSON.parse(row.desk) as Desk,
      canReview = canEdit(role) || role === "pastor";
    const ownPractice = new Map(
      practices
        .all(id, user.id)
        .map((p) => [
          JSON.stringify([p.service_id, p.entry_id]),
          p.arrangement,
        ]),
    );
    function project(full: boolean): Desk {
      const members = list
        .all(id)
        .filter((m) => full || m.id === user.id)
        .map((m) => ({
          id: m.id,
          name: m.name,
          instrument: m.instrument || roleLabel[m.role],
        }));
      const services = visible.services
        .filter((s) => full || s.published)
        .map((s) => ({
          ...s,
          entries: s.entries.map((e) => ({
            ...e,
            score: cleanScore(e.score, full),
            practiced:
              ownPractice.get(JSON.stringify([s.id, e.id])) === arrangement(e),
          })),
          team: s.team.filter((a) => members.some((m) => m.id === a.memberId)),
        }));
      // Member views get song snapshots from published services. A catalog edit cannot leak a newer or unpublished arrangement.
      const snapshots = services.flatMap((s) => s.entries.map((e) => e.score));
      return {
        schema: 1,
        rev: row.rev,
        role: roleLabel[role],
        instrument:
          members.find((m) => m.id === user.id)?.instrument || roleLabel[role],
        members,
        services,
        songs: full
          ? visible.songs.map((s) => cleanScore(s, true))
          : [...new Map(snapshots.map((s) => [s.id, s])).values()],
      };
    }
    const publicDesk = project(false);
    const live = currentLive.get(id);
    const onAir =
      live &&
      publicDesk.services
        .find((s) => s.id === live.serviceId)
        ?.entries.find((e) => e.id === live.entryId);
    return {
      church: {
        id,
        name: row.name,
        role,
        administrator: sql<{ name: string }>(
          "SELECT a.name FROM memberships m JOIN accounts a ON a.id=m.user_id WHERE m.church_id=? AND m.role='owner'",
        ).get(id)?.name,
      },
      desk: canReview ? project(true) : publicDesk,
      offlineDesk: publicDesk,
      live:
        onAir && publicSlides(onAir.score.sections)[live.fragment]
          ? live
          : null,
    };
  }

  return {
    async register(username: string, name: string, password: string) {
      if (person.get(username))
        throw new HttpError(409, "Ese nombre de usuario ya está registrado.");
      const hash = await Bun.password.hash(password),
        recovery = token(),
        id = crypto.randomUUID();
      const inserted = sql(
        "INSERT OR IGNORE INTO accounts (id,username,name,password,recovery) VALUES (?,?,?,?,?)",
      ).run(id, username, name, hash, digest(recovery));
      if (!inserted.changes)
        throw new HttpError(409, "Ese nombre de usuario ya está registrado.");
      return { session: issue(id), recovery };
    },
    async login(username: string, password: string) {
      const account = person.get(username);
      if (
        !account?.password ||
        !(await Bun.password.verify(password, account.password))
      )
        throw new HttpError(401, "Comprueba el usuario y la contraseña.");
      if (person.get(username)?.password !== account.password)
        throw new HttpError(401, "La contraseña cambió. Vuelve a ingresar.");
      return issue(account.id);
    },
    async recover(username: string, code: string, password: string) {
      const account = person.get(username);
      if (!account || account.recovery !== digest(code))
        throw new HttpError(
          401,
          "Comprueba el usuario y el código de recuperación.",
        );
      const hash = await Bun.password.hash(password),
        newCode = token();
      return db
        .transaction(() => {
          const result = sql(
            "UPDATE accounts SET password=?,recovery=? WHERE id=? AND recovery=?",
          ).run(hash, digest(newCode), account.id, digest(code));
          if (!result.changes)
            throw new HttpError(
              401,
              "El código de recuperación ya se utilizó.",
            );
          sql("DELETE FROM sessions WHERE user_id=?").run(account.id);
          return { session: issue(account.id), recovery: newCode };
        })
        .immediate();
    },
    authenticate(cookie: string) {
      return cookie ? findSession.get(digest(cookie), Date.now()) : null;
    },
    linkGoogle(user: Session, subject: string) {
      return db
        .transaction(() => {
          if (!findSession.get(user.session, Date.now()))
            throw new HttpError(401, "Vuelve a iniciar sesión.");
          const linked = sql<{ id: string }>(
            "SELECT id FROM accounts WHERE google_subject=?",
          ).get(subject);
          if (linked && linked.id !== user.id)
            throw new HttpError(
              409,
              "Esta cuenta de Google ya está vinculada.",
            );
          const result = sql(
            "UPDATE accounts SET google_subject=? WHERE id=? AND (google_subject IS NULL OR google_subject=?)",
          ).run(subject, user.id, subject);
          if (!result.changes)
            throw new HttpError(
              409,
              "Tu perfil ya tiene una cuenta de Google vinculada.",
            );
        })
        .immediate();
    },
    loginGoogle(subject: string, name: string) {
      return db
        .transaction(() => {
          const account = sql<{ id: string }>(
            "SELECT id FROM accounts WHERE google_subject=?",
          ).get(subject);
          if (account) return issue(account.id);
          const id = crypto.randomUUID();
          sql(
            "INSERT INTO accounts (id,username,name,password,recovery,google_subject) VALUES (?,?,?,?,?,?)",
          ).run(id, "google:" + digest(subject), name, "", "", subject);
          return issue(id);
        })
        .immediate();
    },
    signout(user: Session) {
      sql("DELETE FROM sessions WHERE digest=?").run(user.session);
    },
    account(user: Identity): Account {
      const churches = sql<ChurchSummary>(
        "SELECT c.id,c.name,m.role FROM memberships m JOIN churches c ON m.church_id=c.id WHERE m.user_id=? ORDER BY c.name",
      ).all(user.id);
      return {
        user: { id: user.id, username: user.username, name: user.name },
        churches,
      };
    },
    create(user: Identity, name: string) {
      return db
        .transaction(() => {
          const count = sql<{ count: number }>(
            "SELECT count(*) AS count FROM memberships WHERE user_id=? AND role='owner'",
          ).get(user.id)!.count;
          if (count >= 10)
            throw new HttpError(
              409,
              "Esta cuenta ya administra el máximo de iglesias.",
            );
          const id = crypto.randomUUID();
          sql("INSERT INTO churches (id,name,desk) VALUES (?,?,?)").run(
            id,
            name,
            JSON.stringify(seed(false)),
          );
          sql("INSERT INTO memberships VALUES (?,?,'owner')").run(id, user.id);
          return id;
        })
        .immediate();
    },
    access,
    getView,
    save(id: string, user: Identity, body: unknown): ChurchView {
      return db
        .transaction(() => {
          if (!canEdit(access(id, user.id)))
            throw new HttpError(
              403,
              "Tu función permite consultar el repertorio publicado.",
            );
          if (!validDesk(body))
            throw new HttpError(
              422,
              "El repertorio no tiene un formato válido.",
            );
          const row = findChurch.get(id)!;
          if (row.rev !== body.rev)
            throw new HttpError(
              409,
              "Otra persona guardó una revisión nueva. Vuelve a abrir el editor para continuar.",
            );
          const members = list.all(id).map((m) => ({
            id: m.id,
            name: m.name,
            instrument: m.instrument || roleLabel[m.role],
          }));
          const allowed = new Set(members.map((m) => m.id));
          if (
            body.songs.length > 5000 ||
            body.services.length > 500 ||
            body.services.some((s) => s.entries.length > 200)
          )
            throw new HttpError(
              422,
              "El repertorio supera el límite de registros de esta edición.",
            );
          const desk: Desk = {
            schema: 1,
            rev: row.rev + 1,
            role: "",
            instrument: "",
            members,
            songs: body.songs.map((s) => cleanScore(s, true)),
            services: body.services.map((s) => ({
              id: s.id,
              name: s.name,
              date: s.date,
              time: s.time,
              rehearsal: s.rehearsal,
              published: s.published,
              notes: s.notes,
              ...(s.culto
                ? {
                    culto: {
                      subtitle: s.culto.subtitle,
                      badge: s.culto.badge,
                      leader: s.culto.leader,
                      musicians: s.culto.musicians,
                      rehearsalLabel: s.culto.rehearsalLabel,
                      weekday: s.culto.weekday,
                      activeIndex: s.culto.activeIndex,
                    },
                  }
                : {}),
              entries: s.entries.map((e) => ({
                id: e.id,
                key: e.key,
                score: cleanScore(e.score, true),
                practiced: false,
              })),
              team: s.team
                .filter((a) => allowed.has(a.memberId))
                .map((a) => ({ memberId: a.memberId, status: a.status })),
            })),
          };
          sql("UPDATE churches SET rev=?,desk=? WHERE id=?").run(
            desk.rev,
            JSON.stringify(desk),
            id,
          );
          return getView(id, user);
        })
        .immediate();
    },
    mark(
      id: string,
      user: Identity,
      serviceId: string,
      entryId: string,
      done: boolean,
    ) {
      return db
        .transaction(() => {
          access(id, user.id);
          const desk = JSON.parse(findChurch.get(id)!.desk) as Desk;
          const entry = desk.services
            .find((s) => s.id === serviceId && s.published)
            ?.entries.find((e) => e.id === entryId);
          if (!entry)
            throw new HttpError(
              404,
              "La canción no está en un culto publicado.",
            );
          if (done)
            sql(
              "INSERT INTO practice VALUES (?,?,?,?,?) ON CONFLICT DO UPDATE SET arrangement=excluded.arrangement",
            ).run(id, user.id, serviceId, entryId, arrangement(entry));
          else
            sql(
              "DELETE FROM practice WHERE church_id=? AND user_id=? AND service_id=? AND entry_id=?",
            ).run(id, user.id, serviceId, entryId);
          return getView(id, user);
        })
        .immediate();
    },
    attendance(
      id: string,
      user: Identity,
      serviceId: string,
      status: "Confirmado" | "No disponible",
    ) {
      return db
        .transaction(() => {
          access(id, user.id);
          const row = findChurch.get(id)!,
            desk = JSON.parse(row.desk) as Desk;
          const s = desk.services.find(
              (s) => s.id === serviceId && s.published,
            ),
            assignment = s?.team.find((a) => a.memberId === user.id);
          if (!assignment)
            throw new HttpError(404, "No tienes una asignación en este culto.");
          if (assignment.status !== status) {
            assignment.status = status;
            sql("UPDATE churches SET rev=rev+1,desk=? WHERE id=?").run(
              JSON.stringify(desk),
              id,
            );
          }
          return getView(id, user);
        })
        .immediate();
    },
    cue(
      id: string,
      user: Identity,
      serviceId: string,
      entryId: string,
      fragment: number,
    ) {
      return db
        .transaction(() => {
          if (!canEdit(access(id, user.id)))
            throw new HttpError(
              403,
              "Solo dirección puede sincronizar un culto.",
            );
          const row = findChurch.get(id)!,
            desk = JSON.parse(row.desk) as Desk;
          const entry = desk.services
            .find((s) => s.id === serviceId && s.published)
            ?.entries.find((e) => e.id === entryId);
          if (!entry || !publicSlides(entry.score.sections)[fragment])
            throw new HttpError(
              422,
              "Selecciona un fragmento de un culto publicado.",
            );
          sql(
            "INSERT INTO live VALUES (?,?,?,?,1,?) ON CONFLICT(church_id) DO UPDATE SET service_id=excluded.service_id,entry_id=excluded.entry_id,fragment=excluded.fragment,seq=live.seq+1,updated_at=excluded.updated_at",
          ).run(id, serviceId, entryId, fragment, Date.now());
          return getView(id, user);
        })
        .immediate();
    },
    endLive(id: string, user: Identity) {
      if (!canEdit(access(id, user.id)))
        throw new HttpError(403, "Solo dirección puede cerrar el seguimiento.");
      sql("DELETE FROM live WHERE church_id=?").run(id);
      return getView(id, user);
    },
    invite(id: string, user: Identity, role: Exclude<Role, "owner">) {
      owner(id, user.id);
      const code = randomBytes(10).toString("hex").toUpperCase(),
        invId = crypto.randomUUID(),
        expires = Date.now() + day;
      sql("DELETE FROM invitations WHERE expires<=?").run(Date.now());
      const count = sql<{ count: number }>(
        "SELECT count(*) AS count FROM invitations WHERE church_id=?",
      ).get(id)!.count;
      if (count >= 50)
        throw new HttpError(409, "Hay demasiadas invitaciones activas.");
      sql("INSERT INTO invitations VALUES (?,?,?,?,?)").run(
        invId,
        id,
        digest(code),
        role,
        expires,
      );
      return { code: code.match(/.{5}/g)!.join("-"), id: invId, role, expires };
    },
    join(user: Identity, code: string) {
      return db
        .transaction(() => {
          const parsed = invitationCode(code);
          const grant = parsed && findInv.get(digest(parsed), Date.now());
          if (!grant)
            throw new HttpError(
              404,
              "La invitación venció, fue cancelada o ya se usó.",
            );
          if (member.get(grant.church_id, user.id))
            throw new HttpError(409, "Ya perteneces a esta iglesia.");
          sql("INSERT INTO memberships VALUES (?,?,?)").run(
            grant.church_id,
            user.id,
            grant.role,
          );
          sql("DELETE FROM invitations WHERE id=?").run(grant.id);
          sql("UPDATE churches SET rev=rev+1 WHERE id=?").run(grant.church_id);
          return grant.church_id;
        })
        .immediate();
    },
    administration(id: string, user: Identity) {
      owner(id, user.id);
      return {
        members: list.all(id),
        invitations: sql<Invitation>(
          "SELECT id,role,expires FROM invitations WHERE church_id=? AND expires>?",
        ).all(id, Date.now()),
      };
    },
    cancel(id: string, user: Identity, inviteId: string) {
      owner(id, user.id);
      sql("DELETE FROM invitations WHERE id=? AND church_id=?").run(
        inviteId,
        id,
      );
    },
    changeMember(
      id: string,
      user: Identity,
      userId: string,
      role: Exclude<Role, "owner"> | null,
    ) {
      return db
        .transaction(() => {
          owner(id, user.id);
          const target = member.get(id, userId);
          if (!target)
            throw new HttpError(404, "La persona no pertenece a esta iglesia.");
          if (target.role === "owner")
            throw new HttpError(
              403,
              "La cuenta administradora conserva su acceso.",
            );
          if (role)
            sql(
              "UPDATE memberships SET role=? WHERE church_id=? AND user_id=?",
            ).run(role, id, userId);
          else {
            const row = findChurch.get(id)!;
            const desk = JSON.parse(row.desk) as Desk;
            desk.members = desk.members.filter((m) => m.id !== userId);
            desk.services = desk.services.map((s) => ({
              ...s,
              team: s.team.filter((a) => a.memberId !== userId),
            }));
            sql("DELETE FROM memberships WHERE church_id=? AND user_id=?").run(
              id,
              userId,
            );
            sql("UPDATE churches SET desk=? WHERE id=?").run(
              JSON.stringify(desk),
              id,
            );
          }
          sql("UPDATE churches SET rev=rev+1 WHERE id=?").run(id);
        })
        .immediate();
    },
  };
}
