"use client";

import { useRef, useState } from "react";

function clock(seconds: number): string {
  if (!Number.isFinite(seconds)) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

// Zeigt ein Video um rotation Grad gedreht. Gedacht für Handy-Videos, deren Dreh-Vermerk wir beim
// Hochladen aus der Datei genommen haben: Die Seite dreht sie immer selbst, in jedem Browser gleich.
// Weil die eingebauten Bedienelemente mitgedreht würden, gibt es eigene. Mit rotateLabel gibt es
// zusätzlich eine Schaltfläche zum Drehen von Hand.
export function RotatableVideo({ src, rotation, label, rotateLabel, playLabel }: {
  src: string; rotation: number; label?: string; rotateLabel?: string; playLabel: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [manual, setManual] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const turn = (Math.round(rotation / 90) + manual + 4) % 4;
  const sideways = turn % 2 === 1;

  function toggle() {
    const element = video.current;
    if (!element) return;
    if (element.paused) void element.play(); else element.pause();
  }

  const events = {
    onLoadedMetadata: (event: React.SyntheticEvent<HTMLVideoElement>) => {
      setSize({ w: event.currentTarget.videoWidth, h: event.currentTarget.videoHeight });
      setDuration(event.currentTarget.duration);
    },
    onDurationChange: (event: React.SyntheticEvent<HTMLVideoElement>) => setDuration(event.currentTarget.duration),
    onTimeUpdate: (event: React.SyntheticEvent<HTMLVideoElement>) => setTime(event.currentTarget.currentTime),
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
  };

  return (
    <div className="rot-video">
      {turn === 0 || !size ? (
        <video ref={video} className="media" src={src} controls playsInline preload="metadata" aria-label={label} {...events} />
      ) : (
        <>
          <div className="rot-frame" style={{ aspectRatio: sideways ? `${size.h} / ${size.w}` : `${size.w} / ${size.h}` }}>
            <video
              ref={video}
              src={src}
              playsInline
              preload="metadata"
              aria-label={label}
              muted={muted}
              onClick={toggle}
              style={{ width: sideways ? `${(size.w / size.h) * 100}%` : "100%", transform: `translate(-50%, -50%) rotate(${turn * 90}deg)` }}
              {...events}
            />
            {!playing && <button type="button" className="rot-play" onClick={toggle} aria-label={playLabel}>▶</button>}
          </div>
          <div className="rot-bar">
            <button type="button" className="secondary" onClick={toggle} aria-label={playLabel}>{playing ? "❚❚" : "▶"}</button>
            <input
              type="range"
              min={0}
              max={Number.isFinite(duration) && duration > 0 ? duration : 0}
              step="any"
              value={time}
              aria-label={label}
              onChange={(event) => {
                const next = Number(event.target.value);
                setTime(next);
                if (video.current) video.current.currentTime = next;
              }}
            />
            <span className="rot-time">{clock(time)} / {clock(duration)}</span>
            <button type="button" className="secondary" onClick={() => setMuted((value) => !value)} aria-pressed={muted} aria-label="Ton">{muted ? "🔇" : "🔊"}</button>
          </div>
        </>
      )}
      {rotateLabel && (
        <button type="button" className="secondary rot-turn" onClick={() => setManual((value) => (value + 1) % 4)}>↻ {rotateLabel}</button>
      )}
    </div>
  );
}
