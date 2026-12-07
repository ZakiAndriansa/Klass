import { FileText, Image as ImageIcon, Link2, Presentation, Video } from "lucide-react";

import type { JenisMateri } from "./tipe";

export const labelJenisMateri: Record<JenisMateri, string> = {
  foto: "Foto",
  pdf: "PDF",
  video: "Video",
  slide: "Slide",
  tautan: "Tautan",
};

const ikonJenis = {
  foto: ImageIcon,
  pdf: FileText,
  video: Video,
  slide: Presentation,
  tautan: Link2,
} as const;

export function IkonMateri({ jenis, size = 16 }: { jenis: JenisMateri; size?: number }) {
  const Ikon = ikonJenis[jenis];
  return <Ikon size={size} aria-hidden="true" />;
}
