import { beforeEach, describe, expect, it, vi } from "vitest";

import { pushSubscriptionModel } from "@/server/models/push-subscription";
import { scheduleModel } from "@/server/models/schedule";
import { isPushEnabled, sendPush } from "@/server/push";

import { buildScheduleMessage, sendScheduleReminders } from "./send-schedule-reminders";

vi.mock("@/server/models/schedule", () => ({
  scheduleModel: { listUpcoming: vi.fn(), claimReminder: vi.fn() },
}));
vi.mock("@/server/models/push-subscription", () => ({
  pushSubscriptionModel: { listForSchedule: vi.fn(), removeExpired: vi.fn() },
}));
vi.mock("@/server/push", () => ({ isPushEnabled: vi.fn(), sendPush: vi.fn() }));

type Meeting = Awaited<ReturnType<typeof scheduleModel.listUpcoming>>[number];

const sekarang = new Date("2026-12-21T00:30:00Z"); // Senin 07.30 WIB

const pertemuan: Meeting = {
  scheduleId: "jadwal",
  classId: "kelas",
  subclassId: "subkelas",
  subclassName: "Basis Data",
  subclassColor: "#3B82F6",
  repeat: "weekly",
  date: "2026-12-21",
  originalDate: "2026-12-21",
  startTime: "08:00:00",
  endTime: "09:40:00",
  status: "offline",
  note: "Ruang 301",
  isException: false,
  cancelled: false,
  startsAt: new Date("2026-12-21T01:00:00Z"),
};

const langganan = (id: string) => ({
  id,
  userId: `user-${id}`,
  endpoint: `https://fcm.googleapis.com/${id}`,
  p256dh: "p",
  auth: "a",
});

describe("sendScheduleReminders", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(isPushEnabled).mockReturnValue(true);
    vi.mocked(scheduleModel.listUpcoming).mockResolvedValue([pertemuan]);
    vi.mocked(scheduleModel.claimReminder).mockResolvedValue(true);
    vi.mocked(pushSubscriptionModel.listForSchedule).mockResolvedValue([langganan("a")]);
    vi.mocked(sendPush).mockResolvedValue("sent");
  });

  it("tidak mengklaim apa pun bila kunci VAPID belum diisi", async () => {
    vi.mocked(isPushEnabled).mockReturnValue(false);

    await expect(sendScheduleReminders(sekarang)).resolves.toMatchObject({ enabled: false });
    expect(scheduleModel.listUpcoming).not.toHaveBeenCalled();
  });

  it("mengirim ke semua anggota untuk pertemuan 30 menit ke depan", async () => {
    vi.mocked(pushSubscriptionModel.listForSchedule).mockResolvedValue([
      langganan("a"),
      langganan("b"),
    ]);
    vi.mocked(sendPush).mockResolvedValueOnce("sent").mockResolvedValueOnce("expired");

    await expect(sendScheduleReminders(sekarang)).resolves.toEqual({
      enabled: true,
      meetings: 1,
      sent: 1,
      expired: 1,
      failed: 0,
    });
    expect(scheduleModel.listUpcoming).toHaveBeenCalledWith(
      sekarang,
      new Date("2026-12-21T01:00:00Z"),
    );
    expect(pushSubscriptionModel.listForSchedule).toHaveBeenCalledWith("kelas");
    expect(pushSubscriptionModel.removeExpired).toHaveBeenCalledExactlyOnceWith("b");
    expect(vi.mocked(sendPush).mock.calls[0][2]).toBe(30 * 60);
  });

  it("tidak mengirim pertemuan yang sudah diklaim worker lain", async () => {
    vi.mocked(scheduleModel.claimReminder).mockResolvedValue(false);

    await expect(sendScheduleReminders(sekarang)).resolves.toMatchObject({ meetings: 0, sent: 0 });
    expect(sendPush).not.toHaveBeenCalled();
  });

  it("tidak mengklaim bila daftar penerima gagal diambil, supaya dicoba lagi", async () => {
    vi.mocked(pushSubscriptionModel.listForSchedule).mockRejectedValue(new Error("database putus"));

    await expect(sendScheduleReminders(sekarang)).rejects.toThrow("database putus");
    expect(scheduleModel.claimReminder).not.toHaveBeenCalled();
  });
});

describe("buildScheduleMessage", () => {
  it("menulis jam, cara kuliah, dan catatan, lalu membuka halaman jadwal", () => {
    expect(buildScheduleMessage(pertemuan)).toEqual({
      title: "Basis Data mulai pukul 08.00",
      body: "08.00 sampai 09.40 WIB · Offline · Ruang 301",
      url: "/classes/kelas/schedule",
      tag: "jadwal-jadwal",
    });
  });

  it("melewati catatan kosong dan memotong catatan panjang", () => {
    expect(buildScheduleMessage({ ...pertemuan, note: null }).body).toBe(
      "08.00 sampai 09.40 WIB · Offline",
    );
    expect(buildScheduleMessage({ ...pertemuan, note: "a".repeat(250) }).body).toMatch(/a{119}…$/);
  });
});
