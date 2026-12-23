import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Notice | GenX-Racereg by GEN-X RUNNING"
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Notice" updated="December 2026">
      <p>
        This notice explains how personal data is handled under the Data Privacy Act of 2012
        (RA 10173).
      </p>
      <LegalSection heading="1. What we collect">
        <p>
          Runner name, email, phone, birthdate, gender, club, emergency contact, shirt size, GCash
          reference number and receipt screenshot, shipping address (if you choose delivery), and
          Senior/PWD/Student ID details if you claim a discount. Organizers also submit their Government
          ID, GCash details and event assets.
        </p>
      </LegalSection>
      <LegalSection heading="2. Why we collect it">
        <p>
          To process and verify your registration, confirm your payment, issue your Race Pass and QR
          code, run race-day kit claiming, contact you about the event, and bill organizers.
        </p>
      </LegalSection>
      <LegalSection heading="3. Who sees it">
        <p>
          The organizer of the event you join acts as the personal information controller for runner
          data and may use it only for that event. GEN-X RUNNING processes it as the platform provider.
          Our service providers (Supabase for storage, Vercel for hosting, Google for email delivery)
          process data on our behalf. We do not sell personal data.
        </p>
      </LegalSection>
      <LegalSection heading="4. Retention and security">
        <p>
          Data is kept only as long as needed for the event, billing and legal records, then deleted or
          anonymized on request where allowed. Access is limited to the organizer and platform admins,
          and uploads are stored in access-controlled cloud storage.
        </p>
      </LegalSection>
      <LegalSection heading="5. Your rights">
        <p>
          You may ask to access, correct or delete your data, or object to its processing, by
          contacting us at <a href="mailto:hello@genxrunning.com" className="underline">hello@genxrunning.com</a>, <a href="https://genxrunning.com" target="_blank" rel="noopener noreferrer" className="underline">genxrunning.com</a>, or <a href="https://www.facebook.com/GenXRunning/" target="_blank" rel="noopener noreferrer" className="underline">GenX-Racereg Support</a>. You may also complain to the
          National Privacy Commission.
        </p>
      </LegalSection>
      <LegalSection heading="6. Consent">
        <p>
          By submitting a registration or onboarding form, you consent to the processing described
          here. Sensitive details such as IDs and health waivers are used only for verification and
          event safety.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
