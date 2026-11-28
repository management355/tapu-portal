// Liest aus einer MP4- oder MOV-Datei, wie das Video gedreht gehört (0, 90, 180 oder 270 Grad)
// und wie breit und hoch die Bilder ungedreht gespeichert sind. Handys speichern Hochkant-Videos
// oft quer und merken sich die Drehung nur als Zusatzangabe; manche Browser übergehen sie.
export type VideoHint = { rotation: 0 | 90 | 180 | 270; width: number; height: number };
type Track = VideoHint & { matrix: number };

const MAX_MOOV_BYTES = 16 * 1024 * 1024;

function boxType(view: DataView, offset: number) {
  return String.fromCharCode(view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3));
}

// Größe eines Kastens samt Kopf; 0 heißt "nicht lesbar".
function boxSize(view: DataView, offset: number, end: number) {
  if (offset + 8 > end) return { size: 0, head: 8 };
  const size = view.getUint32(offset);
  if (size === 1) {
    if (offset + 16 > end) return { size: 0, head: 16 };
    return { size: view.getUint32(offset + 8) * 2 ** 32 + view.getUint32(offset + 12), head: 16 };
  }
  return { size: size === 0 ? end - offset : size, head: 8 };
}

function readTkhd(view: DataView, start: number): Track | null {
  const version = view.getUint8(start);
  const matrix = start + (version === 1 ? 52 : 40);
  if (matrix + 44 > view.byteLength) return null;
  const a = view.getInt32(matrix), b = view.getInt32(matrix + 4), c = view.getInt32(matrix + 12), d = view.getInt32(matrix + 16);
  const width = view.getUint32(matrix + 36) / 65536, height = view.getUint32(matrix + 40) / 65536;
  if (width === 0 || height === 0) return null; // Tonspur
  let rotation: VideoHint["rotation"] = 0;
  if (a === 0 && d === 0 && b > 0 && c < 0) rotation = 90;
  else if (a === 0 && d === 0 && b < 0 && c > 0) rotation = 270;
  else if (a < 0 && d < 0) rotation = 180;
  return { rotation, width: Math.round(width), height: Math.round(height), matrix };
}

function findVideoTrack(view: DataView, start: number, end: number): Track | null {
  let offset = start;
  while (offset + 8 <= end) {
    const { size, head } = boxSize(view, offset, end);
    if (size < head) return null;
    const type = boxType(view, offset + 4);
    if (type === "trak") {
      const found = findVideoTrack(view, offset + head, Math.min(offset + size, end));
      if (found) return found;
    } else if (type === "tkhd") {
      return readTkhd(view, offset + head);
    }
    offset += size;
  }
  return null;
}

// Sucht den Kopfteil ("moov") der Datei und liest ihn ein.
async function readMoov(file: File): Promise<{ offset: number; head: number; bytes: ArrayBuffer } | null> {
  let offset = 0;
  while (offset + 8 <= file.size) {
    const headView = new DataView(await file.slice(offset, offset + 16).arrayBuffer());
    const { size, head } = boxSize(headView, 0, headView.byteLength);
    const total = headView.getUint32(0) === 0 ? file.size - offset : size;
    if (total < head) return null;
    if (boxType(headView, 4) === "moov") {
      if (total > MAX_MOOV_BYTES) return null;
      return { offset, head, bytes: await file.slice(offset, offset + total).arrayBuffer() };
    }
    offset += total;
  }
  return null;
}

export async function readVideoHint(file: File): Promise<VideoHint | null> {
  try {
    const moov = await readMoov(file);
    if (!moov) return null;
    const track = findVideoTrack(new DataView(moov.bytes), moov.head, moov.bytes.byteLength);
    return track && { rotation: track.rotation, width: track.width, height: track.height };
  } catch {
    return null;
  }
}

// Macht ein Handy-Video für alle Browser gleich: Der Dreh-Vermerk wird aus der Datei genommen
// (die Bilder selbst bleiben unverändert) und als Zahl zurückgegeben. Die Seite dreht das Video
// dann immer selbst um diesen Wert. So hängt die Anzeige nicht mehr davon ab, ob ein Browser den
// Vermerk beachtet, übergeht oder doppelt anwendet.
export async function normalizeVideo(file: File): Promise<{ file: File; rotation: 0 | 90 | 180 | 270 }> {
  try {
    const moov = await readMoov(file);
    if (!moov) return { file, rotation: 0 };
    const view = new DataView(moov.bytes);
    const track = findVideoTrack(view, moov.head, view.byteLength);
    if (!track || track.rotation === 0) return { file, rotation: 0 };
    // Einheitsmatrix: keine Drehung, keine Verschiebung.
    const identity = [0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000];
    identity.forEach((value, index) => view.setUint32(track.matrix + index * 4, value));
    const patched = new File(
      [file.slice(0, moov.offset), moov.bytes, file.slice(moov.offset + moov.bytes.byteLength)],
      file.name,
      { type: file.type, lastModified: file.lastModified },
    );
    return { file: patched, rotation: track.rotation };
  } catch {
    return { file, rotation: 0 };
  }
}
