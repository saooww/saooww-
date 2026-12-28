import type { AppData } from "../store/types";

/**
 * Fixed format. New parameters require a new version, so an imported file
 * cannot control the work factor, key length or cipher selection.
 */
const format = "ardessa-protected";
const additionalData = new TextEncoder().encode(format + ":1");
const iterations = 600_000;
export const passwordLength = 12;

interface Envelope {
  app: typeof format;
  version: 1;
  salt: string;
  iv: string;
  ciphertext: string;
}

export function canProtect() {
  return !!globalThis.crypto?.subtle;
}

function encode(bytes: Uint8Array) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

function decode(source: string) {
  const decoded = atob(source);
  const bytes = new Uint8Array(decoded.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = decoded.charCodeAt(i);
  return bytes;
}

async function derive(password: string, salt: ReturnType<typeof decode>, usage: "encrypt" | "decrypt") {
  const encoded = new TextEncoder().encode(password);
  try {
    const key = await crypto.subtle.importKey("raw", encoded, "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({name:"PBKDF2", salt, iterations, hash:"SHA-256"}, key,
      {name:"AES-GCM", length:256}, false, [usage]);
  } finally { encoded.fill(0); }
}

export async function protectBackup(text: string, password: string): Promise<string> {
  if (!canProtect() || Array.from(password.trim()).length < passwordLength) throw new Error("Cannot secure backup");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await derive(password, salt, "encrypt");
  const plain = new TextEncoder().encode(text);
  try {
    const encrypted = await crypto.subtle.encrypt({name:"AES-GCM", iv, additionalData, tagLength:128}, key, plain);
    const envelope: Envelope = {app:format, version:1, salt:encode(salt), iv:encode(iv), ciphertext:encode(new Uint8Array(encrypted))};
    return JSON.stringify(envelope);
  } finally { plain.fill(0); }
}

/** Preserve only the encrypted file while the password prompt is displayed. */
export class ProtectedFile extends Error {
  constructor(private readonly file: Envelope) {
    super("Password required");
  }

  async open(password: string) {
    const salt = decode(this.file.salt);
    const iv = decode(this.file.iv);
    if (salt.length !== 16 || iv.length !== 12 || !password) throw new Error("Invalid backup");
    const key = await derive(password, salt, "decrypt");
    const bytes = new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM", iv, additionalData, tagLength:128}, key, decode(this.file.ciphertext)));
    try {
      return JSON.parse(new TextDecoder("utf-8", {fatal:true}).decode(bytes)) as unknown;
    } finally { bytes.fill(0); }
  }
}

export function detectProtected(value: unknown) {
  if (!value || typeof value !== "object" || !("app" in value) || value.app !== format) return;
  const file = value as Partial<Envelope>;
  if (file.version !== 1 || typeof file.salt !== "string" || file.salt.length !== 24 ||
    typeof file.iv !== "string" || file.iv.length !== 16 || typeof file.ciphertext !== "string" ||
    file.ciphertext.length < 24 || file.ciphertext.length % 4) throw new Error("Invalid backup");
  throw new ProtectedFile(file as Envelope);
}

/** Omit both pixels and references, including the personal background on a card. */
export function withoutPhotos(data: AppData): AppData {
  return {
    ...data,
    wallets: data.wallets.map(w=>w.design?.photo ? {...w, design:{...w.design,photo:undefined,crop:undefined}} : w),
    tasks: data.tasks.map(t=>({...t,photos:undefined})),
    transactions: data.transactions.map(t=>({...t,photos:undefined})),
    notes: data.notes.map(n=>({...n,html:n.html?.replace(/<figure\b[^>]*>[\s\S]*?<\/figure>/gi, "").replace(/<img\b[^>]*>/gi, "")}))
  };
}
