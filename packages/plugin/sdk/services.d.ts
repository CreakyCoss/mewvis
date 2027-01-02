/** Static, read-only service method shipped in the application manifest. */
export interface ApplicationService {
  service: string;
  major: number;
  method: string;
  name: string;
  label: string;
  description: string;
  defaultEnabled?: boolean;
  audience: readonly ("application" | "host-chat")[];
  risk: "low" | "medium" | "high";
  instructions?: string;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  /** Request field identifying the resource in grants to application consumers. */
  resource?: string;
  /** Wrap an array in a named property for object-only tool transports. */
  resultKey?: string;
  /** References returned by a list can be reused only by this conversation. */
  issues?: { collection: string; field: string };
  requiresReference?: { from: string; field: string };
  limits?: {
    maxInputBytes?: number;
    maxOutputBytes?: number;
    timeoutMs?: number;
  };
}
export declare function defineServices<T extends readonly ApplicationService[]>(
  methods: T,
): T;
export declare function validateServices(
  value: unknown,
): readonly ApplicationService[];
