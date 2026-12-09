/**
 * AGENT 5: RECOVERY COORDINATOR AGENT
 * Coordinates safe item handover and recovery tracking between verified owners and finders.
 *
 * Security & Privacy Rules:
 * - Never expose private home addresses or personal contact info without consent.
 * - Never suggest meeting at a stranger's home.
 * - Never mark an item Recovered without dual-party (owner + finder) or admin confirmation.
 */
export const RECOVERY_STATUSES = Object.freeze([
  'Potential Match',
  'Claim Submitted',
  'Verification Pending',
  'Verification Requires Review',
  'Verified',
  'Recovery Arranged',
  'Handed Over',
  'Recovered',
  'Disputed',
  'Cancelled',
]);

const PRIVATE_ADDRESS_KEYWORDS = [
  'my home',
  'my house',
  'private home',
  'apartment',
  'apt ',
  'flat ',
  'residence',
  'bedroom',
  'doorstep',
];

export function validateHandoverLocation(locationText = '') {
  const clean = String(locationText || '').trim();
  if (clean.length < 4 || clean.length > 200) {
    return {
      valid: false,
      reason: 'Handover location must describe a safe public place (4-200 characters).',
    };
  }

  const lower = clean.toLowerCase();
  const matchedPrivate = PRIVATE_ADDRESS_KEYWORDS.find((kw) => lower.includes(kw));
  if (matchedPrivate) {
    return {
      valid: false,
      reason:
        'Private residences or home addresses are not permitted for handovers. Choose an authorised lost-and-found desk or public venue.',
    };
  }

  return { valid: true, location: clean };
}

export function suggestSafeHandoverLocations(foundItem = {}) {
  const city = foundItem.city || 'your city';
  const country = foundItem.country || '';
  const areaSuffix = country ? `${city}, ${country}` : city;
  const suggestions = [];

  if (foundItem.custodyInstitution) {
    suggestions.push({
      type: 'authorized_desk',
      label: `${foundItem.custodyInstitution} (Recorded Custody Desk)`,
      description: 'Collect directly from the authorised desk recorded by the finder.',
    });
  }

  suggestions.push(
    {
      type: 'authorized_desk',
      label: `Nearest Transit / Station Lost & Found Desk (${areaSuffix})`,
      description: 'Handover at an official staffed transit or municipal lost-and-found counter.',
    },
    {
      type: 'public_meeting_point',
      label: `Local Police Station Public Lobby (${areaSuffix})`,
      description: 'Safe, monitored public exchange point during daytime hours.',
    },
    {
      type: 'public_meeting_point',
      label: `Public Library or Shopping Mall Security Desk (${areaSuffix})`,
      description: 'Well-lit public venue with staff or security present.',
    }
  );

  return suggestions;
}

export async function coordinateRecovery({
  claimId,
  recoveryId = null,
  foundItem = null,
  currentStatus = 'Verified',
  handoverLocation = '',
} = {}) {
  if (handoverLocation) {
    const check = validateHandoverLocation(handoverLocation);
    if (!check.valid) {
      return {
        agent: 'RecoveryCoordinatorAgent',
        status: 'validation_error',
        message: check.reason,
        claimId: claimId || null,
        recoveryId,
        suggestedLocations: suggestSafeHandoverLocations(foundItem || {}),
      };
    }
  }

  const suggestedLocations = suggestSafeHandoverLocations(foundItem || {});

  return {
    agent: 'RecoveryCoordinatorAgent',
    status: 'completed',
    message: handoverLocation
      ? `Safe handover arranged at "${handoverLocation}". Both parties or an admin must confirm completion.`
      : 'Verified claim is ready for safe public handover coordination.',
    claimId: claimId || null,
    recoveryId,
    currentStatus,
    custodySummary: foundItem?.custodyStatus || 'Pending custody confirmation',
    suggestedLocations,
    safetyChecklist: [
      'Meet only at an authorised lost-and-found desk or staffed public venue.',
      'Do not share your home address or private residence details.',
      'Confirm handover inside Findora AI so both parties record completion.',
    ],
    supportedStatuses: RECOVERY_STATUSES,
  };
}
