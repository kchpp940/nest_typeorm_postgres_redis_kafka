import { AsyncLocalStorage } from 'async_hooks';
import { v4 as uuidv4 } from 'uuid';

export interface RequestContext {
  traceId: string;
}

const asyncLocalStorage = new AsyncLocalStorage<RequestContext>();

export function getRequestContext(): RequestContext | undefined {
  return asyncLocalStorage.getStore();
}

export function getTraceId(): string {
  const ctx = getRequestContext();
  return ctx?.traceId ?? 'no-trace';
}

export function runWithRequestContext<T>(fn: () => T, traceId?: string): T {
  const context: RequestContext = {
    traceId: traceId ?? uuidv4(),
  };
  return asyncLocalStorage.run(context, fn);
}
