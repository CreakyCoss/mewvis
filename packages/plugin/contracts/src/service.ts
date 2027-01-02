import { z } from "zod";
import { serviceMethodSchema, type ServiceMethod } from "./descriptor.js";

const requestId = z.string().min(1).max(128);
export const serviceRequestSchema = serviceMethodSchema.extend({ requestId, input: z.json() });

const failure = z.strictObject({
  ok: z.literal(false),
  code: z.enum([
    "DENIED",
    "REVOKED",
    "UNAVAILABLE",
    "INCOMPATIBLE",
    "INVALID_REQUEST",
    "INVALID_RESULT",
    "CANCELLED",
    "TIMEOUT",
    "FAILED",
  ]),
  message: z.string().max(512),
  retryable: z.boolean(),
});
const success = z.strictObject({ ok: z.literal(true), value: z.json() });
export const serviceResultSchema = z.discriminatedUnion("ok", [success, failure]);
export type ServiceRequest = z.infer<typeof serviceRequestSchema>;
export type ServiceResult = z.infer<typeof serviceResultSchema>;

const limits = z.strictObject({
  maxInputBytes: z.int().positive(),
  maxOutputBytes: z.int().positive(),
  timeoutMs: z.int().positive().max(2_147_483_647),
});

// Internal Server → Application Host frames. No installation, consumer or permission data crosses this boundary.
export const readBindingSchema = z.strictObject({
  applicationId: z.string().min(1).max(214),
  version: z.string(),
  method: serviceMethodSchema,
});
export const readInvocationSchema = readBindingSchema.extend({
  input: z.json(),
  resource: z.string().min(1).max(512),
  timeoutMs: limits.shape.timeoutMs,
});
export type ReadBinding = z.infer<typeof readBindingSchema>;
export type ReadInvocation = z.infer<typeof readInvocationSchema>;

export type Json = z.infer<ReturnType<typeof z.json>>;
export type ReadMethod<I extends Json, O extends Json> = ReturnType<typeof defineReadMethod<I, O>>;
export type ServiceFailure = z.infer<typeof failure>;
const encoder = new TextEncoder();
const payload = <T extends Json>(schema: z.ZodType<T, Json>, bytes: number) =>
  z
    .json()
    .refine((value) => encoder.encode(JSON.stringify(value)).byteLength <= bytes, "Payload too large")
    .pipe(schema);

// Only trusted host code defines method schemas. A package can reference a method by name.
export function defineReadMethod<I extends Json, O extends Json>(
  method: ServiceMethod,
  options: { input: z.ZodType<I, Json>; output: z.ZodType<O, Json>; limits: z.infer<typeof limits> },
) {
  const ref = Object.freeze(serviceMethodSchema.parse(method));
  const size = Object.freeze(limits.parse(options.limits));
  return Object.freeze({
    ref,
    effect: "read" as const,
    limits: size,
    request: serviceRequestSchema.extend({
      service: z.literal(ref.service),
      major: z.literal(ref.major),
      method: z.literal(ref.method),
      input: payload(options.input, size.maxInputBytes),
    }),
    result: z.discriminatedUnion("ok", [
      success.extend({ value: payload(options.output, size.maxOutputBytes) }),
      failure,
    ]),
  });
}
