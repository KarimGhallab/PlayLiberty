import {
  ClientBreadcrumbKind,
  type ClientReportBreadcrumb,
  type ClientReportRequestId
} from '@playliberty/contracts';

import type { ApiFailure } from '../../api/tokenAdapter/tokenAdapter';
import { MAX_BREADCRUMBS, MAX_REQUEST_IDS } from '../reportLimits';

/* The recent path to a failure: route changes, failed requests, and the last
 * five request ids. Bounded, in memory, cleared at session end. */
export class ReportTrail {
  private _route = '/';
  private _breadcrumbs: ClientReportBreadcrumb[] = [];
  private _requestIds: ClientReportRequestId[] = [];

  setRoute(template: string): void {
    if (this._route === template) {
      return;
    }

    this._route = template;
    this._addBreadcrumb({
      timestamp: new Date().toISOString(),
      kind: ClientBreadcrumbKind.Route,
      label: template,
      status: null,
      requestId: null
    });
  }

  recordApiFailure(failure: ApiFailure): void {
    this._addBreadcrumb({
      timestamp: new Date().toISOString(),
      kind: ClientBreadcrumbKind.ApiFailure,
      label: `${failure.method} ${failure.path}`,
      status: failure.status,
      requestId: failure.requestId
    });

    if (failure.requestId === null) {
      return;
    }

    this._requestIds = [
      ...this._requestIds,
      { requestId: failure.requestId, status: failure.status }
    ].slice(-MAX_REQUEST_IDS);
  }

  route(): string {
    return this._route;
  }

  breadcrumbs(): ClientReportBreadcrumb[] {
    return [...this._breadcrumbs];
  }

  requestIds(): ClientReportRequestId[] {
    return [...this._requestIds];
  }

  clear(): void {
    this._route = '/';
    this._breadcrumbs = [];
    this._requestIds = [];
  }

  private _addBreadcrumb(breadcrumb: ClientReportBreadcrumb): void {
    this._breadcrumbs = [...this._breadcrumbs, breadcrumb].slice(
      -MAX_BREADCRUMBS
    );
  }
}

export const reportTrail = new ReportTrail();
