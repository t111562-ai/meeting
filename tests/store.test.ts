import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Meeting } from "@/lib/types";

const actions = vi.hoisted(() => ({ loadData: vi.fn(), storeMeeting: vi.fn(), storePerson: vi.fn(), restoreMeeting: vi.fn(), applyChange: vi.fn() }));
vi.mock("@/app/actions", () => actions);

const { blankMeeting, toParticipant } = await import("@/lib/meeting");
const ok = (value: unknown = null) => ({ ok: true, value });
const refuse = (problem: string) => ({ ok: false, problem });
const base: Meeting = { ...blankMeeting(), id: "m", version: 3, title: "Old", participants: [toParticipant({ id: "p", name: "P", title: "", dept: "", email: "" })] };
let store: typeof import("@/lib/store");
let log: string[];

beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal("window", { location: { pathname: "/", assign: vi.fn() } });
  log = [];
  let version = 3;
  actions.loadData.mockResolvedValue(ok({ data: { meetings: [base], people: [], notices: [], requests: [], bookings: [], me: { personId: "p", isAdmin: false, canWrite: true } }, requests: 0 }));
  actions.storeMeeting.mockImplementation(async (m: Meeting) => { log.push(`save ${m.title} v${m.version}`); return ok({ version: ++version, ref: "2026-001" }); });
  actions.applyChange.mockImplementation(async (c: { name: string; args: { base?: number } }) => { log.push(c.name + (c.args.base ? ` v${c.args.base}` : "")); return ok(); });
  store = await import("@/lib/store");
  await store.reload();
});
const title = () => store.getData()!.meetings[0].title;

describe("saving", () => {
  it("joins quick typing into one save and keeps the order of other changes", async () => {
    for (const t of ["A", "AB", "ABC"]) store.updateMeeting("m", () => ({ title: t }));
    store.signMinutes("m", "chair", "M1 1L2 2");
    store.updateMeeting("m", () => ({ title: "Later" }));
    await store.saveNow();
    // The signature covers "ABC" only, so the later text goes in a save of its own and clears it.
    expect(log).toEqual(["save ABC v3", "sign_minutes v4", "save Later v4"]);
    expect(store.getData()!.meetings[0]).toMatchObject({ version: 5, chairSignature: null });
  });
  it("lets a form opened before a save still save", async () => {
    store.updateMeeting("m", () => ({ title: "Typed" }));
    await store.saveNow();
    store.saveMeeting({ ...base, title: "From the form" });
    await store.saveNow();
    expect(log).toEqual(["save Typed v3", "save From the form v4"]);
  });
  it("keeps newer replies when an older form is saved", async () => {
    store.setReply("m", "p", "yes");
    store.saveMeeting({ ...base, title: "Form" });
    expect(store.getData()!.meetings[0].participants[0].rsvp).toBe("yes");
    await store.saveNow();
  });
  it("keeps changes when the connection fails, then sends them", async () => {
    actions.storeMeeting.mockRejectedValueOnce(new Error("offline"));
    store.updateMeeting("m", () => ({ title: "Kept" }));
    await store.saveNow();
    expect(store.getStatus().saveFailed).toBe(true);
    expect(title()).toBe("Kept");
    await store.reload();
    expect(title()).toBe("Kept");
    await store.saveNow();
    expect(store.getStatus().saveFailed).toBe(false);
    expect(log).toEqual(["save Kept v3"]);
  });
  it("shows the other version on a conflict, and can put mine back", async () => {
    actions.storeMeeting.mockResolvedValueOnce(refuse("stale"));
    actions.loadData.mockResolvedValue(ok({ data: { meetings: [{ ...base, title: "Theirs", version: 9 }], people: [], notices: [], requests: [], bookings: [], me: { personId: "p", isAdmin: false, canWrite: true } }, requests: 0 }));
    store.updateMeeting("m", () => ({ title: "Mine" }));
    await store.saveNow();
    expect(title()).toBe("Theirs");
    expect(store.getStatus().conflict?.title).toBe("Mine");
    store.settleConflict(true);
    await store.saveNow();
    expect(log).toEqual(["save Mine v9"]);
  });
  it("goes back to the saved state when a change is refused", async () => {
    actions.applyChange.mockResolvedValueOnce(refuse("denied"));
    store.setReply("m", "p", "no");
    await store.saveNow();
    expect(store.getStatus().refused).toBe("denied");
    expect(store.getData()!.meetings[0].participants[0].rsvp).toBe("pending");
  });
  it("hides everything from a blocked account", async () => {
    actions.loadData.mockResolvedValue(refuse("waiting"));
    await store.reload();
    expect(store.getData()).toBeNull();
    expect(store.getStatus().loadProblem).toBe("waiting");
  });
});
