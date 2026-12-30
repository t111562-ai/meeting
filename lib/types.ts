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
/** Signed from the person's own account, on the organiser's device, or on paper. */
export type Via = "account" | "device" | "paper";
/** Share of the members, guests aside, who must be present for decisions to count. */
export type Quorum = "majority" | "two_thirds" | "none";
export type Ballot = "for" | "against" | "abstain";
export type CommentState = "open" | "accepted" | "declined";
export type DateState = "decided" | "pending";

export interface Person {
  id: string;
  name: Txt;
  title: Txt;
  dept: Txt;
  email: string;
  /** Linked to an account, so only that account may sign for this person. */
  hasAccount?: boolean;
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
  signedVia?: Via | null;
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
  file?: { name: string; size: number } | null;
}

export interface Vote {
  personId: string;
  choice: Ballot;
  /** Cast from the person's own account, or recorded by the organiser. */
  via: "account" | "organiser";
}
export interface Votable {
  voting?: boolean;
  votes?: Vote[];
}

/** A member's remark on the draft minutes. */
export interface Comment {
  id: string;
  /** The topic it is about, or empty for the minutes as a whole. */
  topicId: string;
  author: string;
  isMine: boolean;
  body: Txt;
  state: CommentState;
  reply: Txt;
  at: string;
}

export interface Recommendation extends Votable {
  id: string;
  text: Txt;
  ownerId: string;
  due: string;
  priority: Priority;
  status: RecStatus;
}

export interface Proposal extends Votable {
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
  /** Goes up with every save, so two people cannot overwrite each other. Zero means not saved yet. */
  version: number;
  canManage: boolean;
  ref: string;
  rev: number;
  title: Txt;
  /** Seen only by its creator and its participants. */
  isPrivate: boolean;
  type: MeetingType;
  purpose: Txt;
  date: string;
  time: string;
  duration: number;
  quorum: Quorum;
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
  comments?: Comment[];
  notes: Txt;
  nextDate: string;
  chairSignature: string | null;
  secretarySignature: string | null;
  chairSignedVia?: Via | null;
  secretarySignedVia?: Via | null;
  archivedAt: string | null;
}

/** What a backup file holds. */
export interface Content {
  meetings: Meeting[];
  people: Person[];
}
/** The signed-in person: the participant they are linked to, if any. */
export interface Me {
  personId: string;
  isAdmin: boolean;
}
/** A room taken by a private meeting this person cannot see. */
export interface Booking {
  date: string;
  time: string;
  duration: number;
  building: string;
  room: string;
}
export interface Data extends Content {
  bookings: Booking[];
  me: Me;
}

export interface Account {
  id: string;
  /** Where the photo is kept, or "". */
  photo: string;
  name: string;
  department: string;
  phone: string;
  email: string;
  isAdmin: boolean;
  isApproved: boolean;
  personId: string;
}

export interface LinkChoice {
  id: string;
  name: string;
  email: string;
  taken: boolean;
}

export interface HistoryEntry {
  id: number;
  meeting_id: string;
  meeting_ref: string;
  at: string;
  actor_name: string;
  action: "created" | "edited" | "notified" | "replied" | "attendance" | "signed" | "approved" | "archived" | "reopened" | "deleted" | "document" | "followup" | "restored" | "hidden" | "shown" | "voted" | "comment";
  sections: string[];
  detail: string | null;
}
