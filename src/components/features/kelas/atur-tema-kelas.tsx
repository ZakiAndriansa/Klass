"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Palette, Sparkles } from "lucide-react";

import { Dialog } from "@/components/shared/dialog";
import { Field, FieldError, FieldHint, FieldInput, FieldLabel } from "@/components/shared/form";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import { contrastRatio, type ClassDto, type ClassStyle } from "@/types/api/class";

import { pesanField } from "./bantuan";
import type { KelasInfo } from "./tipe";

const PRESET_TEMA = [
  { nama: "Kuning Klass", color: "#F5C542", textColor: "#1C1917" },
  { nama: "Biru Langit", color: "#7EB8DA", textColor: "#1C1917" },
  { nama: "Lila Map", color: "#DDD6FE", textColor: "#1C1917" },
  { nama: "Hijau Hutan", color: "#2F855A", textColor: "#FFFDF8" },
  { nama: "Tinta Malam", color: "#1C1917", textColor: "#FFFDF8" },
] as const;

const HEX_REGEX = /^#[0-9a-fA-F]{6}$/;

function teksOtomatis(hexLatar: string): string {
  if (!HEX_REGEX.test(hexLatar)) return "#1C1917";
  const gelap = contrastRatio(hexLatar, "#1C1917");
  const terang = contrastRatio(hexLatar, "#FFFDF8");
  return gelap >= terang ? "#1C1917" : "#FFFDF8";
}

function terjemahUrlZod(pesan: string | null, label: string): string | null {
  if (!pesan) return null;
  return /invalid url/i.test(pesan)
    ? `${label} harus alamat http atau https yang lengkap.`
    : pesan;
}

/**
 * Tombol + dialog "Atur tema kelas" (PRD F6).
 *
 * Mengikuti aturan `docs/keputusan.md`: `PATCH /api/v1/classes/{classId}/theme`
 * selalu mengganti seluruh 5 field tema sekaligus (`color`, `textColor`,
 * `logoUrl`, `backgroundUrl`, `bannerUrl`), dan memeriksa kontras WCAG 2.1 >= 4,5:1.
 */
export function AturTemaKelas({ kelas }: { kelas: KelasInfo }) {
  const [terbuka, setTerbuka] = useState(false);
  const { daftar, tampilkan, tutup } = useToast();

  return (
    <>
      <TombolKertas variant="secondary" size="sm" onClick={() => setTerbuka(true)}>
        <Palette size={14} aria-hidden="true" />
        Atur tema
      </TombolKertas>

      <Dialog terbuka={terbuka} saatTutup={() => setTerbuka(false)} judul="Tema kelas (F6)">
        {terbuka ? (
          <FormTemaKelas
            kelas={kelas}
            saatSelesai={(pesan) => {
              setTerbuka(false);
              tampilkan(pesan, "sukses");
            }}
            saatBatal={() => setTerbuka(false)}
          />
        ) : null}
      </Dialog>

      <ToastRegion daftar={daftar} saatTutup={tutup} />
    </>
  );
}

export function FormTemaKelas({
  kelas,
  saatSelesai,
  saatBatal,
  modeInline = false,
  nonaktif = false,
}: {
  kelas: KelasInfo;
  saatSelesai: (pesan: string) => void;
  saatBatal?: () => void;
  modeInline?: boolean;
  nonaktif?: boolean;
}) {
  const router = useRouter();
  const awal: ClassStyle | null = kelas.style;

  const [color, setColor] = useState(awal?.color ?? "#F5C542");
  const [textColor, setTextColor] = useState(awal?.textColor ?? "#1C1917");
  const [logoUrl, setLogoUrl] = useState(awal?.logoUrl ?? "");
  const [bannerUrl, setBannerUrl] = useState(awal?.bannerUrl ?? "");
  const [backgroundUrl, setBackgroundUrl] = useState(awal?.backgroundUrl ?? "");

  const [menyimpan, setMenyimpan] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [salahColor, setSalahColor] = useState<string | null>(null);
  const [salahTextColor, setSalahTextColor] = useState<string | null>(null);
  const [salahLogo, setSalahLogo] = useState<string | null>(null);
  const [salahBanner, setSalahBanner] = useState<string | null>(null);
  const [salahBg, setSalahBg] = useState<string | null>(null);

  const hexValid = HEX_REGEX.test(color) && HEX_REGEX.test(textColor);
  const rasio = hexValid ? contrastRatio(color, textColor) : 0;
  const kontrasLolos = hexValid && rasio >= 4.5;

  async function simpan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!kontrasLolos || nonaktif) return;

    setMenyimpan(true);
    setGalat(null);
    setSalahColor(null);
    setSalahTextColor(null);
    setSalahLogo(null);
    setSalahBanner(null);
    setSalahBg(null);

    const payload: ClassStyle = {
      color,
      textColor,
      logoUrl: logoUrl.trim() === "" ? null : logoUrl.trim(),
      bannerUrl: bannerUrl.trim() === "" ? null : bannerUrl.trim(),
      backgroundUrl: backgroundUrl.trim() === "" ? null : backgroundUrl.trim(),
    };

    try {
      await api<ClassDto>(`/classes/${kelas.id}/theme`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      router.refresh();
      saatSelesai("Tema kelas disimpan dan langsung diterapkan.");
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        const pColor = pesanField(kesalahan.details, "color");
        const pText = pesanField(kesalahan.details, "textColor");
        const pLogo = terjemahUrlZod(pesanField(kesalahan.details, "logoUrl"), "URL logo");
        const pBanner = terjemahUrlZod(pesanField(kesalahan.details, "bannerUrl"), "URL banner");
        const pBg = terjemahUrlZod(
          pesanField(kesalahan.details, "backgroundUrl"),
          "URL latar belakang",
        );

        if (pColor) setSalahColor(pColor);
        if (pText) setSalahTextColor(pText);
        if (pLogo) setSalahLogo(pLogo);
        if (pBanner) setSalahBanner(pBanner);
        if (pBg) setSalahBg(pBg);
        if (!pColor && !pText && !pLogo && !pBanner && !pBg) {
          setGalat(kesalahan.message);
        }
      } else {
        setGalat("Tidak bisa menghubungi server. Coba lagi.");
      }
    } finally {
      setMenyimpan(false);
    }
  }

  return (
    <form className="kelas-dialog-form" onSubmit={simpan}>
      {/* Pratinjau mini langsung agar admin melihat efek warna & kontras */}
      <div className="kelas-tema-pratinjau">
        <span
          className="kelas-tema-pratinjau__pita"
          style={{ backgroundColor: HEX_REGEX.test(color) ? color : "var(--ds-color-primary)" }}
          aria-hidden="true"
        />
        <div className="kelas-tema-pratinjau__isi">
          <span
            className="kelas-tema-pratinjau__tab"
            style={{
              backgroundColor: HEX_REGEX.test(color) ? color : "var(--ds-color-primary)",
              color: HEX_REGEX.test(textColor) ? textColor : "var(--ds-color-ink)",
            }}
          >
            {kelas.isListed ? "Kelas terdaftar" : "Kelas privat"}
          </span>
          <strong className="kelas-tema-pratinjau__nama">{kelas.name}</strong>
          <span
            className={`kelas-tema-pratinjau__rasio ${
              kontrasLolos ? "is-lolos" : "is-gagal"
            }`}
          >
            {hexValid ? (
              <>
                {kontrasLolos ? <Check size={12} aria-hidden="true" /> : null}
                Kontras {rasio.toFixed(1).replace(".", ",")}:1 ·{" "}
                {kontrasLolos ? "Lolos keterbacaan (≥ 4,5:1)" : "Kurang kontras (min 4,5:1)"}
              </>
            ) : (
              "Format warna harus #RRGGBB"
            )}
          </span>
        </div>
      </div>

      {/* Preset cepat Klass */}
      <div className="kelas-tema-preset" role="group" aria-label="Preset warna Klass">
        {PRESET_TEMA.map((preset) => (
          <button
            key={preset.nama}
            type="button"
            className="kelas-tema-preset__chip"
            disabled={nonaktif}
            onClick={() => {
              setColor(preset.color);
              setTextColor(preset.textColor);
              setSalahColor(null);
              setSalahTextColor(null);
            }}
          >
            <span
              className="kelas-tema-preset__titik"
              style={{ backgroundColor: preset.color }}
              aria-hidden="true"
            />
            {preset.nama}
          </button>
        ))}
      </div>

      <div className="kelas-dialog-dua-kolom">
        <Field salah={Boolean(salahColor)}>
          <FieldLabel htmlFor="tema-color">Warna aksen</FieldLabel>
          <div className="kelas-tema-warna-input">
            <input
              type="color"
              aria-label="Pilih warna aksen"
              className="kelas-tema-swatch"
              disabled={nonaktif}
              value={HEX_REGEX.test(color) ? color : "#F5C542"}
              onChange={(e) => setColor(e.target.value.toUpperCase())}
            />
            <FieldInput
              id="tema-color"
              value={color}
              maxLength={7}
              disabled={nonaktif}
              onChange={(e) => setColor(e.target.value.toUpperCase())}
            />
          </div>
          {salahColor ? <FieldError>{salahColor}</FieldError> : null}
        </Field>

        <Field salah={Boolean(salahTextColor)}>
          <FieldLabel htmlFor="tema-text-color">Warna teks aksen</FieldLabel>
          <div className="kelas-tema-warna-input">
            <input
              type="color"
              aria-label="Pilih warna teks aksen"
              className="kelas-tema-swatch"
              disabled={nonaktif}
              value={HEX_REGEX.test(textColor) ? textColor : "#1C1917"}
              onChange={(e) => setTextColor(e.target.value.toUpperCase())}
            />
            <FieldInput
              id="tema-text-color"
              value={textColor}
              maxLength={7}
              disabled={nonaktif}
              onChange={(e) => setTextColor(e.target.value.toUpperCase())}
            />
          </div>
          {salahTextColor ? <FieldError>{salahTextColor}</FieldError> : null}
        </Field>
      </div>

      {!kontrasLolos && HEX_REGEX.test(color) && !nonaktif ? (
        <div className="kelas-aksi-baris">
          <TombolKertas
            variant="ghost"
            size="sm"
            onClick={() => setTextColor(teksOtomatis(color))}
          >
            <Sparkles size={13} aria-hidden="true" />
            Sesuaikan warna teks otomatis
          </TombolKertas>
        </div>
      ) : null}

      <Field salah={Boolean(salahLogo)}>
        <FieldLabel htmlFor="tema-logo">URL logo kelas (opsional)</FieldLabel>
        <FieldInput
          id="tema-logo"
          type="url"
          inputMode="url"
          placeholder="https://…"
          value={logoUrl}
          disabled={nonaktif}
          onChange={(e) => setLogoUrl(e.target.value)}
        />
        {salahLogo ? (
          <FieldError>{salahLogo}</FieldError>
        ) : (
          <FieldHint>Kosongkan untuk menghapus logo.</FieldHint>
        )}
      </Field>

      <Field salah={Boolean(salahBanner)}>
        <FieldLabel htmlFor="tema-banner">URL banner hero (opsional)</FieldLabel>
        <FieldInput
          id="tema-banner"
          type="url"
          inputMode="url"
          placeholder="https://…"
          value={bannerUrl}
          disabled={nonaktif}
          onChange={(e) => setBannerUrl(e.target.value)}
        />
        {salahBanner ? (
          <FieldError>{salahBanner}</FieldError>
        ) : (
          <FieldHint>Tampil sebagai pita gambar di bagian atas hero kelas.</FieldHint>
        )}
      </Field>

      <Field salah={Boolean(salahBg)}>
        <FieldLabel htmlFor="tema-bg">URL latar halaman (opsional)</FieldLabel>
        <FieldInput
          id="tema-bg"
          type="url"
          inputMode="url"
          placeholder="https://…"
          value={backgroundUrl}
          disabled={nonaktif}
          onChange={(e) => setBackgroundUrl(e.target.value)}
        />
        {salahBg ? (
          <FieldError>{salahBg}</FieldError>
        ) : (
          <FieldHint>
            Ditampilkan sangat halus di balik kertas agar keterbacaan teks tetap terjaga.
          </FieldHint>
        )}
      </Field>

      {galat ? <FieldError>{galat}</FieldError> : null}

      {!nonaktif ? (
        <div className={modeInline ? "kelas-setelan-aksi" : "modal__footer kelas-dialog-form__aksi"}>
          {!modeInline && saatBatal ? (
            <TombolKertas variant="secondary" size="sm" onClick={saatBatal}>
              Batal
            </TombolKertas>
          ) : null}
          <TombolKertas
            type="submit"
            variant="primary"
            size="sm"
            sedangMemproses={menyimpan}
            disabled={!kontrasLolos}
          >
            Simpan tema
          </TombolKertas>
        </div>
      ) : null}
    </form>
  );
}
