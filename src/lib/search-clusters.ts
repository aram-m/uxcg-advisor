import type { Cluster } from '../types/uxcg';

export const clusters: Cluster[] = [
  {
    label: 'Pricing & Sales',
    keywords: ['pricing', 'sales', 'price', 'plan', 'tier', 'purchase', 'buy', 'promo', 'discount', 'upsell', 'revenue'],
    chips: [
      { label: 'Comparing plans/tiers', questionIds: [60, 23], biasIds: [15, 21, 50, 92] },
      { label: 'Promo & discount strategy', questionIds: [16, 26], biasIds: [4, 16, 42, 43, 63, 96] },
      { label: 'Free trial / upsell conversion', questionIds: [20, 25], biasIds: [18, 79, 22, 39, 49, 50] },
      { label: 'Purchase experience', questionIds: [29, 60], biasIds: [16, 18, 21, 51, 73] },
    ],
  },
  {
    label: 'Updates & Redesign',
    keywords: ['update', 'redesign', 'change', 'new version', 'relaunch', 'overhaul', 'refresh'],
    chips: [
      { label: 'Users hate the new look', questionIds: [7, 22], biasIds: [63, 72, 80, 68, 9, 7] },
      { label: 'Nobody uses new features', questionIds: [5, 8], biasIds: [22, 51, 76, 84, 63] },
      { label: 'Planning a big change', questionIds: [37, 55], biasIds: [5, 19, 46, 58, 88] },
    ],
  },
  {
    label: 'Onboarding & Adoption',
    keywords: ['onboarding', 'signup', 'sign up', 'adoption', 'activation', 'tutorial', 'first time', 'new user'],
    chips: [
      { label: 'Users drop off during signup', questionIds: [6, 51], biasIds: [22, 46, 63, 16, 20] },
      { label: 'Features go unused', questionIds: [17, 18], biasIds: [15, 19, 20, 22, 28, 30, 64, 83] },
      { label: 'Nudging users to act', questionIds: [24], biasIds: [4, 6, 10, 11, 13, 15] },
    ],
  },
  {
    label: 'Landing Page & Conversion',
    keywords: ['landing', 'conversion', 'convert', 'bounce', 'cta', 'call to action', 'hero', 'scroll'],
    chips: [
      { label: 'Low conversion rate', questionIds: [20, 23], biasIds: [22, 39, 49, 50, 79, 80, 92] },
      { label: "Users don't scroll", questionIds: [40, 58], biasIds: [14, 15, 61, 75, 76] },
      { label: "CTA isn't getting clicks", questionIds: [24, 20], biasIds: [18, 22, 49, 50, 79, 80, 92] },
    ],
  },
  {
    label: 'Gambling & iGaming',
    keywords: ['gambling', 'igaming', 'casino', 'betting', 'wager', 'slot', 'poker', 'reward'],
    chips: [
      { label: 'Engagement mechanics', questionIds: [35, 24], biasIds: [6, 18, 20, 22, 25, 76, 79, 93, 99] },
      { label: 'Reward design', questionIds: [25, 26], biasIds: [21, 23, 73, 79] },
      { label: 'Responsible gaming', questionIds: [39, 35], biasIds: [21, 46, 74, 76, 93] },
    ],
  },
  {
    label: 'Trust & Reputation',
    keywords: ['trust', 'reputation', 'credibility', 'social proof', 'review', 'fake news', 'brand'],
    chips: [
      { label: 'Building trust from scratch', questionIds: [36, 12], biasIds: [22, 50, 62, 63, 73, 74] },
      { label: 'Recovering from bad press', questionIds: [1, 31], biasIds: [1, 10, 16, 42, 72, 100] },
      { label: 'Leveraging social proof', questionIds: [27, 1], biasIds: [16, 19, 43, 72] },
    ],
  },
  {
    label: 'Team Dynamics',
    keywords: ['team', 'colleague', 'stakeholder', 'manager', 'collaboration', 'meeting', 'feedback'],
    chips: [
      { label: 'Team not sharing ideas', questionIds: [45, 48], biasIds: [50, 72, 74, 63, 64] },
      { label: 'Stubborn stakeholder', questionIds: [41, 50], biasIds: [48, 62, 69, 72, 74] },
      { label: 'Processing user feedback', questionIds: [44, 61], biasIds: [61, 70, 72, 74, 94] },
    ],
  },
  {
    label: 'Communication & Notifications',
    keywords: ['notification', 'email', 'push', 'message', 'communication', 'spam', 'outreach'],
    chips: [
      { label: 'Users ignoring notifications', questionIds: [9, 47], biasIds: [1, 5, 22, 30, 14] },
      { label: 'Communication feels spammy', questionIds: [21, 9], biasIds: [22, 16, 19, 42] },
      { label: 'Improving open rates', questionIds: [47, 59], biasIds: [16, 17, 19, 25, 28, 63, 70, 91, 98] },
    ],
  },
  {
    label: 'Content & Information Architecture',
    keywords: ['content', 'information', 'layout', 'hierarchy', 'clutter', 'readability', 'list'],
    chips: [
      { label: 'Content feels cluttered', questionIds: [40, 15], biasIds: [6, 14, 43, 49, 70, 75] },
      { label: 'Users miss important info', questionIds: [58, 18], biasIds: [11, 15, 36, 83] },
      { label: 'Working with lists', questionIds: [56, 40], biasIds: [15, 16, 20, 46, 52, 76] },
    ],
  },
  {
    label: 'Feature Management',
    keywords: ['feature', 'simplify', 'remove', 'add', 'bloat', 'scope', 'roadmap', 'complexity'],
    chips: [
      { label: 'Adding new features', questionIds: [54, 3], biasIds: [28, 46, 73, 80, 84, 93] },
      { label: 'Removing old features', questionIds: [53, 46], biasIds: [5, 16, 21, 22, 46, 74] },
      { label: 'Simplifying the product', questionIds: [46, 57], biasIds: [1, 3, 16, 19, 25, 73] },
    ],
  },
];

export function findMatchingCluster(
  resultQuestionIds: number[]
): Cluster | null {
  let bestCluster: Cluster | null = null;
  let bestOverlap = 0;

  for (const cluster of clusters) {
    const clusterQIds = new Set(cluster.chips.flatMap((c) => c.questionIds));
    const overlap = resultQuestionIds.filter((id) => clusterQIds.has(id)).length;
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      bestCluster = cluster;
    }
  }

  return bestOverlap >= 2 ? bestCluster : null;
}
