import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendNotification, WebPushError } from "web-push";

import { getVapidPublicKey, isPushEnabled, sendPush } from "./index";

const envUji = vi.hoisted(() => ({
  VAPID_PUBLIC_KEY: "kunci-publik" as string | undefined,
  VAPID_PRIVATE_KEY: "kunci-privat" as string | undefined,
  VAPID_SUBJECT: "https://klass.my.id",
}));

vi.mock("@/env", () => ({ env: envUji }));

vi.mock("web-push", () => {
  class WebPushError extends Error {
    constructor(
      message: string,
      public statusCode: number,
    ) {
      super(message);
    }
  }
  return { sendNotification: vi.fn(), WebPushError };
});

const target = {
  endpoint: "https://fcm.googleapis.com/fcm/send/abc",
  p256dh: "p256dh",
  auth: "auth",
};
const pesan = { title: "Judul", body: "Isi", url: "/classes/k/progress", tag: "tugas-1" };

describe("push", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    envUji.VAPID_PUBLIC_KEY = "kunci-publik";
    envUji.VAPID_PRIVATE_KEY = "kunci-privat";
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("aktif hanya bila kunci publik dan privat sama-sama diisi", () => {
    expect(isPushEnabled()).toBe(true);
    expect(getVapidPublicKey()).toBe("kunci-publik");

    envUji.VAPID_PRIVATE_KEY = undefined;
    expect(isPushEnabled()).toBe(false);
    expect(getVapidPublicKey()).toBeNull();
  });

  it("mengirim pesan JSON dengan kunci VAPID, urgensi tinggi, dan TTL yang dibatasi", async () => {
    vi.mocked(sendNotification).mockResolvedValue({ statusCode: 201, body: "", headers: {} });

    await expect(sendPush(target, pesan, 999_999)).resolves.toBe("sent");

    const [langganan, isi, opsi] = vi.mocked(sendNotification).mock.calls[0];
    expect(langganan).toEqual({
      endpoint: target.endpoint,
      keys: { p256dh: "p256dh", auth: "auth" },
    });
    expect(JSON.parse(isi as string)).toEqual(pesan);
    expect(opsi).toMatchObject({
      vapidDetails: {
        subject: "https://klass.my.id",
        publicKey: "kunci-publik",
        privateKey: "kunci-privat",
      },
      TTL: 86_400,
      urgency: "high",
    });
  });

  it("TTL paling kecil 60 detik", async () => {
    vi.mocked(sendNotification).mockResolvedValue({ statusCode: 201, body: "", headers: {} });

    await sendPush(target, pesan, 5);

    expect(vi.mocked(sendNotification).mock.calls[0][2]).toMatchObject({ TTL: 60 });
  });

  it.each([404, 410])("menganggap status %i sebagai langganan mati", async (status) => {
    vi.mocked(sendNotification).mockRejectedValue(new WebPushError("hilang", status, {}, "", ""));

    await expect(sendPush(target, pesan)).resolves.toBe("expired");
  });

  it("tidak melempar galat untuk kegagalan lain", async () => {
    vi.mocked(sendNotification).mockRejectedValue(new Error("jaringan putus"));

    await expect(sendPush(target, pesan)).resolves.toBe("failed");
    expect(console.error).toHaveBeenCalled();
  });

  it("tidak mengirim apa pun bila kunci belum diisi", async () => {
    envUji.VAPID_PUBLIC_KEY = undefined;

    await expect(sendPush(target, pesan)).resolves.toBe("failed");
    expect(sendNotification).not.toHaveBeenCalled();
  });
});
