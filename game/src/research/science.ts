import { action, post } from '../mission'
import { icon, tr } from '../ui'
import { cleared, type Payload, type Reply, type Result } from '../../../rv_visual/contract'
import example from '../../../rv_visual/replay.json'
import './science.css'

const call = <K extends keyof Payload>(operation: K, data: Payload[K]) => post<Reply>(operation, data)
const fixed = (value: number) => value.toFixed(2)
const signed = (value: number) => (value > 0 ? '+' : '') + value
const samples = ['A', 'B', 'C']

type Points = Result['chart_spec']['points']

function measurements(points: Points, analyzed: boolean) {
  const headers = [tr('Sample', '样品'), tr('Measured', '实测'), tr('Predicted', '预测')]
  if (analyzed) headers.push(tr('Error', '误差'))
  return `<section class="sheet">
    <h3>${tr('Hardness measurements', '硬度测量值')} (HV)</h3>
    <table><thead><tr>${headers.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>
    <tbody>${points.map(({ measured, predicted }, i) => `<tr><th scope="row">${samples[i]}</th><td>${measured}</td><td>${predicted}</td>${analyzed ? `<td>${signed(predicted - measured)}</td>` : ''}</tr>`).join('')}</tbody></table>
    <p class="hint">${tr('Only the two numeric columns enter the calculation.', '仅使用实测值与预测值进行计算。')}</p>
  </section>`
}

function plot(points: Points) {
  // A common scale lets the presenter compare all three pairs before running the check.
  const x = (v: number) => 50 + (v - 95) * 11
  const rows = points
    .map(({ measured, predicted }, i) => {
      const y = 23 + i * 49
      return `<g><text x="11" y="${y + 5}">${samples[i]}</text>
      <path d="M50 ${y}H380" stroke="#e1e8f3" stroke-width="2"/>
      <path d="M${x(measured)} ${y}H${x(predicted)}" stroke="#92aaca" stroke-width="4"/>
      <circle cx="${x(measured)}" cy="${y}" r="6" fill="#2e6be6" stroke="white" stroke-width="1.5"/>
      <rect x="${x(predicted) - 5.5}" y="${y - 5.5}" width="11" height="11" fill="#00836e" stroke="white" stroke-width="1.5" rx="2"/>
      </g>`
    })
    .join('')
  const ticks = [95, 100, 105, 110, 115, 120, 125]
    .map((n) => `<text text-anchor="middle" x="${x(n)}" y="157">${n}</text>`)
    .join('')
  const heading = tr('Measured vs. predicted', '实测与预测对比')
  return `<section class="sheet"><h3>${heading} (HV)</h3>
    <svg class="pair-plot" viewBox="0 0 400 165" role="img" aria-label="${heading}, HV">${rows}${ticks}</svg>
    <div class="plot-key"><span>${tr('Measured', '实测')}</span><span>${tr('Predicted', '预测')}</span></div>
  </section>`
}

export class Science {
  private reply?: Reply
  private pending: 'live' | 'replay' | 'confirm' | undefined
  private failed = false

  async run(mode: 'live' | 'replay' | 'confirm', refresh: () => void) {
    if (this.pending) return
    this.pending = mode
    this.failed = false
    if (mode !== 'confirm') this.reply = undefined
    refresh()
    try {
      if (mode === 'confirm') {
        if (!this.reply || this.reply.status !== 'awaiting_confirmation' || this.reply.mode !== '18088')
          throw Error()
        const reply = await call('scientific-confirm', {
          run_id: this.reply.run_id,
          decision: 'accept_correction',
        })
        if (!cleared(reply)) throw Error()
        this.reply = reply
      } else {
        let reply = await call('scientific-run', { case_id: 'hardness-v1', replay: mode === 'replay' })
        const deadline = performance.now() + 120000
        while (reply.status === 'running' && performance.now() < deadline) {
          await new Promise((resolve) => window.setTimeout(resolve, 500))
          reply = await call('scientific-status', { run_id: reply.run_id })
        }
        if (
          reply.status !== 'awaiting_confirmation' ||
          !reply.result ||
          reply.mode !== (mode === 'live' ? '18088' : 'replay')
        )
          throw Error()
        this.reply = reply
      }
    } catch {
      this.failed = true
    } finally {
      this.pending = undefined
      refresh()
    }
  }

  render() {
    const reply = this.reply
    const result = reply?.result
    const spec = result?.chart_spec ?? example.chart_spec
    const claim = result?.claim_check ?? example.claim_check
    const accepted = reply && cleared(reply)
    const replay = reply?.mode === 'replay'
    const metrics = result?.metrics
    const values = metrics
      ? [
          ['MAE', fixed(metrics.mae) + ' HV'],
          ['RMSE', fixed(metrics.rmse) + ' HV'],
          [tr('Bias', '偏差'), fixed(metrics.bias) + ' HV'],
          ['R²', metrics.r2 === null ? tr('Undefined', '未定义') : fixed(metrics.r2)],
        ]
      : []
    const claimed = fixed(claim.claimed)
    const actual = fixed(claim.actual)
    const status = accepted
      ? tr('Correction accepted', '已确认更正')
      : result
        ? claim.matches
          ? tr('Claim verified', '数值一致')
          : tr('Claim mismatch', '数值不符')
        : tr('Check a reported error', '核对论文中的误差')
    const message = accepted
      ? tr(
          `You accepted a mean absolute error of ${actual} HV. The source data is unchanged.`,
          `已确认平均绝对误差为 ${actual} HV，源数据保持不变。`,
        )
      : result
        ? tr(
            `The draft reports ${claimed} HV. The mean absolute error across the three pairs is ${actual} HV.`,
            `初稿中的平均绝对误差为 ${claimed} HV，三组数据的复算结果为 ${actual} HV。`,
          )
        : tr(
            `The draft reports a mean absolute error (MAE) of ${claimed} HV. Check it against the three pairs above.`,
            `初稿称平均绝对误差（MAE）为 ${claimed} HV。请根据上方三组数据核验。`,
          )
    return `<div class="science">
      <div class="science-head"><div class="page-head"><h2>${tr('Hardness prediction check', '硬度预测核验')}</h2>
      <span class="tag ${replay ? 'tag-warn' : 'tag-blue'}">${replay ? tr('Recorded example', '录制示例') : result ? tr('Live Spark', '实时星火') : tr('Fictional data', '虚构数据')}</span></div>
      <a href="http://127.0.0.1:8768/" target="_blank" rel="noopener">${tr('Open CSV / XLSX workspace', '打开 CSV / XLSX 工作台')}${icon('external')}</a></div>
      <div class="panels">${measurements(spec.points, !!result)}${plot(spec.points)}</div>
      <section class="decision">
        <h3 role="status">${status}</h3>
        <p class="hint">${message}</p>
        ${metrics ? `<dl>${values.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}
        ${this.failed ? `<p class="alert" role="alert">${tr('The check could not finish. Run it again with Spark or view the recorded example.', '核验未完成，请用星火重试或查看录制示例。')}</p>` : ''}
        ${
          this.pending
            ? `<p role="status" class="science-progress">${this.pending === 'live' ? tr('Spark is checking the columns and recalculating locally…', '星火正在核对数据列，本机正在复算…') : this.pending === 'replay' ? tr('Loading recorded results…', '正在加载录制结果…') : tr('Confirming the correction…', '正在确认更正…')}</p>`
            : `<div class="actions">
        ${result && !replay && !accepted && !claim.matches && !this.failed ? action('science-confirm', tr(`Accept ${actual} HV`, `确认采用 ${actual} HV`), true) : ''}
        ${action('science-run', tr('Analyze with Spark', '使用星火分析'), !result || replay || this.failed)}
        ${!result || this.failed ? action('science-replay', tr('View recorded example', '查看录制示例')) : ''}
        </div>`
        }
      </section></div>`
  }
}
