import { describe, expect, it } from "vitest";
import { eventsAround, HISTORY_EVENTS, OBSERVED_AS, observedOn, type HistoryEvent } from "../src";
import { JANTRI_EVENTS } from "../src/calendar/jantri-data";

const event = (id: string, date: string): HistoryEvent => ({ id, date, title: id, summary: "", wiki: id, tags: [] });

describe("eventsAround", () => {
  it("finds anniversaries before and after the day, nearest first", () => {
    const events = [event("far", "1900-03-01"), event("before", "1800-10-20"), event("today", "1700-10-25"), event("after", "1984-11-01")];
    const found = eventsAround("2026-10-25", 7, 7, events);
    expect(found.map((e) => [e.id, e.daysAway, e.yearsAgo])).toEqual([
      ["before", -5, 226],
      ["today", 0, 326],
      ["after", 7, 42],
    ]);
  });

  it("looks across the turn of the year", () => {
    const events = [event("sahibzade", "1704-12-26"), event("new-year", "1846-01-03")];
    expect(eventsAround("2027-01-01", 7, 7, events).map((e) => [e.id, e.daysAway, e.yearsAgo])).toEqual([
      ["sahibzade", -6, 322],
      ["new-year", 2, 181],
    ]);
  });

  it("has a valid, unique entry for every event", () => {
    const ids = new Set(HISTORY_EVENTS.map((e) => e.id));
    expect(ids.size).toBe(HISTORY_EVENTS.length);
    for (const e of HISTORY_EVENTS) {
      expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(e.date))).toBe(false);
      expect(e.summary.length).toBeGreaterThan(20);
    }
  });
});

describe("dates the SGPC calendar also marks", () => {
  it("names real events and real observances", () => {
    const ids = new Set(HISTORY_EVENTS.map((e) => e.id));
    const days = new Set(JANTRI_EVENTS.map((e) => e.id));
    for (const [event, observance] of Object.entries(OBSERVED_AS)) {
      expect(ids, event).toContain(event);
      expect(days, observance).toContain(observance);
    }
  });

  it("goes by the SGPC's day and keeps the historical date", () => {
    const around = eventsAround("2026-12-24", 7, 7);
    const chhote = around.filter((e) => e.id === "chhote-sahibzade");
    expect(chhote.map((e) => [e.daysAway, e.observed, e.date])).toEqual([[4, "2026-12-28", "1704-12-26"]]);
    const chamkaur = around.filter((e) => e.id === "battle-of-chamkaur");
    expect(chamkaur.map((e) => [e.daysAway, e.observed])).toEqual([[-1, "2026-12-23"]]);
  });

  it("follows a day across New Year, and uses the historical day in years not printed", () => {
    expect(observedOn("guru-gobind-singh-born", "2026-12-22")).toBe("2027-01-15");
    expect(observedOn("guru-gobind-singh-born", "2025-12-22")).toBe("2025-12-27");
    expect(observedOn("chhote-sahibzade", "2031-12-26")).toBeNull();
    expect(eventsAround("2031-12-26", 0, 0).map((e) => [e.id, e.observed])).toEqual([["chhote-sahibzade", null]]);
  });
});
