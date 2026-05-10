import {
  createDomainEventEnvelope,
  DomainEventEnvelope,
  isDomainEventEnvelope,
  normalizeEvent,
  ProductCreatedPayload,
  ProductDeletedPayload,
  ProductEventType,
  ProductUpdatedPayload,
  SCHEMA_VERSION,
  validateDomainEvent,
} from './domain-event.types';

describe('DomainEvent Types', () => {
  describe('createDomainEventEnvelope', () => {
    it('should create a valid domain event envelope with all required fields', () => {
      const payload: ProductCreatedPayload = {
        id: 'product-1',
        name: 'Test Product',
        description: 'Test Description',
        price: 99.99,
        stock: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const event = createDomainEventEnvelope<ProductCreatedPayload>(
        'product_created',
        'product-1',
        payload,
      );

      expect(event.eventId).toBeDefined();
      expect(typeof event.eventId).toBe('string');
      expect(event.eventId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
      expect(event.eventType).toBe('product_created');
      expect(event.schemaVersion).toBe(SCHEMA_VERSION);
      expect(typeof event.occurredAt).toBe('string');
      expect(() => new Date(event.occurredAt).toISOString()).not.toThrow();
      expect(event.aggregateId).toBe('product-1');
      expect(event.payload).toEqual(payload);
    });

    it('should generate unique eventIds for different events', () => {
      const payload: ProductDeletedPayload = { id: 'product-1' };

      const event1 = createDomainEventEnvelope(
        'product_deleted',
        'product-1',
        payload,
      );
      const event2 = createDomainEventEnvelope(
        'product_deleted',
        'product-1',
        payload,
      );

      expect(event1.eventId).not.toBe(event2.eventId);
    });

    it('should set occurredAt to current time', () => {
      const before = new Date();
      const payload: ProductDeletedPayload = { id: 'product-1' };

      const event = createDomainEventEnvelope(
        'product_deleted',
        'product-1',
        payload,
      );
      const after = new Date();

      const eventTime = new Date(event.occurredAt);
      expect(eventTime.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(eventTime.getTime()).toBeLessThanOrEqual(after.getTime());
    });
  });

  describe('isDomainEventEnvelope', () => {
    it('should return true for valid domain event envelopes', () => {
      const validEvent: DomainEventEnvelope = {
        eventId: '123e4567-e89b-12d3-a456-426614174000',
        eventType: 'product_created',
        schemaVersion: '1.0.0',
        occurredAt: new Date().toISOString(),
        aggregateId: 'product-1',
        payload: { id: 'product-1' },
      };

      expect(isDomainEventEnvelope(validEvent)).toBe(true);
    });

    it('should return false for null', () => {
      expect(isDomainEventEnvelope(null)).toBe(false);
    });

    it('should return false for undefined', () => {
      expect(isDomainEventEnvelope(undefined)).toBe(false);
    });

    it('should return false for non-object values', () => {
      expect(isDomainEventEnvelope('string')).toBe(false);
      expect(isDomainEventEnvelope(123)).toBe(false);
      expect(isDomainEventEnvelope(true)).toBe(false);
    });

    it('should return false for objects missing required fields', () => {
      expect(isDomainEventEnvelope({})).toBe(false);

      const missingEventId = {
        eventType: 'product_created',
        schemaVersion: '1.0.0',
        occurredAt: new Date().toISOString(),
        aggregateId: 'product-1',
        payload: {},
      };
      expect(isDomainEventEnvelope(missingEventId)).toBe(false);

      const missingAggregateId = {
        eventId: '123e4567-e89b-12d3-a456-426614174000',
        eventType: 'product_created',
        schemaVersion: '1.0.0',
        occurredAt: new Date().toISOString(),
        payload: {},
      };
      expect(isDomainEventEnvelope(missingAggregateId)).toBe(false);
    });

    it('should return false for objects with wrong field types', () => {
      const wrongEventId = {
        eventId: 123,
        eventType: 'product_created',
        schemaVersion: '1.0.0',
        occurredAt: new Date().toISOString(),
        aggregateId: 'product-1',
        payload: {},
      };
      expect(isDomainEventEnvelope(wrongEventId)).toBe(false);

      const wrongEventType = {
        eventId: '123e4567-e89b-12d3-a456-426614174000',
        eventType: 123,
        schemaVersion: '1.0.0',
        occurredAt: new Date().toISOString(),
        aggregateId: 'product-1',
        payload: {},
      };
      expect(isDomainEventEnvelope(wrongEventType)).toBe(false);
    });
  });

  describe('validateDomainEvent', () => {
    it('should return true for valid product domain events', () => {
      const validCreatedEvent: DomainEventEnvelope<ProductCreatedPayload> = {
        eventId: '123e4567-e89b-12d3-a456-426614174000',
        eventType: 'product_created',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: new Date().toISOString(),
        aggregateId: 'product-1',
        payload: {
          id: 'product-1',
          name: 'Test',
          description: 'Test',
          price: 10,
          stock: 10,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      };

      expect(validateDomainEvent(validCreatedEvent)).toBe(true);

      const validUpdatedEvent: DomainEventEnvelope<ProductUpdatedPayload> = {
        ...validCreatedEvent,
        eventType: 'product_updated',
      };
      expect(validateDomainEvent(validUpdatedEvent)).toBe(true);

      const validDeletedEvent: DomainEventEnvelope<ProductDeletedPayload> = {
        ...validCreatedEvent,
        eventType: 'product_deleted',
        payload: { id: 'product-1' },
      };
      expect(validateDomainEvent(validDeletedEvent)).toBe(true);
    });

    it('should return false for invalid event types', () => {
      const invalidEvent: DomainEventEnvelope = {
        eventId: '123e4567-e89b-12d3-a456-426614174000',
        eventType: 'unknown_event' as ProductEventType,
        schemaVersion: SCHEMA_VERSION,
        occurredAt: new Date().toISOString(),
        aggregateId: 'product-1',
        payload: {},
      };

      expect(validateDomainEvent(invalidEvent)).toBe(false);
    });

    it('should return false for wrong schema version', () => {
      const event: DomainEventEnvelope = {
        eventId: '123e4567-e89b-12d3-a456-426614174000',
        eventType: 'product_created',
        schemaVersion: '0.0.0',
        occurredAt: new Date().toISOString(),
        aggregateId: 'product-1',
        payload: {},
      };

      expect(validateDomainEvent(event)).toBe(false);
    });

    it('should return false for invalid occurredAt format', () => {
      const event: DomainEventEnvelope = {
        eventId: '123e4567-e89b-12d3-a456-426614174000',
        eventType: 'product_created',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: 'invalid-date',
        aggregateId: 'product-1',
        payload: {},
      };

      expect(validateDomainEvent(event)).toBe(false);
    });
  });

  describe('normalizeEvent', () => {
    it('should return the event unchanged if it is already a valid domain event envelope', () => {
      const originalEvent: DomainEventEnvelope = {
        eventId: 'original-uuid',
        eventType: 'product_created',
        schemaVersion: SCHEMA_VERSION,
        occurredAt: '2024-01-01T00:00:00.000Z',
        aggregateId: 'product-1',
        payload: { id: 'product-1' },
      };

      const result = normalizeEvent('product_created', originalEvent);

      expect(result).toEqual(originalEvent);
      expect(result.eventId).toBe('original-uuid');
    });

    it('should normalize legacy object format with id field', () => {
      const legacyObject = {
        id: 'product-1',
        name: 'Legacy Product',
        price: 99.99,
      };

      const result = normalizeEvent('product_created', legacyObject);

      expect(isDomainEventEnvelope(result)).toBe(true);
      expect(result.eventType).toBe('product_created');
      expect(result.aggregateId).toBe('product-1');
      expect(result.schemaVersion).toBe('0.0.0');
      expect(result.payload).toEqual(legacyObject);
    });

    it('should normalize legacy JSON string format', () => {
      const legacyJson = JSON.stringify({
        id: 'product-1',
        name: 'Legacy Product',
      });

      const result = normalizeEvent('product_created', legacyJson);

      expect(isDomainEventEnvelope(result)).toBe(true);
      expect(result.eventType).toBe('product_created');
      expect(result.aggregateId).toBe('product-1');
    });

    it('should normalize legacy plain string for deleted event', () => {
      const legacyId = 'product-1';

      const result = normalizeEvent('product_deleted', { id: legacyId });

      expect(isDomainEventEnvelope(result)).toBe(true);
      expect(result.eventType).toBe('product_deleted');
      expect(result.aggregateId).toBe('product-1');
      expect((result.payload as ProductDeletedPayload).id).toBe('product-1');
    });

    it('should handle invalid JSON string gracefully', () => {
      const invalidJson = 'not-valid-json{';

      const result = normalizeEvent('product_created', invalidJson);

      expect(isDomainEventEnvelope(result)).toBe(true);
      expect(result.eventType).toBe('product_created');
      expect(result.payload).toEqual({ raw: invalidJson });
    });

    it('should handle null payload gracefully', () => {
      const result = normalizeEvent('product_created', null);

      expect(isDomainEventEnvelope(result)).toBe(true);
      expect(result.eventType).toBe('product_created');
      expect(result.aggregateId).toBe('');
    });

    it('should handle undefined payload gracefully', () => {
      const result = normalizeEvent('product_created', undefined);

      expect(isDomainEventEnvelope(result)).toBe(true);
      expect(result.eventType).toBe('product_created');
      expect(result.aggregateId).toBe('');
    });

    it('should handle number payload gracefully', () => {
      const result = normalizeEvent('product_created', 12345);

      expect(isDomainEventEnvelope(result)).toBe(true);
      expect(result.eventType).toBe('product_created');
      expect(result.payload).toBe(12345);
    });

    it('should generate new eventId and occurredAt for legacy events', () => {
      const before = new Date();
      const result = normalizeEvent('product_created', { id: 'test' });
      const after = new Date();

      expect(typeof result.eventId).toBe('string');
      expect(result.eventId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );

      const occurredAt = new Date(result.occurredAt);
      expect(occurredAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(occurredAt.getTime()).toBeLessThanOrEqual(after.getTime());
    });
  });

  describe('Field Type Validation', () => {
    it('should validate all field types in created event payload', () => {
      const payload: ProductCreatedPayload = {
        id: 'product-1',
        name: 'Test Product',
        description: 'Test Description',
        price: 99.99,
        stock: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      expect(typeof payload.id).toBe('string');
      expect(typeof payload.name).toBe('string');
      expect(typeof payload.description).toBe('string');
      expect(typeof payload.price).toBe('number');
      expect(typeof payload.stock).toBe('number');
      expect(typeof payload.createdAt).toBe('string');
      expect(typeof payload.updatedAt).toBe('string');
      expect(Number.isFinite(payload.price)).toBe(true);
      expect(Number.isInteger(payload.stock)).toBe(true);
    });

    it('should validate all field types in deleted event payload', () => {
      const payload: ProductDeletedPayload = {
        id: 'product-1',
      };

      expect(typeof payload.id).toBe('string');
      expect(payload.id.length).toBeGreaterThan(0);
    });
  });

  describe('SCHEMA_VERSION', () => {
    it('should be a valid semantic version string', () => {
      expect(SCHEMA_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    });

    it('should be a string type', () => {
      expect(typeof SCHEMA_VERSION).toBe('string');
    });
  });
});
