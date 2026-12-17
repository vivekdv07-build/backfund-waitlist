import { z } from 'zod';
import {
  AMOUNT_OPTIONS,
  BIGGEST_PROBLEM_OPTIONS,
  BUSINESS_STAGE_OPTIONS,
  DEAL_SOURCES_NOW_OPTIONS,
  FUNDING_SEARCH_NOW_OPTIONS,
  HARDEST_PART_OPTIONS,
  INVESTOR_SECTOR_OPTIONS,
  INVESTOR_STAGE_OPTIONS,
  INVESTOR_TYPE_OPTIONS,
  PRIVACY_REQUEST_TYPES,
  ROLES,
  SECTOR_OPTIONS
} from './waitlistOptions.js';

function stripUnsafeControlChars(str) {
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    const isUnsafeAscii = (code < 32 && code !== 9 && code !== 10) || code === 127;
    const isBidiOverride =
      (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069);
    if (!isUnsafeAscii && !isBidiOverride) {
      out += str[i];
    }
  }
  return out;
}

/**
 * Strips unsafe control/bidi characters and normalizes whitespace while storing plain text.
 */
export function sanitizePlainText(input, maxLength = 500) {
  if (typeof input !== 'string') return '';
  const cleaned = stripUnsafeControlChars(input.replace(/\r\n?/g, '\n'))
    .replace(/[ \t]+/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned.slice(0, maxLength);
}

/**
 * Normalizes single-line text fields (names, cities, "Other" descriptions).
 */
export function sanitizeSingleLineText(input, maxLength = 160) {
  if (typeof input !== 'string') return '';
  return sanitizePlainText(input, maxLength).replace(/\n+/g, ' ').trim();
}

export function normalizeEmail(email) {
  if (typeof email !== 'string') return '';
  return email.trim().toLowerCase();
}

function optionalSingleLine(maxLength, label) {
  return z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined || val === null) return undefined;
      const cleaned = sanitizeSingleLineText(val, maxLength + 1);
      return cleaned === '' ? undefined : cleaned;
    })
    .refine((val) => val === undefined || val.length <= maxLength, {
      message: `${label} must be ${maxLength} characters or fewer.`
    });
}

function optionalMultiLine(maxLength, label) {
  return z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined || val === null) return undefined;
      const cleaned = sanitizePlainText(val, maxLength + 1);
      return cleaned === '' ? undefined : cleaned;
    })
    .refine((val) => val === undefined || val.length <= maxLength, {
      message: `${label} must be ${maxLength} characters or fewer.`
    });
}

function optionalEnum(options, label) {
  return z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined || val === null) return undefined;
      const trimmed = val.trim();
      return trimmed === '' ? undefined : trimmed;
    })
    .refine((val) => val === undefined || options.includes(val), {
      message: `Please select a valid option for ${label}.`
    });
}

/**
 * Supports single-string or array-of-strings checkbox payloads from forms and API callers.
 */
function optionalCheckboxGroup(options, label) {
  return z
    .union([z.string(), z.array(z.string()), z.null()])
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === null || val === '') return undefined;
      const rawList = Array.isArray(val) ? val : [val];
      const normalized = [];
      for (const entry of rawList) {
        if (typeof entry !== 'string') {
          ctx.addIssue({
            code: 'custom',
            message: `Invalid selection type in ${label}.`
          });
          return z.NEVER;
        }
        const trimmed = entry.trim();
        if (trimmed === '') continue;
        if (!options.includes(trimmed)) {
          ctx.addIssue({
            code: 'custom',
            message: `Invalid option in ${label}.`
          });
          return z.NEVER;
        }
        if (!normalized.includes(trimmed)) {
          normalized.push(trimmed);
        }
      }
      return normalized.length > 0 ? normalized : undefined;
    });
}

const phoneSchema = z
  .union([z.string(), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined || val === null) return undefined;
    const cleaned = sanitizeSingleLineText(val, 30);
    return cleaned === '' ? undefined : cleaned;
  })
  .refine(
    (val) => {
      if (val === undefined) return true;
      if (val.length > 24) return false;
      if (!/^[+\d()\s-]+$/.test(val)) return false;
      const digits = val.replace(/\D/g, '');
      return digits.length >= 7 && digits.length <= 15;
    },
    {
      message: 'Please enter a valid phone number (7–15 digits) or leave it blank.'
    }
  );

export const emailSchema = z
  .string({ error: 'That email doesn’t look right. Check it and try again.' })
  .transform((val) => normalizeEmail(val))
  .refine((val) => val.length >= 3 && val.length <= 254, {
    message: 'That email doesn’t look right. Check it and try again.'
  })
  .refine((val) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val), {
    message: 'That email doesn’t look right. Check it and try again.'
  });

const consentSchema = z
  .union([z.boolean(), z.string()])
  .refine((val) => val === true || val === 'yes' || val === 'true', {
    message: 'Please tick the box to agree before joining.'
  })
  .transform(() => true);

const optionalBooleanLike = z
  .union([z.boolean(), z.string(), z.null()])
  .optional()
  .transform((val) => val === true || val === 'yes' || val === 'true');

export const waitlistPayloadSchema = z.strictObject({
  role: z.enum(ROLES, {
    error: 'Please choose whether you are a Business owner or an Investor.'
  }),
  name: z
    .string({ error: 'Please enter your name.' })
    .transform((val) => sanitizeSingleLineText(val, 121))
    .refine((val) => val.length >= 1 && val.length <= 120, {
      message: 'Please enter your name.'
    }),
  email: emailSchema,
  consent: consentSchema,
  marketing_opt_in: optionalBooleanLike,
  'bot-field': z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => (typeof val === 'string' ? val.trim() : '')),

  // Shared optional Step 2 fields
  city: optionalSingleLine(100, 'City'),
  phone: phoneSchema,
  expectations: optionalMultiLine(1000, 'Expectations'),

  // Business owner optional Step 2 fields (exact field names from v6 page)
  business_name: optionalSingleLine(120, 'Business name'),
  sector: optionalCheckboxGroup(SECTOR_OPTIONS, 'sector'),
  sector_other: optionalSingleLine(160, 'Other sector'),
  stage: optionalEnum(BUSINESS_STAGE_OPTIONS, 'stage'),
  amount_seeking: optionalEnum(AMOUNT_OPTIONS, 'amount seeking'),
  funding_search_now: optionalCheckboxGroup(
    FUNDING_SEARCH_NOW_OPTIONS,
    'how you are looking for funding right now'
  ),
  funding_search_now_other: optionalSingleLine(160, 'Other funding search'),
  hardest_part: optionalEnum(HARDEST_PART_OPTIONS, 'hardest part'),
  hardest_part_other: optionalSingleLine(160, 'Other hardest part'),

  // Investor optional Step 2 fields (exact field names from v6 page)
  investor_type: optionalCheckboxGroup(INVESTOR_TYPE_OPTIONS, 'type of investor'),
  investor_type_other: optionalSingleLine(160, 'Other investor type'),
  cheque_size: optionalCheckboxGroup(AMOUNT_OPTIONS, 'typical cheque size'),
  sectors_backed: optionalCheckboxGroup(INVESTOR_SECTOR_OPTIONS, 'sectors you back'),
  sectors_backed_other: optionalSingleLine(160, 'Other sectors backed'),
  stages_invested: optionalCheckboxGroup(INVESTOR_STAGE_OPTIONS, 'stages you invest in'),
  deal_sources_now: optionalCheckboxGroup(
    DEAL_SOURCES_NOW_OPTIONS,
    'how you find businesses to back today'
  ),
  deal_sources_now_other: optionalSingleLine(160, 'Other deal source'),
  biggest_problem: optionalEnum(BIGGEST_PROBLEM_OPTIONS, 'biggest problem'),
  biggest_problem_other: optionalSingleLine(160, 'Other biggest problem')
});

function keepOtherOnlyWhenSelected(selectedValueOrArray, otherText, otherFieldName, target) {
  const isOtherSelected = Array.isArray(selectedValueOrArray)
    ? selectedValueOrArray.includes('Other')
    : selectedValueOrArray === 'Other';

  if (isOtherSelected && otherText) {
    target[otherFieldName] = otherText;
  }
}

/**
 * Validates raw waitlist submission data, detects honeypot triggers,
 * omits "Other" text unless "Other" is selected, and keeps only fields for the submitted role.
 */
export function validateWaitlistSubmission(rawPayload) {
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    return {
      ok: false,
      isHoneypot: false,
      error: 'Please submit valid waitlist details.',
      fieldErrors: {}
    };
  }

  const parsed = waitlistPayloadSchema.safeParse(rawPayload);
  if (!parsed.success) {
    const fieldErrors = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path?.[0] ? String(issue.path[0]) : '_form';
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      ok: false,
      isHoneypot: false,
      error: 'Please check the highlighted details and try again.',
      fieldErrors
    };
  }

  const data = parsed.data;
  if (data['bot-field'] && data['bot-field'].length > 0) {
    return {
      ok: false,
      isHoneypot: true,
      error: 'Unable to process submission.',
      fieldErrors: {}
    };
  }

  const roleAnswers = {};

  if (data.role === 'Business owner') {
    if (data.business_name) roleAnswers.business_name = data.business_name;
    if (data.sector) {
      roleAnswers.sector = data.sector;
      keepOtherOnlyWhenSelected(data.sector, data.sector_other, 'sector_other', roleAnswers);
    }
    if (data.stage) roleAnswers.stage = data.stage;
    if (data.amount_seeking) roleAnswers.amount_seeking = data.amount_seeking;
    if (data.funding_search_now) {
      roleAnswers.funding_search_now = data.funding_search_now;
      keepOtherOnlyWhenSelected(
        data.funding_search_now,
        data.funding_search_now_other,
        'funding_search_now_other',
        roleAnswers
      );
    }
    if (data.hardest_part) {
      roleAnswers.hardest_part = data.hardest_part;
      keepOtherOnlyWhenSelected(
        data.hardest_part,
        data.hardest_part_other,
        'hardest_part_other',
        roleAnswers
      );
    }
  } else {
    if (data.investor_type) {
      roleAnswers.investor_type = data.investor_type;
      keepOtherOnlyWhenSelected(
        data.investor_type,
        data.investor_type_other,
        'investor_type_other',
        roleAnswers
      );
    }
    if (data.cheque_size) roleAnswers.cheque_size = data.cheque_size;
    if (data.sectors_backed) {
      roleAnswers.sectors_backed = data.sectors_backed;
      keepOtherOnlyWhenSelected(
        data.sectors_backed,
        data.sectors_backed_other,
        'sectors_backed_other',
        roleAnswers
      );
    }
    if (data.stages_invested) roleAnswers.stages_invested = data.stages_invested;
    if (data.deal_sources_now) {
      roleAnswers.deal_sources_now = data.deal_sources_now;
      keepOtherOnlyWhenSelected(
        data.deal_sources_now,
        data.deal_sources_now_other,
        'deal_sources_now_other',
        roleAnswers
      );
    }
    if (data.biggest_problem) {
      roleAnswers.biggest_problem = data.biggest_problem;
      keepOtherOnlyWhenSelected(
        data.biggest_problem,
        data.biggest_problem_other,
        'biggest_problem_other',
        roleAnswers
      );
    }
  }

  return {
    ok: true,
    isHoneypot: false,
    data: {
      role: data.role,
      name: data.name,
      email: data.email,
      consent: true,
      marketingOptIn: data.marketing_opt_in,
      city: data.city ?? null,
      phone: data.phone ?? null,
      expectations: data.expectations ?? null,
      roleAnswers
    }
  };
}

const PRIVACY_TYPE_VALUES = PRIVACY_REQUEST_TYPES.map((t) => t.value);

export const privacyRequestSchema = z.strictObject({
  requestType: z.enum(PRIVACY_TYPE_VALUES, {
    error: 'Please select a valid privacy request type.'
  }),
  fullName: z
    .string({ error: 'Please enter your full name.' })
    .transform((val) => sanitizeSingleLineText(val, 121))
    .refine((val) => val.length >= 2 && val.length <= 120, {
      message: 'Full name must be between 2 and 120 characters.'
    }),
  email: emailSchema,
  details: optionalMultiLine(1500, 'Request details'),
  'bot-field': z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => (typeof val === 'string' ? val.trim() : ''))
});

export function validatePrivacyRequest(rawPayload) {
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    return {
      ok: false,
      isHoneypot: false,
      error: 'Please submit valid request details.',
      fieldErrors: {}
    };
  }

  const parsed = privacyRequestSchema.safeParse(rawPayload);
  if (!parsed.success) {
    const fieldErrors = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path?.[0] ? String(issue.path[0]) : '_form';
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      ok: false,
      isHoneypot: false,
      error: 'Please check the highlighted details and try again.',
      fieldErrors
    };
  }

  if (parsed.data['bot-field'] && parsed.data['bot-field'].length > 0) {
    return {
      ok: false,
      isHoneypot: true,
      error: 'Unable to process submission.',
      fieldErrors: {}
    };
  }

  return {
    ok: true,
    isHoneypot: false,
    data: {
      requestType: parsed.data.requestType,
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      details: parsed.data.details ?? null
    }
  };
}
