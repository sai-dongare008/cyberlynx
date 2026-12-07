import { z } from "zod";

export const contactFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(80, "Name must be 80 characters or fewer."),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .max(120, "Email must be 120 characters or fewer."),
  subject: z
    .string()
    .trim()
    .min(3, "Subject must be at least 3 characters.")
    .max(120, "Subject must be 120 characters or fewer."),
  message: z
    .string()
    .trim()
    .min(10, "Message must be at least 10 characters.")
    .max(2000, "Message must be 2000 characters or fewer."),
  // Honeypot field: real users leave this empty
  companyWebsite: z.string().max(200).optional().default(""),
  // Timestamp when the form rendered on client to reject instant bot posts
  formStartedAt: z.number().int().positive(),
});

export type ContactFormPayload = z.infer<typeof contactFormSchema>;

// Sliding-window in-memory rate limiter (best-effort per serverless instance;
// pair with Vercel Firewall / Upstash Redis for multi-region production enforcement)
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_REQUESTS_PER_WINDOW = 5;
const requestLog = new Map<string, number[]>();

export function checkRateLimit(identifier: string): {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const timestamps = (requestLog.get(identifier) ?? []).filter(
    (ts) => ts > windowStart
  );

  if (timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    const oldest = timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000)
    );
    requestLog.set(identifier, timestamps);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  timestamps.push(now);
  requestLog.set(identifier, timestamps);

  // Prevent unbounded growth in long-lived processes
  if (requestLog.size > 5000) {
    for (const [key, times] of requestLog.entries()) {
      if (times.every((t) => t <= windowStart)) {
        requestLog.delete(key);
      }
    }
  }

  return {
    allowed: true,
    remaining: MAX_REQUESTS_PER_WINDOW - timestamps.length,
    retryAfterSeconds: 0,
  };
}

export interface PasswordAnalysis {
  score: number; // 0 to 100
  label: "Very Weak" | "Weak" | "Fair" | "Strong" | "Fortress";
  entropyBits: number;
  crackTimeEstimate: string;
  checks: {
    length12: boolean;
    length16: boolean;
    uppercase: boolean;
    lowercase: boolean;
    numbers: boolean;
    symbols: boolean;
    noCommonPattern: boolean;
  };
  suggestions: string[];
}

const COMMON_PATTERNS = [
  "password",
  "123456",
  "qwerty",
  "admin",
  "letmein",
  "welcome",
  "iloveyou",
  "cyber",
  "passw0rd",
  "000000",
];

export function analyzePasswordStrength(password: string): PasswordAnalysis {
  if (!password) {
    return {
      score: 0,
      label: "Very Weak",
      entropyBits: 0,
      crackTimeEstimate: "Instant",
      checks: {
        length12: false,
        length16: false,
        uppercase: false,
        lowercase: false,
        numbers: false,
        symbols: false,
        noCommonPattern: true,
      },
      suggestions: ["Enter a password to evaluate entropy locally in your browser."],
    };
  }

  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const lowerPwd = password.toLowerCase();
  const hasCommonPattern =
    COMMON_PATTERNS.some((pat) => lowerPwd.includes(pat)) ||
    /(.)\1{2,}/.test(password);

  let charsetSize = 0;
  if (hasLower) charsetSize += 26;
  if (hasUpper) charsetSize += 26;
  if (hasNumber) charsetSize += 10;
  if (hasSymbol) charsetSize += 33;

  const rawEntropy = password.length * Math.log2(Math.max(charsetSize, 1));
  const penalty = hasCommonPattern ? 22 : 0;
  const entropyBits = Math.max(0, Math.round(rawEntropy - penalty));

  // Normalize roughly to 0-100 around 100 bits of effective entropy
  const score = Math.min(100, Math.max(0, Math.round((entropyBits / 96) * 100)));

  let label: PasswordAnalysis["label"] = "Very Weak";
  if (score >= 85) label = "Fortress";
  else if (score >= 65) label = "Strong";
  else if (score >= 45) label = "Fair";
  else if (score >= 25) label = "Weak";

  // Estimate offline GPU cracking time at ~10^10 guesses/sec (10 billion/sec)
  const guesses = Math.pow(2, Math.min(entropyBits, 128));
  const seconds = guesses / 1e10;
  let crackTimeEstimate = "Instant";
  if (seconds >= 3.15e10) crackTimeEstimate = "Centuries+";
  else if (seconds >= 3.15e7)
    crackTimeEstimate = `${Math.round(seconds / 3.15e7)} years`;
  else if (seconds >= 86400)
    crackTimeEstimate = `${Math.round(seconds / 86400)} days`;
  else if (seconds >= 3600)
    crackTimeEstimate = `${Math.round(seconds / 3600)} hours`;
  else if (seconds >= 60)
    crackTimeEstimate = `${Math.round(seconds / 60)} minutes`;
  else if (seconds >= 1)
    crackTimeEstimate = `${Math.round(seconds)} seconds`;

  const suggestions: string[] = [];
  if (password.length < 16)
    suggestions.push("Increase length to 16+ characters (length beats complexity).");
  if (!hasUpper || !hasLower)
    suggestions.push("Mix uppercase and lowercase characters.");
  if (!hasNumber) suggestions.push("Include unpredictable digits.");
  if (!hasSymbol) suggestions.push("Add symbols or use a 4+ random word passphrase.");
  if (hasCommonPattern)
    suggestions.push("Avoid dictionary words, sequences, or repeated characters.");

  return {
    score,
    label,
    entropyBits,
    crackTimeEstimate,
    checks: {
      length12: password.length >= 12,
      length16: password.length >= 16,
      uppercase: hasUpper,
      lowercase: hasLower,
      numbers: hasNumber,
      symbols: hasSymbol,
      noCommonPattern: !hasCommonPattern,
    },
    suggestions,
  };
}
