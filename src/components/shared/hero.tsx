import { cn } from "@/lib/utils";

import { TautanTombolKertas } from "@/components/shared/tombol-kertas";

/**
 * Hero halaman utama — mempertahankan landmark otentik Klass (Figma 60:649):
 * wordmark piksel "KLASS." di dalam kotak tinta merah, panah tulisan tangan,
 * dan lima badge status pada koordinat aslinya.
 *
 * Diperkaya secara halus tanpa mengubah komposisi asli:
 * - pita meta kertas di tepi atas (opsional);
 * - efek stiker kertas & kemiringan organik halus pada lima badge status;
 * - subjudul singkat, dua CTA, dan tiga poin kunci di bawah panggung agar
 *   tidak pernah bertabrakan dengan panah/badge di lebar layar berapa pun.
 */
type HeroProps = {
  /** Judul untuk pembaca layar. */
  judul: string;
  /** Subjudul ringkas tepat di bawah landmark "KLASS.". */
  subjudul?: string;
  /** Sepasang catatan kecil bergaya lembar arsip di tepi atas hero. */
  catatanAtas?: readonly [string, string];
  /** Badge status yang ditempel di sekitar kotak tinta. */
  lencana: { label: string; varian: "primary" | "info" | "success" | "warning" | "error" }[];
  aksi: { label: string; href: string }[];
  /** Poin ringkas di bawah CTA (opsional). */
  poin?: readonly string[];
  className?: string;
};

/** Posisi absolut lima badge dari Figma 60:649, berurutan. */
const posisiLencana = ["pj", "besok", "terlewat", "admin", "terkumpul"] as const;

export function Hero({
  judul,
  subjudul,
  catatanAtas,
  lencana,
  aksi,
  poin,
  className,
}: HeroProps) {
  return (
    <section className={cn("hero", className)} aria-labelledby="hero-judul">
      <h1 className="sr-only" id="hero-judul">
        {judul}
      </h1>

      {catatanAtas ? (
        <div className="hero__meta container" aria-hidden="true">
          <span className="hero__meta-kiri">
            <span className="hero__meta-titik" />
            {catatanAtas[0]}
          </span>
          <span className="hero__meta-kanan">{catatanAtas[1]}</span>
        </div>
      ) : null}

      <div className="hero__stage">
        <div className="hero__lockup">
          <div className="hero__sketch" aria-hidden="true" />
          <p className="hero__wordmark" aria-hidden="true">
            KLASS.
          </p>
        </div>

        <ul className="hero__badges">
          {lencana.map((item, indeks) => (
            <li
              key={item.label}
              className={cn("hero__badge", `hero__badge--${posisiLencana[indeks] ?? "pj"}`)}
              style={{ "--badge-urutan": indeks } as React.CSSProperties}
            >
              <span className={cn("badge hero__stiker", `badge--${item.varian}`)}>
                {item.label}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="hero__bawah container">
        {subjudul ? <p className="hero__subjudul">{subjudul}</p> : null}

        <div className="hero__actions">
          {aksi.map((tombol, indeks) => (
            <TautanTombolKertas
              key={`${tombol.href}-${tombol.label}`}
              href={tombol.href}
              variant={indeks === 0 ? "primary" : "secondary"}
            >
              {tombol.label}
            </TautanTombolKertas>
          ))}
        </div>

        {poin && poin.length > 0 ? (
          <ul className="hero__poin" aria-label="Ringkasan utama Klass">
            {poin.map((teks) => (
              <li key={teks}>{teks}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
