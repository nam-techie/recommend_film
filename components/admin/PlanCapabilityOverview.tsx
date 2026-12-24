import { CAPABILITY_OVERVIEW } from '@/lib/plan-presentation'
import { PLAN_DEFINITIONS } from '@/lib/monetization'

export function PlanCapabilityOverview() {
  return <section className="mt-8 rounded-xl border border-white/10 bg-surface-1 p-5" aria-labelledby="capability-overview">
    <h2 id="capability-overview" className="text-lg font-semibold">Quyền lợi theo gói · chỉ đọc</h2>
    <p className="mt-2 text-sm leading-6 text-fg-secondary">Giá vẫn theo catalog động. Quyền bên dưới đến từ capability trong code, không sửa bằng công tắc. “Có code” không đồng nghĩa đã xác minh production; roadmap và bằng chứng kiểm tra nằm trong TASK_MONETIZATION_TIER_MATRIX.md.</p>
    <div className="mt-4 overflow-x-auto rounded-lg border border-white/10" tabIndex={0} role="region" aria-label="So sánh capability và trạng thái triển khai">
      <table className="w-full min-w-[960px] text-left text-xs">
        <caption className="sr-only">Quyền runtime hiện tại của ba gói; không phải matrix mục tiêu tương lai</caption>
        <thead className="bg-white/5 text-fg-secondary"><tr><th scope="col" className="p-3">Capability</th>{Object.values(PLAN_DEFINITIONS).map(plan => <th key={plan.id} scope="col" className="p-3">{plan.name}</th>)}<th scope="col" className="p-3">Implementation</th><th scope="col" className="p-3">Server enforce</th><th scope="col" className="p-3">Production readiness</th></tr></thead>
        <tbody className="divide-y divide-white/10">{CAPABILITY_OVERVIEW.map(row => <tr key={row.name} className="align-top"><th scope="row" className="p-3 font-medium">{row.name}</th>{row.values.map((value, index) => <td key={index} className="p-3 text-fg-secondary">{value}</td>)}<td className="p-3">{row.status === 'EXISTING' ? 'Có code' : row.status === 'PARTIAL' ? 'Một phần' : 'Roadmap'}</td><td className="p-3 text-fg-secondary">{row.enforcement}</td><td className="p-3 text-fg-muted">{row.readiness}</td></tr>)}</tbody>
      </table>
    </div>
  </section>
}
