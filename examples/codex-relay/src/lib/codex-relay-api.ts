import { NativeModuleRegistry } from "@bake-native/react";
import { toByteArray } from "base64-js";
import type { FileSystem } from "../../native/file-system/FileSystem.native";
import { errorMessage } from "./api-error-message";
import { firstReachablePairingUrl } from "./pairing-reachability";

import {
  ArchiveThreadResponseSchema,
  CheckoutWorkspaceBranchRequestSchema,
  CommitPushWorkspaceRequestSchema,
  CreateThreadResponseSchema,
  InterruptThreadRunResponseSchema,
  ImageAttachmentUploadResponseSchema,
  ListModelsResponseSchema,
  ListQueuedThreadInputsResponseSchema,
  ListSkillsResponseSchema,
  ListThreadsResponseSchema,
  ListWorkspaceFilesResponseSchema,
  ListWorkspaceDirectoriesResponseSchema,
  PairResponseSchema,
  PushNotificationSettingsResponseSchema,
  QueuedThreadInputActionResponseSchema,
  RateLimitsResponseSchema,
  RenameThreadRequestSchema,
  RenameThreadResponseSchema,
  ResolveApprovalResponseSchema,
  RewindThreadRequestSchema,
  RuntimePreferencesResponseSchema,
  RunThreadResponseSchema,
  StatusResponseSchema,
  SubmitThreadInputResponseSchema,
  ThreadContextWindowResponseSchema,
  ThreadDetailResponseSchema,
  ThreadGoalResponseSchema,
  ThreadMessageDetailResponseSchema,
  RegisterPushNotificationRequestSchema,
  UpdateThreadGoalRequestSchema,
  UpdateWorkspaceFileContentRequestSchema,
  UpdateRuntimePreferencesRequestSchema,
  VersionResponseSchema,
  WorkspaceFileContentResponseSchema,
  WorkspaceChangesResponseSchema,
  WorkspaceGitActionResponseSchema,
  WorkspaceTailscaleServeRequestSchema,
  WorkspaceTailscaleServeResponseSchema,
  WorkspaceTerminalOutputResponseSchema,
  WorkspaceTerminalSessionResponseSchema,
  apiPaths,
  type ArchiveThreadResponse,
  type CheckoutWorkspaceBranchRequest,
  type CommitPushWorkspaceRequest,
  type CreateThreadRequest,
  type CreateThreadResponse,
  type ImageAttachmentUploadResponse,
  type ListModelsResponse,
  type ListQueuedThreadInputsResponse,
  type ListSkillsResponse,
  type ListThreadsResponse,
  type ListWorkspaceFilesResponse,
  type ListWorkspaceDirectoriesResponse,
  type PushNotificationSettingsResponse,
  type QueuedThreadInputActionResponse,
  type RateLimitsResponse,
  type RenameThreadRequest,
  type RenameThreadResponse,
  type ResolveApprovalRequest,
  type ResolveApprovalResponse,
  type RewindThreadRequest,
  type RuntimePreferencesResponse,
  type RegisterPushNotificationRequest,
  type RunThreadRequest,
  type RunThreadResponse,
  type StatusResponse,
  type StreamThreadRunRequest,
  type StreamThreadRunEvent,
  type SubmitThreadInputResponse,
  type ThreadContextWindowResponse,
  type ThreadDetailResponse,
  type ThreadGoalResponse,
  type ThreadMessageDetailField,
  type ThreadMessageDetailResponse,
  type UpdateThreadGoalRequest,
  type UpdateWorkspaceFileContentRequest,
  type UpdateRuntimePreferencesRequest,
  type VersionResponse,
  type WorkspaceFileContentResponse,
  type WorkspaceChangesResponse,
  type WorkspaceGitActionResponse,
  type WorkspaceSelectionRequest,
  type WorkspaceTailscaleServeRequest,
  type WorkspaceTailscaleServeResponse,
  type WorkspaceTerminalOutputResponse,
  type WorkspaceTerminalSessionResponse,
} from "codex-relay/api-schema";
import {
  attachApprovalCode,
  clearSecureSession,
  completeSecurePairing,
  createSecurePairingAttempt,
  decryptResponsePayload,
  decryptResponsePayloadAsync,
  encryptRequestPayload,
} from "./secure-transport";
import { startPairingTrialIfNeeded } from "./pairing-trial";
import {
  createThreadRunSseDispatcher,
} from "./thread-run-stream";
import { requestWithNetworkTimeout, withTimeout } from "./network-timeout";
import {
  clearCodexRelayServerUrlState,
  codexRelayStorage as storage,
  dedupeServerUrls,
  fallbackCodexRelayServerUrl,
  getCodexRelayServerUrl,
  getCodexRelayServerUrlCandidates,
  isCarrierGradePrivateIPv4Host,
  isLocalIPv6Host,
  isPrivateIPv4Host,
  normalizeServerUrl,
  saveCodexRelayServerUrlCandidates,
  setCodexRelayServerUrl,
  type CodexRelayServerUrlCandidate,
} from "./codex-relay-server-url-storage";

const skillsPath = "/v1/skills";
const skillsRequestTimeoutMs = 8000;
const clientSessionIdStorageKey = "codex-relay.client-session-id";
const legacyClientTokenExpiresAtStorageKey = "codex-relay.client-token-expires-at";
const clientTokenStorageKey = "codex-relay.client-token";
const pairingConnectTimeoutMs = 2500;

type NetworkRequestInit = RequestInit & {
  timeoutMs?: number;
};

type PairingQrPayload = {
  serverPublicKey: string;
  serverUrl: string;
  serverUrls: string[];
};

export {
  fallbackCodexRelayServerUrl,
  getCodexRelayServerUrl,
  getCodexRelayServerUrlCandidates,
  normalizeServerUrl,
  setCodexRelayServerUrl,
};
export type { CodexRelayServerUrlCandidate };

class CodexRelayApiError extends Error {
  code: string | undefined;
  status: number;

  constructor(message: string, status: number, code: string | undefined) {
    super(message);
    this.name = "CodexRelayApiError";
    this.status = status;
    this.code = code;
  }
}

class PairingCandidateConnectionError extends Error {
  serverUrl: string;

  constructor(serverUrl: string, cause: unknown) {
    super(`Could not reach ${serverUrl}: ${errorMessage(cause, "network error")}`);
    this.name = "PairingCandidateConnectionError";
    this.serverUrl = serverUrl;
  }
}

class PairingQrPayloadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PairingQrPayloadError";
  }
}

export function isPairingQrPayloadError(error: unknown) {
  return error instanceof PairingQrPayloadError;
}

export function resolveCodexRelayUrl(url: string) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) {
    return url;
  }
  return `${getCodexRelayServerUrl()}${url.startsWith("/") ? "" : "/"}${url}`;
}

export function resolveCodexRelayImageUrl(url: string) {
  return resolveCodexRelayUrl(url);
}

export function codexRelayImageRequestHeaders() {
  const headers: Record<string, string> = {
    accept: "image/*",
    "x-codex-relay-client-session-id": getClientSessionId(),
  };
  const clientToken = storage.getString(clientTokenStorageKey);
  if (clientToken) {
    headers.authorization = `Bearer ${clientToken}`;
  }
  return headers;
}

export function signOutCodexRelaySession() {
  storage.remove(clientTokenStorageKey);
  storage.remove(legacyClientTokenExpiresAtStorageKey);
  clearSecureSession();
  clearCodexRelayServerUrlState();
}

export function hasCodexRelaySession() {
  return Boolean(storage.getString(clientTokenStorageKey));
}

export async function pairWithQrPayload(
  payload: unknown,
  handlers?: { onApprovalCode?: (approvalCode: string, serverUrl: string) => void },
) {
  const pairingPayload = parsePairingQrPayload(payload);
  const connectionErrors: PairingCandidateConnectionError[] = [];

  const reachableUrl = await firstReachablePairingUrl(
    pairingPayload.serverUrls,
    async (serverUrl) => {
      const response = await fetchWithNetworkContext(`${serverUrl}${apiPaths.version}`, {
        timeoutMs: pairingConnectTimeoutMs,
      });
      if (!response.ok || !VersionResponseSchema.safeParse(await response.json()).success) {
        throw new Error(`No Codex Relay found at ${serverUrl}.`);
      }
    },
  ).catch(() => {
    throw new Error(
      "Could not reach your computer. Check that the relay is running and both devices are on the same LAN or connected to Tailscale.",
    );
  });
  const serverUrls = [
    reachableUrl,
    ...pairingPayload.serverUrls.filter((url) => url !== reachableUrl),
  ];
  for (const serverUrl of serverUrls) {
    try {
      const paired = await pairWithApproval(serverUrl, pairingPayload.serverPublicKey, handlers);
      saveCodexRelayServerUrlCandidates([paired.serverUrl, ...pairingPayload.serverUrls]);
      return {
        ...pairingPayload,
        serverUrl: paired.serverUrl,
      };
    } catch (error) {
      if (!(error instanceof PairingCandidateConnectionError)) {
        throw error;
      }
      connectionErrors.push(error);
    }
  }

  throw new Error(pairingCandidateFailureMessage(connectionErrors));
}

async function pairWithApproval(
  serverUrl: string,
  serverPublicKey: string,
  handlers?: { onApprovalCode?: (approvalCode: string, serverUrl: string) => void },
) {
  const normalizedServerUrl = normalizeServerUrl(serverUrl);
  const securePairing = createSecurePairingAttempt({
    serverPublicKey,
    serverUrl: normalizedServerUrl,
  });

  const pairUrl = `${normalizedServerUrl}${apiPaths.pair}`;
  const response = await fetchWithNetworkContext(pairUrl, {
    method: "POST",
    timeoutMs: pairingConnectTimeoutMs,
    headers: {
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      clientSessionId: getClientSessionId(),
      clientName: "Codex Relay mobile",
      secure: {
        clientEphemeralPublicKey: securePairing.clientEphemeralPublicKey,
        clientNonce: securePairing.clientNonce,
        protocolVersion: 1,
      },
    }),
  }).catch((error) => {
    throw new PairingCandidateConnectionError(normalizedServerUrl, error);
  });
  const responsePayload = await response.json().catch(() => undefined);

  if (!response.ok) {
    throw new Error(
      errorMessage(responsePayload, `Codex Relay server returned ${response.status}`),
    );
  }

  const parsed = PairResponseSchema.parse(responsePayload);
  if (!parsed.approvalCode) {
    throw new Error("Pairing response did not include an approval code.");
  }

  attachApprovalCode(securePairing, parsed.approvalCode);
  handlers?.onApprovalCode?.(parsed.approvalCode, normalizedServerUrl);
  const approved = await waitForPairingApproval(normalizedServerUrl, parsed.approvalCode);
  const session = completeSecurePairing(securePairing, approved);
  saveSession(normalizedServerUrl, session.clientToken);
  await startPairingTrialIfNeeded();
  return { approvalCode: parsed.approvalCode, serverUrl: normalizedServerUrl };
}

async function waitForPairingApproval(serverUrl: string, approvalCode: string) {
  const deadline = Date.now() + 5 * 60 * 1000;
  while (Date.now() < deadline) {
    const response = await fetchWithNetworkContext(
      `${serverUrl}${apiPaths.pairApproval(approvalCode)}`,
      {
        headers: {
          accept: "application/json",
        },
      },
    );
    const responsePayload = await response.json().catch(() => undefined);
    if (response.status === 202) {
      await sleep(1000);
      continue;
    }
    if (!response.ok) {
      throw new Error(
        errorMessage(responsePayload, `Codex Relay server returned ${response.status}`),
      );
    }
    return PairResponseSchema.parse(responsePayload);
  }

  throw new Error("Pairing approval timed out.");
}

async function fetchWithNetworkContext(url: string, init?: NetworkRequestInit) {
  try {
    return await requestWithNetworkTimeout(fetch(url, init), init?.timeoutMs);
  } catch (error) {
    throw new Error(
      `Network request failed via fetch for ${url}: ${errorMessage(error, "network error")}`,
    );
  }
}

export async function refreshSession() {
  storage.remove(legacyClientTokenExpiresAtStorageKey);
  return hasCodexRelaySession();
}

function parsePairingQrPayload(payload: unknown): PairingQrPayload {
  if (typeof payload !== "string" || !payload.trim()) {
    throw new PairingQrPayloadError(`Pairing QR payload was empty (${String(payload)}).`);
  }

  let parsed: URL;
  try {
    parsed = new URL(payload.trim());
  } catch {
    throw new PairingQrPayloadError("Scan the pairing QR from the Codex Relay server.");
  }
  if (parsed.protocol !== "codex-relay:" || parsed.hostname !== "pair") {
    throw new PairingQrPayloadError("Scan the pairing QR from the Codex Relay server.");
  }

  const serverUrl = parsed.searchParams.get("serverUrl");
  const serverPublicKey = parsed.searchParams.get("serverPublicKey")?.trim();
  if (!serverUrl || !serverPublicKey) {
    throw new PairingQrPayloadError("Pairing QR code is missing connection details.");
  }

  let normalizedServerUrl: string;
  try {
    normalizedServerUrl = normalizeServerUrl(serverUrl);
  } catch {
    throw new PairingQrPayloadError("Pairing QR code has an invalid server URL.");
  }

  return {
    serverPublicKey,
    serverUrl: normalizedServerUrl,
    serverUrls: parsePairingServerUrls(parsed, normalizedServerUrl),
  };
}

function parsePairingServerUrls(parsed: URL, fallbackServerUrl: string) {
  const urls = [
    fallbackServerUrl,
    ...parseCompactPairingHosts(parsed.searchParams.get("h"), fallbackServerUrl),
    ...parseCompactPairingHosts(parsed.searchParams.get("serverHosts"), fallbackServerUrl),
    ...parsePairingServerUrlsParam(parsed.searchParams.get("serverUrls")),
  ];
  return dedupeServerUrls(urls);
}

function parseCompactPairingHosts(value: string | null, fallbackServerUrl: string) {
  if (!value) {
    return [];
  }

  try {
    const fallback = new URL(fallbackServerUrl);
    const port = fallback.port ? `:${fallback.port}` : "";
    return value
      .split(",")
      .map((host) => host.trim())
      .filter(Boolean)
      .map((host) => `${fallback.protocol}//${host}${port}`);
  } catch {
    return [];
  }
}

function parsePairingServerUrlsParam(value: string | null) {
  if (!value) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((url): url is string => typeof url === "string")
      : [];
  } catch {
    return [];
  }
}

function pairingCandidateFailureMessage(errors: PairingCandidateConnectionError[]) {
  const attemptedUrls = errors.map((error) => error.serverUrl).join(", ");
  return attemptedUrls
    ? `Could not reach any server URL from the pairing QR. Tried: ${attemptedUrls}. Make sure this device is on the same network or Tailscale is connected.`
    : "Could not reach the server URL from the pairing QR.";
}

export async function getStatus(): Promise<StatusResponse> {
  return request(apiPaths.status, undefined, StatusResponseSchema.parse);
}

export async function getVersion(): Promise<VersionResponse> {
  return request(apiPaths.version, undefined, VersionResponseSchema.parse);
}

export async function updateRuntimePreferences(
  body: UpdateRuntimePreferencesRequest,
): Promise<RuntimePreferencesResponse> {
  return request(
    apiPaths.preferences,
    {
      method: "PATCH",
      body: encryptRequestPayload(UpdateRuntimePreferencesRequestSchema.parse(body)),
    },
    RuntimePreferencesResponseSchema.parse,
  );
}

export async function getPushNotificationSettings(): Promise<PushNotificationSettingsResponse> {
  return request(
    apiPaths.pushNotifications,
    undefined,
    PushNotificationSettingsResponseSchema.parse,
  );
}

export async function registerPushNotifications(
  body: RegisterPushNotificationRequest,
): Promise<PushNotificationSettingsResponse> {
  return request(
    apiPaths.pushNotifications,
    {
      body: encryptRequestPayload(RegisterPushNotificationRequestSchema.parse(body)),
      method: "PUT",
    },
    PushNotificationSettingsResponseSchema.parse,
  );
}

export async function unregisterPushNotifications(): Promise<PushNotificationSettingsResponse> {
  return request(
    apiPaths.pushNotifications,
    { method: "DELETE" },
    PushNotificationSettingsResponseSchema.parse,
  );
}

export async function listThreads(): Promise<ListThreadsResponse> {
  return request(apiPaths.threads, undefined, ListThreadsResponseSchema.parse);
}

export async function archiveThread(threadId: string): Promise<ArchiveThreadResponse> {
  return request(
    apiPaths.threadArchive(threadId),
    { method: "DELETE" },
    ArchiveThreadResponseSchema.parse,
  );
}

export async function renameThread(
  threadId: string,
  body: RenameThreadRequest,
): Promise<RenameThreadResponse> {
  return request(
    apiPaths.threadName(threadId),
    {
      method: "POST",
      body: encryptRequestPayload(RenameThreadRequestSchema.parse(body)),
    },
    RenameThreadResponseSchema.parse,
  );
}

export async function listModels(): Promise<ListModelsResponse> {
  return request(apiPaths.models, undefined, ListModelsResponseSchema.parse);
}

export async function listSkills(workspacePath?: string): Promise<ListSkillsResponse> {
  const query = workspacePath ? `?workspacePath=${encodeURIComponent(workspacePath)}` : "";
  return withTimeout(
    request(`${skillsPath}${query}`, undefined, ListSkillsResponseSchema.parse),
    skillsRequestTimeoutMs,
  );
}

export async function listWorkspaceFiles(
  input: { directory?: string; query?: string; workspacePath?: string } = {},
): Promise<ListWorkspaceFilesResponse> {
  const params = new URLSearchParams();
  if (input.directory) {
    params.set("directory", input.directory);
  }
  if (input.query) {
    params.set("query", input.query);
  }
  if (input.workspacePath) {
    params.set("workspacePath", input.workspacePath);
  }
  const query = params.toString();
  return request(
    `${apiPaths.workspaceFiles}${query ? `?${query}` : ""}`,
    undefined,
    ListWorkspaceFilesResponseSchema.parse,
  );
}

export async function getWorkspaceFileContent(input: {
  path: string;
  workspacePath?: string;
}): Promise<WorkspaceFileContentResponse> {
  const params = new URLSearchParams();
  params.set("path", input.path);
  if (input.workspacePath) {
    params.set("workspacePath", input.workspacePath);
  }
  return request(
    `${apiPaths.workspaceFileContent}?${params.toString()}`,
    undefined,
    WorkspaceFileContentResponseSchema.parse,
  );
}

export async function updateWorkspaceFileContent(
  body: UpdateWorkspaceFileContentRequest,
): Promise<WorkspaceFileContentResponse> {
  return request(
    apiPaths.workspaceFileContent,
    {
      body: encryptRequestPayload(UpdateWorkspaceFileContentRequestSchema.parse(body)),
      method: "PUT",
    },
    WorkspaceFileContentResponseSchema.parse,
  );
}

export async function listWorkspaceDirectories(
  path?: string,
): Promise<ListWorkspaceDirectoriesResponse> {
  const query = path ? `?path=${encodeURIComponent(path)}` : "";
  return request(
    `${apiPaths.workspaceDirectories}${query}`,
    undefined,
    ListWorkspaceDirectoriesResponseSchema.parse,
  );
}

export async function getWorkspaceChanges(
  input?: WorkspaceSelectionRequest,
): Promise<WorkspaceChangesResponse> {
  const workspacePath = input?.workspacePath?.trim();
  const query = workspacePath ? `?workspacePath=${encodeURIComponent(workspacePath)}` : "";
  return request(
    `${apiPaths.workspaceChanges}${query}`,
    undefined,
    WorkspaceChangesResponseSchema.parse,
  );
}

export async function checkoutWorkspaceBranch(
  body: CheckoutWorkspaceBranchRequest,
): Promise<WorkspaceGitActionResponse> {
  return request(
    apiPaths.workspaceCheckout,
    {
      method: "POST",
      body: encryptRequestPayload(CheckoutWorkspaceBranchRequestSchema.parse(body)),
    },
    WorkspaceGitActionResponseSchema.parse,
  );
}

export async function commitPushWorkspace(
  body: CommitPushWorkspaceRequest,
): Promise<WorkspaceGitActionResponse> {
  return request(
    apiPaths.workspaceCommitPush,
    {
      method: "POST",
      body: encryptRequestPayload(CommitPushWorkspaceRequestSchema.parse(body)),
    },
    WorkspaceGitActionResponseSchema.parse,
  );
}

export async function startWorkspaceTailscaleServe(
  body: WorkspaceTailscaleServeRequest,
): Promise<WorkspaceTailscaleServeResponse> {
  return request(
    apiPaths.workspaceTailscaleServe,
    {
      method: "POST",
      body: encryptRequestPayload(WorkspaceTailscaleServeRequestSchema.parse(body)),
    },
    WorkspaceTailscaleServeResponseSchema.parse,
  );
}

export async function createWorkspaceTerminalSession(body: {
  cols: number;
  rows: number;
  workspacePath?: string;
}): Promise<WorkspaceTerminalSessionResponse> {
  return request(
    apiPaths.workspaceTerminalSessions,
    {
      method: "POST",
      body: encryptRequestPayload(body),
    },
    WorkspaceTerminalSessionResponseSchema.parse,
  );
}

export async function readWorkspaceTerminalOutput(
  sessionId: string,
  since: number,
): Promise<WorkspaceTerminalOutputResponse> {
  return request(
    `${apiPaths.workspaceTerminalOutput(sessionId)}?since=${encodeURIComponent(String(since))}`,
    undefined,
    WorkspaceTerminalOutputResponseSchema.parse,
  );
}

export function streamWorkspaceTerminalOutput(
  sessionId: string,
  since: number,
  handlers: {
    onOutput: (response: WorkspaceTerminalOutputResponse) => void;
    onError: (error: Error) => void;
  },
) {
  const requestUrl =
    `${getCodexRelayServerUrl()}${apiPaths.workspaceTerminalOutputStream(sessionId)}` +
    `?since=${encodeURIComponent(String(since))}`;
  let closed = false;
  const dispatcher = createTerminalOutputSseDispatcher(handlers);

  function fail(error: Error) {
    if (closed) {
      return;
    }
    closed = true;
    handlers.onError(error);
  }

  const abortController = new AbortController();

  void (async () => {
    try {
      const response = await fetch(requestUrl, {
        method: "GET",
        headers: streamRequestHeaders({ jsonContentType: false }),
        signal: abortController.signal,
      });
      if (closed) {
        return;
      }
      if (!response.ok) {
        const text = await response.text().catch(() => "");
        let payload: unknown = text;
        try {
          payload = decryptResponsePayload(JSON.parse(text));
        } catch {}
        fail(new Error(errorMessage(payload, `Codex Relay server returned ${response.status}`)));
        return;
      }
      const reader = response.body?.getReader();
      if (reader) {
        const decoder = new TextDecoder();
        try {
          while (!closed) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              const chunk = decoder.decode(value, { stream: true });
              if (chunk && !dispatcher.push(chunk)) {
                closed = true;
                break;
              }
            }
          }
          const tail = decoder.decode();
          if (!closed && tail) {
            dispatcher.push(tail);
          }
        } finally {
          reader.releaseLock();
        }
      } else {
        const fullText = await response.text();
        if (!closed && fullText) {
          dispatcher.push(fullText);
        }
      }
      if (!closed && !dispatcher.flush()) {
        closed = true;
      }
    } catch (error: unknown) {
      if (!closed) {
        fail(new Error(errorMessage(error, "Codex Relay terminal stream failed.")));
      }
    }
  })();

  return () => {
    closed = true;
    abortController.abort();
  };
}

function createTerminalOutputSseDispatcher(handlers: {
  onOutput: (response: WorkspaceTerminalOutputResponse) => void;
  onError: (error: Error) => void;
}) {
  let pendingChunk = "";
  let closed = false;

  return {
    push(text: string) {
      if (closed) {
        return false;
      }
      pendingChunk += text;
      const parts = pendingChunk.split(/\r?\n\r?\n/);
      pendingChunk = parts.pop() ?? "";
      for (const part of parts) {
        if (!dispatchTerminalOutputSseChunk(part, handlers)) {
          closed = true;
          return false;
        }
      }
      return true;
    },
    flush() {
      if (closed) {
        return false;
      }
      if (pendingChunk.trim() && !dispatchTerminalOutputSseChunk(pendingChunk, handlers)) {
        closed = true;
        return false;
      }
      pendingChunk = "";
      return true;
    },
  };
}

function dispatchTerminalOutputSseChunk(
  chunk: string,
  handlers: {
    onOutput: (response: WorkspaceTerminalOutputResponse) => void;
    onError: (error: Error) => void;
  },
) {
  const data = chunk
    .split(/\r?\n/)
    .reduce<string[]>((lines, line) => {
      if (line.startsWith("data:")) {
        lines.push(line.slice("data:".length).trimStart());
      }
      return lines;
    }, [])
    .join("\n");
  if (!data) {
    return true;
  }

  try {
    const payload = decryptResponsePayload(JSON.parse(data));
    handlers.onOutput(WorkspaceTerminalOutputResponseSchema.parse(payload));
    return true;
  } catch {
    handlers.onError(new Error("Codex Relay server returned invalid terminal output."));
    return false;
  }
}

export async function writeWorkspaceTerminalInput(sessionId: string, data: string) {
  if (!data) {
    return { ok: true };
  }
  await requestNoContent(apiPaths.workspaceTerminalInput(sessionId), {
    method: "POST",
    body: encryptRequestPayload({ data, input: data }),
  });
  return { ok: true };
}

export async function resizeWorkspaceTerminalSession(
  sessionId: string,
  size: { cols: number; rows: number },
) {
  await requestNoContent(apiPaths.workspaceTerminalResize(sessionId), {
    method: "POST",
    body: encryptRequestPayload(size),
  });
  return { ok: true };
}

export async function closeWorkspaceTerminalSession(sessionId: string) {
  await requestNoContent(apiPaths.workspaceTerminalSession(sessionId), {
    method: "DELETE",
  });
  return { ok: true };
}

async function requestNoContent(path: string, init: RequestInit) {
  const headers = requestHeaders(init.headers);
  const serverRequestUrl = `${getCodexRelayServerUrl()}${path}`;
  const response = await fetchWithNetworkContext(serverRequestUrl, {
    ...init,
    headers,
  });
  if (response.ok) {
    return;
  }

  const payload = await decryptResponsePayloadAsync(await response.json().catch(() => undefined));
  const message = errorMessage(payload, `Codex Relay server returned ${response.status}`);
  throw new CodexRelayApiError(message, response.status, errorCode(payload));
}

export async function getRateLimits(): Promise<RateLimitsResponse> {
  return request(apiPaths.rateLimits, undefined, RateLimitsResponseSchema.parse);
}

export async function getThread(
  threadId: string,
  options: { refresh?: boolean } = {},
): Promise<ThreadDetailResponse> {
  const path = options.refresh
    ? `${apiPaths.thread(threadId)}?refresh=true`
    : apiPaths.thread(threadId);
  return request(path, undefined, ThreadDetailResponseSchema.parse);
}

export async function rewindThread(
  threadId: string,
  body: RewindThreadRequest,
): Promise<ThreadDetailResponse> {
  return request(
    apiPaths.threadRollback(threadId),
    {
      method: "POST",
      body: encryptRequestPayload(RewindThreadRequestSchema.parse(body)),
    },
    ThreadDetailResponseSchema.parse,
  );
}

export async function getThreadMessageDetail(
  threadId: string,
  messageId: string,
  field: ThreadMessageDetailField,
): Promise<ThreadMessageDetailResponse> {
  return request(
    apiPaths.threadMessageDetail(threadId, messageId, field),
    undefined,
    ThreadMessageDetailResponseSchema.parse,
  );
}

export async function getThreadContextWindow(
  threadId: string,
): Promise<ThreadContextWindowResponse> {
  return request(
    apiPaths.threadContextWindow(threadId),
    undefined,
    ThreadContextWindowResponseSchema.parse,
  );
}

export async function getThreadGoal(threadId: string): Promise<ThreadGoalResponse> {
  return request(apiPaths.threadGoal(threadId), undefined, ThreadGoalResponseSchema.parse);
}

export async function updateThreadGoal(
  threadId: string,
  body: UpdateThreadGoalRequest,
): Promise<ThreadGoalResponse> {
  return request(
    apiPaths.threadGoal(threadId),
    {
      method: "POST",
      body: encryptRequestPayload(UpdateThreadGoalRequestSchema.parse(body)),
    },
    ThreadGoalResponseSchema.parse,
  );
}

export async function clearThreadGoal(threadId: string): Promise<ThreadGoalResponse> {
  return request(
    apiPaths.threadGoal(threadId),
    {
      method: "DELETE",
    },
    ThreadGoalResponseSchema.parse,
  );
}

export async function createThread(body: CreateThreadRequest): Promise<CreateThreadResponse> {
  return request(
    apiPaths.threads,
    {
      method: "POST",
      body: encryptRequestPayload(body),
    },
    CreateThreadResponseSchema.parse,
  );
}

export function streamThreadRun(
  threadId: string,
  body: StreamThreadRunRequest,
  handlers: {
    onEvent: (event: StreamThreadRunEvent) => void;
    onError: (error: Error) => void;
    onClose?: () => void;
  },
) {
  const requestUrl = `${getCodexRelayServerUrl()}${apiPaths.threadRunStream(threadId)}`;
  const requestBody = encryptRequestPayload(body);
  return streamThreadRunWithFetch(requestUrl, requestBody, handlers);
}

function streamThreadRunWithFetch(
  requestUrl: string,
  requestBody: string,
  handlers: {
    onEvent: (event: StreamThreadRunEvent) => void;
    onError: (error: Error) => void;
    onClose?: () => void;
  },
) {
  let closed = false;
  const abortController = new AbortController();
  const dispatcher = createThreadRunSseDispatcher(handlers, decryptResponsePayload);

  function close() {
    if (closed) {
      return;
    }
    closed = true;
    handlers.onClose?.();
  }

  function fail(error: Error) {
    if (closed) {
      return;
    }
    closed = true;
    handlers.onError(error);
  }

  void (async () => {
    try {
      const response = await fetch(requestUrl, {
        method: "POST",
        headers: streamRequestHeaders(),
        body: requestBody,
        signal: abortController.signal,
      });
      if (closed) {
        return;
      }
      if (!response.ok) {
        const text = await response.text().catch(() => "");
        let payload: unknown = text;
        try {
          payload = decryptResponsePayload(JSON.parse(text));
        } catch {}
        fail(new Error(errorMessage(payload, `Codex Relay server returned ${response.status}`)));
        return;
      }
      const reader = response.body?.getReader();
      if (reader) {
        const decoder = new TextDecoder();
        try {
          while (!closed) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              const chunk = decoder.decode(value, { stream: true });
              if (chunk && !dispatcher.push(chunk)) {
                closed = true;
                break;
              }
            }
          }
          const tail = decoder.decode();
          if (!closed && tail) {
            dispatcher.push(tail);
          }
        } finally {
          reader.releaseLock();
        }
      } else {
        const fullText = await response.text();
        if (!closed && fullText) {
          dispatcher.push(fullText);
        }
      }
      if (!closed) {
        if (!dispatcher.flush()) {
          closed = true;
          return;
        }
        close();
      }
    } catch (error: unknown) {
      if (!closed) {
        fail(new Error(errorMessage(error, "Codex Relay stream failed.")));
      }
    }
  })();

  return () => {
    closed = true;
    abortController.abort();
  };
}

function streamRequestHeaders(options: { jsonContentType?: boolean } = {}) {
  const headers = new Headers({
    accept: "text/event-stream",
  });
  if (options.jsonContentType !== false) {
    headers.set("content-type", "application/json");
  }
  const authorization = authorizationHeader().authorization;
  if (authorization) {
    headers.set("authorization", authorization);
  }
  return headers;
}

export async function runThread(
  threadId: string,
  body: RunThreadRequest,
): Promise<RunThreadResponse> {
  return request(
    apiPaths.threadRuns(threadId),
    {
      method: "POST",
      body: encryptRequestPayload(body),
    },
    RunThreadResponseSchema.parse,
  );
}

export async function uploadImageAttachments(
  images: Array<{ blob?: Blob; mimeType?: string; name?: string; uri: string }>,
): Promise<ImageAttachmentUploadResponse> {
  const formData = new FormData();
  for (let index = 0; index < images.length; index++) {
    const image = images[index];
    let blob: Blob;
    if (image.blob) {
      blob = image.blob;
    } else if (import.meta.env.BAKE_TARGET !== "web" && /^(file|content):/i.test(image.uri)) {
      const data = await NativeModuleRegistry.getEnforcing<FileSystem>("FileSystem").readAsString(image.uri, {
        encoding: "base64",
      });
      blob = new Blob([toByteArray(data).slice()], { type: image.mimeType ?? "image/jpeg" });
    } else {
      const response = await fetch(image.uri);
      if (!response.ok) throw new Error("Could not read the selected image.");
      blob = await response.blob();
    }
    formData.append("images", blob, image.name ?? `image-${index + 1}.jpg`);
  }

  return request(
    apiPaths.imageAttachments,
    {
      method: "POST",
      body: formData,
    },
    ImageAttachmentUploadResponseSchema.parse,
    { jsonContentType: false },
  );
}

export async function submitThreadInput(
  threadId: string,
  body: RunThreadRequest,
): Promise<SubmitThreadInputResponse> {
  return request(
    apiPaths.threadInput(threadId),
    {
      method: "POST",
      body: encryptRequestPayload(body),
    },
    SubmitThreadInputResponseSchema.parse,
  );
}

export async function interruptThreadRun(threadId: string) {
  return request(
    apiPaths.threadRunInterrupt(threadId),
    {
      method: "POST",
    },
    InterruptThreadRunResponseSchema.parse,
  );
}

export async function listQueuedThreadInputs(
  threadId: string,
): Promise<ListQueuedThreadInputsResponse> {
  return request(
    apiPaths.threadInput(threadId),
    undefined,
    ListQueuedThreadInputsResponseSchema.parse,
  );
}

export async function removeQueuedThreadInput(
  threadId: string,
  inputId: string,
): Promise<QueuedThreadInputActionResponse> {
  return request(
    apiPaths.threadQueuedInput(threadId, inputId),
    {
      method: "DELETE",
    },
    QueuedThreadInputActionResponseSchema.parse,
  );
}

export async function steerQueuedThreadInput(
  threadId: string,
  inputId: string,
): Promise<QueuedThreadInputActionResponse> {
  return request(
    apiPaths.threadQueuedInputSteer(threadId, inputId),
    {
      method: "POST",
    },
    QueuedThreadInputActionResponseSchema.parse,
  );
}

export async function resolveApproval(
  approvalId: string,
  body: ResolveApprovalRequest,
): Promise<ResolveApprovalResponse> {
  try {
    return await request(
      apiPaths.approval(approvalId),
      {
        method: "POST",
        body: encryptRequestPayload(body),
      },
      ResolveApprovalResponseSchema.parse,
    );
  } catch (error) {
    if (isResolvedApprovalRace(error)) {
      return ResolveApprovalResponseSchema.parse({ ok: true });
    }
    throw error;
  }
}

async function request<T>(
  path: string,
  init: RequestInit | undefined,
  parse: (payload: unknown) => T,
  options?: { jsonContentType?: boolean },
) {
  const headers = requestHeaders(init?.headers, options);
  const serverRequestUrl = `${getCodexRelayServerUrl()}${path}`;
  const response = await fetchWithNetworkContext(serverRequestUrl, {
    ...init,
    headers,
  });
  const payload = await decryptResponsePayloadAsync(await response.json().catch(() => undefined));

  if (!response.ok) {
    const message = errorMessage(payload, `Codex Relay server returned ${response.status}`);
    throw new CodexRelayApiError(message, response.status, errorCode(payload));
  }

  return parse(payload);
}

function requestHeaders(
  initHeaders: HeadersInit | undefined,
  options: { jsonContentType?: boolean } = {},
) {
  const headers = new Headers({
    accept: "application/json",
  });
  if (options.jsonContentType !== false) {
    headers.set("content-type", "application/json");
  }
  for (const [key, value] of new Headers(initHeaders)) {
    headers.set(key, value);
  }

  const clientToken = storage.getString(clientTokenStorageKey);
  if (clientToken && !headers.has("authorization")) {
    headers.set("authorization", `Bearer ${clientToken}`);
  }
  if (!headers.has("x-codex-relay-client-session-id")) {
    headers.set("x-codex-relay-client-session-id", getClientSessionId());
  }

  return headers;
}

function saveSession(serverUrl: string, clientToken: string) {
  setCodexRelayServerUrl(serverUrl);
  storage.set(clientTokenStorageKey, clientToken);
  storage.remove(legacyClientTokenExpiresAtStorageKey);
}

export function getClientSessionId() {
  const existing = storage.getString(clientSessionIdStorageKey);
  if (existing) {
    return existing;
  }

  const next = createUuidV4();
  storage.set(clientSessionIdStorageKey, next);
  return next;
}

function createUuidV4() {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex
    .slice(6, 8)
    .join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`;
}

function authorizationHeader() {
  const clientToken = storage.getString(clientTokenStorageKey);
  return clientToken ? { authorization: `Bearer ${clientToken}` } : {};
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function errorCode(payload: unknown) {
  return payload &&
    typeof payload === "object" &&
    "error" in payload &&
    payload.error &&
    typeof payload.error === "object" &&
    "code" in payload.error
    ? String(payload.error.code)
    : undefined;
}

function isResolvedApprovalRace(error: unknown) {
  return (
    error instanceof CodexRelayApiError &&
    error.status === 404 &&
    error.code === "not_found" &&
    error.message.includes("no longer pending")
  );
}
