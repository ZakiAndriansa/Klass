"use client";

import { Check, Move, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { TombolKertas } from "@/components/shared/tombol-kertas";
import { cn } from "@/lib/utils";

export type PilihanRasio = {
  label: string;
  nilai: number;
};

export type EditorFotoProps = {
  /** Berkas gambar mentah yang baru dipilih pengguna. */
  berkas: File;
  /** Rasio potong bawaan (`lebar / tinggi`), mis. `1` untuk 1:1 atau `4 / 3`. */
  rasio: number;
  /** Pilihan rasio opsional (mis. 4:3, 16:9, 1:1, 3:4 untuk foto materi). */
  pilihanRasio?: PilihanRasio[];
  /** Tampilkan panduan potongan lingkaran (untuk foto profil 1:1). */
  bentukLingkaran?: boolean;
  /** Lebar hasil ekspor dalam piksel (tinggi otomatis mengikuti rasio). */
  lebarOutput?: number;
  /** Judul ringkas di bagian atas editor. */
  judul?: string;
  /** Dipanggil ketika pengguna menyetujui hasil potongan. */
  saatSelesai: (berkasHasil: File) => void;
  /** Dipanggil ketika pengguna membatalkan penyuntingan. */
  saatBatal: () => void;
};

type SumberGambar = {
  url: string;
  w: number;
  h: number;
};

const MAKS_LEBAR_BINGKAI = 320;
const MAKS_TINGGI_BINGKAI = 260;

function hitungUkuranBingkai(rasio: number): { lebar: number; tinggi: number } {
  if (rasio >= MAKS_LEBAR_BINGKAI / MAKS_TINGGI_BINGKAI) {
    return {
      lebar: MAKS_LEBAR_BINGKAI,
      tinggi: Math.round(MAKS_LEBAR_BINGKAI / rasio),
    };
  }
  return {
    lebar: Math.round(MAKS_TINGGI_BINGKAI * rasio),
    tinggi: MAKS_TINGGI_BINGKAI,
  };
}

function jepitPosisi(
  x: number,
  y: number,
  natW: number,
  natH: number,
  bingkaiW: number,
  bingkaiH: number,
  zoom: number,
): { x: number; y: number } {
  if (natW === 0 || natH === 0) return { x: 0, y: 0 };
  const skalaDasar = Math.max(bingkaiW / natW, bingkaiH / natH);
  const skala = skalaDasar * zoom;
  const maksX = Math.max(0, (natW * skala - bingkaiW) / 2);
  const maksY = Math.max(0, (natH * skala - bingkaiH) / 2);

  return {
    x: Math.max(-maksX, Math.min(maksX, x)),
    y: Math.max(-maksY, Math.min(maksY, y)),
  };
}

function namaHasilPotong(namaAsli: string, mime: string): string {
  const dasar = namaAsli.replace(/\.[^.]+$/, "").trim() || "foto";
  const ekstensi = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  return `${dasar}.${ekstensi}`;
}

/**
 * Editor potong foto bawaan (Canvas + geser pointer + zoom) tanpa dependensi luar.
 *
 * Setiap alur unggah foto (profil, materi, dsb.) melewati editor ini terlebih
 * dahulu sehingga rasio potongan selalu rapi sesuai ketentuan sistem.
 */
export function EditorFoto({
  berkas,
  rasio,
  pilihanRasio,
  bentukLingkaran = false,
  lebarOutput = 512,
  judul = "Atur potongan foto",
  saatSelesai,
  saatBatal,
}: EditorFotoProps) {
  const [sumber, setSumber] = useState<SumberGambar | null>(null);
  const [rasioAktif, setRasioAktif] = useState(rasio);
  const [zoom, setZoom] = useState(1);
  const [posisi, setPosisi] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [memproses, setMemproses] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  const imgRef = useRef<HTMLImageElement>(null);
  const seretRef = useRef<{
    aktif: boolean;
    awalX: number;
    awalY: number;
    posX: number;
    posY: number;
  }>({ aktif: false, awalX: 0, awalY: 0, posX: 0, posY: 0 });

  // Buat dan bersihkan object URL sepenuhnya di dalam effect agar aman dari
  // siklus double-mount React Strict Mode di lingkungan pengembangan.
  useEffect(() => {
    let dibatalkan = false;
    const url = URL.createObjectURL(berkas);
    const pramuatan = new Image();

    pramuatan.onload = () => {
      if (dibatalkan) return;
      if (pramuatan.naturalWidth === 0 || pramuatan.naturalHeight === 0) {
        setGalat("Dimensi gambar tidak valid. Pilih berkas foto lain.");
        return;
      }
      setGalat(null);
      setSumber({ url, w: pramuatan.naturalWidth, h: pramuatan.naturalHeight });
      setPosisi({ x: 0, y: 0 });
      setZoom(1);
    };

    pramuatan.onerror = () => {
      if (dibatalkan) return;
      setGalat("Berkas gambar gagal dibaca. Pastikan formatnya JPG, PNG, WEBP, atau GIF.");
    };

    pramuatan.src = url;

    return () => {
      dibatalkan = true;
      pramuatan.onload = null;
      pramuatan.onerror = null;
      URL.revokeObjectURL(url);
    };
  }, [berkas]);

  const dimensiAsli = sumber ? { w: sumber.w, h: sumber.h } : { w: 0, h: 0 };
  const bingkai = hitungUkuranBingkai(rasioAktif);
  const skalaDasar =
    dimensiAsli.w > 0 && dimensiAsli.h > 0
      ? Math.max(bingkai.lebar / dimensiAsli.w, bingkai.tinggi / dimensiAsli.h)
      : 1;
  const skalaTampil = skalaDasar * zoom;
  const lebarTampil = dimensiAsli.w * skalaTampil;
  const tinggiTampil = dimensiAsli.h * skalaTampil;

  function aturZoom(nilaiBaru: number) {
    const zoomJepit = Math.max(1, Math.min(3, nilaiBaru));
    setZoom(zoomJepit);
    setPosisi((pos) =>
      jepitPosisi(
        pos.x,
        pos.y,
        dimensiAsli.w,
        dimensiAsli.h,
        bingkai.lebar,
        bingkai.tinggi,
        zoomJepit,
      ),
    );
  }

  function gantiRasio(nilaiBaru: number) {
    setRasioAktif(nilaiBaru);
    const bingkaiBaru = hitungUkuranBingkai(nilaiBaru);
    setPosisi((pos) =>
      jepitPosisi(
        pos.x,
        pos.y,
        dimensiAsli.w,
        dimensiAsli.h,
        bingkaiBaru.lebar,
        bingkaiBaru.tinggi,
        zoom,
      ),
    );
  }

  function mulaiSeret(event: React.PointerEvent<HTMLDivElement>) {
    if (!sumber) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    seretRef.current = {
      aktif: true,
      awalX: event.clientX,
      awalY: event.clientY,
      posX: posisi.x,
      posY: posisi.y,
    };
  }

  function geserSeret(event: React.PointerEvent<HTMLDivElement>) {
    if (!seretRef.current.aktif) return;
    const dx = event.clientX - seretRef.current.awalX;
    const dy = event.clientY - seretRef.current.awalY;
    setPosisi(
      jepitPosisi(
        seretRef.current.posX + dx,
        seretRef.current.posY + dy,
        dimensiAsli.w,
        dimensiAsli.h,
        bingkai.lebar,
        bingkai.tinggi,
        zoom,
      ),
    );
  }

  function selesaiSeret() {
    seretRef.current.aktif = false;
  }

  async function terapkan() {
    const img = imgRef.current;
    if (!img || !sumber || !img.complete || img.naturalWidth === 0) return;

    setMemproses(true);
    setGalat(null);

    try {
      const srcX = (lebarTampil / 2 - bingkai.lebar / 2 - posisi.x) / skalaTampil;
      const srcY = (tinggiTampil / 2 - bingkai.tinggi / 2 - posisi.y) / skalaTampil;
      const srcW = bingkai.lebar / skalaTampil;
      const srcH = bingkai.tinggi / skalaTampil;

      const outW = Math.max(256, Math.min(lebarOutput, Math.round(Math.max(srcW, lebarOutput))));
      const outH = Math.max(1, Math.round(outW / rasioAktif));

      const kanvas = document.createElement("canvas");
      kanvas.width = outW;
      kanvas.height = outH;

      const ctx = kanvas.getContext("2d");
      if (!ctx) {
        throw new Error("Browser tidak mendukung kanvas gambar.");
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, outW, outH);

      const mimeTarget = berkas.type === "image/png" ? "image/png" : "image/webp";
      const kualitas = mimeTarget === "image/png" ? undefined : 0.88;

      const blob = await new Promise<Blob | null>((resolve) => {
        kanvas.toBlob(
          (hasil) => {
            if (hasil) {
              resolve(hasil);
              return;
            }
            // Fallback JPEG bila browser tidak mendukung ekspor WebP.
            kanvas.toBlob(resolve, "image/jpeg", 0.9);
          },
          mimeTarget,
          kualitas,
        );
      });

      if (!blob) {
        throw new Error("Gagal memproses gambar hasil potongan.");
      }

      const hasil = new File([blob], namaHasilPotong(berkas.name, blob.type), {
        type: blob.type,
        lastModified: Date.now(),
      });

      saatSelesai(hasil);
    } catch (err) {
      setGalat(err instanceof Error ? err.message : "Gagal memotong gambar. Coba lagi.");
    } finally {
      setMemproses(false);
    }
  }

  return (
    <div className="editor-foto">
      <div className="editor-foto__kepala">
        <p className="editor-foto__judul">{judul}</p>
        <span className="editor-foto__petunjuk">
          <Move size={12} aria-hidden="true" />
          Geser &amp; perbesar foto
        </span>
      </div>

      {pilihanRasio && pilihanRasio.length > 1 ? (
        <div className="editor-foto__rasio" role="group" aria-label="Pilih rasio potongan">
          {pilihanRasio.map((opsi) => {
            const aktif = Math.abs(rasioAktif - opsi.nilai) < 0.01;
            return (
              <button
                key={opsi.label}
                type="button"
                className={cn("editor-foto__chip", aktif && "is-active")}
                aria-pressed={aktif}
                onClick={() => gantiRasio(opsi.nilai)}
              >
                {opsi.label}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="editor-foto__panggung">
        <div
          className={cn(
            "editor-foto__bingkai",
            bentukLingkaran && "editor-foto__bingkai--lingkaran",
          )}
          style={{ width: bingkai.lebar, height: bingkai.tinggi }}
          onPointerDown={mulaiSeret}
          onPointerMove={geserSeret}
          onPointerUp={selesaiSeret}
          onPointerCancel={selesaiSeret}
          role="application"
          aria-label="Area geser potongan foto"
        >
          {sumber ? (
            // eslint-disable-next-line @next/next/no-img-element -- blob preview lokal untuk kanvas crop
            <img
              ref={imgRef}
              src={sumber.url}
              alt="Pratinjau foto yang akan dipotong"
              draggable={false}
              className="editor-foto__gambar"
              style={{
                width: lebarTampil,
                height: tinggiTampil,
                transform: `translate(calc(-50% + ${posisi.x}px), calc(-50% + ${posisi.y}px))`,
              }}
            />
          ) : null}
          <span className="editor-foto__grid" aria-hidden="true" />
          {bentukLingkaran ? (
            <span className="editor-foto__masker-bulat" aria-hidden="true" />
          ) : null}
        </div>
      </div>

      <div className="editor-foto__kontrol">
        <button
          type="button"
          className="editor-foto__ikon-btn"
          aria-label="Perkecil foto"
          onClick={() => aturZoom(zoom - 0.15)}
          disabled={!sumber || zoom <= 1}
        >
          <ZoomOut size={15} aria-hidden="true" />
        </button>

        <label className="sr-only" htmlFor="editor-foto-zoom">
          Perbesaran foto
        </label>
        <input
          id="editor-foto-zoom"
          type="range"
          min={1}
          max={3}
          step={0.02}
          value={zoom}
          disabled={!sumber}
          onChange={(e) => aturZoom(Number(e.target.value))}
          className="editor-foto__slider"
        />

        <button
          type="button"
          className="editor-foto__ikon-btn"
          aria-label="Perbesar foto"
          onClick={() => aturZoom(zoom + 0.15)}
          disabled={!sumber || zoom >= 3}
        >
          <ZoomIn size={15} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="editor-foto__ikon-btn"
          aria-label="Atur ulang posisi dan zoom"
          title="Atur ulang"
          disabled={!sumber}
          onClick={() => {
            setZoom(1);
            setPosisi({ x: 0, y: 0 });
          }}
        >
          <RotateCcw size={14} aria-hidden="true" />
        </button>
      </div>

      {galat ? <p className="editor-foto__galat">{galat}</p> : null}

      <div className="modal__footer editor-foto__aksi">
        <TombolKertas type="button" variant="secondary" size="sm" onClick={saatBatal}>
          Batal
        </TombolKertas>
        <TombolKertas
          type="button"
          variant="primary"
          size="sm"
          sedangMemproses={memproses}
          disabled={!sumber}
          onClick={() => void terapkan()}
        >
          <Check size={14} strokeWidth={2.5} aria-hidden="true" />
          Terapkan potongan
        </TombolKertas>
      </div>
    </div>
  );
}
