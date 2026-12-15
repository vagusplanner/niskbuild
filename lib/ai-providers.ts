import 'server-only';

import { canUseLocalOllama } from '@/lib/tier-access-server';
import Anthropic from '@anthropic-ai/sdk';
import { GROQ_CODE_MODEL, getGroqClient } from '@/lib/groq-client';
import { HTML_CODE_SYSTEM_PROMPT } from '@/lib/html-code-system-prompt';

let anthropic: Anthropic | null = null;

function getAnthropicClient(): Anthropic | null {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return null;
  if (!anthropic) {
    anthropic = new Anthropic({ apiKey });
  }
  return anthropic;
}

// Optional providers - only initialize if API keys exist
let openai: any = null;
let together: any = null;

// Only initialize OpenAI if API key exists
if (process.env.OPENAI_API_KEY) {
  const OpenAI = require('openai');
  openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });
}

// Only initialize Together AI if API key exists
if (process.env.TOGETHER_API_KEY) {
  const OpenAI = require('openai');
  together = new OpenAI({
    apiKey: process.env.TOGETHER_API_KEY,
    baseURL: 'https://api.together.xyz/v1',
  });
}

export type AIProvider = 'groq' | 'anthropic' | 'openai' | 'together' | 'local';

export interface AIResponse {
  success: boolean;
  code: string;
  provider: AIProvider;
  error?: string;
}

export interface UserKeyOptions {
  useOwnKeys?: boolean;
  openaiKey?: string | null;
  anthropicKey?: string | null;
}

// System prompt for code generation (shared with cloud stream + local Ollama)
// Generate with Groq (fast, cheap)
async function generateWithGroq(prompt: string): Promise<AIResponse> {
  const groq = getGroqClient();
  if (!groq) {
    return { success: false, code: '', provider: 'groq', error: 'Groq API key not configured' };
  }

  try {
    const completion = await groq.chat.completions.create({
      messages: [
        { role: 'system', content: HTML_CODE_SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      model: GROQ_CODE_MODEL,
      temperature: 0.7,
      max_tokens: 4096,
    });
    
    const code = completion.choices[0]?.message?.content || '';
    return { success: true, code, provider: 'groq' };
  } catch (error: any) {
    console.error('Groq error:', error.message);
    return { success: false, code: '', provider: 'groq', error: error.message };
  }
}

async function generateWithAnthropicKey(prompt: string, apiKey: string): Promise<AIResponse> {
  try {
    const client = new Anthropic({ apiKey });
    const message = await client.messages.create({
      model: 'claude-3-sonnet-20240229',
      max_tokens: 4096,
      temperature: 0.7,
      system: HTML_CODE_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt }],
    });
    const code = message.content[0].type === 'text' ? message.content[0].text : '';
    return { success: true, code, provider: 'anthropic' };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Anthropic error';
    return { success: false, code: '', provider: 'anthropic', error: msg };
  }
}

// Generate with Anthropic Claude (premium, high quality)
async function generateWithAnthropic(prompt: string): Promise<AIResponse> {
  if (!process.env.ANTHROPIC_API_KEY) {
    return { success: false, code: '', provider: 'anthropic', error: 'Anthropic API key not configured' };
  }
  return generateWithAnthropicKey(prompt, process.env.ANTHROPIC_API_KEY);
}

// Generate with Together AI (backup)
async function generateWithTogether(prompt: string): Promise<AIResponse> {
  if (!together) {
    return { success: false, code: '', provider: 'together', error: 'Together AI not configured' };
  }
  
  try {
    const completion = await together.chat.completions.create({
      messages: [
        { role: 'system', content: HTML_CODE_SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      model: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
      temperature: 0.7,
      max_tokens: 4096,
    });
    
    const code = completion.choices[0]?.message?.content || '';
    return { success: true, code, provider: 'together' };
  } catch (error: any) {
    console.error('Together AI error:', error.message);
    return { success: false, code: '', provider: 'together', error: error.message };
  }
}

async function generateWithOpenAIKey(prompt: string, apiKey: string): Promise<AIResponse> {
  try {
    const OpenAI = require('openai');
    const client = new OpenAI({ apiKey });
    const completion = await client.chat.completions.create({
      messages: [
        { role: 'system', content: HTML_CODE_SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      model: 'gpt-4-turbo-preview',
      temperature: 0.7,
      max_tokens: 4096,
    });
    const code = completion.choices[0]?.message?.content || '';
    return { success: true, code, provider: 'openai' };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'OpenAI error';
    return { success: false, code: '', provider: 'openai', error: msg };
  }
}

// Generate with OpenAI GPT-4 (last resort)
async function generateWithOpenAI(prompt: string): Promise<AIResponse> {
  if (!openai) {
    return { success: false, code: '', provider: 'openai', error: 'OpenAI not configured' };
  }
  if (!process.env.OPENAI_API_KEY) {
    return { success: false, code: '', provider: 'openai', error: 'OpenAI not configured' };
  }
  return generateWithOpenAIKey(prompt, process.env.OPENAI_API_KEY);
}

// Generate with Local Ollama (free, private)
async function generateWithLocal(prompt: string): Promise<AIResponse> {
  try {
    const response = await fetch('http://localhost:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'qwen2.5-coder:7b',
        prompt: `${HTML_CODE_SYSTEM_PROMPT}\n\nUser request: ${prompt}`,
        stream: false,
        max_tokens: 4096,
      }),
    });
    
    if (!response.ok) throw new Error('Ollama not running');
    
    const data = await response.json();
    return { success: true, code: data.response, provider: 'local' };
  } catch (error: any) {
    console.error('Local Ollama error:', error.message);
    return { success: false, code: '', provider: 'local', error: error.message };
  }
}

// Tier-based provider ordering (non-stream / batch generates)
export function getProviderOrder(tier: string, bypass?: boolean): AIProvider[] {
  const local = canUseLocalOllama(tier, bypass) ? (['local'] as AIProvider[]) : [];

  switch (tier) {
    case 'agency':
    case 'scale':
    case 'white_label':
    case 'team_enterprise':
    case 'sovereign':
      return ['anthropic', 'groq', 'together', ...local];
    case 'starter':
    case 'key':
    case 'creator':
    case 'basic':
    case 'pro':
      return ['groq', 'together'];
    default:
      return ['groq', 'together'];
  }
}

/**
 * Provider order for live SSE code generation — streaming-capable providers first
 * for ALL tiers (including Agency+). Non-streaming Anthropic remains a quality fallback.
 */
export function getStreamProviderOrder(tier: string, bypass?: boolean): AIProvider[] {
  const local = canUseLocalOllama(tier, bypass) ? (['local'] as AIProvider[]) : [];

  switch (tier) {
    case 'agency':
    case 'scale':
    case 'white_label':
    case 'team_enterprise':
    case 'sovereign':
      // Groq streams tokens immediately; Anthropic is quality fallback (also streamable in stream route).
      return ['groq', 'anthropic', 'together', ...local];
    case 'starter':
    case 'key':
    case 'creator':
    case 'basic':
    case 'pro':
      return ['groq', 'together', 'anthropic'];
    default:
      return ['groq', 'together'];
  }
}

async function generateWithUserKeys(
  prompt: string,
  keys: UserKeyOptions
): Promise<AIResponse | null> {
  if (!keys.useOwnKeys) return null;

  if (keys.anthropicKey?.trim()) {
    const result = await generateWithAnthropicKey(prompt, keys.anthropicKey.trim());
    if (result.success) return result;
  }
  if (keys.openaiKey?.trim()) {
    const result = await generateWithOpenAIKey(prompt, keys.openaiKey.trim());
    if (result.success) return result;
  }
  return null;
}

// Main function - tries providers based on user tier
export async function generateCode(
  prompt: string,
  userTier: string = 'free',
  userKeys?: UserKeyOptions,
  bypass?: boolean
): Promise<AIResponse> {
  const ownResult = await generateWithUserKeys(prompt, userKeys ?? {});
  if (ownResult) {
    console.log('✅ Generated with user-owned API key');
    return ownResult;
  }

  const providers = getProviderOrder(userTier, bypass);

  for (const provider of providers) {
    console.log(`🔄 [${userTier} tier] Trying ${provider}...`);
    
    let result: AIResponse;
    switch (provider) {
      case 'anthropic':
        result = await generateWithAnthropic(prompt);
        break;
      case 'groq':
        result = await generateWithGroq(prompt);
        break;
      case 'together':
        result = await generateWithTogether(prompt);
        break;
      case 'openai':
        result = await generateWithOpenAI(prompt);
        break;
      case 'local':
        result = await generateWithLocal(prompt);
        break;
      default:
        continue;
    }
    
    if (result.success) {
      console.log(`✅ [${userTier} tier] Success with ${provider}`);
      return result;
    }
  }
  
  return {
    success: false,
    code: '',
    provider: 'groq',
    error: 'All AI providers failed. Please try again later.',
  };
}

// Get status of all providers (for admin dashboard)
export async function getAIProviderStatus(): Promise<Record<AIProvider, boolean>> {
  const status = {
    groq: false,
    anthropic: false,
    openai: false,
    together: false,
    local: false,
  };
  
  const groq = getGroqClient();
  if (groq) {
    try {
      await groq.chat.completions.create({
        messages: [{ role: 'user', content: 'test' }],
        model: GROQ_CODE_MODEL,
        max_tokens: 5,
      });
      status.groq = true;
    } catch (e) {}
  }

  const anthropicClient = getAnthropicClient();
  if (anthropicClient) {
    try {
      await anthropicClient.messages.create({
        model: 'claude-3-sonnet-20240229',
        max_tokens: 5,
        messages: [{ role: 'user', content: 'test' }],
      });
      status.anthropic = true;
    } catch (e) {}
  }
  
  // Test Together AI (if initialized)
  if (together) {
    try {
      await together.chat.completions.create({
        messages: [{ role: 'user', content: 'test' }],
        model: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
        max_tokens: 5,
      });
      status.together = true;
    } catch (e) {}
  }
  
  // Test Local Ollama
  try {
    const response = await fetch('http://localhost:11434/api/tags');
    status.local = response.ok;
  } catch (e) {}
  
  return status;
}