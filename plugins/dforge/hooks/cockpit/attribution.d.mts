export function creditIn(text: string): string | null
export function messageOf(call: { tool: string; command?: unknown; [field: string]: unknown }): { text: string; files: string[]; at: string | null } | null
export function creditWords(line: string): string
