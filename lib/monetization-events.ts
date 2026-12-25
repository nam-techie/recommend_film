export const MONETIZATION_CONTEXTS = ['pricing', 'checkout', 'movie_dna', 'smart_list', 'watch_party_host', 'cinema_vip', 'voice', 'room_theme', 'remote', 'guest_pass', 'recommendation', 'discovery', 'movie_night'] as const
export type MonetizationContext = typeof MONETIZATION_CONTEXTS[number]
export const CLIENT_MONETIZATION_EVENTS = ['pricing_viewed', 'upgrade_cta_viewed', 'upgrade_cta_clicked', 'locked_feature_viewed', 'locked_feature_clicked'] as const
export type ClientMonetizationEvent = typeof CLIENT_MONETIZATION_EVENTS[number]
export type MonetizationEventName = ClientMonetizationEvent | 'checkout_started' | 'checkout_completed' | 'plan_upgraded' | 'plan_downgraded'
export interface MonetizationSignal { id: string; event: ClientMonetizationEvent; context: MonetizationContext }
