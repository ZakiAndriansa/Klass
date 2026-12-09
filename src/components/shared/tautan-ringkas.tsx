import {
  BookOpen,
  ClipboardList,
  Cloud,
  ExternalLink,
  FileText,
  Globe,
  MessageCircle,
  Palette,
  Presentation,
  StickyNote,
  Table2,
  Users,
  Video,
} from "lucide-react";

import {
  kenaliTautan,
  pecahTeksTautan,
  type InfoTautan,
  type KodeLayananTautan,
} from "@/lib/tautan-ringkas";
import { cn } from "@/lib/utils";

/**
 * Simbol layanan untuk chip tautan ringkas (`[Simbol] Google Drive`,
 * `[Simbol] YouTube`, `[Simbol] Zoom`, `[Simbol] Figma`, dll.).
 */
export function IkonLayananTautan({
  kode,
  size = 15,
}: {
  kode: KodeLayananTautan;
  size?: number;
}) {
  switch (kode) {
    case "google-drive":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
          <path
            d="M8.5 4h7l6 10.4-3.5 5.6H6l-3.5-5.6L8.5 4Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 4 15 15.2M15.5 4 9 15.2M4.3 15.2h15.4"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
      );
    case "youtube":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
          <rect
            x="2.5"
            y="5"
            width="19"
            height="14"
            rx="4"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path d="m10 9 5.5 3-5.5 3V9Z" fill="currentColor" />
        </svg>
      );
    case "zoom":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
          <rect
            x="2.5"
            y="6.5"
            width="13"
            height="11"
            rx="2.5"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path
            d="m15.5 10.5 5.5-3v9l-5.5-3v-3Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "figma":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
          <path
            d="M9 3h3v6H9a3 3 0 0 1 0-6Zm3 0h3a3 3 0 0 1 0 6h-3V3ZM9 9h3v6H9a3 3 0 0 1 0-6Zm0 6h3v3a3 3 0 1 1-3-3Zm6-6a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "github":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
          <path
            d="M9 19c-4 1.2-4-2-6-2.5m12 4.5v-3.4a2.9 2.9 0 0 0-.8-2.3c2.7-.3 5.5-1.3 5.5-6a4.7 4.7 0 0 0-1.2-3.2 4.3 4.3 0 0 0-.1-3.2s-1-.3-3.3 1.2a11.3 11.3 0 0 0-6 0C6.8 2.6 5.8 2.9 5.8 2.9a4.3 4.3 0 0 0-.1 3.2 4.7 4.7 0 0 0-1.2 3.2c0 4.7 2.8 5.7 5.5 6a2.9 2.9 0 0 0-.8 2.3V21"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "google-meet":
      return <Video size={size} aria-hidden="true" />;
    case "google-docs":
      return <FileText size={size} aria-hidden="true" />;
    case "google-slides":
      return <Presentation size={size} aria-hidden="true" />;
    case "google-sheets":
      return <Table2 size={size} aria-hidden="true" />;
    case "google-forms":
      return <ClipboardList size={size} aria-hidden="true" />;
    case "google-classroom":
      return <BookOpen size={size} aria-hidden="true" />;
    case "notion":
      return <StickyNote size={size} aria-hidden="true" />;
    case "canva":
    case "miro":
      return <Palette size={size} aria-hidden="true" />;
    case "teams":
      return <Users size={size} aria-hidden="true" />;
    case "onedrive":
      return <Cloud size={size} aria-hidden="true" />;
    case "discord":
    case "whatsapp":
      return <MessageCircle size={size} aria-hidden="true" />;
    default:
      return <Globe size={size} aria-hidden="true" />;
  }
}

/**
 * Chip tautan ringkas `[Simbol] Nama Layanan`.
 *
 * - `interaktif = false` (default): dirender sebagai `<span>` agar aman di dalam
 *   kartu yang sudah dibungkus `<Link>` (tidak menumpuk `<a>` di dalam `<a>`).
 * - `interaktif = true`: dirender sebagai `<a target="_blank" rel="noopener noreferrer">`.
 */
export function ChipTautan({
  url,
  info: infoProp,
  interaktif = false,
  className,
}: {
  url?: string | null;
  info?: InfoTautan | null;
  interaktif?: boolean;
  className?: string;
}) {
  const info = infoProp ?? (url ? kenaliTautan(url) : null);
  if (!info) return null;

  const kelas = cn(
    "tautan-chip",
    `tautan-chip--${info.kode}`,
    interaktif && "tautan-chip--klik",
    className,
  );

  const isi = (
    <>
      <span className="tautan-chip__ikon" aria-hidden="true">
        <IkonLayananTautan kode={info.kode} size={14} />
      </span>
      <span className="tautan-chip__label">{info.label}</span>
      {interaktif ? (
        <ExternalLink size={12} aria-hidden="true" className="tautan-chip__panah" />
      ) : null}
    </>
  );

  if (interaktif) {
    return (
      <a
        href={info.url}
        target="_blank"
        rel="noopener noreferrer"
        className={kelas}
        title={info.url}
      >
        {isi}
      </a>
    );
  }

  return (
    <span className={kelas} title={info.url}>
      {isi}
    </span>
  );
}

/**
 * Merender teks biasa (misalnya catatan jadwal `GDS507` atau tautan rapat
 * `https://zoom.us/j/...`) dengan otomatis memendekkan URL menjadi chip
 * `[Simbol] Nama Layanan` yang bisa diklik.
 */
export function TeksDenganTautan({
  teks,
  interaktif = true,
}: {
  teks: string;
  interaktif?: boolean;
}) {
  const segmen = pecahTeksTautan(teks);

  return (
    <>
      {segmen.map((item, idx) =>
        item.tipe === "tautan" ? (
          <ChipTautan key={`${idx}-${item.info.url}`} info={item.info} interaktif={interaktif} />
        ) : (
          <span key={idx}>{item.teks}</span>
        ),
      )}
    </>
  );
}
