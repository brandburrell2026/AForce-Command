export * from './catalog';
export * from './money';
export * from './inventory';
export * from './pos';
export * from './model';
export * from './finance';
export * from './access';

/** Combined campaign planning targets (editable; never actuals). */
export const CAMPAIGN_TARGETS = {
  capitalRaisedCents: 30_000_000,
  commercialRevenueCents: 20_000_000,
  sponsorshipCents: 10_000_000,
  samplingInteractions: 20_000,
  qualifiedLeads: 5_000,
  osBetaRegistrations: 2_500,
  newPayingCustomers: 1_000,
  recurringSubscribers: 250,
  athleteCreatorRelationships: 50,
  investorMeetings: 30,
  partnershipMeetings: 25,
  socialImpressions: 5_000_000,
} as const;

export const EVENTS = {
  'sb-la': { id: 'sb-la', name: 'Super Bowl LXI', identity: 'AFORCE — THE LOCK IN HOUSE', city: 'Los Angeles, CA', start: '2027-02-11', end: '2027-02-14', revenueTargetCents: 12_000_000, league: 'NFL' },
  'nba-phx': { id: 'nba-phx', name: 'NBA All-Star Weekend', identity: 'AFORCE — PERFORMANCE IS UNIVERSAL', city: 'Phoenix, AZ', start: '2027-02-18', end: '2027-02-21', revenueTargetCents: 8_000_000, league: 'NBA' },
} as const;
