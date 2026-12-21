import { useEffect, useRef, useState } from 'react';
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
  MIN_BEFORE_BY_ROLE,
  SECTOR_OPTIONS
} from '../../shared/waitlistOptions.js';
import MultiSelectDropdown from './MultiSelectDropdown.jsx';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const INITIAL_STATE = {
  name: '',
  email: '',
  consent: false,
  ageConfirmed: false,
  marketing_opt_in: false,
  'bot-field': '',
  city: '',
  phone: '',
  business_name: '',
  sector: [],
  sector_other: '',
  stage: '',
  amount_seeking: '',
  funding_search_now: [],
  funding_search_now_other: '',
  hardest_part: '',
  hardest_part_other: '',
  investor_type: [],
  investor_type_other: '',
  cheque_size: [],
  sectors_backed: [],
  sectors_backed_other: '',
  stages_invested: [],
  deal_sources_now: [],
  deal_sources_now_other: '',
  biggest_problem: '',
  biggest_problem_other: '',
  expectations: ''
};

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export default function WaitlistForm({ role, onRoleChange, step, onStepChange }) {
  const [form, setForm] = useState(INITIAL_STATE);
  const [errors, setErrors] = useState({ name: '', email: '', consent: '', ageConfirmed: '' });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [successData, setSuccessData] = useState(() =>
    new URLSearchParams(window.location.search).get('joined') === '1'
      ? { returning: true, before: null }
      : null
  );

  const cardRef = useRef(null);
  const nameRef = useRef(null);
  const emailRef = useRef(null);
  const consentRef = useRef(null);
  const ageRef = useRef(null);
  const cityRef = useRef(null);
  const successRef = useRef(null);
  const welcomeDialogRef = useRef(null);
  const [showWelcome, setShowWelcome] = useState(false);

  useEffect(() => {
    const dialog = welcomeDialogRef.current;
    if (showWelcome && dialog && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
  }, [showWelcome]);

  const isInvestor = role === 'Investor';

  function scrollCardAndFocus(targetRef) {
    if (typeof cardRef.current?.scrollIntoView === 'function') {
      cardRef.current.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'start'
      });
    }
    setTimeout(() => {
      try {
        targetRef.current?.focus({ preventScroll: true });
      } catch {
        targetRef.current?.focus();
      }
    }, 250);
  }

  function updateField(fieldName, value) {
    setForm((prev) => {
      const next = { ...prev, [fieldName]: value };
      if (fieldName === 'hardest_part' && value !== 'Other') next.hardest_part_other = '';
      if (fieldName === 'biggest_problem' && value !== 'Other') next.biggest_problem_other = '';
      return next;
    });
    if (fieldName === 'name' || fieldName === 'email' || fieldName === 'consent' || fieldName === 'ageConfirmed') {
      setErrors((prev) => ({ ...prev, [fieldName]: '' }));
    }
    if (submitError) setSubmitError('');
  }

  function toggleMulti(fieldName, option, otherFieldName) {
    setForm((prev) => {
      const list = prev[fieldName] || [];
      const nextList = list.includes(option)
        ? list.filter((v) => v !== option)
        : [...list, option];
      const next = { ...prev, [fieldName]: nextList };
      if (otherFieldName && !nextList.includes('Other')) {
        next[otherFieldName] = '';
      }
      return next;
    });
    if (submitError) setSubmitError('');
  }

  function validateStep1() {
    const nextErr = { name: '', email: '', consent: '', ageConfirmed: '' };
    let firstBadRef = null;

    if (!form.name.trim()) {
      nextErr.name = 'Please enter your name.';
      firstBadRef = firstBadRef || nameRef;
    }
    if (!EMAIL_RE.test(form.email.trim())) {
      nextErr.email = 'That email doesn’t look right. Check it and try again.';
      firstBadRef = firstBadRef || emailRef;
    }
    if (!form.consent) {
      nextErr.consent = 'Please tick the box to agree before joining.';
      firstBadRef = firstBadRef || consentRef;
    }

    if (!form.ageConfirmed) {
      nextErr.ageConfirmed = 'Please confirm that you’re 18 or older and based in India.';
      firstBadRef = firstBadRef || ageRef;
    }

    setErrors(nextErr);
    if (firstBadRef) {
      firstBadRef.current?.focus();
      return false;
    }
    return true;
  }

  function handleContinue() {
    if (!validateStep1()) return;
    setSubmitError('');
    onStepChange(2);
    scrollCardAndFocus(cityRef);
  }

  function handleBack() {
    setSubmitError('');
    onStepChange(1);
    scrollCardAndFocus(nameRef);
  }

  function buildPayload(includeStep2) {
    const payload = {
      role,
      name: form.name,
      email: form.email,
      consent: form.consent && form.ageConfirmed,
      marketing_opt_in: form.marketing_opt_in,
      'bot-field': form['bot-field']
    };

    if (!includeStep2) {
      return payload;
    }

    payload.city = form.city;
    payload.phone = form.phone;
    payload.expectations = form.expectations;

    if (!isInvestor) {
      payload.business_name = form.business_name;
      payload.sector = form.sector;
      if (form.sector.includes('Other')) {
        payload.sector_other = form.sector_other;
      }
      payload.stage = form.stage;
      payload.amount_seeking = form.amount_seeking;
      payload.funding_search_now = form.funding_search_now;
      if (form.funding_search_now.includes('Other')) {
        payload.funding_search_now_other = form.funding_search_now_other;
      }
      payload.hardest_part = form.hardest_part;
      if (form.hardest_part === 'Other') {
        payload.hardest_part_other = form.hardest_part_other;
      }
    } else {
      payload.investor_type = form.investor_type;
      if (form.investor_type.includes('Other')) {
        payload.investor_type_other = form.investor_type_other;
      }
      payload.cheque_size = form.cheque_size;
      payload.sectors_backed = form.sectors_backed;
      if (form.sectors_backed.includes('Other')) {
        payload.sectors_backed_other = form.sectors_backed_other;
      }
      payload.stages_invested = form.stages_invested;
      payload.deal_sources_now = form.deal_sources_now;
      if (form.deal_sources_now.includes('Other')) {
        payload.deal_sources_now_other = form.deal_sources_now_other;
      }
      payload.biggest_problem = form.biggest_problem;
      if (form.biggest_problem === 'Other') {
        payload.biggest_problem_other = form.biggest_problem_other;
      }
    }

    return payload;
  }

  async function submitForm(includeStep2) {
    if (submitting) return;
    if (!validateStep1()) {
      onStepChange(1);
      return;
    }

    const joinedRole = role;
    setSubmitting(true);
    setSubmitError('');

    try {
      const response = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload(includeStep2))
      });

      if (!response.ok) {
        throw new Error('bad response');
      }

      const data = await response.json();
      setSuccessData({
        role: joinedRole,
        email: form.email.trim(),
        before: typeof data?.before === 'number' ? Math.floor(data.before) : null
      });
      setShowWelcome(true);
      const joinedUrl = new URL(window.location.href);
      joinedUrl.searchParams.set('joined', '1');
      joinedUrl.hash = 'join';
      window.history.replaceState(window.history.state, '', joinedUrl);


    } catch {
      setSubmitError(
        'Something went wrong and your details weren’t saved. Please check your connection and try again. What you entered is still here.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    if (step === 1) {
      handleContinue();
    } else {
      submitForm(true);
    }
  }

  const welcomeCount = successData?.before;
  const welcomeRole = successData?.role === 'Investor' ? 'investor' : 'business owner';
  const welcomeMessage = typeof welcomeCount === 'number' && Number.isFinite(welcomeCount) && welcomeCount >= 0
    ? welcomeCount + ' ' + welcomeRole + (welcomeCount === 1 ? '' : 's') + ' joined the waitlist before you.'
    : 'Your waitlist registration is complete.';

  let countMessage = '';
  if (
    successData &&
    successData.before !== null &&
    successData.before >= MIN_BEFORE_BY_ROLE[successData.role]
  ) {
    const n = successData.before;
    const who =
      successData.role === 'Investor'
        ? n === 1
          ? 'investor'
          : 'investors'
        : n === 1
          ? 'business owner'
          : 'business owners';
    countMessage = `${n} ${who} joined the waitlist before you.`;
  }

  return (
    <div className="form" id="form-card" ref={cardRef}>
      {!successData && (
        <div className="prog" id="prog">
          <p className="prog-label" id="prog-label">
            {step === 1 ? 'Step 1 of 2 · Your details' : 'Step 2 of 2 · Optional details'}
          </p>
          <div className="prog-bars" aria-hidden="true">
            <span className="on" id="seg1" />
            <span className={step === 2 ? 'on' : ''} id="seg2" />
          </div>
        </div>
      )}

      <form
        name="waitlist"
        method="POST"
        id="wl-form"
        noValidate
        hidden={Boolean(successData)}
        onSubmit={handleFormSubmit}
      >
        <p className="hp" aria-hidden="true">
          <label>
            Leave this empty:{' '}
            <input
              name="bot-field"
              tabIndex={-1}
              autoComplete="off"
              value={form['bot-field']}
              onChange={(e) => updateField('bot-field', e.target.value)}
            />
          </label>
        </p>

        {/* STEP 1 */}
        <div id="pane-1" hidden={step !== 1}>
          <div className="roles" role="radiogroup" aria-label="I am a">
            <label>
              <input
                type="radio"
                name="role"
                value="Business owner"
                checked={role === 'Business owner'}
                onChange={() => onRoleChange('Business owner')}
              />
              <strong>Business owner</strong>
              <small>I’m looking for funding</small>
            </label>
            <label>
              <input
                type="radio"
                name="role"
                value="Investor"
                checked={role === 'Investor'}
                onChange={() => onRoleChange('Investor')}
              />
              <strong>Investor</strong>
              <small>I’m looking to invest</small>
            </label>
          </div>

          <div className="row">
            <div className="field">
              <label htmlFor="name">Full name</label>
              <input
                ref={nameRef}
                type="text"
                id="name"
                name="name"
                autoComplete="name"
                required
                aria-describedby="name-err"
                aria-invalid={errors.name ? 'true' : undefined}
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
              />
              <p className="err" id="name-err" hidden={!errors.name}>
                {errors.name}
              </p>
            </div>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                ref={emailRef}
                type="email"
                id="email"
                name="email"
                autoComplete="email"
                required
                aria-describedby="email-err"
                aria-invalid={errors.email ? 'true' : undefined}
                value={form.email}
                onChange={(e) => updateField('email', e.target.value)}
              />
              <p className="err" id="email-err" hidden={!errors.email}>
                {errors.email}
              </p>
            </div>
          </div>

          <div className="consent">
            <div className="check">
              <input
                ref={consentRef}
                type="checkbox"
                id="consent"
                name="consent"
                value="yes"
                required
                aria-describedby="consent-err"
                aria-invalid={errors.consent ? 'true' : undefined}
                checked={form.consent}
                onChange={(e) => updateField('consent', e.target.checked)}
              />
              <label htmlFor="consent">
                I agree to Backfund storing the details I submit so it can add me to the waitlist,
                contact me about the waitlist and launch, and use my answers to understand what
                business owners and investors need. Joining doesn’t share my details with any other
                user.
              </label>
            </div>
            <p className="err" id="consent-err" hidden={!errors.consent}>
              {errors.consent}
            </p>

            <div className="check" style={{ marginTop: 12 }}>
              <input
                ref={ageRef}
                type="checkbox"
                id="ageConfirmed"
                name="ageConfirmed"
                required
                aria-describedby="age-err"
                aria-invalid={errors.ageConfirmed ? 'true' : undefined}
                checked={form.ageConfirmed}
                onChange={(e) => updateField('ageConfirmed', e.target.checked)}
              />
              <label htmlFor="ageConfirmed">
                I’m 18 or older and based in India. I’ve read the{' '}
                <a href="privacy.html" target="_blank" rel="noopener">
                  Privacy Policy
                </a>{' '}
                and{' '}
                <a href="terms.html" target="_blank" rel="noopener">
                  Terms of Use
                </a>
                .
              </label>
            </div>
            <p className="err" id="age-err" hidden={!errors.ageConfirmed}>
              {errors.ageConfirmed}
            </p>

            <div className="check" style={{ marginTop: 12 }}>
              <input
                type="checkbox"
                id="marketing_opt_in"
                name="marketing_opt_in"
                value="yes"
                checked={form.marketing_opt_in}
                onChange={(e) => updateField('marketing_opt_in', e.target.checked)}
              />
              <label htmlFor="marketing_opt_in">
                (Optional) Send me occasional Backfund product updates and newsletters. I can
                unsubscribe at any time.
              </label>
            </div>
          </div>

          <button
            className="btn full js-only"
            type="button"
            id="next-btn"
            onClick={handleContinue}
          >
            Continue
          </button>
          <p className="step-foot js-only">Next: a few optional questions. You can skip them.</p>
        </div>

        {/* STEP 2 */}
        <div id="pane-2" hidden={step !== 2}>
          <div className="pane-note">
            <p>
              <strong>Everything on this page is optional.</strong>
            </p>
            <p className="js-only" style={{ marginTop: 2 }}>
              Short on time?{' '}
              <button
                className="linkbtn"
                type="button"
                id="skip-btn"
                disabled={submitting}
                style={{ padding: 0, minHeight: 0, display: 'inline' }}
                onClick={() => submitForm(false)}
              >
                Join without these details
              </button>
            </p>
          </div>

          <div className="row">
            <div className="field">
              <label htmlFor="city">City</label>
              <input
                ref={cityRef}
                type="text"
                id="city"
                name="city"
                autoComplete="address-level2"
                value={form.city}
                onChange={(e) => updateField('city', e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="phone">Phone</label>
              <input
                type="tel"
                id="phone"
                name="phone"
                autoComplete="tel"
                value={form.phone}
                onChange={(e) => updateField('phone', e.target.value)}
              />
            </div>
          </div>

          <div id="biz-fields" className={isInvestor ? 'hidden' : undefined}>
            <div className="field">
              <label htmlFor="bizname">Business name</label>
              <input
                type="text"
                id="bizname"
                name="business_name"
                disabled={isInvestor}
                value={form.business_name}
                onChange={(e) => updateField('business_name', e.target.value)}
              />
            </div>

            <div className="row">
              <div className="field">
                <span className="lbl" id="sector-l">
                  Sector
                </span>
                <MultiSelectDropdown
                  id="sector"
                  labelId="sector-l"
                  name="sector"
                  options={SECTOR_OPTIONS}
                  selected={form.sector}
                  disabled={isInvestor}
                  onToggle={(opt) => toggleMulti('sector', opt, 'sector_other')}
                  otherInput={
                    <div
                      className={
                        !isInvestor && form.sector.includes('Other') ? 'other' : 'other hidden'
                      }
                      id="sector-other"
                    >
                      <input
                        type="text"
                        id="sector-other-input"
                        name="sector_other"
                        placeholder="Please tell us which"
                        aria-label="Sector: your answer"
                        disabled={isInvestor || !form.sector.includes('Other')}
                        value={form.sector_other}
                        onChange={(e) => updateField('sector_other', e.target.value)}
                      />
                    </div>
                  }
                />
              </div>

              <div className="field">
                <label htmlFor="stage">Stage</label>
                <select
                  id="stage"
                  name="stage"
                  disabled={isInvestor}
                  value={form.stage}
                  onChange={(e) => updateField('stage', e.target.value)}
                >
                  <option value="">Choose one</option>
                  {BUSINESS_STAGE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="amount">How much are you looking to raise?</label>
              <select
                id="amount"
                name="amount_seeking"
                disabled={isInvestor}
                value={form.amount_seeking}
                onChange={(e) => updateField('amount_seeking', e.target.value)}
              >
                <option value="">Choose one</option>
                {AMOUNT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="opt-head">
              A few quick questions<span>optional</span>
            </div>

            <div className="field">
              <span className="lbl" id="bf-l">
                How are you looking for funding right now?
              </span>
              <MultiSelectDropdown
                id="bf"
                labelId="bf-l"
                name="funding_search_now"
                options={FUNDING_SEARCH_NOW_OPTIONS}
                selected={form.funding_search_now}
                disabled={isInvestor}
                onToggle={(opt) =>
                  toggleMulti('funding_search_now', opt, 'funding_search_now_other')
                }
                otherInput={
                  <div
                    className={
                      !isInvestor && form.funding_search_now.includes('Other')
                        ? 'other'
                        : 'other hidden'
                    }
                    id="bf-other"
                  >
                    <input
                      type="text"
                      id="bf-other-input"
                      name="funding_search_now_other"
                      placeholder="Please tell us which"
                      aria-label="How are you looking for funding right now?: your answer"
                      disabled={isInvestor || !form.funding_search_now.includes('Other')}
                      value={form.funding_search_now_other}
                      onChange={(e) => updateField('funding_search_now_other', e.target.value)}
                    />
                  </div>
                }
              />
            </div>

            <div className="field">
              <label htmlFor="bhard">What has been the hardest part?</label>
              <select
                id="bhard"
                name="hardest_part"
                disabled={isInvestor}
                value={form.hardest_part}
                onChange={(e) => updateField('hardest_part', e.target.value)}
              >
                <option value="">Choose one</option>
                {HARDEST_PART_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <div
                className={
                  !isInvestor && form.hardest_part === 'Other' ? 'other' : 'other hidden'
                }
                id="bhard-other"
              >
                <input
                  type="text"
                  id="bhard-other-input"
                  name="hardest_part_other"
                  placeholder="Please tell us which"
                  aria-label="What has been the hardest part?: your answer"
                  disabled={isInvestor || form.hardest_part !== 'Other'}
                  value={form.hardest_part_other}
                  onChange={(e) => updateField('hardest_part_other', e.target.value)}
                />
              </div>
            </div>
          </div>

          <div id="inv-fields" className={!isInvestor ? 'hidden' : undefined}>
            <div className="row">
              <div className="field">
                <span className="lbl" id="invtype-l">
                  Type of investor
                </span>
                <MultiSelectDropdown
                  id="invtype"
                  labelId="invtype-l"
                  name="investor_type"
                  options={INVESTOR_TYPE_OPTIONS}
                  selected={form.investor_type}
                  disabled={!isInvestor}
                  onToggle={(opt) => toggleMulti('investor_type', opt, 'investor_type_other')}
                  otherInput={
                    <div
                      className={
                        isInvestor && form.investor_type.includes('Other')
                          ? 'other'
                          : 'other hidden'
                      }
                      id="invtype-other"
                    >
                      <input
                        type="text"
                        id="invtype-other-input"
                        name="investor_type_other"
                        placeholder="Please tell us which"
                        aria-label="Type of investor: your answer"
                        disabled={!isInvestor || !form.investor_type.includes('Other')}
                        value={form.investor_type_other}
                        onChange={(e) => updateField('investor_type_other', e.target.value)}
                      />
                    </div>
                  }
                />
              </div>

              <div className="field">
                <span className="lbl" id="cheque-l">
                  Typical cheque size
                </span>
                <MultiSelectDropdown
                  id="cheque"
                  labelId="cheque-l"
                  name="cheque_size"
                  options={AMOUNT_OPTIONS}
                  selected={form.cheque_size}
                  disabled={!isInvestor}
                  onToggle={(opt) => toggleMulti('cheque_size', opt)}
                />
              </div>
            </div>

            <div className="row">
              <div className="field">
                <span className="lbl" id="invsectors-l">
                  Sectors you back
                </span>
                <MultiSelectDropdown
                  id="invsectors"
                  labelId="invsectors-l"
                  name="sectors_backed"
                  options={INVESTOR_SECTOR_OPTIONS}
                  selected={form.sectors_backed}
                  disabled={!isInvestor}
                  onToggle={(opt) => toggleMulti('sectors_backed', opt, 'sectors_backed_other')}
                  otherInput={
                    <div
                      className={
                        isInvestor && form.sectors_backed.includes('Other')
                          ? 'other'
                          : 'other hidden'
                      }
                      id="invsectors-other"
                    >
                      <input
                        type="text"
                        id="invsectors-other-input"
                        name="sectors_backed_other"
                        placeholder="Please tell us which"
                        aria-label="Sectors you back: your answer"
                        disabled={!isInvestor || !form.sectors_backed.includes('Other')}
                        value={form.sectors_backed_other}
                        onChange={(e) => updateField('sectors_backed_other', e.target.value)}
                      />
                    </div>
                  }
                />
              </div>

              <div className="field">
                <span className="lbl" id="invstages-l">
                  Stages you invest in
                </span>
                <MultiSelectDropdown
                  id="invstages"
                  labelId="invstages-l"
                  name="stages_invested"
                  options={INVESTOR_STAGE_OPTIONS}
                  selected={form.stages_invested}
                  disabled={!isInvestor}
                  onToggle={(opt) => toggleMulti('stages_invested', opt)}
                />
              </div>
            </div>

            <div className="opt-head">
              A few quick questions<span>optional</span>
            </div>

            <div className="field">
              <span className="lbl" id="if-l">
                How do you find businesses to back today?
              </span>
              <MultiSelectDropdown
                id="if"
                labelId="if-l"
                name="deal_sources_now"
                options={DEAL_SOURCES_NOW_OPTIONS}
                selected={form.deal_sources_now}
                disabled={!isInvestor}
                onToggle={(opt) => toggleMulti('deal_sources_now', opt, 'deal_sources_now_other')}
                otherInput={
                  <div
                    className={
                      isInvestor && form.deal_sources_now.includes('Other')
                        ? 'other'
                        : 'other hidden'
                    }
                    id="if-other"
                  >
                    <input
                      type="text"
                      id="if-other-input"
                      name="deal_sources_now_other"
                      placeholder="Please tell us which"
                      aria-label="How do you find businesses to back today?: your answer"
                      disabled={!isInvestor || !form.deal_sources_now.includes('Other')}
                      value={form.deal_sources_now_other}
                      onChange={(e) => updateField('deal_sources_now_other', e.target.value)}
                    />
                  </div>
                }
              />
            </div>

            <div className="field">
              <label htmlFor="ihard">What is the biggest problem with the businesses you see?</label>
              <select
                id="ihard"
                name="biggest_problem"
                disabled={!isInvestor}
                value={form.biggest_problem}
                onChange={(e) => updateField('biggest_problem', e.target.value)}
              >
                <option value="">Choose one</option>
                {BIGGEST_PROBLEM_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <div
                className={
                  isInvestor && form.biggest_problem === 'Other' ? 'other' : 'other hidden'
                }
                id="ihard-other"
              >
                <input
                  type="text"
                  id="ihard-other-input"
                  name="biggest_problem_other"
                  placeholder="Please tell us which"
                  aria-label="What is the biggest problem with the businesses you see?: your answer"
                  disabled={!isInvestor || form.biggest_problem !== 'Other'}
                  value={form.biggest_problem_other}
                  onChange={(e) => updateField('biggest_problem_other', e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="field">
            <label htmlFor="expect">What would you expect from a service like this?</label>
            <textarea
              id="expect"
              name="expectations"
              placeholder="Anything at all. What would make you trust it, or walk away from it?"
              value={form.expectations}
              onChange={(e) => updateField('expectations', e.target.value)}
            />
          </div>

          <button className="btn full" type="submit" id="submit-btn" disabled={submitting}>
            {submitting ? 'Joining…' : 'Join the waitlist'}
          </button>
          <p className="reassure">Free to join. No obligation to raise or invest.</p>
          <p className="pane-actions js-only">
            <button
              className="linkbtn"
              type="button"
              id="back-btn"
              disabled={submitting}
              onClick={handleBack}
            >
              ← Back to my details
            </button>
          </p>
          <div
            id="result"
            className={submitError ? 'msg bad' : undefined}
            role="status"
            aria-live="polite"
          >
            {submitError}
          </div>
        </div>
      </form>

      {showWelcome && (
        <dialog
          ref={welcomeDialogRef}
          className="waitlist-welcome"
          aria-labelledby="waitlist-welcome-title"
          aria-describedby="waitlist-welcome-count"
          onClose={() => setShowWelcome(false)}
        >
          <h2 id="waitlist-welcome-title">Registration submitted</h2>
          <p id="waitlist-welcome-count">{welcomeMessage}</p>
          <p>Explore the Backfund MVP preview while you wait.</p>
          <div className="waitlist-welcome-actions">
            <a className="btn" href="/mvp.html">View MVP</a>
            <button className="linkbtn" type="button" onClick={() => setShowWelcome(false)}>
              Back to waitlist
            </button>
          </div>
        </dialog>
      )}

      <div
        className="success"
        id="success"
        ref={successRef}
        tabIndex={-1}
        hidden={!successData}
      >
        <h3>You’re on the list.</h3>
        <p id="success-msg">
          {successData?.returning
            ? 'Your waitlist registration is complete.'
            : successData
              ? `We’ll email you at ${successData.email} about Backfund’s launch. Nothing else is needed from you right now.`
              : ''}
        </p>
        <p id="success-count" className="count" hidden={!countMessage}>
          {showWelcome ? '' : countMessage}
        </p>
        <p>
          Joining doesn’t guarantee an introduction, investment or funding. We’ll be in touch about
          Backfund’s launch.
        </p>
        <p>Explore the Backfund MVP preview while you wait.</p>
        <a className="btn" href="/mvp.html">View MVP</a>
      </div>
    </div>
  );
}
