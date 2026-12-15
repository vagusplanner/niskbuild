'use client';

import Layout from '@/app/components/Layout';
import Link from 'next/link';

/**
 * NiskBuild platform Terms of Service (existing content).
 */
export default function NiskBuildTermsPage() {
  return (
    <Layout>
      <div className="max-w-4xl mx-auto">
        <h1 className="text-4xl font-bold text-white mb-8">Terms of Service</h1>
        <p className="text-gray-400 mb-8">Last updated: 16 December 2026</p>

        <div className="space-y-8 text-gray-300">
          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">1. Acceptance of Terms</h2>
            <p>
              By accessing or using NiskBuild (&quot;the Service&quot;), you agree to be bound by
              these Terms of Service. If you do not agree, please do not use the Service.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">2. Description of Service</h2>
            <p>
              NiskBuild is an AI-powered app builder that generates code based on user prompts. Users
              can generate applications locally or via cloud AI, save projects, export code as ZIP,
              and deploy to various platforms.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">3. User Accounts</h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>You must be at least 13 years old to use the Service</li>
              <li>You are responsible for maintaining your account security</li>
              <li>You are responsible for all activity under your account</li>
              <li>You must provide accurate registration information</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">4. Subscription and Payments</h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>Sandbox ($0/month): 1 project, preview-only exports</li>
              <li>Starter ($19.99/month): Beginners — 60 cloud credits, bring your own API key, exports include a &quot;Built with NiskBuild&quot; badge</li>
              <li>Key ($24.99/month): Builders who bring their own AI key — 60 cloud credits, bring your own OpenAI or Anthropic API key, clean ZIP export, fair use of about 300 builds a month on your own key, no PWA export</li>
              <li>Creator ($45/month): Side projects — 140 cloud credits, clean ZIP export, no PWA or BYOC</li>
              <li>Basic ($69/month): Solo freelancers — 220 cloud credits, clean ZIP + PWA, no BYOC</li>
              <li>Launch offer: 30% off the first 3 months of monthly Starter, Creator or Basic for new customers, until 31 January 2027 or the first 200 uses. Prices exclude VAT and other applicable taxes, which are added at checkout where required.</li>
              <li>Pro Worker ($129/month): Power users — BYOC, Google Places AI, Phaser.js games</li>
              <li>Agency Studio ($299/month): Studios — preview links, team seats, client workflow</li>
              <li>Scale Team ($799/month): Teams — unlimited projects, priority AI</li>
              <li>White-Label ($1,199/month): Resellers — full rebrand, custom domains</li>
              <li>
                Team Enterprise ($1,999/month): Mid companies —{' '}
                <Link href="/pricing" className="text-purple-400 hover:text-purple-300">
                  self-serve checkout
                </Link>{' '}
                or annual billing
              </li>
              <li>
                Sovereign ($3,999/month + $1,500 setup): Enterprise —{' '}
                <Link href="/pricing" className="text-purple-400 hover:text-purple-300">
                  self-serve checkout
                </Link>{' '}
                with one-time setup fee
              </li>
              <li>Payments processed securely via Stripe</li>
              <li>Cancel anytime — no long-term contracts</li>
              <li>
                Refunds are considered case by case. Nothing in these Terms limits any legal rights
                you have as a consumer.
              </li>
              <li>
                Cloud credits pay for AI generations on NiskBuild&apos;s cloud models. The number of
                credits per generation depends on the model you choose and is shown in the builder.
                Credit reload packs, where available on your plan, are one-off purchases.
              </li>
              <li>
                Bring your own API key (Starter, Key, and Pro Worker and above): generations that run on
                your own OpenAI or Anthropic key do not use NiskBuild credits. You are responsible
                for keeping your key secure and for all charges your AI provider makes, and the
                provider&apos;s own terms apply to that use.
              </li>
              <li>
                Refer &amp; Earn: you earn one free month of your plan for every 3 friends you refer
                who become paying Pro Worker (or higher) customers, after a 30-day hold and up to 12
                free months a year. A referred friend receives 10 bonus credits after verifying their
                email and phone number. We may withhold or reverse rewards in cases of abuse,
                self-referral or refunded payments.
              </li>
              <li>
                &quot;We Do It For You&quot; build services are quoted and agreed separately with
                you before any work starts.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">5. Code Ownership</h2>
            <p>
              <strong>You own all code you generate using NiskBuild.</strong> When you export your
              project as ZIP, you receive full ownership of the generated code. No watermarks, no
              lock-in, no hidden fees. We claim no intellectual property rights over your generated
              applications.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">6. Acceptable Use Policy</h2>
            <p>You may not use NiskBuild to:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Generate illegal, harmful, or abusive content</li>
              <li>Violate any applicable laws or regulations</li>
              <li>Infringe on intellectual property rights of others</li>
              <li>Circumvent rate limits or abuse the API</li>
              <li>Reverse engineer or attempt to extract source code of the platform</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">7. AI-Generated Content</h2>
            <p>
              AI-generated code is provided &quot;as-is&quot; without warranties of correctness or
              completeness. You are responsible for reviewing, testing, and modifying generated code
              before production use. NiskBuild uses Groq and Together AI for cloud generation, with
              local Ollama fallback for privacy-conscious users.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">8. Cancellation and Termination</h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>You may cancel your subscription at any time via your account settings</li>
              <li>Upon cancellation, you will retain access until the end of your billing period</li>
              <li>We may terminate accounts for violations of these terms</li>
              <li>
                Your projects will remain accessible but you cannot generate new code without an
                active subscription
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">9. Limitation of Liability</h2>
            <p>
              NiskBuild is not liable for any indirect, incidental, or consequential damages arising
              from your use of the Service. Our total liability is limited to the amount you paid us
              in the previous 12 months.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">10. Changes to Terms and Governing Law</h2>
            <p>
              We may update these Terms from time to time. Continued use of the Service after changes
              constitutes acceptance of the new Terms. These Terms are governed by the laws of
              England and Wales, and the courts of England and Wales have jurisdiction, without
              affecting any mandatory consumer rights you have in your country of residence.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">11. Contact</h2>
            <p>
              Questions about these Terms?{' '}
              <Link href="/landing-v2#contact" className="text-purple-400 hover:text-purple-300">
                Use our contact form →
              </Link>
            </p>
          </section>
        </div>

        <div className="mt-12 pt-8 border-t border-nisk text-center text-nisk-muted text-sm">
          <p>NiskBuild — Build locally. Own forever.</p>
        </div>
      </div>
    </Layout>
  );
}
