import { randomUUID } from 'crypto';

export type ProductEventType =
  | 'product_created'
  | 'product_updated'
  | 'product_deleted'
  | 'stock_deducted';

export const STOCK_DEDUCTED_NOTES =
  'stock_deducted 事件契约已定义，包含构建器和消费者兼容处理。' +
  '当前项目无生产入口触发此事件（暂无库存扣减业务链路）。' +
  '未来新增扣减逻辑时，需使用 ProductEventBuilder.buildStockDeductedEvent() 发送统一结构事件。';

export interface DomainEventEnvelope<T = unknown> {
  eventId: string;
  eventType: ProductEventType;
  schemaVersion: string;
  occurredAt: string;
  aggregateId: string;
  payload: T;
}

export interface ProductCreatedPayload {
  id: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductUpdatedPayload {
  id: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductDeletedPayload {
  id: string;
}

export interface StockDeductedPayload {
  id: string;
  deductedQuantity: number;
  remainingStock: number;
  reason?: string;
  occurredAt: string;
}

export type ProductCreatedEvent = DomainEventEnvelope<ProductCreatedPayload>;
export type ProductUpdatedEvent = DomainEventEnvelope<ProductUpdatedPayload>;
export type ProductDeletedEvent = DomainEventEnvelope<ProductDeletedPayload>;
export type StockDeductedEvent = DomainEventEnvelope<StockDeductedPayload>;

export type ProductDomainEvent =
  | ProductCreatedEvent
  | ProductUpdatedEvent
  | ProductDeletedEvent
  | StockDeductedEvent;

export const SCHEMA_VERSION = '1.0.0';

export function createDomainEventEnvelope<T>(
  eventType: ProductEventType,
  aggregateId: string,
  payload: T,
): DomainEventEnvelope<T> {
  return {
    eventId: randomUUID(),
    eventType,
    schemaVersion: SCHEMA_VERSION,
    occurredAt: new Date().toISOString(),
    aggregateId,
    payload,
  };
}

export function isDomainEventEnvelope(
  data: unknown,
): data is DomainEventEnvelope {
  if (typeof data !== 'object' || data === null) {
    return false;
  }

  const event = data as Record<string, unknown>;

  return (
    typeof event.eventId === 'string' &&
    typeof event.eventType === 'string' &&
    typeof event.schemaVersion === 'string' &&
    typeof event.occurredAt === 'string' &&
    typeof event.aggregateId === 'string' &&
    'payload' in event
  );
}

export function normalizeEvent(
  eventType: ProductEventType,
  data: unknown,
): DomainEventEnvelope {
  if (isDomainEventEnvelope(data)) {
    return data;
  }

  let aggregateId = '';
  let payload: unknown = data;

  if (typeof data === 'object' && data !== null) {
    const obj = data as Record<string, unknown>;
    if (typeof obj.id === 'string') {
      aggregateId = obj.id;
    }
    if (eventType === 'product_deleted' && typeof obj.id === 'string') {
      payload = { id: obj.id } as ProductDeletedPayload;
    }
  } else if (typeof data === 'string') {
    try {
      const parsed: unknown = JSON.parse(data);
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        typeof (parsed as Record<string, unknown>).id === 'string'
      ) {
        aggregateId = (parsed as Record<string, unknown>).id as string;
        payload = parsed;
      }
    } catch {
      payload = { raw: data };
    }
  }

  return {
    eventId: randomUUID(),
    eventType,
    schemaVersion: '0.0.0',
    occurredAt: new Date().toISOString(),
    aggregateId,
    payload,
  };
}

export function validateDomainEvent(
  event: unknown,
): event is ProductDomainEvent {
  if (!isDomainEventEnvelope(event)) {
    return false;
  }

  const validTypes: string[] = [
    'product_created',
    'product_updated',
    'product_deleted',
    'stock_deducted',
  ];
  if (!validTypes.includes(event.eventType)) {
    return false;
  }

  if (event.schemaVersion !== SCHEMA_VERSION) {
    return false;
  }

  try {
    new Date(event.occurredAt).toISOString();
  } catch {
    return false;
  }

  return true;
}
