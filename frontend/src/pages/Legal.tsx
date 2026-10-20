import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

// TODO: replace with the real support address before store submission
const CONTACT_EMAIL = 'support@podpal.app';
const LAST_UPDATED = 'October 20, 2026';

function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#141517] text-[#C1C2C5] px-4 py-10">
      <article className="max-w-[720px] mx-auto">
        <Link to="/" className="text-[#667eea] text-sm no-underline hover:underline">← Pod Pal</Link>
        <h1 className="text-white text-3xl font-bold mt-4 mb-1">{title}</h1>
        <p className="text-[#909296] text-sm mb-8">Last updated {LAST_UPDATED}</p>
        <div className="flex flex-col gap-6 text-[15px] leading-relaxed">{children}</div>
      </article>
    </div>
  );
}

function Section({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-white text-lg font-semibold mb-2">{heading}</h2>
      {children}
    </section>
  );
}

export function PrivacyPolicy() {
  return (
    <LegalLayout title="Privacy Policy">
      <Section heading="What we collect">
        <ul className="list-disc pl-5 flex flex-col gap-1">
          <li>From Google or Apple sign-in: your account ID, email address, name and profile picture. With Apple's "Hide My Email" we only receive a relay address.</li>
          <li>What you add: display name, custom avatar, kill messages, decks, pods, invites, matches, events and their results.</li>
          <li>Technical data: error and performance logs (request paths, timings, app version, platform) used to keep the service running.</li>
        </ul>
      </Section>
      <Section heading="How we use it">
        <p className="m-0">To run Pod Pal: sign you in, show your stats and leaderboards to the members of your pods, and fix problems. We don't sell your data, show ads, or share it with advertisers.</p>
      </Section>
      <Section heading="Who can see it">
        <p className="m-0">Members of your pods see your name, avatar, decks and match history in those pods. Event live views are viewable by anyone with the link. Service providers that host the app and its logs process data on our behalf. Card data and images come from Scryfall; we don't send them your personal data.</p>
      </Section>
      <Section heading="Retention and deletion">
        <p className="m-0">We keep your data while your account exists. You can download it or delete your account at any time from Edit Profile. Deleting removes your email, sign-in IDs, name, pictures and messages, and replaces your name in past matches with "Former player" so your pods' history stays consistent.</p>
      </Section>
      <Section heading="Children">
        <p className="m-0">Pod Pal isn't directed at children under 13, and we don't knowingly collect their data.</p>
      </Section>
      <Section heading="Contact">
        <p className="m-0">Questions or requests: <a className="text-[#667eea]" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      </Section>
    </LegalLayout>
  );
}

export function TermsOfService() {
  return (
    <LegalLayout title="Terms of Service">
      <Section heading="Using Pod Pal">
        <p className="m-0">Pod Pal tracks Magic: The Gathering Commander games for you and your playgroups. Keep your sign-in secure, record games honestly, and don't use the service to harass others or disrupt it.</p>
      </Section>
      <Section heading="Your content">
        <p className="m-0">You own what you add. You let us store and display it to the members of your pods so the app works. Don't upload images or text you don't have the right to share.</p>
      </Section>
      <Section heading="Not affiliated with Wizards of the Coast">
        <p className="m-0">Magic: The Gathering and its card names and images are property of Wizards of the Coast. Pod Pal is unofficial Fan Content permitted under the Wizards of the Coast Fan Content Policy. Card data and images are provided by Scryfall.</p>
      </Section>
      <Section heading="Availability">
        <p className="m-0">The service is provided as is, without warranties. We may change or discontinue features, and may suspend accounts that abuse the service.</p>
      </Section>
      <Section heading="Ending your account">
        <p className="m-0">You can delete your account at any time from Edit Profile. See the <Link className="text-[#667eea]" to="/privacy">Privacy Policy</Link> for what happens to your data.</p>
      </Section>
      <Section heading="Contact">
        <p className="m-0"><a className="text-[#667eea]" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      </Section>
    </LegalLayout>
  );
}
