import "server-only";
import { describe, expect, it } from "vitest";

import { generateInviteCode, sameInviteCode } from "./invite-code";

describe("generateInviteCode", () => {
  it("membuat kode berbentuk XXXX-XXXX tanpa huruf yang mudah tertukar", () => {
    for (let i = 0; i < 200; i++) {
      expect(generateInviteCode()).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
    }
  });

  it("menghasilkan kode yang berbeda-beda", () => {
    const kode = new Set(Array.from({ length: 200 }, generateInviteCode));
    expect(kode.size).toBe(200);
  });
});

describe("sameInviteCode", () => {
  it("tidak membedakan huruf besar dan kecil", () => {
    expect(sameInviteCode("if-a-2025", "IF-A-2025")).toBe(true);
    expect(sameInviteCode("K7QM-4XPT", "k7qm-4xpt")).toBe(true);
  });

  it("menolak kode yang berbeda atau kelas tanpa kode", () => {
    expect(sameInviteCode("K7QM-4XPT", "K7QM-4XPA")).toBe(false);
    expect(sameInviteCode(null, "K7QM-4XPT")).toBe(false);
    expect(sameInviteCode("K7QM-4XPT", undefined)).toBe(false);
  });
});
