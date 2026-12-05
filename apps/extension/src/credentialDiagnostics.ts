import { KEY_REMOVE, KEY_SAVE, KEY_STATUS, KEY_VALIDATE } from './extensionMessages';

export function isCredentialOperation(type: unknown): type is typeof KEY_REMOVE | typeof KEY_SAVE | typeof KEY_STATUS | typeof KEY_VALIDATE {
  return type === KEY_REMOVE || type === KEY_SAVE || type === KEY_STATUS || type === KEY_VALIDATE;
}

// Log only an allowlisted error category. Browser error messages can contain request details.
export function diagnosticErrorKind(cause: unknown): string {
  if (cause instanceof DOMException && ['QuotaExceededError', 'NotAllowedError', 'InvalidStateError'].includes(cause.name)) return cause.name;
  if (cause instanceof TypeError) return 'TypeError';
  if (cause instanceof Error) return 'Error';
  return 'unexpected';
}
