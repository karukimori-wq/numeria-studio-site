import { buildTarotRegisteredDraft } from "./tarot-registered-draft.js";
import { buildAstrologyRegisteredDraft } from "./astrology-registered-draft.js";
import appWorker from "./worker-entry.js";
import { handleNumerologyReviewRequest } from "./numerology-review-store.js";
import { handleNumerologyReviewerRequest } from "./numerology-review-decisions.js";
import { buildNumerologyRegisteredDraft } from "./numerology-registered-draft.js";
import { reportPageDefinitionsFor } from "./report-page-definitions.js";
import { buildZiweiRegisteredDraft } from "./ziwei-registered-draft.js";

const ADMIN_PREVIEW_CONTRACT_VERSION = "numeria-admin-developer-preview.v3";

function json(data, init = {}) {
  return new Response(JSON.stringify(data), {
    status: init.status || 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...init.headers,
    },
  });
}

function parseCsv(value) {
  return String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function getAdminEmails(env = {}) {
  const raw = env.ADMIN_EMAILS
    || env.VITE_ADMIN_EMAILS
    || env.NUMERIA_ADMIN_EMAILS
    || "illusionddt@gmail.com";
  return parseCsv(raw).map((email) => email.toLowerCase());
}

function getAdminUserIds(env = {}) {
  return parseCsv(
    env.ADMIN_USER_IDS
      || env.NUMERIA_ADMIN_USER_IDS
      || env.CLERK_ADMIN_USER_IDS
      || "",
  );
}

function getClerkSecretKey(env = {}) {
  return env.CLERK_SECRET_KEY || env.CLERK_API_KEY || "";
}

function getClerkApiBase(env = {}) {
  return String(env.CLERK_API_BASE_URL || "https://api.clerk.com").replace(/\/$/, "");
}

function adminPreviewStatus(env = {}) {
  const adminEmails = getAdminEmails(env);
  const adminUserIds = getAdminUserIds(env);
  const clerkBackendIdentityLookupConfigured = Boolean(getClerkSecretKey(env));
  const identityProviderReady = clerkBackendIdentityLookupConfigured || adminUserIds.length > 0;
  return {
    status: identityProviderReady ? "success" : "warning",
    appId: "numeria-studio",
    adminPreviewContractVersion: ADMIN_PREVIEW_CONTRACT_VERSION,
    identityProviderReady,
    clerkBackendIdentityLookupConfigured,
    adminUserIdAllowlistConfigured: adminUserIds.length > 0,
    adminEmailAllowlistConfigured: adminEmails.length > 0,
    adminEmailAllowlistCount: adminEmails.length,
    adminUserIdAllowlistCount: adminUserIds.length,
    browserAssertedAdminEmailTrusted: false,
    subscriptionPlanUnaffected: true,
    businessUiPreviewAvailable: true,
    businessPurchasable: false,
    secretValuesReturned: false,
    message: identityProviderReady
      ? "Clerk本人性に基づく管理者developerPreview判定を利用できます。管理者のみBusiness UIプレビューを確認できます。"
      : "管理者developerPreviewにはCLERK_SECRET_KEYまたはNUMERIA_ADMIN_USER_IDSの設定が必要です。",
  };
}

function requestedWorkspaceId(request) {
  const url = new URL(request.url);
  return request.headers.get("X-Workspace-Id")
    || url.searchParams.get("workspaceId")
    || "ws_personal";
}

function authForwardHeaders(request, workspaceId) {
  const headers = new Headers();
  const authorization = request.headers.get("Authorization");
  const publishableKey = request.headers.get("X-Clerk-Publishable-Key");
  if (authorization) headers.set("Authorization", authorization);
  if (publishableKey) headers.set("X-Clerk-Publishable-Key", publishableKey);
  headers.set("X-Workspace-Id", workspaceId || "ws_personal");
  return headers;
}

async function resolveVerifiedClerkIdentity(request, env = {}, ctx = null) {
  const workspaceId = requestedWorkspaceId(request);
  const headers = authForwardHeaders(request, workspaceId);

  const authUrl = new URL(request.url);
  authUrl.pathname = "/auth/status";
  authUrl.search = "";
  const authResponse = await appWorker.fetch(new Request(authUrl.toString(), {
    method: "GET",
    headers,
  }), env, ctx);
  const authBody = await authResponse.clone().json().catch(() => ({}));

  if (!authResponse.ok || authBody.incomingRequestVerified !== true) {
    return {
      verified: false,
      workspaceId,
      userId: "",
      reason: authBody.incomingRequestVerificationReason || "clerk-session-not-verified",
    };
  }

  const verifiedUserId = String(authBody.incomingRequestUserId || "").trim();
  const verifiedEmail = String(authBody.incomingRequestEmail || "").trim().toLowerCase();
  if (verifiedUserId) {
    return {
      verified: true,
      workspaceId,
      userId: verifiedUserId,
      email: verifiedEmail,
      reason: "clerk-session-verified",
    };
  }

  const usageUrl = new URL(request.url);
  usageUrl.pathname = "/api/usage";
  usageUrl.search = `?workspaceId=${encodeURIComponent(workspaceId)}`;
  const usageResponse = await appWorker.fetch(new Request(usageUrl.toString(), {
    method: "GET",
    headers,
  }), env, ctx);
  const usageBody = await usageResponse.clone().json().catch(() => ({}));
  const userId = String(usageBody.userId || "").trim();

  if (!usageResponse.ok || !userId || userId === "anonymous") {
    return {
      verified: false,
      workspaceId,
      userId: "",
      reason: usageBody.message || "authenticated-user-id-unavailable",
    };
  }

  return {
    verified: true,
    workspaceId,
    userId,
    email: verifiedEmail,
    reason: "clerk-session-verified",
  };
}

async function getClerkUserEmails(env = {}, userId = "") {
  const secretKey = getClerkSecretKey(env);
  if (!secretKey || !userId) {
    return {
      ok: false,
      emails: [],
      reason: secretKey ? "user-id-missing" : "clerk-secret-not-configured",
    };
  }

  try {
    const response = await fetch(`${getClerkApiBase(env)}/v1/users/${encodeURIComponent(userId)}`, {
      headers: {
        Authorization: `Bearer ${secretKey}`,
        Accept: "application/json",
      },
    });
    if (!response.ok) {
      return {
        ok: false,
        emails: [],
        reason: `clerk-user-read-failed:${response.status}`,
      };
    }
    const body = await response.json();
    const emails = Array.isArray(body.email_addresses)
      ? body.email_addresses
        .filter((entry) => entry?.verification?.status === "verified")
        .map((entry) => String(entry?.email_address || "").trim().toLowerCase())
        .filter(Boolean)
      : [];
    return {
      ok: true,
      emails: Array.from(new Set(emails)),
      reason: "clerk-user-read-success",
    };
  } catch (error) {
    return {
      ok: false,
      emails: [],
      reason: `clerk-user-read-error:${error?.message || "unknown"}`,
    };
  }
}

async function resolveSecureAdminAccess(request, env = {}, ctx = null) {
  const identity = await resolveVerifiedClerkIdentity(request, env, ctx);
  if (!identity.verified) {
    return {
      ...identity,
      adminMode: false,
      adminEmail: "",
      identitySource: "none",
    };
  }

  const adminEmails = getAdminEmails(env);
  const adminUserIds = getAdminUserIds(env);
  const verifiedEmail = String(identity.email || "").trim().toLowerCase();

  if (adminUserIds.includes(identity.userId)) {
    return {
      ...identity,
      adminMode: true,
      adminEmail: adminEmails[0] || "illusionddt@gmail.com",
      identitySource: "clerk-user-id-allowlist",
    };
  }

  if (verifiedEmail && adminEmails.includes(verifiedEmail)) {
    return {
      ...identity,
      adminMode: true,
      adminEmail: verifiedEmail,
      identitySource: "clerk-jwt-email-allowlist",
    };
  }

  const clerkUser = await getClerkUserEmails(env, identity.userId);
  const matchedEmail = clerkUser.emails.find((email) => adminEmails.includes(email)) || "";
  if (matchedEmail) {
    return {
      ...identity,
      adminMode: true,
      adminEmail: matchedEmail,
      identitySource: "clerk-backend-email-allowlist",
    };
  }

  return {
    ...identity,
    adminMode: false,
    adminEmail: "",
    identitySource: clerkUser.ok ? "clerk-backend-email-not-allowed" : clerkUser.reason,
  };
}

function developerPreviewMetadata(access) {
  const enabled = Boolean(access.adminMode && access.verified);
  return {
    enabled,
    entitlement: "developerPreview",
    identityVerified: Boolean(access.verified),
    identitySource: access.identitySource,
    authenticatedUserId: access.userId || null,
    authenticatedEmailMatched: Boolean(access.adminEmail),
    subscriptionPlanUnaffected: true,
    previewPlans: ["free", "pro", "business"],
    businessUiPreviewEnabled: enabled,
    previewPlanId: enabled ? "business" : null,
    previewFeatures: enabled ? [
      "business-ui-preview",
      "divination-switch-preview",
      "developer-only-menu-preview",
      "tarot-release-prep-preview",
    ] : [],
    businessPurchasable: false,
    usageLimitMode: "isolated-ui-preview",
    serverUsageBypassEnabled: false,
    message: "実契約プランを変更せず、管理者だけがBusiness表示・開発中機能・占術変更を確認できます。利用量の正本は実契約のまま保持します。",
  };
}

async function handleSecureAdminRequest(request, env = {}, ctx = null) {
  const access = await resolveSecureAdminAccess(request, env, ctx);
  if (!access.adminMode) {
    return json({
      status: "error",
      appId: "numeria-studio",
      adminContractVersion: ADMIN_PREVIEW_CONTRACT_VERSION,
      adminMode: false,
      developerPreview: developerPreviewMetadata(access),
      errorCode: access.verified ? "ADMIN_ACCESS_REQUIRED" : "AUTH_SESSION_REQUIRED",
      message: access.verified
        ? "管理者権限を確認できませんでした。"
        : "Clerkのログインセッションを確認できませんでした。",
    }, { status: access.verified ? 403 : 401 });
  }

  const headers = new Headers(request.headers);
  headers.delete("X-Admin-Email");
  headers.set("X-Admin-Email", access.adminEmail);
  const proxiedRequest = new Request(request, { headers });
  const response = await appWorker.fetch(proxiedRequest, env, ctx);
  const body = await response.clone().json().catch(() => ({}));

  return json({
    ...body,
    adminContractVersion: ADMIN_PREVIEW_CONTRACT_VERSION,
    adminMode: true,
    adminEmail: access.adminEmail,
    developerPreview: developerPreviewMetadata(access),
  }, { status: response.status });
}

export default {
  async fetch(request, env = {}, ctx = null) {
    const url = new URL(request.url);
    if (url.pathname === "/api/admin/four-pillars-draft-definitions") {
      const access = await resolveSecureAdminAccess(request, env, ctx);
      if (!access.verified) return json({ status: "error", errorCode: "AUTH_SESSION_REQUIRED" }, { status: 401 });
      if (!access.adminMode) return json({ status: "error", errorCode: "ADMIN_REQUIRED" }, { status: 403 });
      if (request.method !== "GET") return json({ status: "error", errorCode: "METHOD_NOT_ALLOWED" }, { status: 405 });
      return json({ status: "success", previewOnly: true, publicationAllowed: false, subscriptionPlanUnaffected: true, definitions: reportPageDefinitionsFor("four-pillars", "pro") });
    }
    if (url.pathname === "/api/astrology/municipality") {
      const identity = await resolveVerifiedClerkIdentity(request, env, ctx);
      if (!identity.verified) return json({ status: "error", errorCode: "AUTH_SESSION_REQUIRED" }, { status: 401 });
      if (request.method !== "GET") return json({ status: "error", errorCode: "METHOD_NOT_ALLOWED" }, { status: 405 });
      const query = url.searchParams.get("q") || "";
      if (!/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々ヶ]{2,60}[市区町村]$/u.test(query)) return json({ status: "error", errorCode: "MUNICIPALITY_NAME_REQUIRED" }, { status: 422 });
      try {
        const upstream = await fetch(`https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(query)}`, { signal: AbortSignal.timeout(10000) });
        if (!upstream.ok) throw Error("LOOKUP_UNAVAILABLE");
        const reader = upstream.body.getReader(); let length = 0; const chunks = [];
        while (true) { const { value, done } = await reader.read(); if (done) break; length += value.byteLength; if (length > 100000) { await reader.cancel(); throw Error("LOOKUP_TOO_LARGE"); } chunks.push(value); }
        const raw = new Uint8Array(length); let offset = 0; for (const chunk of chunks) { raw.set(chunk, offset); offset += chunk.length; }
        const rows = JSON.parse(new TextDecoder().decode(raw));
        const places = (Array.isArray(rows) ? rows : []).filter(row => row.geometry?.type === "Point" && typeof row.properties?.title === "string" && /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々ヶ]{2,60}[市区町村]$/u.test(row.properties.title)
          && Array.isArray(row.geometry.coordinates) && Number.isFinite(row.geometry.coordinates[0]) && Number.isFinite(row.geometry.coordinates[1]) && row.geometry.coordinates[0] >= 122 && row.geometry.coordinates[0] <= 154 && row.geometry.coordinates[1] >= 20 && row.geometry.coordinates[1] <= 46)
          .slice(0, 20).map(row => ({ title: row.properties.title, longitude: row.geometry.coordinates[0], latitude: row.geometry.coordinates[1], source: "GSI address search representative point" }));
        return json({ status: "success", places });
      } catch { return json({ status: "error", errorCode: "MUNICIPALITY_LOOKUP_UNAVAILABLE" }, { status: 503 }); }
    }
    if (["/api/numerology/page-draft", "/api/ziwei/page-draft", "/api/astrology/page-draft", "/api/tarot/page-draft"].includes(url.pathname)) {
      const identity = await resolveVerifiedClerkIdentity(request, env, ctx);
      if (!identity.verified) return json({ status: "error", errorCode: "AUTH_SESSION_REQUIRED" }, { status: 401 });
      if (request.method !== "POST") return json({ status: "error", errorCode: "METHOD_NOT_ALLOWED" }, { status: 405 });
      let body;
      try {
        const raw = await request.text();
        const limit = url.pathname !== "/api/numerology/page-draft" ? 8 * 1024 * 1024 : 120000;
        if ((url.pathname !== "/api/numerology/page-draft" ? new TextEncoder().encode(raw).length : raw.length) > limit) return json({ status: "error", errorCode: "INPUT_TOO_LARGE" }, { status: 413 });
        body = JSON.parse(raw);
      } catch { return json({ status: "error", errorCode: "INVALID_JSON" }, { status: 400 }); }
      const headers = authForwardHeaders(request, identity.workspaceId);
      headers.set("X-User-Id", identity.userId);
      const usageResponse = await appWorker.fetch(new Request(new URL("/api/usage", request.url), { headers }), env, ctx);
      const usage = await usageResponse.json().catch(() => ({}));
      if (!usageResponse.ok || usage.userId !== identity.userId || usage.workspaceId !== identity.workspaceId) return json({ status: "error", errorCode: "PLAN_SCOPE_UNAVAILABLE" }, { status: 503 });
      const planId = usage.usage?.planId === "pro" ? "pro" : "free";
      let originalDraft = null;
      let ziweiReading = null;
      if (url.pathname === "/api/ziwei/page-draft" && typeof body?.snapshot?.id === "string" && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,139}$/.test(body.snapshot.id)) {
        const savedResponse = await appWorker.fetch(new Request(new URL(`/api/appraisals/${encodeURIComponent(body.snapshot.id)}`, request.url), { headers }), env, ctx);
        const saved = await savedResponse.json().catch(() => ({}));
        if (savedResponse.ok && saved.session?.id === body.snapshot.id && saved.session.snapshot?.divination === "zi-wei-dou-shu") {
          originalDraft = saved.session.snapshot.ziweiRegisteredDraft || null;
          ziweiReading = { ...body.snapshot, id: saved.session.id, divination: "zi-wei-dou-shu",
            selectedCustomerId: saved.session.snapshot.selectedCustomerId || null, name: saved.session.snapshot.name || null };
        }
      }
      let astrologyReading = null, astrologyOriginals = null;
      if (url.pathname === "/api/astrology/page-draft" && typeof body?.snapshot?.id === "string" && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,139}$/.test(body.snapshot.id)) {
        const response = await appWorker.fetch(new Request(new URL(`/api/appraisals/${encodeURIComponent(body.snapshot.id)}`, request.url), { headers }), env, ctx);
        const saved = await response.json().catch(() => ({}));
        if (response.ok && saved.session?.id === body.snapshot.id && saved.session.snapshot?.divination === "western-astrology") {
          astrologyOriginals = { originalDraft: saved.session.snapshot.astrologyRegisteredDraft, originalDrafts: saved.session.snapshot.astrologyOriginalDrafts };
          astrologyReading = { ...body.snapshot, id: saved.session.id, divination: "western-astrology", selectedCustomerId: saved.session.snapshot.selectedCustomerId || null, name: saved.session.snapshot.name || null };
        }
      }
      let tarotReading = null, tarotOriginals = null;
      if (url.pathname === "/api/tarot/page-draft" && typeof body?.snapshot?.id === "string" && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,139}$/.test(body.snapshot.id)) {
        const response = await appWorker.fetch(new Request(new URL(`/api/appraisals/${encodeURIComponent(body.snapshot.id)}`, request.url), { headers }), env, ctx);
        const saved = await response.json().catch(() => ({}));
        if (response.ok && saved.session?.id === body.snapshot.id && saved.session.snapshot?.divination === "tarot") {
          tarotOriginals = { originalDraft: saved.session.snapshot.tarotRegisteredDraft, originalDrafts: saved.session.snapshot.tarotOriginalDrafts };
          tarotReading = { ...body.snapshot, id: saved.session.id, divination: "tarot", selectedCustomerId: saved.session.snapshot.selectedCustomerId || null, name: saved.session.snapshot.name || null, birthday: saved.session.snapshot.birthday || null };
        }
      }
      const draft = url.pathname === "/api/tarot/page-draft" ? await buildTarotRegisteredDraft(tarotReading, planId, tarotOriginals || {}) : url.pathname === "/api/astrology/page-draft" ? await buildAstrologyRegisteredDraft(astrologyReading, planId, astrologyOriginals || {}) : url.pathname === "/api/ziwei/page-draft" ? await buildZiweiRegisteredDraft(ziweiReading, planId, { originalDraft }) : await buildNumerologyRegisteredDraft(body?.snapshot, planId);
      if (!draft) return json({ status: "error", errorCode: url.pathname === "/api/tarot/page-draft" ? "TAROT_READING_REQUIRED" : url.pathname === "/api/astrology/page-draft" ? "ASTROLOGY_READING_REQUIRED" : url.pathname === "/api/ziwei/page-draft" ? "ZIWEI_READING_REQUIRED" : "NUMEROLOGY_READING_REQUIRED" }, { status: 422 });
      return json({ status: "success", planId, draft });
    }
    const reviewerMatch = url.pathname.match(/^\/api\/admin\/numerology-reviews\/([^/]+)$/);
    if (reviewerMatch) {
      const identity = await resolveVerifiedClerkIdentity(request, env, ctx);
      const reviewerIds = env.NUMERIA_NUMEROLOGY_REVIEWER_USER_IDS === undefined ? getAdminUserIds(env) : parseCsv(env.NUMERIA_NUMEROLOGY_REVIEWER_USER_IDS);
      return handleNumerologyReviewerRequest(request, env.NUMERIA_DB || env.DB || env.D1, { ...identity, canReview: identity.verified && reviewerIds.includes(identity.userId) }, reviewerMatch[1]);
    }
    const reviewMatch = url.pathname.match(/^\/api\/appraisals\/([^/]+)\/numerology-review$/);
    if (reviewMatch) {
      const identity = await resolveVerifiedClerkIdentity(request, env, ctx);
      if (!identity.verified) return json({ status: "error", errorCode: "AUTH_SESSION_REQUIRED" }, { status: 401 });
      if (!["GET", "POST"].includes(request.method)) return json({ status: "error", errorCode: "METHOD_NOT_ALLOWED" }, { status: 405 });
      const headers = authForwardHeaders(request, identity.workspaceId);
      headers.set("X-User-Id", identity.userId);
      const sessionUrl = new URL(`/api/appraisals/${reviewMatch[1]}`, request.url);
      const fetched = await appWorker.fetch(new Request(sessionUrl, { headers }), env, ctx);
      const body = await fetched.json().catch(() => ({}));
      if (!fetched.ok) return json(body, { status: fetched.status });
      if (body.userId !== identity.userId || body.workspaceId !== identity.workspaceId) return json({ status: "error", errorCode: "SESSION_SCOPE_MISMATCH" }, { status: 403 });
      return handleNumerologyReviewRequest(request, env.NUMERIA_DB || env.DB || env.D1, identity, body.session);
    }
    if (url.pathname === "/admin-preview/status" && request.method === "GET") {
      return json(adminPreviewStatus(env));
    }
    if (["/api/admin/status", "/api/admin/account"].includes(url.pathname)
      && ["GET", "POST"].includes(request.method)) {
      return handleSecureAdminRequest(request, env, ctx);
    }
    return appWorker.fetch(request, env, ctx);
  },
};
