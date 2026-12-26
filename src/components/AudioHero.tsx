import { Music } from "lucide-react";
import { useT } from "../i18n";
import palestineMp3Cover from "../assets/palestine-mp3-cover.webp";
import { Logo } from "./ui";

interface Props {
  name: string;
  playing: boolean;
  size?: number;
  palestineTheme?: boolean;
}

/**
 * Audio playback has no picture, so show a clear "now playing" visual:
 * logo, track name and a lightweight CSS equalizer that runs only while playing.
 */
export function AudioHero({ name, playing, size = 120, palestineTheme = false }: Props) {
  const { t } = useT();
  const usePalestineMp3Cover = palestineTheme && /\.mp3$/i.test(name);
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-[#05070a] px-6 text-center">
      <div className="anim-float relative">
        <div className="absolute inset-0 -z-10 scale-150 rounded-full bg-accent/25 blur-3xl" />
        {usePalestineMp3Cover ? (
          <img
            src={palestineMp3Cover}
            alt="MO-PLAYER MP3 Palestine cover"
            className="h-[min(48vh,360px)] w-auto max-w-[70vw] rounded-xl border border-white/15 object-contain shadow-2xl"
          />
        ) : (
          <Logo size={size} palestine={palestineTheme} className="border-2 border-accent/40 shadow-2xl" />
        )}
      </div>

      <div className="min-w-0">
        <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium uppercase tracking-widest text-slate-500">
          <Music size={12} className="text-accent" />
          {t("type_audio")}
        </div>
        <div dir="auto" className="mt-1 max-w-[80vw] truncate text-xl font-semibold text-white">
          {name}
        </div>
      </div>

      {/* decorative equalizer — pure CSS, no JS/animation frame cost */}
      <div className="flex h-10 items-end gap-1" aria-hidden>
        {Array.from({ length: 24 }).map((_, i) => (
          <span
            key={i}
            className="h-full w-1.5 origin-bottom rounded-full bg-accent"
            style={{
              animation: `eqbar ${0.9 + ((i * 37) % 10) / 10}s ease-in-out infinite`,
              animationDelay: `${-((i * 53) % 17) / 10}s`,
              animationPlayState: playing ? "running" : "paused",
              opacity: 0.75,
            }}
          />
        ))}
      </div>
    </div>
  );
}
