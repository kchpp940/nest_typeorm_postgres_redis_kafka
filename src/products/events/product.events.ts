export enum ProductEventType {
  CREATED = 'product_created',
  UPDATED = 'product_updated',
  DELETED = 'product_deleted',
}

export const PRODUCT_EVENT_TOPICS = {
  [ProductEventType.CREATED]: ProductEventType.CREATED,
  [ProductEventType.UPDATED]: ProductEventType.UPDATED,
  [ProductEventType.DELETED]: ProductEventType.DELETED,
} as const;
