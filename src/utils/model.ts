import mongoose, { type Schema } from 'mongoose';

/**
 * Reuses a compiled model across dev-server reloads, but recompiles it when the schema gained
 * fields; otherwise a long-running `npm run dev` keeps the old schema and silently drops them.
 */
export function reusableModel(name: string, schema: Schema): mongoose.Model<any> {
  const existing = mongoose.models[name];
  if (existing && Object.keys(schema.paths).every((path) => existing.schema.path(path))) return existing;
  if (existing) mongoose.deleteModel(name);
  return mongoose.model(name, schema);
}
