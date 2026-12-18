export type AiProviderId =
  | 'default'
  | 'openrouter'
  | 'sumopod'
  | 'maia'
  | 'nararouter'
  | 'gemini'
  | 'custom';

export interface AiProviderPreset {
  id: AiProviderId;
  name: string;
  shortLabel: string;
  description: string;
  defaultBaseUrl: string;
  defaultModel: string;
  suggestedModels: string[];
  requiresApiKey: boolean;
  requiresBaseUrl: boolean;
  apiKeyPlaceholder: string;
  baseUrlPlaceholder: string;
}

export const AI_PROVIDER_PRESETS: Record<AiProviderId, AiProviderPreset> = {
  default: {
    id: 'default',
    name: 'TokoScale Default',
    shortLabel: 'Server AI',
    description: 'Menggunakan Gemini AI bawaan server TokoScale tanpa perlu memasukkan API Key.',
    defaultBaseUrl: '',
    defaultModel: 'gemini-4-hydrogen',
    suggestedModels: ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
    requiresApiKey: false,
    requiresBaseUrl: false,
    apiKeyPlaceholder: 'Tidak diperlukan (menggunakan kunci server)',
    baseUrlPlaceholder: 'Otomatis dikelola oleh server TokoScale',
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    shortLabel: 'Multi-Model',
    description:
      'Akses GPT, Claude, Gemini, DeepSeek, dan Llama melalui endpoint OpenRouter (openrouter.ai/api/v1).',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    suggestedModels: [
      'openai/gpt-4o-mini',
      'openrouter/auto',
      'deepseek/deepseek-chat',
      'anthropic/claude-3.5-sonnet',
      'meta-llama/llama-3.3-70b-instruct',
    ],
    requiresApiKey: true,
    requiresBaseUrl: true,
    apiKeyPlaceholder: 'sk-or-v1-...',
    baseUrlPlaceholder: 'https://openrouter.ai/api/v1',
  },
  sumopod: {
    id: 'sumopod',
    name: 'Sumopod',
    shortLabel: 'Gateway AI',
    description:
      'Gateway AI kompatibel OpenAI dari Sumopod (ai.sumopod.com/v1) dengan dukungan GPT, DeepSeek, dan Claude.',
    defaultBaseUrl: 'https://ai.sumopod.com/v1',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: [
      'gpt-4o-mini',
      'gpt-4o',
      'deepseek-v3',
      'claude-3-5-sonnet',
      'gemini-2.5-flash',
    ],
    requiresApiKey: true,
    requiresBaseUrl: true,
    apiKeyPlaceholder: 'sk-...',
    baseUrlPlaceholder: 'https://ai.sumopod.com/v1',
  },
  maia: {
    id: 'maia',
    name: 'Maia Router',
    shortLabel: 'Smart Router',
    description:
      'Router multi-model dari Maia Router (api.maiarouter.ai/v1) dengan pemilihan rute otomatis maupun manual.',
    defaultBaseUrl: 'https://api.maiarouter.ai/v1',
    defaultModel: 'maia-auto',
    suggestedModels: [
      'maia-auto',
      'gpt-4o-mini',
      'claude-3.5-sonnet',
      'deepseek-chat',
      'gemini-2.5-flash',
    ],
    requiresApiKey: true,
    requiresBaseUrl: true,
    apiKeyPlaceholder: 'maia-key-... atau sk-...',
    baseUrlPlaceholder: 'https://api.maiarouter.ai/v1',
  },
  nararouter: {
    id: 'nararouter',
    name: 'NaraRouter',
    shortLabel: 'byNara Gateway',
    description:
      'Gateway multi-model NaraRouter kompatibel OpenAI (router.bynara.id/v1) dengan rute model cepat dan hemat.',
    defaultBaseUrl: 'https://router.bynara.id/v1',
    defaultModel: 'deepseek-v4.1-flash',
    suggestedModels: [
      'deepseek-v4.1-flash',
      'deepseek-v4-flash',
      'gpt-5.6-luna',
      'claude-haiku-5.5',
      'glm-5.3-flash',
    ],
    requiresApiKey: true,
    requiresBaseUrl: true,
    apiKeyPlaceholder: 'sk-nry-...',
    baseUrlPlaceholder: 'https://router.bynara.id/v1',
  },
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    shortLabel: 'Gemini API',
    description:
      'API resmi Google Gemini menggunakan API Key Anda sendiri atau endpoint proxy kompatibel Gemini/OpenAI.',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-4-hydrogen',
    suggestedModels: [
      'gemini-4-hydrogen',
      'gemini-3.1-flash-lite',
      'gemini-2.5-flash',
      'gemini-2.5-pro',
    ],
    requiresApiKey: false,
    requiresBaseUrl: false,
    apiKeyPlaceholder: 'AIzaSy... (kosongkan untuk pakai key bawaan server)',
    baseUrlPlaceholder: 'https://generativelanguage.googleapis.com/v1beta',
  },
  custom: {
    id: 'custom',
    name: 'Custom Proxy',
    shortLabel: 'Endpoint Kustom',
    description:
      'Hubungkan OpenAI, Groq, LiteLLM, NewAPI, OneAPI, atau reverse proxy AI Anda sendiri.',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: [
      'gpt-4o-mini',
      'gpt-4o',
      'deepseek-chat',
      'llama-3.3-70b-versatile',
      'qwen-2.5-72b-instruct',
    ],
    requiresApiKey: true,
    requiresBaseUrl: true,
    apiKeyPlaceholder: 'sk-... atau token bearer proxy Anda',
    baseUrlPlaceholder: 'https://proxy-anda.com/v1',
  },
};

export const AI_PROVIDER_LIST: AiProviderPreset[] = [
  AI_PROVIDER_PRESETS.default,
  AI_PROVIDER_PRESETS.openrouter,
  AI_PROVIDER_PRESETS.sumopod,
  AI_PROVIDER_PRESETS.maia,
  AI_PROVIDER_PRESETS.nararouter,
  AI_PROVIDER_PRESETS.gemini,
  AI_PROVIDER_PRESETS.custom,
];

export function isValidAiProviderId(value: unknown): value is AiProviderId {
  return (
    value === 'default' ||
    value === 'openrouter' ||
    value === 'sumopod' ||
    value === 'maia' ||
    value === 'nararouter' ||
    value === 'gemini' ||
    value === 'custom'
  );
}
