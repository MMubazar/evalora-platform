import type { Schema } from 'mongoose';

/**
 * toJSON hygiene: expose `id` instead of `_id`, drop `__v`, and remove any field listed in
 * `hidden`. Applied to every schema so secrets can't leak through accidental serialization.
 */
export function applyJsonHygiene(schema: Schema, hidden: string[] = []): void {
  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform: (_doc: unknown, ret: Record<string, unknown>) => {
      ret.id = String(ret._id);
      delete ret._id;
      for (const field of hidden) delete ret[field];
      return ret;
    },
  });
}

type QueryWithDeleted = { getOptions(): { withDeleted?: boolean }; getFilter(): Record<string, unknown>; where(f: Record<string, unknown>): unknown };

/**
 * Soft delete: documents carry `deletedAt`. Find queries exclude soft-deleted docs unless
 * `{ withDeleted: true }` is passed in query options or the filter explicitly mentions `deletedAt`.
 */
export function softDeletePlugin(schema: Schema): void {
  schema.add({ deletedAt: { type: Date, default: null } });
  const hook = function (this: QueryWithDeleted) {
    if (this.getOptions().withDeleted) return;
    if ('deletedAt' in this.getFilter()) return;
    this.where({ deletedAt: null });
  };
  for (const op of ['find', 'findOne', 'countDocuments', 'findOneAndUpdate', 'updateOne', 'updateMany'] as const) {
    schema.pre(op, hook);
  }
}
