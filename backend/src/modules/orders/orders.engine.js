import { AppError } from '../../utils/errors.js';
import { businessDateOf } from '../../utils/businessDate.js';
import { itemNotFound } from '../menu/menu.errors.js';
import { ACTOR, STATUS, assertTransition } from './orderStateMachine.js';
import { computeEta } from './eta.js';
import { priceOrder } from './pricing.js';
import { placeOrderSchema } from './orders.schemas.js';
import {
  cafeClosed,
  invalidVariant,
  itemUnavailable,
  orderCancelled,
  orderNotFound,
  variantRequired,
} from './orders.errors.js';

// The order engine: no HTTP in here. Routes (2C) call these functions.
export function createOrderEngine({ store, menuStore, settingsStore, now = () => new Date() }) {
  async function loadMenuEntry(cache, itemId) {
    if (cache.has(itemId)) return cache.get(itemId);
    const item = await menuStore.getItem(itemId);
    let entry = null;
    if (item) {
      const category = await menuStore.getCategory(item.categoryId);
      const variants = await menuStore.listVariants({ itemId });
      entry = { item, category, variants };
    }
    cache.set(itemId, entry);
    return entry;
  }

  async function resolveLines(requested) {
    const cache = new Map();
    const unavailable = [];
    const resolved = [];

    for (const line of requested) {
      const entry = await loadMenuEntry(cache, line.itemId);
      if (!entry) throw itemNotFound();
      const { item, category, variants } = entry;

      let variant = null;
      if (line.variantId) {
        variant = variants.find((v) => v.id === line.variantId) ?? null;
        if (!variant) throw invalidVariant(item.name);
      } else if (variants.length > 0) {
        throw variantRequired(item.name);
      }

      const orderable =
        item.isAvailable && category?.isActive === true && (!variant || variant.isAvailable);
      if (!orderable) {
        unavailable.push({
          itemId: item.id,
          name: item.name,
          variantLabel: variant?.label ?? null,
        });
        continue;
      }

      resolved.push({
        itemId: item.id,
        variantId: variant?.id ?? null,
        name: item.name,
        variantLabel: variant?.label ?? null,
        unitPrice: variant ? variant.price : item.price,
        gstPercent: item.gstPercent,
        isVeg: item.isVeg,
        prepTimeMinutes: item.prepTimeMinutes,
        quantity: line.quantity,
        note: line.note ?? null,
      });
    }

    if (unavailable.length > 0) throw itemUnavailable(unavailable);
    return resolved;
  }

  async function placeOrder(raw) {
    const input = placeOrderSchema.parse(raw);

    // A repeat of an earlier request returns that order, even if the cafe has closed since.
    const existing = await store.findByIdempotencyKey(input.customerId, input.idempotencyKey);
    if (existing) return { order: existing, replayed: true };

    const settings = await settingsStore.get();
    if (!settings) throw new AppError('Cafe settings are missing', 503, 'SETTINGS_MISSING');
    if (!settings.acceptingOrders) throw cafeClosed();

    const lines = await resolveLines(input.items);
    const placedAt = now();
    const businessDate = businessDateOf(placedAt);
    const priced = priceOrder(lines, { pricesIncludeGst: settings.pricesIncludeGst });
    const ordersAhead = await store.countOpenOrders(businessDate);
    const { etaMinutes, estimatedReadyAt } = computeEta({
      prepTimes: lines.map((l) => l.prepTimeMinutes),
      ordersAhead,
      avgPrepSlotMinutes: settings.avgPrepSlotMinutes,
      now: placedAt,
    });

    return store.createOrder({
      customerId: input.customerId,
      idempotencyKey: input.idempotencyKey,
      businessDate,
      pricesIncludeGst: settings.pricesIncludeGst,
      subtotal: priced.subtotal,
      gstTotal: priced.gstTotal,
      grandTotal: priced.grandTotal,
      lines: priced.lines,
      etaMinutes,
      estimatedReadyAt,
      placedAt,
    });
  }

  // actor = { type: 'customer' | 'admin' | 'system', id }
  async function changeStatus({ orderId, to, actor, reason }) {
    const order = await store.getOrder(orderId);
    if (!order) throw orderNotFound();
    if (actor.type === ACTOR.CUSTOMER && order.customerId !== actor.id) throw orderNotFound();

    const cleanReason = assertTransition({
      from: order.status,
      to,
      actorType: actor.type,
      reason,
    });
    return store.applyTransition({
      orderId,
      from: order.status,
      to,
      actorType: actor.type,
      actorId: actor.id ?? null,
      reason: cleanReason,
      at: now(),
    });
  }

  // Pay at the counter: staff marks the order paid. Safe to call twice.
  async function markPaid({ orderId, adminId }) {
    const order = await store.getOrder(orderId);
    if (!order) throw orderNotFound();
    if (order.status === STATUS.CANCELLED) throw orderCancelled();
    if (order.paymentStatus === 'paid') return order;
    return store.markPaid({ orderId, adminId, at: now() });
  }

  return { placeOrder, changeStatus, markPaid };
}
