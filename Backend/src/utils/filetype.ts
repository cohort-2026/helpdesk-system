type FileKind = {
  mimeType: string;
  matches: (bytes: Buffer) => boolean;
};

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

const startsWith = (bytes: Buffer, signature: number[], offset = 0) =>
  signature.every((byte, index) => bytes[offset + index] === byte);

// Plain text has no signature, so check it is valid UTF-8 with no control bytes
// (a binary file such as an .exe always has them).
const isPlainText = (bytes: Buffer) => {
  const hasControlBytes = bytes.some(
    (byte) => byte < 0x20 && ![0x09, 0x0a, 0x0d].includes(byte)
  );
  if (hasControlBytes) {
    return false;
  }

  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
};

const FILE_KINDS: FileKind[] = [
  {
    mimeType: "image/png",
    matches: (bytes) => startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  {
    mimeType: "image/jpeg",
    matches: (bytes) => startsWith(bytes, [0xff, 0xd8, 0xff]),
  },
  {
    mimeType: "image/gif",
    matches: (bytes) => startsWith(bytes, ascii("GIF87a")) || startsWith(bytes, ascii("GIF89a")),
  },
  {
    mimeType: "image/webp",
    matches: (bytes) => startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8),
  },
  {
    mimeType: "application/pdf",
    matches: (bytes) => startsWith(bytes, ascii("%PDF-")),
  },
  {
    mimeType: "text/plain",
    matches: isPlainText,
  },
];

export const detectFileType = (bytes: Buffer): string | null =>
  bytes.length === 0 ? null : FILE_KINDS.find((kind) => kind.matches(bytes))?.mimeType ?? null;

export const sanitizeFileName = (name: string): string => {
  const baseName = name.split(/[\\/]/).pop() ?? "";
  const cleaned = baseName.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 255);
  return cleaned || "file";
};