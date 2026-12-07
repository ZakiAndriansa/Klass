"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  Field,
  FieldError,
  FieldHint,
  FieldInput,
  FieldLabel,
  FormStack,
  Toggle,
} from "@/components/shared/form";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import type { ClassDto } from "@/types/api/class";

function pesanField(details: unknown, field: string): string | null {
  if (!details || typeof details !== "object") return null;
  const nilai = (details as Record<string, unknown>)[field];
  if (!Array.isArray(nilai) || nilai.length === 0) return null;
  return typeof nilai[0] === "string" ? nilai[0] : null;
}

/**
 * Formulir pengajuan kelas baru (`POST /api/v1/classes`).
 *
 * Field mengikuti `createClassSchema` di backend:
 * - `name` (3–50 karakter, wajib)
 * - `isListed` (tampil di daftar kelas terdaftar atau privat)
 * - `memberLimit` (opsional, 1–10.000; kosong = tanpa batas)
 *
 * Kode undangan (`XXXX-XXXX`) dibuat otomatis oleh server saat pengajuan
 * tersimpan. Setelah disetujui superadmin di Loket, pengaju otomatis menjadi
 * admin kelas tersebut.
 */
export function FormPengajuanKelas({
  idAwal = "ajuan",
  saatBerhasil,
  saatBatal,
}: {
  idAwal?: string;
  saatBerhasil?: (kelas: ClassDto) => void;
  saatBatal?: () => void;
}) {
  const router = useRouter();
  const [nama, setNama] = useState("");
  const [isListed, setIsListed] = useState(true);
  const [memberLimit, setMemberLimit] = useState("");
  const [mengirim, setMengirim] = useState(false);
  const [salahNama, setSalahNama] = useState<string | null>(null);
  const [salahBatas, setSalahBatas] = useState<string | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const { daftar: toast, tampilkan, tutup } = useToast();

  const idNama = `${idAwal}-nama`;
  const idBatas = `${idAwal}-batas`;
  const idTerdaftar = `${idAwal}-terdaftar`;

  const namaRapi = nama.trim();
  const batasRapi = memberLimit.trim();

  async function kirim(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setSalahNama(null);
    setSalahBatas(null);
    setGalat(null);

    if (namaRapi.length < 3 || namaRapi.length > 50) {
      setSalahNama("Nama kelas harus terdiri dari 3 sampai 50 karakter.");
      return;
    }

    let batasNilai: number | null = null;
    if (batasRapi !== "") {
      const angka = Number(batasRapi);
      if (!Number.isInteger(angka) || angka < 1 || angka > 10000) {
        setSalahBatas("Batas anggota harus bilangan bulat antara 1 sampai 10.000.");
        return;
      }
      batasNilai = angka;
    }

    setMengirim(true);

    try {
      const { data } = await api<ClassDto>("/classes", {
        method: "POST",
        body: JSON.stringify({
          name: namaRapi,
          isListed,
          memberLimit: batasNilai,
        }),
      });

      setNama("");
      setMemberLimit("");
      setIsListed(true);
      router.refresh();

      if (saatBerhasil) {
        saatBerhasil(data);
      } else {
        tampilkan(
          `Pengajuan "${data.name}" terkirim${data.inviteCode ? ` (kode awal: ${data.inviteCode})` : ""}. Menunggu tinjauan superadmin.`,
          "sukses",
        );
      }
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        const pNama = pesanField(kesalahan.details, "name");
        const pBatas = pesanField(kesalahan.details, "memberLimit");
        if (pNama) setSalahNama(pNama);
        if (pBatas) setSalahBatas(pBatas);
        if (!pNama && !pBatas) setGalat(kesalahan.message);
      } else {
        setGalat("Tidak bisa menghubungi server. Coba lagi.");
      }
    } finally {
      setMengirim(false);
    }
  }

  return (
    <>
      <FormStack className="meja-form" onSubmit={kirim} noValidate>
        <Field salah={Boolean(salahNama)}>
          <FieldLabel htmlFor={idNama}>Nama kelas</FieldLabel>
          <FieldInput
            id={idNama}
            name="name"
            type="text"
            maxLength={50}
            value={nama}
            onChange={(e) => {
              setNama(e.target.value);
              if (salahNama) setSalahNama(null);
            }}
            placeholder="Contoh: Informatika 2024 A"
            aria-invalid={Boolean(salahNama) || undefined}
            aria-describedby={salahNama ? `${idNama}-err` : `${idNama}-hint`}
          />
          {salahNama ? (
            <FieldError id={`${idNama}-err`}>{salahNama}</FieldError>
          ) : (
            <FieldHint id={`${idNama}-hint`}>
              3–50 karakter. Kode undangan (XXXX-XXXX) dibuat otomatis oleh server.
            </FieldHint>
          )}
        </Field>

        <Field salah={Boolean(salahBatas)}>
          <FieldLabel htmlFor={idBatas}>Batas anggota (opsional)</FieldLabel>
          <FieldInput
            id={idBatas}
            name="memberLimit"
            type="number"
            min={1}
            max={10000}
            value={memberLimit}
            onChange={(e) => {
              setMemberLimit(e.target.value);
              if (salahBatas) setSalahBatas(null);
            }}
            placeholder="Kosongkan untuk tanpa batas"
            aria-invalid={Boolean(salahBatas) || undefined}
          />
          {salahBatas ? (
            <FieldError>{salahBatas}</FieldError>
          ) : (
            <FieldHint>Bisa diubah lagi kapan saja di Pengaturan kelas setelah aktif.</FieldHint>
          )}
        </Field>

        <Toggle
          id={idTerdaftar}
          checked={isListed}
          onChange={(e) => setIsListed(e.target.checked)}
          label="Tampilkan di daftar Kelas Terdaftar (bisa dicari & dimasuki tanpa kode)"
        />

        {galat ? <FieldError>{galat}</FieldError> : null}

        <div className="meja-form__aksi">
          <TombolKertas type="submit" variant="primary" size="md" sedangMemproses={mengirim}>
            Kirim pengajuan
          </TombolKertas>
          {saatBatal ? (
            <TombolKertas type="button" variant="secondary" size="md" onClick={saatBatal}>
              Batal
            </TombolKertas>
          ) : (
            <TombolKertas
              type="button"
              variant="ghost"
              size="md"
              onClick={() => {
                setNama("");
                setMemberLimit("");
                setIsListed(true);
                setSalahNama(null);
                setSalahBatas(null);
                setGalat(null);
              }}
            >
              Kosongkan
            </TombolKertas>
          )}
        </div>
      </FormStack>

      {!saatBerhasil ? <ToastRegion daftar={toast} saatTutup={tutup} /> : null}
    </>
  );
}
