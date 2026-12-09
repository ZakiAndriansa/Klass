"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Field, FieldError, FieldHint, FieldInput, FieldLabel } from "@/components/shared/form";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import type { MembershipDto } from "@/types/api/class-member";

function pesanField(details: unknown, field: string): string | null {
  if (!details || typeof details !== "object") return null;
  const nilai = (details as Record<string, unknown>)[field];
  if (!Array.isArray(nilai) || nilai.length === 0) return null;
  return typeof nilai[0] === "string" ? nilai[0] : null;
}

/**
 * Formulir masuk kelas dengan kode undangan (`POST /api/v1/classes/join`).
 *
 * Dipakai di keadaan onboarding maupun Meja yang sudah berisi kelas. Setelah
 * berhasil, pengguna langsung diarahkan ke halaman kelas barunya.
 */
export function FormMasukKelas({
  idAwal = "kode-undangan",
  saatBerhasil,
}: {
  idAwal?: string;
  saatBerhasil?: (membership: MembershipDto) => void;
}) {
  const router = useRouter();
  const [kode, setKode] = useState("");
  const [mengirim, setMengirim] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const { daftar: toast, tampilkan, tutup } = useToast();

  const idKode = `${idAwal}-kode`;
  const kodeRapi = kode.trim();

  async function kirim(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (kodeRapi.length < 4 || kodeRapi.length > 32) {
      setGalat("Kode undangan terdiri dari 4 sampai 32 karakter.");
      return;
    }

    setMengirim(true);
    setGalat(null);

    try {
      const { data } = await api<MembershipDto>("/classes/join", {
        method: "POST",
        body: JSON.stringify({ inviteCode: kodeRapi }),
      });

      setKode("");
      saatBerhasil?.(data);
      tampilkan("Kode diterima. Kamu bergabung sebagai anggota.", "sukses");
      router.push(`/classes/${data.classId}`);
      router.refresh();
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        setGalat(pesanField(kesalahan.details, "inviteCode") ?? kesalahan.message);
      } else {
        setGalat("Tidak bisa menghubungi server. Coba lagi.");
      }
    } finally {
      setMengirim(false);
    }
  }

  return (
    <>
      <form className="meja-form" onSubmit={kirim} noValidate>
        <Field salah={Boolean(galat)}>
          <FieldLabel htmlFor={idKode}>Kode undangan</FieldLabel>
          <div className="meja-form__baris">
            <FieldInput
              id={idKode}
              name="kode"
              type="text"
              maxLength={32}
              value={kode}
              onChange={(e) => {
                setKode(e.target.value);
                if (galat) setGalat(null);
              }}
              placeholder="Contoh: ABCD-2345"
              autoComplete="off"
              aria-invalid={Boolean(galat) || undefined}
              aria-describedby={galat ? `${idKode}-err` : `${idKode}-hint`}
            />
            <TombolKertas type="submit" variant="primary" size="md" sedangMemproses={mengirim}>
              Masuk
            </TombolKertas>
          </div>
          {galat ? (
            <FieldError id={`${idKode}-err`}>{galat}</FieldError>
          ) : (
            <FieldHint id={`${idKode}-hint`}>
              Minta kode ke admin kelas. Huruf besar maupun kecil tetap diterima.
            </FieldHint>
          )}
        </Field>
      </form>

      <ToastRegion daftar={toast} saatTutup={tutup} />
    </>
  );
}
