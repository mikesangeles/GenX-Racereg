import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Terms of Use | GenX-Racereg by GEN-X RUNNING"
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use" updated="December 2026">
      <LegalSection heading="1. Who we are">
        <p>
          GenX-Racereg is registration software provided by GEN-X RUNNING. We are not the event
          organizer. Each race is run by an independent organizer who is solely responsible for the
          event.
        </p>
      </LegalSection>
      <LegalSection heading="2. Payments go directly to the organizer">
        <p>
          Registration fees are paid by GCash directly to the organizer&apos;s account shown on the
          registration page. GEN-X RUNNING does not receive, hold or process race fees. A separate web
          admin fee shown at checkout covers the registration platform.
        </p>
        <p>
          Before sending money, check that the GCash account name, number and amount match the
          registration page. You must tick a confirmation to this effect when registering. GEN-X
          RUNNING and the organizer are not responsible for payments sent to a wrong or different
          GCash account.
        </p>
      </LegalSection>
      <LegalSection heading="3. Refunds, cancellations and postponements">
        <p>
          Refunds are decided and paid by the organizer according to the refund policy shown on the
          event page. If no policy is shown, ask the organizer before paying. The web admin fee is
          non-refundable once your registration is approved.
        </p>
      </LegalSection>
      <LegalSection heading="4. Accurate information">
        <p>
          You agree to provide true details (name, birthdate, contact and emergency contact) and valid
          payment proof. Registrations with fake or reused receipts may be rejected and reported.
        </p>
      </LegalSection>
      <LegalSection heading="5. Health and safety waiver">
        <p>
          Running involves physical risk. You confirm you are fit to take part and accept the waiver
          shown on the registration page. The organizer is responsible for permits, safety, medical
          support, prizes, race kits and shipping.
        </p>
      </LegalSection>
      <LegalSection heading="6. Electronic acceptance">
        <p>
          Ticking a box on this site is a binding electronic agreement under the Electronic Commerce
          Act (RA 8792). We record the date and time of each acceptance.
        </p>
      </LegalSection>
      <LegalSection heading="7. Organizers">
        <p>
          Organizers agree to the Organizer Terms and Billing Agreement accepted during onboarding,
          including the per approved runner platform fee. We may pause a registration page for
          overdue invoices, suspected fraud or safety concerns.
        </p>
      </LegalSection>
      <LegalSection heading="8. Limitation of liability">
        <p>
          To the extent allowed by law, GEN-X RUNNING is not liable for event cancellations, injuries,
          lost or misdirected payments, or organizer actions. Our role is limited to providing the
          registration software.
        </p>
      </LegalSection>
      <LegalSection heading="9. Contact">
        <p>
          Questions or reports: <a href="https://genxrunning.com" target="_blank" rel="noopener noreferrer" className="underline">genxrunning.com</a>, <a href="mailto:hello@genxrunning.com" className="underline">hello@genxrunning.com</a>, or <a href="https://www.facebook.com/GenXRunning/" target="_blank" rel="noopener noreferrer" className="underline">GenX-Racereg Support</a>. These terms may be
          updated; the latest version is always on this page.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
