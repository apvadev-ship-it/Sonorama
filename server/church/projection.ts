import { randomBytes } from "node:crypto";
import {
  projectionState,
  type ProjectionState,
} from "../../src/workstation/projection-model";
import { HttpError } from "./store";

type Room = {
  writer: string;
  reader: string;
  owner: string;
  church?: string;
  revision: number;
  expires: number;
  state?: ProjectionState;
};
export function projectionRooms() {
  const rooms = new Map<string, Room>();
  const token = () => randomBytes(24).toString("base64url");
  const lifetime = 4 * 60 * 60_000;
  const headers = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  return {
    create(owner: string, church?: string) {
      for (const [id, room] of rooms)
        if (room.expires <= Date.now()) rooms.delete(id);
      if (
        rooms.size >= 96 ||
        [...rooms.values()].filter((room) => room.owner === owner).length >= 4
      )
        throw new HttpError(
          429,
          "Cierra una salida anterior antes de abrir otra.",
        );
      const id = token(),
        writer = token(),
        reader = token();
      rooms.set(id, {
        writer,
        reader,
        owner,
        church,
        revision: 0,
        expires: Date.now() + lifetime,
      });
      return { id, writer, reader };
    },
    read(id: string, reader: string, since: string | null) {
      const room = rooms.get(id);
      if (!room || room.reader !== reader || room.expires <= Date.now())
        return new Response(null, { status: 404, headers });
      if (!room.state || String(room.revision) === since)
        return new Response(null, { status: 204, headers });
      return Response.json(
        { revision: room.revision, state: room.state },
        { headers },
      );
    },
    write(
      id: string,
      writer: string,
      owner: string,
      authorize: (id: string) => void,
      state?: unknown,
    ) {
      const room = rooms.get(id);
      if (
        !room ||
        room.writer !== writer ||
        room.owner !== owner ||
        room.expires <= Date.now()
      )
        throw new HttpError(404, "La salida web ya no está activa.");
      if (room.church && state !== undefined) authorize(room.church);
      if (state === undefined) rooms.delete(id);
      else {
        room.state = projectionState(state);
        room.revision++;
        room.expires = Date.now() + lifetime;
      }
    },
  };
}
