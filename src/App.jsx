import { useState } from 'react';
import WaitlistForm from './components/WaitlistForm.jsx';

export default function App() {
  const [role, setRole] = useState('Business owner');
  const [formStep, setFormStep] = useState(1);

  function selectRoleFromHero(nextRole) {
    setRole(nextRole);
    setFormStep(1);
  }

  return (
    <>
      <div className="bar">
        <div className="wrap">
          <a className="logo" href="#top">
              <img src="/brand/backfund-white.svg" alt="Backfund" />
            </a>
          <nav aria-label="Main">
            <a className="link" href="#how">
              How it works
            </a>
            <a className="link" href="#trust">
              Transparency
            </a>
            <a className="link" href="#faq">
              FAQ
            </a>
            <a className="link" href="#about">
              About
            </a>
            <a className="btn sm" href="#join">
              Join the waitlist
            </a>
          </nav>
        </div>
      </div>

      <main id="top">
        {/* HERO */}
        <section className="hero">
          <div className="wrap">
            <div>
              <h1>Connect with the right investor, or the right business.</h1>
              <p className="sub">
                Backfund is being built to connect Indian business owners seeking capital with
                investors looking for businesses to back, bringing both sides together based on
                their interests and requirements. We don&apos;t invest, provide investment advice or
                take equity.
              </p>
              <div className="cta-row">
                <a
                  className="btn"
                  href="#join"
                  data-role="Business owner"
                  onClick={() => selectRoleFromHero('Business owner')}
                >
                  I’m looking for funding
                </a>
                <a
                  className="btn"
                  href="#join"
                  data-role="Investor"
                  onClick={() => selectRoleFromHero('Investor')}
                >
                  I’m looking to invest
                </a>
              </div>
              <p className="cta-note">Free to join · No commitment</p>
              <ul className="assure">
                <li>
                  <span className="tick" />
                  No equity taken
                </li>
                <li>
                  <span className="tick" />
                  No documents or bank details needed
                </li>
              </ul>
            </div>

            <div>
              <div
                className="match"
                aria-label="Illustrative example of a possible match between a business and an investor"
              >
                <div className="pcard">
                  <span className="role">Business owner</span>
                  <b>Sample Foods Pvt Ltd</b>
                  <small>Packaged foods · Pune</small>
                  <p className="line">
                    Raising <strong>₹50 lakh - ₹2 crore</strong> to expand production
                  </p>
                  <div className="tags">
                    <span className="tag">Food and agriculture</span>
                    <span className="tag">Steady revenue</span>
                  </div>
                </div>
                <div className="link-row">
                  <span>How a match might look</span>
                </div>
                <ul className="why-fit">
                  <li>
                    <span className="tick" />
                    Same sector
                  </li>
                  <li>
                    <span className="tick" />
                    Right stage
                  </li>
                  <li>
                    <span className="tick" />
                    Cheque size fits
                  </li>
                </ul>
                <div className="pcard">
                  <span className="role">Investor</span>
                  <b>Sample Angel Investor</b>
                  <small>Mumbai · Backs food and consumer businesses</small>
                  <p className="line">
                    Invests <strong>₹50 lakh - ₹2 crore</strong> per business
                  </p>
                  <div className="tags">
                    <span className="tag">Food and agriculture</span>
                    <span className="tag">Angel investor</span>
                  </div>
                </div>
              </div>
              <p className="cap">
                Made-up profiles for illustration. Not real people or businesses, and not a verified
                match. Matching is planned for after launch.
              </p>
            </div>
          </div>
        </section>

        {/* WHAT WE DO / DON'T */}
        <section className="tinted">
          <div className="wrap">
            <h2>We believe in transparency</h2>
            <p className="sub">
              Backfund is at the waitlist stage. Items marked “Planned” are what we intend to offer
              after launch. They are not available yet.
            </p>
            <div className="scope">
              <div className="yes">
                <h3>What Backfund offers</h3>
                <ul>
                  <li>
                    <span className="when now">Today</span>Collects waitlist registrations to
                    understand what business owners and investors are looking for.
                  </li>
                  <li>
                    <span className="when later">Planned</span>Introduces business owners and
                    investors based on their requirements.
                  </li>
                  <li>
                    <span className="when later">Planned</span>When both sides show interest, an
                    introduction is made, by sharing their details with each other.
                  </li>
                  <li>
                    <span className="when later">Planned</span>Gives you a dashboard to manage your
                    introductions.
                  </li>
                </ul>
              </div>
              <div className="no">
                <h3>What Backfund doesn&apos;t offer</h3>
                <ul>
                  <li>No investments or financial transactions take place on Backfund.</li>
                  <li>
                    We don’t give investment advice. All investment decisions are made independently
                    by the people involved.
                  </li>
                  <li>We don’t take equity or any percentage from deals between the parties.</li>
                  <li>
                    <span className="when now">Today</span>We are not verifying, reviewing or
                    matching waitlist applicants yet.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* HOW */}
        <section id="how">
          <div className="wrap">
            <h2>How Backfund works</h2>
            <div className="steps">
              <div className="step">
                <div className="n">1</div>
                <h3>Join the waitlist</h3>
                <p>
                  Share your basic details below. Extra questions are optional. We’ll email you
                  when Backfund launches.
                </p>
              </div>
              <div className="step">
                <div className="n">2</div>
                <h3>Help shape Backfund</h3>
                <p>
                  We use waitlist responses to understand what business owners and investors need
                  from a service like this.
                </p>
              </div>
              <div className="step">
                <div className="n">3</div>
                <h3>Meet the right people, after launch</h3>
                <p>
                  Once Backfund launches, we plan to introduce you to people who fit your
                  requirements. Your details are shared only with your permission.
                </p>
              </div>
            </div>
            <div className="cta-block">
              <a className="btn" href="#join">
                Join the waitlist
              </a>
            </div>
          </div>
        </section>

        {/* TRUST */}
        <section className="tinted" id="trust">
          <div className="wrap">
            <h2>Trust and privacy</h2>
            <div className="safe">
              <div>
                <h3>Be clear about what this is</h3>
                <p>
                  Backfund is a waitlist today. We’re collecting interest and learning what both
                  sides need. We aren’t verifying or matching anyone yet.
                </p>
              </div>
              <div>
                <h3>Your permission comes first</h3>
                <p>
                  Joining the waitlist doesn’t share your details with any other user. Any future
                  introduction would need your permission.
                </p>
              </div>
              <div>
                <h3>Plain expectations</h3>
                <p>
                  No misleading claims or unrealistic promises. Joining doesn’t guarantee an
                  introduction, an investment or funding. It depends on the interests and
                  requirements of both sides.
                </p>
              </div>
            </div>
            <div className="cta-block">
              <a className="btn" href="#join">
                Join the waitlist
              </a>
            </div>
          </div>
        </section>

        {/* WAITLIST */}
        <section className="tinted" id="join">
          <div className="wrap">
            <h2>Join the waitlist</h2>
            <p className="sub">
              We’re collecting registrations to learn who is looking for capital and who is looking
              to invest, and to tell you when Backfund launches. Only your name and email are
              required. Every other question is optional, and we don’t need any documents or bank
              details at this stage.
            </p>
            <div className="join">
              <WaitlistForm
                role={role}
                onRoleChange={setRole}
                step={formStep}
                onStepChange={setFormStep}
              />

              <aside className="after" aria-label="What happens next">
                <h3>What happens next</h3>
                <ol>
                  <li>
                    <strong>We record your registration.</strong> Your details are stored so we can
                    contact you about Backfund.
                  </li>
                  <li>
                    <strong>We learn what people need.</strong> Your answers help us understand what
                    business owners and investors are looking for.
                  </li>
                  <li>
                    <strong>We email you at launch.</strong> We’ll let you know when Backfund is
                    ready.
                  </li>
                </ol>
                <p className="fine">
                  We are not verifying, reviewing or matching waitlist applicants yet. Any
                  introduction after launch would need your permission.
                </p>
              </aside>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq">
          <div className="wrap">
            <h2>FAQ</h2>
            <details>
              <summary>What is Backfund?</summary>
              <p>
                Backfund is being built to connect business owners looking for capital with
                investors looking for business opportunities, based on what each side is looking
                for, without taking any equity.
              </p>
            </details>
            <details>
              <summary>Is Backfund live yet?</summary>
              <p>
                Not yet. We’re at the waitlist stage, collecting registrations to understand
                interest and what both sides need. Joining the waitlist doesn’t guarantee an
                introduction, investment or funding.
              </p>
            </details>
            <details>
              <summary>Who can join?</summary>
              <p>
                Founders, business owners and investors based in India, aged 18 or over, who want to
                explore potential connections.
              </p>
            </details>
            <details>
              <summary>Does joining cost anything or oblige me to do anything?</summary>
              <p>
                Joining the waitlist is free, and you’re under no obligation to raise or invest.
              </p>
            </details>
            <details>
              <summary>How will Backfund connect business owners and investors?</summary>
              <p>
                After launch, we aim to identify relevant connections based on the requirements and
                preferences both sides share. When both parties are interested and agree, we plan to
                facilitate an introduction.
              </p>
            </details>
            <details>
              <summary>Does Backfund give investment advice or handle money?</summary>
              <p>
                No. Backfund doesn’t provide investment advice or recommendations, and doesn’t
                handle funds or transactions. Investment discussions, negotiations and transactions
                happen independently between the parties.
              </p>
            </details>
            <details>
              <summary>What happens to my details?</summary>
              <p>
                We use them to contact you about the waitlist and launch, and to understand what
                business owners and investors need. Joining doesn’t share your details with any
                other user. See our{' '}
                <a href="privacy.html">privacy policy</a>
                .
              </p>
            </details>
          </div>
        </section>

        {/* ABOUT */}
        <section className="tinted" id="about">
          <div className="wrap">
            <h2>About</h2>
            <div className="founder">
              <div className="photo" aria-hidden="true">
                VD
              </div>
              <div>
                <h3>Vivek D V</h3>
                <p className="role">Founder, Backfund</p>
                <p>
                  My goal is to build a platform that helps
                  Indian business owners and investors discover connections aligned with their
                  interests. We’re beginning with a waitlist to learn about their challenges,
                  understand their expectations, and shape the platform around those insights.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div className="wrap">
          <a className="logo" href="#top">
              <img src="/brand/backfund-white.svg" alt="Backfund" />
            </a>
          <p>
            Backfund is an introduction platform, not an investment adviser, stockbroker or
            investment intermediary. We do not provide investment advice, handle funds, take equity
            or participate in transactions between users. All investment decisions and transactions
            are made independently by the parties involved.
          </p>
          <div className="footer-contacts">
            <p>Contact: <a href="mailto:hello@backfund.in">hello@backfund.in</a></p>
            <p>Grievance Officer: Vivek D V · <a href="mailto:grievance@backfund.in">grievance@backfund.in</a></p>
          </div>
          <div className="flinks">
            <a href="privacy.html">Privacy Policy</a>
            <a href="terms.html">Terms of Use</a>
            <a href="grievance.html">Grievance Redressal</a>
            <a href="cookies.html">Cookie Policy</a>
          </div>
          <p>© 2026 Backfund</p>
        </div>
      </footer>
    </>
  );
}
