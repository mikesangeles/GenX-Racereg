import type { EventType } from "@/lib/types";

export function buildDefaultWaiver(
  eventName?: string | null,
  eventType: EventType = "regular"
): string {
  const cleanName = eventName?.trim() || "this event";
  const isVirtual = eventType === "virtual";

  if (isVirtual) {
    return `PARTICIPANT WAIVER, RELEASE OF LIABILITY & CONSENT — ${cleanName}

By registering for and participating in ${cleanName} ("the Virtual Event"), I voluntarily agree to the following terms:

1. Assumption of Risks (Solo / Unsupervised Activity): I understand that ${cleanName} is a virtual running/walking event completed independently without on-site course marshals, road closures, or race medical personnel. I voluntarily assume all risks associated with solo participation, including falls, collisions, vehicle/pedestrian traffic, uneven surfaces, heat, humidity, weather conditions, undisclosed medical conditions, personal injury, disability, or death.

2. Safety & Traffic Compliance: I agree to choose safe routes, obey all traffic laws and local ordinances, remain alert to my surroundings, and avoid hazardous conditions.

3. Medical Fitness: I confirm that I am medically fit and adequately trained to complete my chosen distance. I am solely responsible for monitoring my physical condition during my activity and for all personal medical, health insurance, or emergency expenses.

4. Release, Waiver & Indemnification: To the fullest extent permitted by Philippine law, I—on behalf of myself, my heirs, executors, administrators, and next of kin—waive, release, and discharge the event organizers of ${cleanName}, GEN-X RUNNING, sponsors, partners, and platform providers from any and all claims, demands, or liability arising from my participation, and agree to hold them harmless against third-party claims resulting from my actions.

5. Activity Proof & Fair Play: I agree to submit truthful and accurate GPS/activity logs or proof of completion in accordance with the rules of ${cleanName}. Organizers reserve the right to verify or disqualify entries containing inaccurate or manipulated data.

6. Media & Photo Release: If I upload or share photos, videos, or activity screenshots with ${cleanName}, I grant the organizers a perpetual, royalty-free right to use my name, photos, and likeness for event documentation, finisher announcements, and promotional materials without compensation.

7. Minors (Under 18): If registering a participant under 18 years of age, I confirm that I am the minor's parent or legal guardian, have explained the risks of solo virtual participation, and grant consent and assume full responsibility on the minor's behalf.

8. Shipping, Cancellation & Refunds: I confirm that my shipping/delivery details are accurate and understand that courier delays or failed deliveries due to incorrect information are my responsibility. Fees, cancellations, postponements, and refunds are governed by the event's Refund Policy.

9. Data Privacy (RA 10173): I consent to the collection and processing of my personal, contact, shipping, payment-verification, and activity-submission details by the organizers of ${cleanName} and GEN-X RUNNING for registration, verification, kit fulfillment, results, and event updates, in accordance with the Philippine Data Privacy Act of 2012 (RA 10173).

10. Governing Law, Severability & Electronic Acceptance: This waiver is governed by Philippine law. If any provision is found unenforceable, the remaining provisions stay in full effect. By checking the acceptance box, I execute this waiver electronically under RA 8792 (Electronic Commerce Act of 2000) with the same force and effect as a handwritten signature.`;
  }

  return `PARTICIPANT WAIVER, RELEASE OF LIABILITY & CONSENT — ${cleanName}

By registering for and participating in ${cleanName} ("the Event"), I voluntarily agree to the following terms:

1. Assumption of Risks: I understand that running and mass-participation road/trail events involve inherent risks, including slips, trips, falls, collisions with other participants, spectators, or vehicles, uneven or slippery surfaces, heat, humidity, adverse weather, fatigue, undisclosed medical conditions, serious injury, permanent disability, or death. I voluntarily assume all such risks.

2. Medical Fitness & Emergency Care: I confirm that I am medically fit and sufficiently trained to complete my chosen distance. I am solely responsible for my own health insurance and medical expenses. I authorize the event medical team and responders to administer first aid and arrange emergency hospital transport if needed during ${cleanName}.

3. Release, Waiver & Indemnification: To the fullest extent permitted by Philippine law, I—on behalf of myself, my heirs, executors, administrators, and next of kin—waive, release, and discharge the event organizers of ${cleanName}, GEN-X RUNNING, sponsors, volunteers, marshals, venue owners, and local government/barangay partners from any and all claims, demands, or liability arising from my participation (except where caused by gross negligence or willful misconduct). I agree to indemnify and hold them harmless against third-party claims caused by my actions.

4. Race Rules, Safety & Official Decisions: I agree to follow all race rules, cut-off times, safety briefings, and instructions from marshals and officials. I understand that organizers may modify the route, delay the gun start, suspend, or cancel ${cleanName} for safety, weather, or force majeure reasons. Unauthorized bib transfers or rule violations may result in disqualification, and officials' decisions are final.

5. Photo, Video & Media Release: I grant the organizers of ${cleanName}, GEN-X RUNNING, and authorized photographers a perpetual, royalty-free right to capture and use my name, bib number, photographs, videos, and likeness for event documentation, race results, and promotional materials without compensation.

6. Minors (Under 18): If registering a participant under 18 years of age, I confirm that I am the minor's parent or legal guardian, have read this waiver and explained the risks to the minor, and consent to their participation while assuming full responsibility on their behalf.

7. Personal Property & Baggage: I understand that the event organizers, venue owners, and GEN-X RUNNING are not responsible for any lost, stolen, or damaged personal items or baggage left at the event premises or baggage deposit area.

8. Cancellation, Postponement & Refunds: Registration fees, event postponements, cancellations, and refunds are governed by the event's stated Refund & Cancellation Policy. I acknowledge that registration fees sent to an organizer's GCash account are handled directly by the organizer.

9. Data Privacy (RA 10173): I consent to the collection and processing of my personal, emergency contact, health/category, and payment-verification data by the organizers of ${cleanName} and GEN-X RUNNING for registration, verification, race safety, timing, results publishing, and event communications, in accordance with the Philippine Data Privacy Act of 2012 (RA 10173).

10. Governing Law, Severability & Electronic Acceptance: This waiver is governed by Philippine law. If any provision is found unenforceable, the remaining provisions stay in full effect. By checking the acceptance box, I execute this waiver electronically under RA 8792 (Electronic Commerce Act of 2000) with the same force and effect as a handwritten signature.`;
}
