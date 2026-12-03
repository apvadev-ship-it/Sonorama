import type {
  Account,
  ChurchMember,
  ChurchView,
  Invitation,
  Profile,
  SongSearch,
  WebFeatures,
  Role,
} from "./church-model";
import { invitationCode } from "./church-model";
import type { Desk, Score } from "./model";

export class ChurchError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(
  route: string,
  method = "GET",
  data?: unknown,
): Promise<T> {
  let result: Response;
  try {
    result = await fetch("/api/church/" + route, {
      method,
      cache: "no-store",
      credentials: "same-origin",
      headers:
        data === undefined ? undefined : { "Content-Type": "application/json" },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  } catch {
    throw new ChurchError(0, "Sin conexión con la iglesia.");
  }
  if (
    result.status === 404 &&
    !result.headers.get("content-type")?.includes("application/json")
  )
    throw new ChurchError(
      503,
      "Abre Sonorama Web con el servidor de iglesias para usar esta función.",
    );
  let value;
  try {
    value = await result.json();
  } catch {
    throw new ChurchError(
      503,
      "El servicio de iglesias no está disponible en esta dirección.",
    );
  }
  if (!result.ok)
    throw new ChurchError(
      result.status,
      value?.error || "No se pudo completar la operación.",
    );
  return value as T;
}
const church = (id: string) => "churches/" + encodeURIComponent(id);
const child = (id: string, segment: string) => church(id) + "/" + segment;
export const churchApi = {
  sharedCatalog: (query: string) =>
    request<Score[]>("shared-catalog?q=" + encodeURIComponent(query)),
  shareSong: (score: Score, license: string, church?: string) =>
    request<Score>("shared-catalog", "POST", {
      score,
      license,
      church,
      confirmed: true,
    }),
  billing: () => request<import("./billing-model").BillingStatus>("billing"),
  startBilling: (email: string) =>
    request<{ url: string }>("billing/start", "POST", { email }),
  cancelBilling: () =>
    request<import("./billing-model").BillingStatus>("billing/cancel", "POST"),
  features: () => request<WebFeatures>("features"),
  google: (intent: "login" | "link", invite?: string) =>
    request<{ url: string }>("google/start", "POST", { intent, invite }),
  songSearch: (query: string, churchId?: string) =>
    request<SongSearch>("song-search", "POST", { query, churchId }),
  transcribeSong: (image: string, churchId?: string) =>
    request<{ chart: string }>("song-transcribe", "POST", {
      image,
      rights: true,
      churchId,
    }),
  transcribeSongbook: (
    material: { text?: string; images?: string[] },
    churchId?: string,
  ) =>
    request<{ charts: string[]; skipped: number }>("song-transcribe", "POST", {
      ...material,
      book: true,
      rights: true,
      churchId,
    }),
  profile: () => request<Profile>("profile"),
  saveProfile: (name: string, instrument: string, photo?: string | null) =>
    request<Profile>("profile", "PATCH", {
      name,
      instrument,
      photo,
    }),
  community: (id: string, before?: number) =>
    request<import("./church-model").CommunityFeed>(
      child(id, "community") + (before ? "?before=" + before : ""),
    ),
  seen: (id: string, sequence: number) =>
    request(child(id, "community/seen"), "POST", { sequence }),
  post: (
    id: string,
    data: {
      body: string;
      kind: "message" | "announcement";
      serviceId?: string;
    },
  ) => request(child(id, "messages"), "POST", data),
  react: (id: string, message: string, liked: boolean) =>
    request(child(id, "messages/" + encodeURIComponent(message)), "PATCH", {
      liked,
    }),
  removeMessage: (id: string, message: string) =>
    request(child(id, "messages/" + encodeURIComponent(message)), "DELETE"),
  notes: () => request<import("./church-model").PrivateNote[]>("notes"),
  writeNote: (
    data: { title: string; body: string; pinned: boolean },
    id?: string,
  ) =>
    request<import("./church-model").PrivateNote>(
      id ? "notes/" + encodeURIComponent(id) : "notes",
      id ? "PATCH" : "POST",
      data,
    ),
  removeNote: (id: string) =>
    request("notes/" + encodeURIComponent(id), "DELETE"),
  account: () => request<Account | null>("account"),
  auth: (
    action: "register" | "login" | "recover",
    data: { username: string; password: string; name?: string; code?: string },
  ) => request<{ recovery?: string }>(action, "POST", data),
  logout: () => request("logout", "POST"),
  create: (name: string) =>
    request<{ id: string }>("churches", "POST", { name }),
  join: (code: string) => request<{ id: string }>("join", "POST", { code }),
  view: (id: string) => request<ChurchView>(church(id)),
  save: (id: string, desk: Desk) =>
    request<ChurchView>(child(id, "desk"), "PUT", desk),
  practice: (id: string, serviceId: string, entryId: string, done: boolean) =>
    request<ChurchView>(child(id, "practice"), "PUT", {
      serviceId,
      entryId,
      done,
    }),
  attendance: (
    id: string,
    serviceId: string,
    status: "Confirmado" | "No disponible",
  ) =>
    request<ChurchView>(child(id, "attendance"), "PUT", { serviceId, status }),
  cue: (id: string, serviceId: string, entryId: string, fragment: number) =>
    request<ChurchView>(child(id, "live"), "PUT", {
      serviceId,
      entryId,
      fragment,
    }),
  endLive: (id: string) => request<ChurchView>(child(id, "live"), "DELETE"),
  events: (id: string) => new EventSource("/api/church/" + child(id, "events")),
  access: (id: string) =>
    request<{ members: ChurchMember[]; invitations: Invitation[] }>(
      child(id, "access"),
    ),
  invite: (id: string, role: Role) =>
    request<Invitation & { code: string }>(child(id, "invites"), "POST", {
      role,
    }),
  cancel: (id: string, invite: string) =>
    request(child(id, "invites/" + encodeURIComponent(invite)), "DELETE"),
  change: (id: string, member: string, role: Role) =>
    request(child(id, "members/" + encodeURIComponent(member)), "PATCH", {
      role,
    }),
  remove: (id: string, member: string) =>
    request(child(id, "members/" + encodeURIComponent(member)), "DELETE"),
};
export type Selection = { id: string; userId: string };
const key = "sonorama.web.church";
export function activeChurch(): Selection | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    return /^[-a-f0-9]{36}$/.test(v?.id) && /^[-a-f0-9]{36}$/.test(v?.userId)
      ? v
      : null;
  } catch {
    return null;
  }
}
export function rememberChurch(selection: Selection | null) {
  try {
    if (selection) localStorage.setItem(key, JSON.stringify(selection));
    else localStorage.removeItem(key);
  } catch {}
}
export function urlInvite() {
  const invite = new URLSearchParams(location.hash.slice(1)).get("invitacion");
  return invitationCode(invite || "");
}
