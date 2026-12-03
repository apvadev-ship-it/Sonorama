import type { Database } from "bun:sqlite";
import type { Desk } from "../../src/workstation/model";
import {
  canEdit,
  type CommunityFeed,
  type CommunityMessage,
  type DirectoryMember,
  type Identity,
  type PrivateNote,
  type Role,
} from "../../src/workstation/church-model";
import { HttpError } from "./store";

export function communityStore(
  db: Database,
  access: (churchId: string, userId: string) => Role,
) {
  const sql = <T>(query: string) => db.query<T, any>(query);
  const rows = sql<Omit<CommunityMessage, "liked"> & { liked: number }>(`
    SELECT m.id,m.sequence,m.author_id AS authorId,a.name AS authorName,a.instrument,m.kind,m.body,m.service_id AS serviceId,m.created,
      (SELECT COUNT(*) FROM church_reactions r WHERE r.message_id=m.id) AS likes,
      EXISTS(SELECT 1 FROM church_reactions r WHERE r.message_id=m.id AND r.user_id=?) AS liked
    FROM church_messages m JOIN accounts a ON a.id=m.author_id WHERE m.church_id=? AND m.sequence<? ORDER BY m.sequence DESC LIMIT 50
 `);
  const roster = sql<Omit<DirectoryMember, "hasPhoto"> & { hasPhoto: number }>(
    "SELECT a.id,a.name,a.instrument,m.role,a.photo IS NOT NULL AS hasPhoto,a.photo_rev AS photoVersion FROM memberships m JOIN accounts a ON a.id=m.user_id WHERE m.church_id=? ORDER BY a.name",
  );
  const message = sql<{ id: string; author: string }>(
    "SELECT id,author_id AS author FROM church_messages WHERE church_id=? AND id=?",
  );
  const published = (churchId: string) => {
    const stored = sql<{ desk: string }>(
      "SELECT desk FROM churches WHERE id=?",
    ).get(churchId)!;
    return (JSON.parse(stored.desk) as Desk).services.filter(
      (s) => s.published,
    );
  };
  const unseen = (churchId: string, userId: string) =>
    sql<{ count: number }>(`
    SELECT COUNT(*) AS count FROM church_messages m WHERE m.church_id=? AND m.author_id<>?
      AND m.sequence>COALESCE((SELECT sequence FROM church_seen WHERE church_id=? AND user_id=?),0)
 `).get(churchId, userId, churchId, userId)!.count;
  return {
    unread: unseen,
    feed(
      churchId: string,
      user: Identity,
      before = Number.MAX_SAFE_INTEGER,
    ): CommunityFeed {
      access(churchId, user.id);
      const services = new Set(published(churchId).map((s) => s.id));
      return {
        messages: rows
          .all(user.id, churchId, before)
          .reverse()
          .map((m) => ({
            ...m,
            serviceId: services.has(m.serviceId || "") ? m.serviceId : null,
            liked: Boolean(m.liked),
          })),
        members: roster
          .all(churchId)
          .map((m) => ({ ...m, hasPhoto: Boolean(m.hasPhoto) })),
        unread: unseen(churchId, user.id),
      };
    },
    seen(churchId: string, user: Identity, sequence: number) {
      access(churchId, user.id);
      const newest = sql<{ seq: number }>(
        "SELECT COALESCE(MAX(sequence),0) AS seq FROM church_messages WHERE church_id=?",
      ).get(churchId)!.seq;
      sql(
        "INSERT INTO church_seen VALUES (?,?,?) ON CONFLICT(church_id,user_id) DO UPDATE SET sequence=MAX(sequence,excluded.sequence)",
      ).run(churchId, user.id, Math.min(sequence, newest));
    },
    post(
      churchId: string,
      user: Identity,
      body: string,
      kind: "message" | "announcement",
      serviceId: string | null,
    ) {
      const role = access(churchId, user.id);
      if (kind === "announcement" && !canEdit(role))
        throw new HttpError(403, "Solo dirección puede publicar anuncios.");
      if (serviceId && !published(churchId).some((s) => s.id === serviceId))
        throw new HttpError(
          404,
          "El culto enlazado debe estar publicado en esta iglesia.",
        );
      const id = crypto.randomUUID();
      sql(
        "INSERT INTO church_messages (id,church_id,author_id,body,kind,service_id,created) VALUES (?,?,?,?,?,?,?)",
      ).run(id, churchId, user.id, body, kind, serviceId, Date.now());
      return id;
    },
    react(churchId: string, user: Identity, id: string, liked: boolean) {
      access(churchId, user.id);
      if (!message.get(churchId, id))
        throw new HttpError(404, "Este mensaje ya no existe.");
      if (liked)
        sql("INSERT OR IGNORE INTO church_reactions VALUES (?,?)").run(
          id,
          user.id,
        );
      else
        sql(
          "DELETE FROM church_reactions WHERE message_id=? AND user_id=?",
        ).run(id, user.id);
    },
    remove(churchId: string, user: Identity, id: string) {
      const role = access(churchId, user.id),
        row = message.get(churchId, id);
      if (!row) throw new HttpError(404, "Este mensaje ya no existe.");
      if (row.author !== user.id && role !== "owner")
        throw new HttpError(403, "Solo puedes retirar tus propios mensajes.");
      sql("DELETE FROM church_messages WHERE id=? AND church_id=?").run(
        id,
        churchId,
      );
    },
    notes(userId: string): PrivateNote[] {
      return sql<Omit<PrivateNote, "pinned"> & { pinned: number }>(
        "SELECT id,title,body,pinned,updated FROM private_notes WHERE user_id=? ORDER BY pinned DESC,updated DESC LIMIT 250",
      )
        .all(userId)
        .map((n) => ({ ...n, pinned: Boolean(n.pinned) }));
    },
    writeNote(
      userId: string,
      title: string,
      body: string,
      pinned: boolean,
      id?: string,
    ) {
      const now = Date.now();
      if (id) {
        const saved = sql(
          "UPDATE private_notes SET title=?,body=?,pinned=?,updated=? WHERE id=? AND user_id=?",
        ).run(title, body, Number(pinned), now, id, userId);
        if (!saved.changes)
          throw new HttpError(404, "La nota no existe en tu cuenta.");
      } else {
        const count = sql<{ count: number }>(
          "SELECT COUNT(*) AS count FROM private_notes WHERE user_id=?",
        ).get(userId)!.count;
        if (count >= 250)
          throw new HttpError(409, "Alcanzaste el límite de notas personales.");
        id = crypto.randomUUID();
        sql("INSERT INTO private_notes VALUES (?,?,?,?,?,?)").run(
          id,
          userId,
          title,
          body,
          Number(pinned),
          now,
        );
      }
      return { id, title, body, pinned, updated: now };
    },
    removeNote(userId: string, id: string) {
      const result = sql(
        "DELETE FROM private_notes WHERE id=? AND user_id=?",
      ).run(id, userId);
      if (!result.changes)
        throw new HttpError(404, "La nota no existe en tu cuenta.");
    },
    profile(userId: string) {
      const row = sql<{
        name: string;
        instrument: string;
        hasPhoto: number;
        photoVersion: number;
        googleLinked: number;
      }>(
        "SELECT name,instrument,photo IS NOT NULL AS hasPhoto,photo_rev AS photoVersion,google_subject IS NOT NULL AS googleLinked FROM accounts WHERE id=?",
      ).get(userId)!;
      return {
        ...row,
        hasPhoto: Boolean(row.hasPhoto),
        googleLinked: Boolean(row.googleLinked),
      };
    },
    saveProfile(
      userId: string,
      name: string,
      instrument: string,
      photo?: string | null,
    ) {
      if (photo === undefined)
        sql("UPDATE accounts SET name=?,instrument=? WHERE id=?").run(
          name,
          instrument,
          userId,
        );
      else
        sql(
          "UPDATE accounts SET name=?,instrument=?,photo=?,photo_rev=photo_rev+1 WHERE id=?",
        ).run(name, instrument, photo, userId);
    },
    photo(userId: string) {
      return sql<{ photo: string | null }>(
        "SELECT photo FROM accounts WHERE id=?",
      ).get(userId)?.photo;
    },
  };
}
