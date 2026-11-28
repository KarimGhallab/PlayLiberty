import {
  type ClientReport,
  type ClientReportBreadcrumb,
  ClientReportKind,
  type ClientReportNativeExit,
  type ClientReportPlayer,
  type ClientReportRequestId
} from '@playliberty/contracts';

import {
  MAX_BREADCRUMBS,
  MAX_REPORT_BYTES,
  MAX_REQUEST_IDS
} from '../reportLimits';
import type { ReportDeviceFacts } from '../types';
import { utf8ByteLength } from '../utf8ByteLength';

export interface ReportError {
  readonly name: string;
  readonly message: string;
  readonly stack: string | null;
}

export interface BuildClientReportInput {
  readonly id: string;
  readonly installId: string;
  readonly kind: ClientReportKind;
  readonly error: ReportError | null;
  readonly route: string;
  readonly breadcrumbs: readonly ClientReportBreadcrumb[];
  readonly requestIds: readonly ClientReportRequestId[];
  readonly player: ClientReportPlayer | null;
  readonly device: ReportDeviceFacts;
  readonly nativeExit: ClientReportNativeExit | null;
  readonly capturedAt: string;
}

/* The one report builder. It is pure, so its redaction, truncation and
 * fingerprint are testable without a device or a network. */
export function buildClientReport(input: BuildClientReportInput): ClientReport {
  const rawStack =
    input.error?.stack ??
    (input.error === null ? '' : `${input.error.name}: ${input.error.message}`);
  const breadcrumbs = input.breadcrumbs
    .slice(-MAX_BREADCRUMBS)
    .map(redactBreadcrumb);
  const nativeExit = redactNativeExit(input.nativeExit);
  const report: ClientReport = {
    id: input.id,
    installId: input.installId,
    kind: input.kind,
    appVersion: input.device.appVersion,
    versionCode: input.device.versionCode,
    platform: input.device.platform,
    osVersion: input.device.osVersion,
    deviceModel: input.device.deviceModel,
    deviceBrand: input.device.deviceBrand,
    abi: input.device.abi,
    route: redactText(input.route),
    fingerprint: fingerprintFor(input.kind, input.error, input.route, rawStack),
    stack:
      input.error === null
        ? null
        : redactText(
            input.error.stack ?? `${input.error.name}: ${input.error.message}`
          ),
    nativeExit,
    breadcrumbs,
    requestIds: input.requestIds.slice(-MAX_REQUEST_IDS).map(requestId => ({
      requestId: requestId.requestId,
      status: requestId.status
    })),
    player: input.player,
    capturedAt: input.capturedAt
  };

  return capReport(report);
}

function redactBreadcrumb(
  breadcrumb: ClientReportBreadcrumb
): ClientReportBreadcrumb {
  return {
    timestamp: breadcrumb.timestamp,
    kind: breadcrumb.kind,
    label: redactText(breadcrumb.label),
    status: breadcrumb.status ?? null,
    requestId: breadcrumb.requestId ?? null
  };
}

function redactNativeExit(
  nativeExit: ClientReportNativeExit | null
): ClientReportNativeExit | null {
  if (nativeExit === null) {
    return null;
  }

  return {
    reason: nativeExit.reason,
    timestamp: nativeExit.timestamp,
    description:
      nativeExit.description === null
        ? null
        : redactText(nativeExit.description),
    trace: nativeExit.trace === null ? null : redactText(nativeExit.trace)
  };
}

/* Credentials can arrive in a query value, an auth header, a bearer value or a
 * URL's user info. The report keeps the route and the shape, not the secret. */
export function redactText(value: string): string {
  return value
    .replace(
      /([?&#](?:access_token|refresh_token|token|code|code_verifier|sig|signature|key|secret|password)=)[^&#\s"']*/gi,
      '$1[redacted]'
    )
    .replace(/\bAuthorization\s*[:=]\s*[^\r\n]+/gi, 'Authorization: [redacted]')
    .replace(
      /\b(P-Access-Token(?:-Id)?)\s*[:=]\s*[^\s,;"']+/gi,
      '$1: [redacted]'
    )
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/(https?:\/\/)[^/\s@]+@/gi, '$1[redacted]@');
}

/* Two 32-bit FNV-1a passes over the failure's identity. The fingerprint groups
 * one build's reports; it is not a signature and never leaves the instance. */
function fingerprintFor(
  kind: ClientReportKind,
  error: ReportError | null,
  route: string,
  rawStack: string
): string {
  const parts = [
    kind,
    error?.name ?? '',
    error?.message ?? '',
    route,
    rawStack
  ].join('\u0000');
  const first = hash32(parts, 0x811c9dc5);
  const second = hash32(parts, 0x85ebca6b);

  return `${first}${second}`;
}

function hash32(value: string, seed: number): string {
  let hash = seed >>> 0;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }

  return hash.toString(16).padStart(8, '0');
}

/* Keeps the last 50 breadcrumbs, then buys the stack and native trace the
 * remaining bytes, so the stored file is always under the cap. */
function capReport(report: ClientReport): ClientReport {
  if (serializedBytes(report) <= MAX_REPORT_BYTES) {
    return report;
  }

  let breadcrumbs = report.breadcrumbs;
  let base = { ...report, stack: null, breadcrumbs };

  while (breadcrumbs.length > 0 && serializedBytes(base) > MAX_REPORT_BYTES) {
    breadcrumbs = breadcrumbs.slice(1);
    base = { ...report, stack: null, breadcrumbs };
  }

  const budget = MAX_REPORT_BYTES - serializedBytes(base) - 2;
  let stack =
    report.stack === null
      ? null
      : truncateUtf8(report.stack, Math.max(0, budget));
  let candidate: ClientReport = { ...report, stack, breadcrumbs };

  while (
    serializedBytes(candidate) > MAX_REPORT_BYTES &&
    stack !== null &&
    stack.length > 0
  ) {
    stack = stack.slice(0, Math.floor(stack.length * 0.9));
    candidate = { ...report, stack, breadcrumbs };
  }

  while (
    serializedBytes(candidate) > MAX_REPORT_BYTES &&
    breadcrumbs.length > 0
  ) {
    breadcrumbs = breadcrumbs.slice(1);
    candidate = { ...report, stack, breadcrumbs };
  }

  let nativeExit = report.nativeExit;

  if (
    serializedBytes(candidate) > MAX_REPORT_BYTES &&
    nativeExit !== null &&
    nativeExit.trace !== null
  ) {
    const withoutTrace: ClientReport = {
      ...report,
      stack,
      breadcrumbs,
      nativeExit: { ...nativeExit, trace: null }
    };
    const traceBudget = MAX_REPORT_BYTES - serializedBytes(withoutTrace) - 2;
    let trace = truncateUtf8(nativeExit.trace, Math.max(0, traceBudget));
    nativeExit = { ...nativeExit, trace };
    candidate = { ...report, stack, breadcrumbs, nativeExit };

    while (serializedBytes(candidate) > MAX_REPORT_BYTES && trace.length > 0) {
      trace = trace.slice(0, Math.floor(trace.length * 0.9));
      nativeExit = { ...nativeExit, trace };
      candidate = { ...report, stack, breadcrumbs, nativeExit };
    }
  }

  if (serializedBytes(candidate) > MAX_REPORT_BYTES) {
    return {
      ...candidate,
      stack: null,
      breadcrumbs: [],
      nativeExit: nativeExit === null ? null : { ...nativeExit, trace: null }
    };
  }

  return candidate;
}

function serializedBytes(report: ClientReport): number {
  return utf8ByteLength(JSON.stringify(report));
}

function truncateUtf8(value: string, maxBytes: number): string {
  if (maxBytes <= 0) {
    return '';
  }

  let bytes = 0;
  let end = 0;

  for (const character of value) {
    const size = utf8ByteLength(character);

    if (bytes + size > maxBytes) {
      break;
    }

    bytes += size;
    end += character.length;
  }

  return value.slice(0, end);
}
