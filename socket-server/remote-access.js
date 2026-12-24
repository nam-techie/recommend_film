import { canUseRemoteCommand, getPlanCapabilities } from './plan-capabilities.mjs'

// Never trust member.accountPlan or a handset payload; refresh from Firebase for
// pairing and EACH command so cancellation/expiry revokes existing handsets.
export async function authorizeRemoteAccess(member, getAccountPlan, command) {
  if (!member?.connected || !member.uid) {
    throw Object.assign(new Error('Màn hình không còn kết nối.'), { statusCode: 409, code: 'SCREEN_OFFLINE' })
  }
  const plan = await getAccountPlan(member.uid)
  if (getPlanCapabilities(plan).remote.level === 'none' || (command && !canUseRemoteCommand(plan, command))) {
    throw Object.assign(new Error('Lệnh Remote này cần gói thành viên cao hơn.'), { statusCode: 403, code: 'REMOTE_PLAN_REQUIRED' })
  }
  return plan
}
