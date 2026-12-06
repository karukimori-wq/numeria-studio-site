const VERSION = "numeria.reading-snapshot-archive.v1";
const MAX_BYTES = 16 * 1024 * 1024, CHUNK_LENGTH = 500000, MAX_PARTS = 40;
export const USAGE_STORAGE_FIELDS = Symbol("numeria.usage-storage-fields");
const bytes = value => new TextEncoder().encode(value);
const hash = async value => [...new Uint8Array(await crypto.subtle.digest("SHA-256", value))].map(n => n.toString(16).padStart(2, "0")).join("");
const base64 = value => { let binary = ""; for (let index = 0; index < value.length; index += 8192) binary += String.fromCharCode(...value.subarray(index, index + 8192)); return btoa(binary); };
const unbase64 = value => Uint8Array.from(atob(value), character => character.charCodeAt(0));
const excerpt = value => typeof value === "string" ? value.slice(0, 500) : "";

function referenceValid(ref) {
  return ref?.schemaVersion === VERSION && /^numeria-reading-v1:[a-f0-9]{64}:[a-f0-9]{64}:[a-f0-9]{64}$/.test(ref.key)
    && Number.isInteger(ref.parts) && ref.parts > 0 && ref.parts <= MAX_PARTS && Number.isInteger(ref.bytes) && ref.bytes > 0 && ref.bytes <= MAX_BYTES && /^[a-f0-9]{64}$/.test(ref.sha256);
}

// Reuse the existing private workspace-state storage with a separate key
// namespace. Each chunk is immutable and below D1's row/cell limit. No schema
// migration or extra credential is required. Public workspace keys cannot select
// these records; detail reads also bind both authenticated owner columns.
async function archiveValue(db, workspaceId, userId, value) {
  const encoded = bytes(JSON.stringify(value));
  if (encoded.length > MAX_BYTES) throw Error("READING_SNAPSHOT_TOO_LARGE");
  const sha256 = await hash(encoded), ownerHash = await hash(bytes(JSON.stringify([workspaceId, userId])));
  const compressed = new Uint8Array(await new Response(new Blob([encoded]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
  const key = `numeria-reading-v1:${ownerHash}:${sha256}:${await hash(compressed)}`;
  const payload = base64(compressed), parts = Math.ceil(payload.length / CHUNK_LENGTH);
  if (parts > MAX_PARTS) throw Error("READING_SNAPSHOT_TOO_LARGE");
  for (let part = 0; part < parts; part++) {
    await db.prepare(`INSERT OR IGNORE INTO workspace_states (scope_key, workspace_id, user_id, workspace_state_json, updated_at) VALUES (?, ?, ?, ?, ?)`)
      .bind(`${key}:${part}`, workspaceId, userId, JSON.stringify({ schemaVersion: VERSION, part, parts, payload: payload.slice(part * CHUNK_LENGTH, (part + 1) * CHUNK_LENGTH) }), new Date().toISOString()).run();
  }
  return { schemaVersion: VERSION, key, parts, bytes: encoded.length, sha256 };
}

export async function hydrateArchivedReading(db, workspaceId, userId, value) {
  if (!value?.snapshotArchiveRef) return value;
  const ref = value.snapshotArchiveRef;
  if (!referenceValid(ref)) throw Error("READING_SNAPSHOT_ARCHIVE_INVALID");
  const ownerHash = await hash(bytes(JSON.stringify([workspaceId, userId])));
  if (!ref.key.startsWith(`numeria-reading-v1:${ownerHash}:${ref.sha256}:`)) throw Error("READING_SNAPSHOT_ARCHIVE_SCOPE_MISMATCH");
  const chunks = [];
  for (let part = 0; part < ref.parts; part++) {
    const row = await db.prepare("SELECT workspace_state_json FROM workspace_states WHERE scope_key = ? AND workspace_id = ? AND user_id = ? LIMIT 1").bind(`${ref.key}:${part}`, workspaceId, userId).first();
    if (!row) throw Error("READING_SNAPSHOT_ARCHIVE_MISSING");
    const chunk = JSON.parse(row.workspace_state_json);
    if (chunk.schemaVersion !== VERSION || chunk.part !== part || chunk.parts !== ref.parts || typeof chunk.payload !== "string" || chunk.payload.length > CHUNK_LENGTH) throw Error("READING_SNAPSHOT_ARCHIVE_INVALID");
    chunks.push(chunk.payload);
  }
  const stream = new Blob([unbase64(chunks.join(""))]).stream().pipeThrough(new DecompressionStream("gzip"));
  const reader = stream.getReader(), output = [];
  let length = 0;
  for (;;) {
    const { done, value: chunk } = await reader.read();
    if (done) break;
    length += chunk.length;
    if (length > ref.bytes || length > MAX_BYTES) { await reader.cancel(); throw Error("READING_SNAPSHOT_ARCHIVE_SIZE_MISMATCH"); }
    output.push(chunk);
  }
  const raw = new Uint8Array(length);
  let position = 0; for (const chunk of output) { raw.set(chunk, position); position += chunk.length; }
  if (length !== ref.bytes || await hash(raw) !== ref.sha256) throw Error("READING_SNAPSHOT_ARCHIVE_DIGEST_MISMATCH");
  const restored = JSON.parse(new TextDecoder().decode(raw));
  if (value.id && restored.id !== value.id || value.exportId && restored.exportId !== value.exportId) throw Error("READING_SNAPSHOT_ARCHIVE_ID_MISMATCH");
  return restored;
}

async function archiveEntry(db, workspaceId, userId, value, kind) {
  if (!value || value.snapshotArchiveRef) return value;
  const reading = kind === "report" ? value.reportSnapshot?.readingSnapshot : value.snapshot;
  const frozenCalculationReport = ["four-pillars", "nine-star-ki"].includes(reading?.divination) && reading.completedReadingReport?.content?.registeredDraft;
  const supported = ["zi-wei-dou-shu", "western-astrology", "tarot"].includes(reading?.divination) || frozenCalculationReport;
  if (!supported || bytes(JSON.stringify(value)).length < (reading.divination === "tarot" || frozenCalculationReport ? 8192 : 65536)) return value;
  const snapshotArchiveRef = await archiveValue(db, workspaceId, userId, value);
  if (kind === "report") return { exportId: value.exportId, appraisalId: value.appraisalId, reportType: value.reportType, branding: value.branding,
    format: value.format, generatedAt: value.generatedAt, deliverySettings: value.deliverySettings,
    reportSnapshot: { clientName: value.reportSnapshot.clientName, birthDate: value.reportSnapshot.birthDate, templateVersion: value.reportSnapshot.templateVersion, deliverySettings: value.reportSnapshot.deliverySettings }, snapshotArchiveRef };
  return { id: value.id, draftVersion: value.draftVersion, clientName: value.clientName, birthDate: value.birthDate, divination: value.divination,
    question: excerpt(value.question), notes: excerpt(value.notes), resultSummary: excerpt(value.resultSummary), externalReferences: value.externalReferences,
    completedAt: value.completedAt, updatedAt: value.updatedAt,
    snapshot: { id: reading.id, divination: reading.divination, name: reading.name, birthday: reading.birthday, selectedCustomerId: reading.selectedCustomerId }, snapshotArchiveRef };
}

export async function archiveUsagePayloads(db, workspaceId, userId, record) {
  const activeDraft = await archiveEntry(db, workspaceId, userId, record.activeDraft, "session");
  const completedAppraisals = [];
  for (const session of record.completedAppraisals) completedAppraisals.push(await archiveEntry(db, workspaceId, userId, session, "session"));
  const reportExports = [];
  for (const report of record.reportExports) reportExports.push(await archiveEntry(db, workspaceId, userId, report, "report"));
  const result = { activeDraft: activeDraft ? JSON.stringify(activeDraft) : null, completedAppraisals: JSON.stringify(completedAppraisals), reportExports: JSON.stringify(reportExports) };
  const rowBytes = Object.values(result).reduce((total, value) => total + (value ? bytes(value).length : 0), 0)
    + bytes(JSON.stringify(record.appraisalClientProfiles)).length + bytes(JSON.stringify(record.completedAppraisalIds)).length;
  if (rowBytes > 1800000) throw Error("USAGE_HISTORY_METADATA_TOO_LARGE");
  return result;
}
