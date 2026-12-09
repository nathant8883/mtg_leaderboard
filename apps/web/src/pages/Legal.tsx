import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { routes } from '../routes';
import { TopBar } from '../ui';

// TODO: replace with the real support address before store submission
const CONTACT_EMAIL = 'turner.home.labs@gmail.com';
const LAST_UPDATED = 'December 9, 2026';

function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="play-legal">
      <article>
        <TopBar title={title} backTo={routes.home()} />
        <p className="play-legal__date">Last updated {LAST_UPDATED}</p>
        <div className="play-legal__body">{children}</div>
      </article>
    </div>
  );
}

function Section({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section>
      <h2>{heading}</h2>
      {children}
    </section>
  );
}

export function PrivacyPolicy() {
  return (
    <LegalLayout title="Privacy policy">
      <Section heading="What we collect">
        <ul>
          <li>From Google or Apple sign-in: your account ID, email address, name and profile picture. With Apple's "Hide My Email" we only receive a relay address.</li>
          <li>What you add: display name, custom avatar, kill messages, decks and deck list links, pods, invites, matches, events, game nights and your answers to them.</li>
          <li>If you turn on notifications: a push token for each device or browser.</li>
          <li>If you link Discord: your Discord user ID and username.</li>
          <li>Technical data: error and performance logs (request paths, timings, app version, platform) used to keep the service running.</li>
        </ul>
      </Section>
      <Section heading="How we use it">
        <p>To run PodPal: sign you in, show your stats and leaderboards to the members of your pods, and fix problems. We don't sell your data, show ads, or share it with advertisers.</p>
      </Section>
      <Section heading="Who can see it">
        <p>Members of your pods see your name, avatar, decks and match history in those pods. Event live views are viewable by anyone with the link. Service providers that host the app and its logs process data on our behalf. If your pod connects a Discord server, its game nights and who is going are posted in the pod's channel. Card data and images come from Scryfall, and combo and salt data from Commander Spellbook and EDHREC; we don't send them your personal data.</p>
      </Section>
      <Section heading="Retention and deletion">
        <p>We keep your data while your account exists. You can download it or delete your account at any time: from Settings in the app, or Edit profile on the web. Deleting removes your email, sign-in IDs, Discord link, name, pictures, messages and push tokens, and replaces your name in past matches and game nights with "Former player" so your pods' history stays consistent.</p>
      </Section>
      <Section heading="Children">
        <p>PodPal isn't directed at children under 13, and we don't knowingly collect their data.</p>
      </Section>
      <Section heading="Contact">
        <p>Questions or requests: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      </Section>
    </LegalLayout>
  );
}

export function TermsOfService() {
  return (
    <LegalLayout title="Terms of service">
      <Section heading="Using PodPal">
        <p>PodPal tracks Magic: The Gathering Commander games for you and your playgroups. Keep your sign-in secure, record games honestly, and don't use the service to harass others or disrupt it.</p>
      </Section>
      <Section heading="Your content">
        <p>You own what you add. You let us store and display it to the members of your pods so the app works. Don't upload images or text you don't have the right to share.</p>
      </Section>
      <Section heading="Not affiliated with Wizards of the Coast">
        <p>Magic: The Gathering and its card names and images are property of Wizards of the Coast. PodPal is unofficial Fan Content permitted under the Wizards of the Coast Fan Content Policy. Card data and images are provided by Scryfall.</p>
      </Section>
      <Section heading="Availability">
        <p>The service is provided as is, without warranties. We may change or discontinue features, and may suspend accounts that abuse the service.</p>
      </Section>
      <Section heading="Ending your account">
        <p>You can delete your account at any time: from Settings in the app, or Edit profile on the web. See the <Link to={routes.privacy()}>privacy policy</Link> for what happens to your data.</p>
      </Section>
      <Section heading="Contact">
        <p><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      </Section>
    </LegalLayout>
  );
}
