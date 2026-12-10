import crypto from 'node:crypto';

export interface RedactionMatch {
  category: string;
  count: number;
}

export interface RedactionResult {
  sanitized: string;
  redactionCount: number;
  matches: RedactionMatch[];
}

const SECRET_RULES: Array<{ category: string; regex: RegExp; placeholder: string }> = [
  {
    category: 'OPENAI_KEY',
    regex: /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{20,}\b/g,
    placeholder: '[REDACTED:OPENAI_KEY]',
  },
  {
    category: 'ANTHROPIC_KEY',
    regex: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g,
    placeholder: '[REDACTED:ANTHROPIC_KEY]',
  },
  {
    category: 'GOOGLE_API_KEY',
    regex: /\bAIza[0-9A-Za-z_-]{35}\b/g,
    placeholder: '[REDACTED:GOOGLE_API_KEY]',
  },
  {
    category: 'GITHUB_TOKEN',
    regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
    placeholder: '[REDACTED:GITHUB_TOKEN]',
  },
  {
    category: 'AWS_ACCESS_KEY',
    regex: /\bAKIA[0-9A-Z]{16}\b/g,
    placeholder: '[REDACTED:AWS_ACCESS_KEY]',
  },
  {
    category: 'SLACK_TOKEN',
    regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g,
    placeholder: '[REDACTED:SLACK_TOKEN]',
  },
  {
    category: 'JWT',
    regex: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    placeholder: '[REDACTED:JWT]',
  },
  {
    category: 'PRIVATE_KEY_PEM',
    regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
    placeholder: '[REDACTED:PRIVATE_KEY]',
  },
  {
    category: 'DB_URI_SECRET',
    regex: /\b(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s]+:[^@\s]+@[^\s]+/gi,
    placeholder: '[REDACTED:CONNECTION_URI]',
  },
  {
    category: 'PASSWORD_ASSIGNMENT',
    regex: /\b(password|passwd|secret_key|api_secret|recovery_code)\s*[:=]\s*["']?([^\s"']{6,})["']?/gi,
    placeholder: '$1=[REDACTED:PASSWORD]',
  },
  {
    category: 'SEED_PHRASE',
    regex: /\b(?:seed phrase|recovery phrase|mnemonic)\s*[:=-]\s*(?:[a-z]{3,10}\s+){11,23}[a-z]{3,10}\b/gi,
    placeholder: '[REDACTED:RECOVERY_PHRASE]',
  },
];

export function redactSecrets(input: string, enabled = true): RedactionResult {
  if (!enabled || !input) {
    return { sanitized: input, redactionCount: 0, matches: [] };
  }
  let sanitized = input;
  const counts = new Map<string, number>();
  let total = 0;

  for (const rule of SECRET_RULES) {
    let localCount = 0;
    sanitized = sanitized.replace(rule.regex, (...args) => {
      localCount++;
      if (rule.placeholder.includes('$1')) {
        return rule.placeholder.replace('$1', String(args[1] ?? 'secret'));
      }
      return rule.placeholder;
    });
    if (localCount > 0) {
      counts.set(rule.category, (counts.get(rule.category) ?? 0) + localCount);
      total += localCount;
    }
  }

  return {
    sanitized,
    redactionCount: total,
    matches: Array.from(counts.entries()).map(([category, count]) => ({ category, count })),
  };
}

const THIRD_PARTY_RELATIONS =
  /\b(my\s+(?:mom|mother|dad|father|brother|sister|wife|husband|partner|son|daughter|friend|colleague|aunt|uncle|grandma|grandpa)|his|her|their)\b/i;
const HEALTH_TERMS =
  /\b(diagnosis|diagnosed|biopsy|prescription|medication|dosage|mri|ct scan|blood test|chemotherapy|surgery|oncologist|cardiologist|psychiatrist|insulin|antidepressant|blood pressure|cholesterol|hospitalized|clinic visit|medical record)\b/i;

export function detectThirdPartyHealth(text: string): boolean {
  if (!text) return false;
  return THIRD_PARTY_RELATIONS.test(text) && HEALTH_TERMS.test(text);
}

export function sanitizeForOutbound(text: string): { sanitized: string; strippedCount: number } {
  let stripped = 0;
  let out = redactSecrets(text, true).sanitized;
  out = out.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, () => {
    stripped++;
    return '[EMAIL_WITHHELD]';
  });
  out = out.replace(/\b(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/g, () => {
    stripped++;
    return '[PHONE_WITHHELD]';
  });
  return { sanitized: out, strippedCount: stripped };
}

export function hashPasscode(passcode: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 32).toString('hex');
  return { hash: derived, salt };
}

export function verifyPasscode(passcode: string, expectedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(passcode, salt, 32);
  const expected = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function encryptPayload(plaintext: string, passphrase: string): string {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(passcodeNormalize(passphrase), salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    v: 1,
    alg: 'aes-256-gcm',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: enc.toString('base64'),
  });
}

export function decryptPayload(envelopeJson: string, passphrase: string): string {
  const env = JSON.parse(envelopeJson) as {
    salt: string;
    iv: string;
    tag: string;
    data: string;
  };
  const key = crypto.scryptSync(passcodeNormalize(passphrase), Buffer.from(env.salt, 'base64'), 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(env.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(env.tag, 'base64'));
  const dec = Buffer.concat([
    decipher.update(Buffer.from(env.data, 'base64')),
    decipher.final(),
  ]);
  return dec.toString('utf8');
}

function passcodeNormalize(p: string): string {
  return p.normalize('NFKC');
}
