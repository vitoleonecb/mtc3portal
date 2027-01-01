import { DateTime } from "luxon";

// The picker saves a UTC MySQL DATETIME without a timezone suffix.
export function parseUtcMysqlWorkshopDate(value) {
  if (typeof value !== "string") return null;
  const utc = DateTime.fromFormat(value, "yyyy-LL-dd HH:mm:ss", { zone: "UTC" });
  return utc.isValid ? utc.toJSDate() : null;
}

export function formatUtcMysqlWorkshopDate(value) {
  const date = parseUtcMysqlWorkshopDate(value);
  if (!date) return "";
  return DateTime.fromJSDate(date).setZone("America/New_York").toFormat("cccc 'at' h:mm a | MM-dd-yyyy");
}
