/** Text typed by a user is a plain string; sample data carries both languages. */
export type Txt = string | { ar: string; en: string };
export type Lang = "ar" | "en";

export type Role = "chair" | "secretary" | "member" | "guest";
export type Rsvp = "pending" | "yes" | "no";
export type Presence = "present" | "late" | "excused" | "absent";
export type NoticeKind = "invite" | "reminder" | "update";
export type Channel = "email" | "whatsapp" | "copy" | "calendar";
export type MeetingType = "board" | "committee" | "department" | "project";
export type Mode = "inPerson" | "online" | "hybrid";
export type Outcome = "done" | "continue" | "skipped";
export type RecStatus = "open" | "progress" | "done";
export type Priority = "high" | "normal";
export type ProposalState = "study" | "accepted" | "declined";
export type DateState = "decided" | "pending";

export interface Person {
  id: string;
  name: Txt;
  title: Txt;
  dept: Txt;
  email: string;
}

export interface Notice {
  kind: NoticeKind;
  channel: Channel;
  at: string;
  /** Meeting revision this notice described. */
  rev: number;
}

export interface Participant extends Person {
  role: Role;
  rsvp: Rsvp;
  notices: Notice[];
  presence: Presence | null;
  arrivedAt: string;
  /** SVG path data, "paper" when signed on the printed sheet, or null. */
  signature: string | null;
}

export interface AgendaItem {
  id: string;
  title: Txt;
  minutes: number;
  presenterId: string;
  carriedFrom?: { meetingId: string; itemId: string };
  discussion: Txt;
  outcome: Outcome | null;
}

export interface Doc {
  id: string;
  title: Txt;
  ownerId: string;
  required: boolean;
  ready: boolean;
  link: string;
}

export interface Recommendation {
  id: string;
  text: Txt;
  ownerId: string;
  due: string;
  priority: Priority;
  status: RecStatus;
}

export interface Proposal {
  id: string;
  text: Txt;
  byId: string;
  state: ProposalState;
}

export interface KeyDate {
  id: string;
  title: Txt;
  state: DateState;
  /** The decided date, or the day by which it must be decided. */
  date: string;
}

export interface Meeting {
  id: string;
  ref: string;
  rev: number;
  title: Txt;
  type: MeetingType;
  purpose: Txt;
  date: string;
  time: string;
  duration: number;
  mode: Mode;
  building: Txt;
  room: Txt;
  link: string;
  participants: Participant[];
  agenda: AgendaItem[];
  docs: Doc[];
  recs: Recommendation[];
  proposals: Proposal[];
  dates: KeyDate[];
  notes: Txt;
  nextDate: string;
  chairSignature: string | null;
  secretarySignature: string | null;
  archivedAt: string | null;
}

export interface Data {
  meetings: Meeting[];
  people: Person[];
}

export interface Account {
  id: string;
  name: string;
  department: string;
  phone: string;
  email: string;
  isAdmin: boolean;
  isApproved: boolean;
}
