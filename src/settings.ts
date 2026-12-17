export interface PluginContext {
  getSecret(key: string, defaultValue?: string): Promise<string>;
  setSecret(key: string, value: string): Promise<void>;
  deleteSecret(key: string): Promise<void>;
}

export interface SettingItem {
  key: string;
  text: string;
  info?: string;
  value?: unknown;
  valueText?: (value: unknown) => string;
  prompt?: string;
  promptType?: string;
  promptOptions?: Record<string, unknown>;
  category?: string;
}

export interface PluginSettings {
  list: SettingItem[];
  cb: (key: string, value: unknown) => void | Promise<void>;
}

export const ENV_SETTING_KEYS = [
  'OPENAI_API_KEY',
  'CODEX_API_KEY',
  'CODEX_ACCESS_TOKEN',
  'OPENAI_BASE_URL',
  'OPENAI_ORG_ID',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
  'AWS_REGION',
  'GOOGLE_APPLICATION_CREDENTIALS',
  'CUSTOM_ENV_1',
  'CUSTOM_ENV_2',
  'CUSTOM_ENV_3',
] as const;

const SECRET_KEYS = new Set<string>([
  'OPENAI_API_KEY',
  'CODEX_API_KEY',
  'CODEX_ACCESS_TOKEN',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
  'CUSTOM_ENV_1',
  'CUSTOM_ENV_2',
  'CUSTOM_ENV_3',
]);

const DESCRIPTIONS: Record<string, string> = {
  OPENAI_API_KEY: 'OpenAI API key. Stored encrypted; leave blank to clear.',
  CODEX_API_KEY: 'API key for non-interactive Codex processes. Stored encrypted.',
  CODEX_ACCESS_TOKEN: 'Codex/ChatGPT access token for trusted automation. Stored encrypted.',
  OPENAI_BASE_URL: 'Optional compatible API base URL.',
  OPENAI_ORG_ID: 'Optional OpenAI organization ID.',
  AWS_ACCESS_KEY_ID: 'AWS access key ID for Amazon Bedrock.',
  AWS_SECRET_ACCESS_KEY: 'AWS secret access key. Stored encrypted.',
  AWS_SESSION_TOKEN: 'Optional AWS session token. Stored encrypted.',
  AWS_REGION: 'AWS region used by Bedrock, for example us-east-1.',
  GOOGLE_APPLICATION_CREDENTIALS: 'Path to a Google service-account JSON file inside the terminal.',
  CUSTOM_ENV_1: 'Extra environment variable as NAME=value. Stored encrypted.',
  CUSTOM_ENV_2: 'Extra environment variable as NAME=value. Stored encrypted.',
  CUSTOM_ENV_3: 'Extra environment variable as NAME=value. Stored encrypted.',
};

const LABELS: Record<string, string> = {
  OPENAI_API_KEY: 'OpenAI API Key',
  CODEX_API_KEY: 'Codex API Key',
  CODEX_ACCESS_TOKEN: 'Codex Access Token',
  OPENAI_BASE_URL: 'OpenAI Base URL',
  OPENAI_ORG_ID: 'OpenAI Organization ID',
  AWS_ACCESS_KEY_ID: 'AWS Access Key ID',
  AWS_SECRET_ACCESS_KEY: 'AWS Secret Access Key',
  AWS_SESSION_TOKEN: 'AWS Session Token',
  AWS_REGION: 'AWS Region',
  GOOGLE_APPLICATION_CREDENTIALS: 'Google Credentials Path',
  CUSTOM_ENV_1: 'Custom Environment 1',
  CUSTOM_ENV_2: 'Custom Environment 2',
  CUSTOM_ENV_3: 'Custom Environment 3',
};

function displayValue(key: string, value: unknown): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return 'Not set';
  if (SECRET_KEYS.has(key)) return '•••••• (saved)';
  return text.length > 30 ? `${text.slice(0, 30)}…` : text;
}

export function createSettingsList(): SettingItem[] {
  return ENV_SETTING_KEYS.map((key) => ({
    key,
    text: LABELS[key],
    info: DESCRIPTIONS[key],
    value: '',
    valueText: (value) => displayValue(key, value),
    prompt: LABELS[key],
    promptType: SECRET_KEYS.has(key) ? 'password' : 'text',
    promptOptions: { required: false, placeholder: 'Leave blank to clear' },
    category: key.startsWith('AWS') ? 'Amazon Bedrock'
      : key.startsWith('GOOGLE') ? 'Google Vertex'
      : key.startsWith('CUSTOM') ? 'Custom'
      : 'OpenAI',
  }));
}

export function quoteShell(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function parseCustomEnv(value: string): { name: string; value: string } | null {
  const match = value.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
  if (!match) return null;
  return { name: match[1], value: match[2] };
}

export async function getEnvironmentLines(ctx: PluginContext | null): Promise<string[]> {
  if (!ctx) return [];
  const lines: string[] = [];
  for (const key of ENV_SETTING_KEYS) {
    let value = '';
    try {
      value = String(await ctx.getSecret(key, '') ?? '').trim();
    } catch {
      value = '';
    }
    if (!value) continue;
    if (key.startsWith('CUSTOM_ENV_')) {
      const parsed = parseCustomEnv(value);
      if (parsed) lines.push(`export ${parsed.name}=${quoteShell(parsed.value)}`);
      continue;
    }
    lines.push(`export ${key}=${quoteShell(value)}`);
  }
  return lines;
}

export async function saveSetting(ctx: PluginContext | null, key: string, value: unknown): Promise<boolean> {
  if (!ctx) return false;
  const text = typeof value === 'string' ? value.trim() : '';
  try {
    if (text) await ctx.setSecret(key, text);
    else await ctx.deleteSecret(key);
    return true;
  } catch {
    return false;
  }
}
