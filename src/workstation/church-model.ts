import type { Desk } from "./model";

export const roles = [
  "owner",
  "director",
  "musician",
  "operator",
  "pastor",
] as const;
export type Role = (typeof roles)[number];
export type ChurchSummary = {
  id: string;
  name: string;
  role: Role;
  administrator?: string;
};
export type Identity = { id: string; username: string; name: string };
export type ChurchMember = { id: string; name: string; role: Role };
export type Invitation = {
  id: string;
  role: Exclude<Role, "owner">;
  expires: number;
};
export type LiveState = {
  serviceId: string;
  entryId: string;
  fragment: number;
  seq: number;
  updatedAt: number;
};
export type ChurchView = {
  church: ChurchSummary;
  desk: Desk;
  offlineDesk: Desk;
  live: LiveState | null;
  planAllowsWrites?: boolean;
  unreadMessages?: number;
};
export type Account = { user: Identity; churches: ChurchSummary[] };
export type DirectoryMember = ChurchMember & {
  instrument: string;
  hasPhoto: boolean;
  photoVersion: number;
};
export type Profile = {
  name: string;
  instrument: string;
  hasPhoto: boolean;
  photoVersion: number;
  googleLinked: boolean;
};
export type SearchLink = { title: string; url: string };
export type SongReference = {
  title: string;
  artist: string;
  source: string;
  key?: string;
  keySource?: string;
};
export type SongSearch = {
  text: string;
  mode?: "catalog-ai";
  match?: SongReference;
  sources: SearchLink[];
  suggestions: SearchLink[];
};
export type WebFeatures = { google: boolean; songSearch: boolean };
export function invitationCode(input: string) {
  const trimmed = input.trim();
  const compact = trimmed.replace(/[\s-]/g, "");
  if (/^[a-f0-9]{20}$/i.test(compact)) return compact.toUpperCase();
  return /^[a-z0-9_-]{43}$/i.test(trimmed) ? trimmed : "";
}
export type CommunityMessage = {
  id: string;
  sequence: number;
  authorId: string;
  authorName: string;
  instrument: string;
  kind: "message" | "announcement";
  body: string;
  serviceId: string | null;
  created: number;
  likes: number;
  liked: boolean;
};
export type CommunityFeed = {
  messages: CommunityMessage[];
  members: DirectoryMember[];
  unread: number;
};
export type PrivateNote = {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  updated: number;
};
export const roleLabel: Record<Role, string> = {
  owner: "Administrador",
  director: "Director",
  musician: "Músico",
  operator: "Audiovisual",
  pastor: "Pastor",
};
export const canEdit = (role: Role) => role === "owner" || role === "director";
export const canProject = (role: Role) => canEdit(role) || role === "operator";
