import { describe, expect, it } from "vitest";

import { createAssignmentSchema } from "./assignment";

describe("createAssignmentSchema", () => {
  it("membuang pecahan detik supaya yang disimpan sama dengan yang divalidasi", () => {
    const hasil = createAssignmentSchema.parse({
      title: "Makalah",
      dueAt: "2030-01-01T10:00:01.000Z",
      reminderTimes: ["2030-01-01T10:00:00.600Z"],
    });

    expect(hasil.dueAt).toBe("2030-01-01T10:00:01.000Z");
    expect(hasil.reminderTimes).toEqual(["2030-01-01T10:00:00.000Z"]);
  });

  it("menolak pengingat di detik yang sama dengan tenggat", () => {
    const hasil = createAssignmentSchema.safeParse({
      title: "Makalah",
      dueAt: "2030-01-01T10:00:00.000Z",
      reminderTimes: ["2030-01-01T10:00:00.900Z"],
    });

    expect(hasil.success).toBe(false);
  });
});
