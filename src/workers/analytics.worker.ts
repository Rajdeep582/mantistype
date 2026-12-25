import type { RollingKeyMatrix, SessionResult } from '../types.ts';
import { aggregateSessionAnalytics, extractAdaptiveTargets } from './analyticsCore.ts';

export type AnalyticsWorkerRequest =
  | {
      type: 'aggregate';
      requestId: number;
      result: SessionResult;
      matrix: RollingKeyMatrix;
    }
  | {
      type: 'extractTargets';
      requestId: number;
      matrix: RollingKeyMatrix;
    };

export type AnalyticsWorkerResponse =
  | {
      type: 'aggregated';
      requestId: number;
      updatedMatrix: RollingKeyMatrix;
      weakKeys: SessionResult['weakKeys'];
      slowBigrams: SessionResult['slowBigrams'];
      isPersonalBest: boolean;
    }
  | {
      type: 'targets';
      requestId: number;
      weakKeys: string[];
      weakBigrams: string[];
    };

self.onmessage = (event: MessageEvent<AnalyticsWorkerRequest>) => {
  const msg = event.data;
  if (msg.type === 'aggregate') {
    const out = aggregateSessionAnalytics(msg.result, msg.matrix);
    const response: AnalyticsWorkerResponse = {
      type: 'aggregated',
      requestId: msg.requestId,
      ...out,
    };
    self.postMessage(response);
  } else if (msg.type === 'extractTargets') {
    const targets = extractAdaptiveTargets(msg.matrix);
    const response: AnalyticsWorkerResponse = {
      type: 'targets',
      requestId: msg.requestId,
      ...targets,
    };
    self.postMessage(response);
  }
};
