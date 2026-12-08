import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/server/http/errors";
import { scheduleModel } from "@/server/models/schedule";
import {
  requireClassMember,
  requireSubclassManager,
  requireSubclassMember,
} from "@/server/permissions";

import {
  createSchedule,
  deleteSchedule,
  deleteScheduleException,
  getSchedule,
  getScheduleCalendar,
  listScheduleExceptions,
  listSchedules,
  listSchedulesByClass,
  updateSchedule,
  upsertScheduleException,
} from "@/server/controllers/schedule";

// Mocking model Fadlan
vi.mock("@/server/models/schedule", () => ({
  scheduleModel: {
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    findById: vi.fn(),
    listBySubclass: vi.fn(),
    listByClass: vi.fn(),
    listExceptions: vi.fn(),
    upsertException: vi.fn(),
    removeException: vi.fn(),
    listCalendar: vi.fn(),
  },
}));

// Mocking lapisan izin Zaki
vi.mock("@/server/permissions", () => ({
  requireClassMember: vi.fn(),
  requireSubclassManager: vi.fn(),
  requireSubclassMember: vi.fn(),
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
      date: null,
      startTime: "08:00:00",
      endTime: "09:30:00",
      status: "offline",
      note: null,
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
      date: null,
      startTime: "08:00",
      endTime: "09:30",
      status: "offline",
      note: null,
    });
    expect(hasil).toEqual({
      id: "jad-1",
      subclassId: "sub-1",
      weekday: 2,
      date: null,
      startTime: "08:00",
      endTime: "09:30",
      status: "offline",
      note: null,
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

    await expect(
      createSchedule("sub-1", { weekday: 2, startTime: "8:00", endTime: "09:30" }),
    ).rejects.toThrow(ZodError);

    await expect(
      createSchedule("sub-1", { weekday: 2, startTime: "08:00:00", endTime: "09:30:00" }),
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
  it("meneruskan status dan catatan, dan menyimpan catatan kosong sebagai null", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(scheduleModel.create).mockResolvedValue({
      id: "jad-2",
      subclassId: "sub-1",
      weekday: 3,
      date: null,
      startTime: "13:00:00",
      endTime: "14:40:00",
      status: "hybrid",
      note: "Ruang C.302, tautan Meet di grup",
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    const hasil = await createSchedule("sub-1", {
      weekday: 3,
      startTime: "13:00",
      endTime: "14:40",
      status: "hybrid",
      note: "  Ruang C.302, tautan Meet di grup  ",
    });

    expect(scheduleModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ status: "hybrid", note: "Ruang C.302, tautan Meet di grup" }),
    );
    expect(hasil.status).toBe("hybrid");
    expect(hasil.note).toBe("Ruang C.302, tautan Meet di grup");

    vi.mocked(scheduleModel.create).mockClear();
    await createSchedule("sub-1", {
      weekday: 3,
      startTime: "13:00",
      endTime: "14:40",
      note: "   ",
    });
    expect(scheduleModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ status: "offline", note: null }),
    );
  });

  it("menolak status di luar offline, online, hybrid dan catatan lebih dari 250 karakter", async () => {
    await expect(
      createSchedule("sub-1", {
        weekday: 2,
        startTime: "08:00",
        endTime: "09:30",
        status: "daring",
      }),
    ).rejects.toThrow("Status jadwal harus offline, online, atau hybrid.");
    await expect(
      createSchedule("sub-1", {
        weekday: 2,
        startTime: "08:00",
        endTime: "09:30",
        note: "a".repeat(251),
      }),
    ).rejects.toThrow("Catatan jadwal maksimal 250 karakter.");
    expect(scheduleModel.create).not.toHaveBeenCalled();
  });
});

describe("jadwal controller - updateSchedule", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil mengubah sebagian field jadwal bila pemanggil pengelola subkelas", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(scheduleModel.update).mockResolvedValue({
      id: "jad-1",
      subclassId: "sub-1",
      weekday: 2,
      date: null,
      startTime: "08:00:00",
      endTime: "10:00:00",
      status: "offline",
      note: null,
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    const hasil = await updateSchedule("sub-1", "jad-1", { endTime: "10:00" });

    expect(requireSubclassManager).toHaveBeenCalledWith("sub-1");
    expect(scheduleModel.update).toHaveBeenCalledWith("sub-1", "jad-1", { endTime: "10:00" });
    expect(hasil.startTime).toBe("08:00");
    expect(hasil.endTime).toBe("10:00");
  });

  it("hanya mengubah status dan catatan, dan catatan null menghapus catatan", async () => {
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(scheduleModel.update).mockResolvedValue({
      id: "jad-1",
      subclassId: "sub-1",
      weekday: 2,
      date: null,
      startTime: "08:00:00",
      endTime: "09:30:00",
      status: "online",
      note: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const hasil = await updateSchedule("sub-1", "jad-1", { status: "online", note: null });

    expect(scheduleModel.update).toHaveBeenCalledWith("sub-1", "jad-1", {
      status: "online",
      note: null,
    });
    expect(hasil.status).toBe("online");
    expect(hasil.note).toBeNull();
  });

  it("menolak pengubahan bila body kosong (validasi Zod)", async () => {
    await expect(updateSchedule("sub-1", "jad-1", {})).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(scheduleModel.update).not.toHaveBeenCalled();
  });

  it("menolak pengubahan bila startTime dan endTime dikirim terbalik (validasi Zod)", async () => {
    await expect(
      updateSchedule("sub-1", "jad-1", { startTime: "12:00", endTime: "10:00" }),
    ).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(scheduleModel.update).not.toHaveBeenCalled();
  });

  it("menolak pengubahan bila pemanggil bukan pengelola subkelas (ForbiddenError)", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new ForbiddenError("Hanya admin kelas atau PJ subkelas ini yang boleh melakukan ini."),
    );

    await expect(updateSchedule("sub-1", "jad-1", { weekday: 3 })).rejects.toThrow(ForbiddenError);
    expect(scheduleModel.update).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila jadwal tidak ditemukan di database", async () => {
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(scheduleModel.update).mockResolvedValue(null);

    await expect(updateSchedule("sub-1", "jad-palsu", { weekday: 3 })).rejects.toThrow(
      NotFoundError,
    );
  });

  it("menolak pengubahan jika format jam tidak HH:MM (validasi Zod)", async () => {
    await expect(updateSchedule("sub-1", "jad-1", { startTime: "8:00" })).rejects.toThrow(ZodError);

    await expect(updateSchedule("sub-1", "jad-1", { endTime: "10:00:00" })).rejects.toThrow(
      ZodError,
    );

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(scheduleModel.update).not.toHaveBeenCalled();
  });
});

describe("jadwal controller - deleteSchedule", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil menghapus jadwal bila pemanggil pengelola subkelas", async () => {
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(scheduleModel.remove).mockResolvedValue(true);

    const hasil = await deleteSchedule("sub-1", "jad-1");

    expect(requireSubclassManager).toHaveBeenCalledWith("sub-1");
    expect(scheduleModel.remove).toHaveBeenCalledWith("sub-1", "jad-1");
    expect(hasil).toBeNull();
  });

  it("menolak penghapusan bila pemanggil bukan pengelola subkelas (ForbiddenError)", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new ForbiddenError("Hanya admin kelas atau PJ subkelas ini yang boleh melakukan ini."),
    );

    await expect(deleteSchedule("sub-1", "jad-1")).rejects.toThrow(ForbiddenError);
    expect(scheduleModel.remove).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila jadwal tidak ditemukan di database", async () => {
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(scheduleModel.remove).mockResolvedValue(false);

    await expect(deleteSchedule("sub-1", "jad-palsu")).rejects.toThrow(NotFoundError);
  });
});

describe("jadwal controller - listSchedules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil mengambil daftar jadwal subkelas dengan pagination bawaan", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassMember).mockResolvedValue(mockAksesPj as never);
    vi.mocked(scheduleModel.listBySubclass).mockResolvedValue({
      rows: [
        {
          id: "jad-1",
          subclassId: "sub-1",
          weekday: 2,
          date: null,
          startTime: "08:00",
          endTime: "09:30",
          status: "offline",
          note: null,
          createdAt: sekarang,
          updatedAt: sekarang,
        },
      ],
      total: 1,
    });

    const hasil = await listSchedules("sub-1");

    expect(requireSubclassMember).toHaveBeenCalledWith("sub-1");
    expect(scheduleModel.listBySubclass).toHaveBeenCalledWith("sub-1", { page: 1, limit: 20 });
    expect(hasil).toEqual({
      data: [
        {
          id: "jad-1",
          subclassId: "sub-1",
          weekday: 2,
          date: null,
          startTime: "08:00",
          endTime: "09:30",
          status: "offline",
          note: null,
          createdAt: sekarang.toISOString(),
          updatedAt: sekarang.toISOString(),
        },
      ],
      meta: { page: 1, limit: 20, total: 1 },
    });
  });

  it("menolak bila pemanggil bukan anggota kelas (ForbiddenError)", async () => {
    vi.mocked(requireSubclassMember).mockRejectedValue(
      new ForbiddenError("Kamu belum menjadi anggota kelas ini."),
    );

    await expect(listSchedules("sub-1")).rejects.toThrow(ForbiddenError);
    expect(scheduleModel.listBySubclass).not.toHaveBeenCalled();
  });

  it("menolak bila query limit melebihi 100 (validasi Zod)", async () => {
    await expect(listSchedules("sub-1", { limit: "101" })).rejects.toThrow(ZodError);
    expect(requireSubclassMember).not.toHaveBeenCalled();
    expect(scheduleModel.listBySubclass).not.toHaveBeenCalled();
  });
});

describe("jadwal controller - getSchedule", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil mengambil detail jadwal bila pemanggil anggota kelas", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassMember).mockResolvedValue(mockAksesPj as never);
    vi.mocked(scheduleModel.findById).mockResolvedValue({
      id: "jad-1",
      subclassId: "sub-1",
      weekday: 2,
      date: null,
      startTime: "08:00:00",
      endTime: "09:30:00",
      status: "offline",
      note: null,
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    const hasil = await getSchedule("sub-1", "jad-1");

    expect(requireSubclassMember).toHaveBeenCalledWith("sub-1");
    expect(scheduleModel.findById).toHaveBeenCalledWith("sub-1", "jad-1");
    expect(hasil.id).toBe("jad-1");
    expect(hasil.startTime).toBe("08:00");
    expect(hasil.endTime).toBe("09:30");
  });

  it("menolak bila pemanggil belum login (UnauthorizedError)", async () => {
    vi.mocked(requireSubclassMember).mockRejectedValue(
      new UnauthorizedError("Kamu harus login lebih dulu."),
    );

    await expect(getSchedule("sub-1", "jad-1")).rejects.toThrow(UnauthorizedError);
    expect(scheduleModel.findById).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila jadwal tidak ditemukan di database", async () => {
    vi.mocked(requireSubclassMember).mockResolvedValue(mockAksesPj as never);
    vi.mocked(scheduleModel.findById).mockResolvedValue(null as never);

    await expect(getSchedule("sub-1", "jad-palsu")).rejects.toThrow(NotFoundError);
  });
});

describe("jadwal controller - listSchedulesByClass", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil mengambil seluruh daftar jadwal kelas bila pemanggil anggota kelas", async () => {
    const sekarang = new Date();
    vi.mocked(requireClassMember).mockResolvedValue(mockAksesPj as never);
    vi.mocked(scheduleModel.listByClass).mockResolvedValue({
      rows: [
        {
          id: "jad-1",
          subclassId: "sub-1",
          weekday: 2,
          date: null,
          startTime: "08:00:00",
          endTime: "09:30:00",
          status: "offline",
          note: null,
          createdAt: sekarang,
          updatedAt: sekarang,
        },
      ],
      total: 1,
    });

    const hasil = await listSchedulesByClass("kelas-abc", { page: "1", limit: "20" });

    expect(requireClassMember).toHaveBeenCalledWith("kelas-abc");
    expect(scheduleModel.listByClass).toHaveBeenCalledWith("kelas-abc", { page: 1, limit: 20 });
    expect(hasil.meta).toEqual({ page: 1, limit: 20, total: 1 });
    expect(hasil.data).toHaveLength(1);
    expect(hasil.data[0].startTime).toBe("08:00");
    expect(hasil.data[0].endTime).toBe("09:30");
  });

  it("menolak bila pemanggil bukan anggota kelas (ForbiddenError)", async () => {
    vi.mocked(requireClassMember).mockRejectedValue(
      new ForbiddenError("Kamu belum menjadi anggota kelas ini."),
    );

    await expect(listSchedulesByClass("kelas-abc")).rejects.toThrow(ForbiddenError);
    expect(scheduleModel.listByClass).not.toHaveBeenCalled();
  });

  it("menolak bila query page tidak valid (validasi Zod)", async () => {
    await expect(listSchedulesByClass("kelas-abc", { page: "0" })).rejects.toThrow(ZodError);
    expect(requireClassMember).not.toHaveBeenCalled();
    expect(scheduleModel.listByClass).not.toHaveBeenCalled();
  });
});

describe("jadwal controller - jadwal satu tanggal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("meneruskan tanggal dan hari yang dihitung dari tanggal ke model", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(scheduleModel.create).mockResolvedValue({
      id: "jad-uts",
      subclassId: "sub-1",
      weekday: 4,
      date: "2026-12-10",
      startTime: "08:00:00",
      endTime: "10:00:00",
      status: "offline",
      note: null,
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    const hasil = await createSchedule("sub-1", {
      date: "2026-12-10",
      startTime: "08:00",
      endTime: "10:00",
    });

    expect(scheduleModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ weekday: 4, date: "2026-12-10" }),
    );
    expect(hasil).toMatchObject({ weekday: 4, date: "2026-12-10" });
  });
});

describe("jadwal controller - pengecualian per tanggal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const sekarang = new Date();
  const barisPengecualian = {
    id: "pgc-1",
    scheduleId: "jad-1",
    originalDate: "2026-12-08",
    cancelled: false,
    date: "2026-12-09",
    startTime: "13:00:00",
    endTime: "15:00:00",
    status: "online" as const,
    note: "Pindah karena dosen dinas",
    createdAt: sekarang,
    updatedAt: sekarang,
  };

  it("memindah satu pertemuan dan mengembalikan jam tanpa detik", async () => {
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(scheduleModel.upsertException).mockResolvedValue(barisPengecualian);

    const hasil = await upsertScheduleException("sub-1", "jad-1", "2026-12-08", {
      date: "2026-12-09",
      startTime: "13:00",
      endTime: "15:00",
      status: "online",
      note: "Pindah karena dosen dinas",
    });

    expect(scheduleModel.upsertException).toHaveBeenCalledWith("sub-1", "jad-1", "2026-12-08", {
      cancelled: false,
      date: "2026-12-09",
      startTime: "13:00",
      endTime: "15:00",
      status: "online",
      note: "Pindah karena dosen dinas",
    });
    expect(hasil).toEqual({
      ...barisPengecualian,
      startTime: "13:00",
      endTime: "15:00",
      createdAt: sekarang.toISOString(),
      updatedAt: sekarang.toISOString(),
    });
  });

  it("menolak tanggal di URL yang bukan tanggal sebelum memeriksa izin", async () => {
    await expect(
      upsertScheduleException("sub-1", "jad-1", "besok", { cancelled: true }),
    ).rejects.toThrow(ZodError);
    expect(requireSubclassManager).not.toHaveBeenCalled();
  });

  it("menolak anggota biasa yang bukan PJ", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(new ForbiddenError("Bukan pengelola."));

    await expect(
      upsertScheduleException("sub-1", "jad-1", "2026-12-08", { cancelled: true }),
    ).rejects.toThrow(ForbiddenError);
    expect(scheduleModel.upsertException).not.toHaveBeenCalled();
  });

  it("mengembalikan 404 bila jadwal atau pengecualiannya tidak ada", async () => {
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(requireSubclassMember).mockResolvedValue(mockAksesPj);
    vi.mocked(scheduleModel.upsertException).mockResolvedValue(null);
    vi.mocked(scheduleModel.removeException).mockResolvedValue(false);
    vi.mocked(scheduleModel.listExceptions).mockResolvedValue(null);

    await expect(
      upsertScheduleException("sub-1", "jad-palsu", "2026-12-08", { cancelled: true }),
    ).rejects.toThrow(NotFoundError);
    await expect(deleteScheduleException("sub-1", "jad-1", "2026-12-08")).rejects.toThrow(
      "Pengecualian jadwal tidak ditemukan.",
    );
    await expect(listScheduleExceptions("sub-1", "jad-palsu")).rejects.toThrow(NotFoundError);
  });
});

describe("jadwal controller - kalender kelas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("mengembalikan pertemuan per tanggal dengan hari dan jam tanpa detik", async () => {
    vi.mocked(requireClassMember).mockResolvedValue(
      mockAksesPj as unknown as Awaited<ReturnType<typeof requireClassMember>>,
    );
    vi.mocked(scheduleModel.listCalendar).mockResolvedValue([
      {
        scheduleId: "jad-1",
        subclassId: "sub-1",
        subclassName: "Basis Data",
        subclassColor: "#3B82F6",
        repeat: "weekly",
        date: "2026-12-09",
        originalDate: "2026-12-08",
        startTime: "13:00:00",
        endTime: "15:00:00",
        status: "online",
        note: null,
        isException: true,
        cancelled: false,
      },
    ]);

    const hasil = await getScheduleCalendar("kelas-abc", { from: "2026-12-07", to: "2026-12-13" });

    expect(scheduleModel.listCalendar).toHaveBeenCalledWith(
      "kelas-abc",
      "2026-12-07",
      "2026-12-13",
      undefined,
    );
    expect(hasil).toEqual([
      expect.objectContaining({
        date: "2026-12-09",
        weekday: 3,
        startTime: "13:00",
        endTime: "15:00",
      }),
    ]);
  });

  it("menolak rentang lebih dari 62 hari tanpa memanggil model", async () => {
    await expect(
      getScheduleCalendar("kelas-abc", { from: "2026-12-01", to: "2027-03-01" }),
    ).rejects.toThrow(ZodError);
    expect(scheduleModel.listCalendar).not.toHaveBeenCalled();
  });

  it("mengembalikan 404 bila subkelas yang diminta bukan milik kelas", async () => {
    vi.mocked(requireClassMember).mockResolvedValue(
      mockAksesPj as unknown as Awaited<ReturnType<typeof requireClassMember>>,
    );
    vi.mocked(scheduleModel.listCalendar).mockResolvedValue(null);

    await expect(
      getScheduleCalendar("kelas-abc", {
        from: "2026-12-07",
        to: "2026-12-13",
        subclassId: "sub-lain",
      }),
    ).rejects.toThrow("Subkelas tidak ditemukan.");
  });
});
