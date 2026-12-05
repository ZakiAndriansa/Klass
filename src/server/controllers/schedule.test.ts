import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import { ConflictError, ForbiddenError, UnauthorizedError } from "@/server/http/errors";
import { scheduleModel } from "@/server/models/schedule";
import { requireSubclassManager } from "@/server/permissions";

import { createSchedule } from "@/server/controllers/schedule";

// Mocking model Fadlan
vi.mock("@/server/models/schedule", () => ({
  scheduleModel: {
    create: vi.fn(),
  },
}));

// Mocking lapisan izin Zaki
vi.mock("@/server/permissions", () => ({
  requireSubclassManager: vi.fn(),
}));

type AksesPengelola = Awaited<ReturnType<typeof requireSubclassManager>>;

const mockAksesPj = {
  user: {
    id: "user-pj",
    name: "PJ Contoh",
    email: "pj@klass.test",
    image: null,
    isSuperadmin: false,
  },
  role: "member" as const,
  classData: { id: "kelas-abc", status: "active" },
  subclass: { id: "sub-1", classId: "kelas-abc", name: "Basis Data" },
} as unknown as AksesPengelola;

describe("jadwal controller - createSchedule", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil membuat jadwal bila pemanggil adalah pengelola subkelas", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(scheduleModel.create).mockResolvedValue({
      id: "jad-1",
      subclassId: "sub-1",
      weekday: 2,
      startTime: "08:00:00",
      endTime: "09:30:00",
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    const hasil = await createSchedule("sub-1", {
      weekday: 2,
      startTime: "08:00",
      endTime: "09:30",
    });

    expect(requireSubclassManager).toHaveBeenCalledWith("sub-1");
    expect(scheduleModel.create).toHaveBeenCalledWith({
      subclassId: "sub-1",
      weekday: 2,
      startTime: "08:00",
      endTime: "09:30",
    });
    expect(hasil).toEqual({
      id: "jad-1",
      subclassId: "sub-1",
      weekday: 2,
      startTime: "08:00:00",
      endTime: "09:30:00",
      createdAt: sekarang.toISOString(),
      updatedAt: sekarang.toISOString(),
    });
  });

  it("menolak pembuatan dan tidak memanggil model bila pemanggil belum login", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new UnauthorizedError("Kamu harus login lebih dulu."),
    );

    await expect(
      createSchedule("sub-1", { weekday: 2, startTime: "08:00", endTime: "09:30" }),
    ).rejects.toThrow(UnauthorizedError);
    expect(scheduleModel.create).not.toHaveBeenCalled();
  });

  it("menolak pembuatan dan tidak memanggil model bila pemanggil bukan admin kelas atau PJ subkelas", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new ForbiddenError("Hanya admin kelas atau PJ subkelas ini yang boleh melakukan ini."),
    );

    await expect(
      createSchedule("sub-1", { weekday: 2, startTime: "08:00", endTime: "09:30" }),
    ).rejects.toThrow(ForbiddenError);
    expect(scheduleModel.create).not.toHaveBeenCalled();
  });

  it("melempar ConflictError bila kelas sudah diarsipkan", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new ConflictError("Kelas ini sudah diarsipkan, jadi isinya tidak bisa diubah."),
    );

    await expect(
      createSchedule("sub-1", { weekday: 2, startTime: "08:00", endTime: "09:30" }),
    ).rejects.toThrow(ConflictError);
    expect(scheduleModel.create).not.toHaveBeenCalled();
  });

  it("menolak pembuatan jika weekday di luar 1 sampai 7 (validasi Zod)", async () => {
    await expect(
      createSchedule("sub-1", { weekday: 0, startTime: "08:00", endTime: "09:30" }),
    ).rejects.toThrow(ZodError);

    await expect(
      createSchedule("sub-1", { weekday: 8, startTime: "08:00", endTime: "09:30" }),
    ).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(scheduleModel.create).not.toHaveBeenCalled();
  });

  it("menolak pembuatan jika format jam tidak valid (validasi Zod)", async () => {
    await expect(
      createSchedule("sub-1", { weekday: 2, startTime: "25:00", endTime: "26:00" }),
    ).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(scheduleModel.create).not.toHaveBeenCalled();
  });

  it("menolak pembuatan jika jam selesai tidak setelah jam mulai (validasi Zod)", async () => {
    await expect(
      createSchedule("sub-1", { weekday: 2, startTime: "10:00", endTime: "09:00" }),
    ).rejects.toThrow(ZodError);

    await expect(
      createSchedule("sub-1", { weekday: 2, startTime: "10:00", endTime: "10:00" }),
    ).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(scheduleModel.create).not.toHaveBeenCalled();
  });
});
