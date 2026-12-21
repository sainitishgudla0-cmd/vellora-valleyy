export function contentSecurityPolicy(options?: { dev?: boolean; mediaHost?: string | null }): string;
export function securityHeaders(options?: { dev?: boolean }): { key: string; value: string }[];
