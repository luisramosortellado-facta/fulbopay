import { get, list, put } from "@vercel/blob";
import { createHash, randomUUID, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

const EVENT_TYPES = new Set([
  "app_open",
  "share_fulbopay",
  "suggestion_click",
  "share_transfer_info",
  "match_setup_completed",
  "register_payment",
  "edit_payment",
  "delete_payment",
  "clear_match",
  "pwa_install_click",
  "pwa_install_success",
  "pwa_install_prompt_accepted",
  "pwa_install_prompt_dismissed",
  "pwa_standalone_open",
]);

type EventPayload = {
  type?: string;
  sessionId?: string;
  path?: string;
  properties?: Record<string, unknown>;
};

type StoredEvent = {
  id: string;
  type: string;
  timestamp: string;
  date: string;
  sessionId: string;
  path: string;
  referrerHost: string | null;
  userAgentHash: string | null;
  properties: Record<string, string | number | boolean | null>;
};

function hashValue(value: string) {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}

function sanitizeString(value: unknown, maxLength = 120) {
  if (typeof value !== "string") return null;

  return value.trim().slice(0, maxLength) || null;
}

function sanitizeNumber(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;

  return Math.max(0, Math.round(value));
}

function sanitizeBoolean(value: unknown) {
  return typeof value === "boolean" ? value : null;
}

function sanitizeProperties(properties: unknown) {
  if (!properties || typeof properties !== "object") return {};

  const source = properties as Record<string, unknown>;
  const safe: Record<string, string | number | boolean | null> = {};
  const allowed = [
    "amount",
    "paymentMethod",
    "players",
    "paidPlayers",
    "pendingPlayers",
    "totalCourt",
    "totalCollected",
    "pendingBalance",
    "surplus",
    "progress",
    "hasPrompt",
    "platform",
    "isEditing",
    "hasTransferData",
    "standalone",
  ];

  for (const key of allowed) {
    const value = source[key];

    if (typeof value === "number") safe[key] = sanitizeNumber(value);
    if (typeof value === "string") safe[key] = sanitizeString(value, 60);
    if (typeof value === "boolean") safe[key] = sanitizeBoolean(value);
  }

  return safe;
}

function isAuthorized(request: NextRequest) {
  const expected = process.env.FULBOPAY_EVENTS_ADMIN_KEY;

  if (!expected) return false;

  const provided =
    request.headers.get("x-fulbopay-events-key") ??
    request.nextUrl.searchParams.get("key") ??
    "";

  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);

  if (expectedBuffer.length !== providedBuffer.length) return false;

  return timingSafeEqual(expectedBuffer, providedBuffer);
}

async function streamToText(stream: ReadableStream<Uint8Array> | null) {
  if (!stream) return "";

  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];

  while (true) {
    const { done, value } = await reader.read();

    if (done) break;
    if (value) chunks.push(value);
  }

  return Buffer.concat(chunks).toString("utf8");
}

function buildSummary(events: StoredEvent[]) {
  const byType: Record<string, number> = {};
  const byDay: Record<string, number> = {};
  const sessions = new Set<string>();
  let totalRegisteredAmount = 0;

  for (const event of events) {
    byType[event.type] = (byType[event.type] ?? 0) + 1;
    byDay[event.date] = (byDay[event.date] ?? 0) + 1;
    sessions.add(event.sessionId);

    if (event.type === "register_payment") {
      totalRegisteredAmount +=
        typeof event.properties.amount === "number" ? event.properties.amount : 0;
    }
  }

  return {
    totalEvents: events.length,
    uniqueSessions: sessions.size,
    totalRegisteredAmount,
    byType,
    byDay,
  };
}

export async function POST(request: NextRequest) {
  let payload: EventPayload;

  try {
    payload = (await request.json()) as EventPayload;
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }

  const type = sanitizeString(payload.type, 60);

  if (!type || !EVENT_TYPES.has(type)) {
    return Response.json({ ok: false }, { status: 400 });
  }

  const now = new Date();
  const date = now.toISOString().slice(0, 10);
  const userAgent = request.headers.get("user-agent");
  const referrer = request.headers.get("referer");
  const sessionId = sanitizeString(payload.sessionId, 80) ?? "unknown";
  let referrerHost: string | null = null;

  try {
    referrerHost = referrer ? new URL(referrer).host : null;
  } catch {
    referrerHost = null;
  }

  const event: StoredEvent = {
    id: randomUUID(),
    type,
    timestamp: now.toISOString(),
    date,
    sessionId: hashValue(sessionId),
    path: sanitizeString(payload.path, 120) ?? "/",
    referrerHost,
    userAgentHash: userAgent ? hashValue(userAgent) : null,
    properties: sanitizeProperties(payload.properties),
  };

  const pathname = `events/${date}/${event.timestamp}-${event.id}.json`;

  try {
    await put(pathname, JSON.stringify(event), {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: false,
    });
  } catch (error) {
    console.error("fulbopay_event_write_failed", { event, error });
    return Response.json({ ok: false }, { status: 202 });
  }

  return Response.json({ ok: true });
}

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return Response.json({ ok: false }, { status: 401 });
  }

  const days = Math.min(
    Math.max(Number(request.nextUrl.searchParams.get("days") ?? 7), 1),
    31,
  );
  const today = new Date();
  const prefixes = Array.from({ length: days }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - index);

    return `events/${date.toISOString().slice(0, 10)}/`;
  });
  const events: StoredEvent[] = [];

  for (const prefix of prefixes) {
    let cursor: string | undefined;

    do {
      const result = await list({ prefix, cursor, limit: 1000 });
      cursor = result.cursor;

      for (const blob of result.blobs) {
        const file = await get(blob.pathname, {
          access: "private",
          useCache: false,
        });

        if (!file || file.statusCode === 304) continue;

        const text = await streamToText(file.stream);

        try {
          events.push(JSON.parse(text) as StoredEvent);
        } catch {
          continue;
        }
      }
    } while (cursor);
  }

  events.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  return Response.json({
    ok: true,
    days,
    summary: buildSummary(events),
    recentEvents: events.slice(0, 50),
  });
}
