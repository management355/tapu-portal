"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { MAX_FILE_BYTES } from "@/lib/media";
import { uploadFile } from "@/lib/upload-client";
import { normalizeVideo } from "@/lib/video-rotation";
import { recordForCode, setCodeTarget } from "./actions";

type Option = { value: string; label: string };

// Botschaft eines Knopfes direkt in der Übersicht festlegen: ein Video mit dem Handy aufnehmen
// oder eine gespeicherte Botschaft auswählen. Beides gilt sofort, ohne "Speichern".
export function TargetControls({ codeId, current, canUpload, archive, messages }: {
  codeId: string; current: string; canUpload: boolean; archive: Option[]; messages: Option[];
}) {
  const router = useRouter();
  const camera = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(current);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(next: string) {
    const before = value;
    setValue(next);
    setError(null);
    setNote(null);
    setBusy("Wird gespeichert …");
    try {
      const result = await setCodeTarget({ codeId, target: next });
      if (!result.ok) {
        setValue(before);
        setError(result.error);
        return;
      }
      setNote("Gespeichert.");
      router.refresh();
    } catch {
      setValue(before);
      setError("Das hat nicht geklappt. Bitte versuche es noch einmal.");
    } finally {
      setBusy(null);
    }
  }

  async function record(file: File | null) {
    if (camera.current) camera.current.value = "";
    if (!file) return;
    setError(null);
    setNote(null);
    if (file.size > MAX_FILE_BYTES) {
      setError(`Das Video ist mit ${Math.ceil(file.size / (1024 * 1024))} MB zu groß. Erlaubt sind höchstens 50 MB. Nimm es bitte kürzer auf, etwa 30 Sekunden.`);
      return;
    }
    setBusy("Video wird hochgeladen …");
    try {
      const video = await normalizeVideo(file);
      const uploaded = await uploadFile("user", video.file);
      if (!uploaded.ok) {
        setError(uploaded.error);
        return;
      }
      const result = await recordForCode({ codeId, path: uploaded.path, rotation: video.rotation });
      if (!result.ok) {
        setError(result.error);
        router.refresh();
        return;
      }
      setNote("Video gespeichert und hinterlegt.");
      router.refresh();
    } catch {
      setError("Das hat nicht geklappt. Bitte versuche es noch einmal.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <fieldset className="pin-box target-box" disabled={busy !== null}>
      <legend>Botschaft, die beim Antippen oder Scannen erscheint</legend>
      {canUpload && (
        <div>
          <input ref={camera} type="file" accept="video/*" capture="user" hidden onChange={(event) => void record(event.target.files?.[0] ?? null)} />
          <button type="button" onClick={() => camera.current?.click()}>Video aufnehmen</button>
        </div>
      )}
      <label>
        {canUpload ? "Oder eine gespeicherte Botschaft auswählen" : "Botschaft auswählen"}
        <select name="target" value={value} onChange={(event) => void pick(event.target.value)}>
          <option value="">Noch keine Botschaft</option>
          {messages.length > 0 && (
            <optgroup label="Meine Botschaften">
              {messages.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </optgroup>
          )}
          {archive.length > 0 && (
            <optgroup label="Aus dem Archiv">
              {archive.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </optgroup>
          )}
        </select>
      </label>
      {busy && <p className="muted small" role="status" style={{ margin: 0 }}>{busy}</p>}
      {note && !busy && <p className="small target-note" role="status">{note}</p>}
      {error && <div className="card error" role="alert" style={{ margin: 0 }}>{error}</div>}
      <p className="muted small" style={{ margin: 0 }}>
        Aufnahme und Auswahl gelten sofort. Ein aufgenommenes Video findest du danach auch unter „Meine Botschaften“.
      </p>
    </fieldset>
  );
}
