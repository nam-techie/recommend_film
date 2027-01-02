export interface MembershipBreakdown {
  normal: number
  premium: number
  ultra: number
  total: number
}

/** Something waiting for the admin, with the page that settles it. */
export interface AttentionItem { key: 'feedback' | 'orders' | 'cases' | 'claims' | 'emails'; label: string; count: number; href: string }
export interface DashboardDay { key: string; label: string; views: number; hours: number; revenue: number; newUsers: number }

export interface AdminDashboardSnapshot {
  generatedAt: number
  attention: AttentionItem[]
  /** Fourteen days, oldest first: this week and the one before it. */
  days: DashboardDay[]
  viewsSince: number | null
  films: Array<{ slug: string; title: string; views: number; seconds: number; viewers: number }>
  memberships: MembershipBreakdown
  revenueMonth: number
  rooms: { active: number; participants: number } | null
  discountsActive: number
  problems: string[]
}

export const sumDays = (days: DashboardDay[], key: 'views' | 'hours' | 'revenue' | 'newUsers') => Math.round(days.reduce((total, day) => total + day[key], 0) * 10) / 10

export function buildMembershipBreakdown(profileUids: string[], entitlementPlans: Record<string, string> = {}): MembershipBreakdown {
  return profileUids.reduce<MembershipBreakdown>((result, uid) => {
    const plan = entitlementPlans[uid]
    if (plan === 'ultra' || plan === 'vip') result.ultra += 1
    else if (plan === 'premium') result.premium += 1
    else result.normal += 1
    result.total += 1
    return result
  }, { normal: 0, premium: 0, ultra: 0, total: 0 })
}
