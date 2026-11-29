import { CLIENT_HEADER, apiUrl } from '@playliberty/api-client';
import { type ClientReport, endpoints } from '@playliberty/contracts';

import { apiBaseUrl } from '../api/apiBaseUrl';
import { credentialHeaders } from '../api/credentialed/credentialed';
import { mobileSession } from '../auth/session/session';

/* One report, one request. A missing session is a 401 answer, so the uploader
 * keeps the file for the next session instead of sending a doomed request. */
export async function sendClientReport(report: ClientReport): Promise<number> {
  const token = await mobileSession.usableAccessToken();

  if (token === null) {
    return 401;
  }

  const response = await fetch(
    apiUrl(apiBaseUrl(), endpoints.clientReport.path),
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [CLIENT_HEADER]: 'mobile',
        ...credentialHeaders(token)
      },
      body: JSON.stringify(report)
    }
  );

  return response.status;
}
