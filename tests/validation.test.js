import { describe, expect, it } from 'vitest';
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
  SECTOR_OPTIONS
} from '../shared/waitlistOptions.js';
import {
  normalizeEmail,
  sanitizePlainText,
  validatePrivacyRequest,
  validateWaitlistSubmission
} from '../shared/waitlistValidation.js';

describe('Waitlist validation and v6 allowlists', () => {
  it('accepts every exact Business owner option including curly apostrophes, en dashes, hyphens, and ₹', () => {
    expect(FUNDING_SEARCH_NOW_OPTIONS).toContain('I haven’t started yet');
    expect(AMOUNT_OPTIONS).toContain('₹50 lakh – ₹1 crore');
    expect(AMOUNT_OPTIONS).toContain('₹1–5 lakh');

    for (const sector of SECTOR_OPTIONS) {
      const res = validateWaitlistSubmission({
        role: 'Business owner',
        name: 'Asha Mehta',
        email: 'asha@example.com',
        consent: 'yes',
        sector,
        ...(sector === 'Other' ? { sector_other: 'Agritech' } : {})
      });
      expect(res.ok).toBe(true);
      expect(res.data.roleAnswers.sector).toEqual([sector]);
    }

    for (const stage of BUSINESS_STAGE_OPTIONS) {
      const res = validateWaitlistSubmission({
        role: 'Business owner',
        name: 'Asha Mehta',
        email: 'asha@example.com',
        consent: true,
        stage
      });
      expect(res.ok).toBe(true);
    }

    for (const amount of AMOUNT_OPTIONS) {
      const res = validateWaitlistSubmission({
        role: 'Business owner',
        name: 'Asha Mehta',
        email: 'asha@example.com',
        consent: true,
        amount_seeking: amount
      });
      expect(res.ok).toBe(true);
    }

    for (const searchNow of FUNDING_SEARCH_NOW_OPTIONS) {
      const res = validateWaitlistSubmission({
        role: 'Business owner',
        name: 'Asha Mehta',
        email: 'asha@example.com',
        consent: true,
        funding_search_now: searchNow,
        ...(searchNow === 'Other' ? { funding_search_now_other: 'Angel network' } : {})
      });
      expect(res.ok).toBe(true);
    }

    for (const hardest of HARDEST_PART_OPTIONS) {
      const res = validateWaitlistSubmission({
        role: 'Business owner',
        name: 'Asha Mehta',
        email: 'asha@example.com',
        consent: true,
        hardest_part: hardest,
        ...(hardest === 'Other' ? { hardest_part_other: 'Valuation expectations' } : {})
      });
      expect(res.ok).toBe(true);
    }
  });

  it('accepts every exact Investor option including curly apostrophes', () => {
    expect(DEAL_SOURCES_NOW_OPTIONS).toContain('I’m not actively looking right now');
    expect(BIGGEST_PROBLEM_OPTIONS).toContain('Too many pitches that don’t fit');

    for (const invType of INVESTOR_TYPE_OPTIONS) {
      const res = validateWaitlistSubmission({
        role: 'Investor',
        name: 'Rohan Kapoor',
        email: 'rohan@example.com',
        consent: true,
        investor_type: invType,
        ...(invType === 'Other' ? { investor_type_other: 'Operator syndicate' } : {})
      });
      expect(res.ok).toBe(true);
    }

    for (const cheque of AMOUNT_OPTIONS) {
      const res = validateWaitlistSubmission({
        role: 'Investor',
        name: 'Rohan Kapoor',
        email: 'rohan@example.com',
        consent: true,
        cheque_size: [cheque]
      });
      expect(res.ok).toBe(true);
    }

    for (const sector of INVESTOR_SECTOR_OPTIONS) {
      const res = validateWaitlistSubmission({
        role: 'Investor',
        name: 'Rohan Kapoor',
        email: 'rohan@example.com',
        consent: true,
        sectors_backed: [sector],
        ...(sector === 'Other' ? { sectors_backed_other: 'Maritime' } : {})
      });
      expect(res.ok).toBe(true);
    }

    for (const stage of INVESTOR_STAGE_OPTIONS) {
      const res = validateWaitlistSubmission({
        role: 'Investor',
        name: 'Rohan Kapoor',
        email: 'rohan@example.com',
        consent: true,
        stages_invested: [stage]
      });
      expect(res.ok).toBe(true);
    }

    for (const source of DEAL_SOURCES_NOW_OPTIONS) {
      const res = validateWaitlistSubmission({
        role: 'Investor',
        name: 'Rohan Kapoor',
        email: 'rohan@example.com',
        consent: true,
        deal_sources_now: source
      });
      expect(res.ok).toBe(true);
    }

    for (const problem of BIGGEST_PROBLEM_OPTIONS) {
      const res = validateWaitlistSubmission({
        role: 'Investor',
        name: 'Rohan Kapoor',
        email: 'rohan@example.com',
        consent: true,
        biggest_problem: problem
      });
      expect(res.ok).toBe(true);
    }
  });

  it('supports both single-string and array-of-strings checkbox payloads', () => {
    const single = validateWaitlistSubmission({
      role: 'Investor',
      name: 'Kavita Rao',
      email: 'kavita@example.com',
      consent: true,
      stages_invested: 'Seed'
    });
    expect(single.ok).toBe(true);
    expect(single.data.roleAnswers.stages_invested).toEqual(['Seed']);

    const multi = validateWaitlistSubmission({
      role: 'Investor',
      name: 'Kavita Rao',
      email: 'kavita@example.com',
      consent: true,
      stages_invested: ['Pre-seed', 'Seed', 'Pre-seed']
    });
    expect(multi.ok).toBe(true);
    expect(multi.data.roleAnswers.stages_invested).toEqual(['Pre-seed', 'Seed']);
  });

  it('filters out fields belonging to the opposite role and omits unselected "Other" text', () => {
    const res = validateWaitlistSubmission({
      role: 'Business owner',
      name: 'Nikhil Verma',
      email: 'Nikhil.Verma@Example.COM ',
      consent: true,
      stage: 'Seed',
      hardest_part: 'Getting any reply',
      hardest_part_other: 'Should be stripped',
      investor_type: 'Family office',
      cheque_size: '₹1–5 crore'
    });
    expect(res.ok).toBe(true);
    expect(res.data.email).toBe('nikhil.verma@example.com');
    expect(res.data.roleAnswers).toEqual({
      stage: 'Seed',
      hardest_part: 'Getting any reply'
    });
  });

  it('rejects unexpected keys, wrong types, missing consent, and invalid options', () => {
    const extraKey = validateWaitlistSubmission({
      role: 'Investor',
      name: 'Test User',
      email: 'test@example.com',
      consent: true,
      is_test: true
    });
    expect(extraKey.ok).toBe(false);

    const noConsent = validateWaitlistSubmission({
      role: 'Investor',
      name: 'Test User',
      email: 'test@example.com',
      consent: false
    });
    expect(noConsent.ok).toBe(false);
    expect(noConsent.fieldErrors.consent).toBeTruthy();

    const badOption = validateWaitlistSubmission({
      role: 'Investor',
      name: 'Test User',
      email: 'test@example.com',
      consent: true,
      cheque_size: '1M USD'
    });
    expect(badOption.ok).toBe(false);
    expect(badOption.fieldErrors.cheque_size).toBeTruthy();

    const wrongType = validateWaitlistSubmission({
      role: 'Investor',
      name: 12345,
      email: 'test@example.com',
      consent: true
    });
    expect(wrongType.ok).toBe(false);
  });

  it('flags honeypot submissions without accepting them', () => {
    const res = validateWaitlistSubmission({
      role: 'Business owner',
      name: 'Bot User',
      email: 'bot@example.com',
      consent: true,
      'bot-field': 'http://spam.example'
    });
    expect(res.ok).toBe(false);
    expect(res.isHoneypot).toBe(true);
  });

  it('normalizes email and strips control characters from plain text', () => {
    expect(normalizeEmail('  Founder@Matchroom.IN ')).toBe('founder@matchroom.in');
    expect(sanitizePlainText('Hello\u0000\u202E world  \n\n\n line 2', 100)).toBe(
      'Hello world\n\nline 2'
    );
  });

  it('validates privacy request payloads strictly', () => {
    const valid = validatePrivacyRequest({
      requestType: 'deletion',
      fullName: 'Priya Nair',
      email: 'PRIYA@EXAMPLE.COM',
      details: 'Please delete my waitlist record.'
    });
    expect(valid.ok).toBe(true);
    expect(valid.data.email).toBe('priya@example.com');

    const invalidType = validatePrivacyRequest({
      requestType: 'hack',
      fullName: 'Priya Nair',
      email: 'priya@example.com'
    });
    expect(invalidType.ok).toBe(false);
  });
});
