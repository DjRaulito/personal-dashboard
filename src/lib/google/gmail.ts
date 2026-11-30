import "server-only";
import { z } from "zod";
import { GoogleAuthError } from "./calendar";

// Lectura de Gmail (solo lectura): los correos de operaciones de MyInvestor.

const API = "https://gmail.googleapis.com/gmail/v1/users/me/messages";

async function gmail(token: string, url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20000),
    cache: "no-store",
  });
  if (res.status === 401) throw new GoogleAuthError("Google rechazó el acceso a Gmail (401)");
  if (res.status === 403) {
    const text = await res.text();
    // La API de Gmail no está activada en el proyecto de Google Cloud
    if (/accessNotConfigured|SERVICE_DISABLED|has not been used/i.test(text)) throw new GmailDisabledError();
    throw new GoogleAuthError("Sin permiso para leer Gmail (403)");
  }
  if (!res.ok) throw new Error(`Gmail ${res.status}`);
  return res.json();
}

export class GmailDisabledError extends Error {}

const listSchema = z.object({
  messages: z.array(z.object({ id: z.string() })).default([]),
  nextPageToken: z.string().optional(),
});

/** Identificadores de los correos que cumplen la búsqueda (como mucho `max`). */
export async function searchMessageIds(token: string, q: string, max = 300): Promise<string[]> {
  const out: string[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({ q, maxResults: "100", ...(pageToken ? { pageToken } : {}) });
    const page = listSchema.parse(await gmail(token, `${API}?${params}`));
    out.push(...page.messages.map((m) => m.id));
    pageToken = page.nextPageToken;
  } while (pageToken && out.length < max);
  return out.slice(0, max);
}

interface Part {
  mimeType?: string;
  headers?: Array<{ name: string; value: string }>;
  body?: { data?: string };
  parts?: Part[];
}

const header = (p: Part, name: string) => p.headers?.find((h) => h.name.toLowerCase() === name)?.value ?? "";

function decode(part: Part): string {
  const data = part.body?.data;
  if (!data) return "";
  const charset = header(part, "content-type").match(/charset="?([\w-]+)/i)?.[1] ?? "utf-8";
  const bytes = Buffer.from(data, "base64url");
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function findPart(p: Part, mime: string): Part | null {
  if (p.mimeType === mime && p.body?.data) return p;
  for (const child of p.parts ?? []) {
    const hit = findPart(child, mime);
    if (hit) return hit;
  }
  return null;
}

export interface MailMessage {
  id: string;
  subject: string;
  body: string; // HTML si lo hay; si no, texto plano
}

/** Asunto y cuerpo de un correo. */
export async function getMessage(token: string, id: string): Promise<MailMessage> {
  const msg = (await gmail(token, `${API}/${encodeURIComponent(id)}?format=full`)) as { payload?: Part };
  const payload = msg.payload ?? {};
  const part = findPart(payload, "text/html") ?? findPart(payload, "text/plain");
  return { id, subject: header(payload, "subject"), body: part ? decode(part) : "" };
}
