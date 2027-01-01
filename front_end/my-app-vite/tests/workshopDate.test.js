import assert from "node:assert/strict";
import test from "node:test";
import { DateTime } from "luxon";
import { formatUtcMysqlWorkshopDate, parseUtcMysqlWorkshopDate } from "../src/utils/workshopDate.js";

test("workshop preview displays the New York time represented by its UTC MySQL value", () => {
  const selected = DateTime.fromISO("2026-12-14T16:30", { zone: "America/New_York" });
  const stored = selected.toUTC().toFormat("yyyy-LL-dd HH:mm:ss");

  assert.equal(stored, "2026-12-14 21:30:00");
  assert.equal(parseUtcMysqlWorkshopDate(stored).toISOString(), "2026-12-14T21:30:00.000Z");
  assert.equal(formatUtcMysqlWorkshopDate(stored), "Monday at 4:30 PM | 12-14-2026");
  assert.ok(parseUtcMysqlWorkshopDate(stored) <= new Date("2026-12-14T22:00:00.000Z"));
});
