import dossier from '../fixtures/case.json'
import { esc, icon, tr } from './ui'

type Match = { kind: string; text: string }
type Proof = { paper: number; page: number; kind: string; quote: string; text: string }
type Claim = {
  raw: string
  yes: boolean
  evidence: Proof[]
  correction: { sentence: string; sources: number[] } | null
}
type Audit = { rows: Claim[]; papers: { title: string; file: string; authors: string; year: string }[] }
type Preview = { ticket: string; prompt: string; model: string; provider: string }
type Copy = { masked: string; revision: string }
export type Step =
  'scan' | 'select' | 'masked' | 'consent' | 'edit' | 'restored' | 'audit' | 'claims' | 'corrected'
export type Job = 'scan' | 'audit' | 'prepare' | 'restore' | 'cloud-preview' | 'cloud-send'
export const action = (id: string, text: string, primary = false) =>
  `<button data-action="${id}" class="${primary ? 'primary' : ''}">${text}${primary ? icon('arrow') : ''}</button>`
export const note = (text: string) => `<p class="hint">${text}</p>`
export const passage = (text: string) =>
  `<p class="excerpt" lang="en">${esc(text).replace(/\[RV_[A-Z]+_[A-F0-9]{10}_\d+\]/g, '<mark>$&</mark>')}</p>`
const group = (title: string, body: string) =>
  `<section class="sheet"><h3>${title}</h3>${body}</section>`
export const stationName = (id: number) =>
  [
    tr('Privacy containment', '隐私保护'),
    tr('Evidence verification', '证据核验'),
    tr('Publication clearance', '发表许可'),
  ][id]
export const labelReplay = () => tr('Recorded Spark results', 'Spark 录制结果')
const simulated = () => tr('Local edit simulation', '本地编辑模拟')
const reviewText = () => tr('Case note', '病例摘要')
const analysisText = () => tr('Literature review', '文献综述')

export async function post<T>(path: string, data: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/mission/' + path, {
    method: 'POST',
    // Allow a pending approval to be revoked even when the game is unloading.
    keepalive: path === 'cloud-cancel',
    signal,
    headers: { 'content-type': 'application/json', 'x-rv': 'local' },
    body: JSON.stringify(data),
  })
  if (!response.ok) throw new Error('Request rejected')
  return response.json()
}

export class Mission {
  // Only fixed operation names and durations belong in the projected run log.
  events: {
    job: Job | 'simulate' | 'keep' | 'correct'
    ms?: number
    replay?: boolean
    status: 'ok' | 'failed' | 'cancelled'
  }[] = []
  stage: Step = 'scan'
  station = 0
  replay = false
  scanned = false
  scannedReplay = false
  auditReplay = false
  selected = new Set<string>()
  suggestions: Match[] = []
  copy?: Copy
  preview?: Preview
  edit = ''
  cloud = false
  restored = ''
  review?: Audit
  inspected = 0
  accepted = new Set<number>()
  corrected = false
  pending?: Job
  private controller?: AbortController
  error: '' | 'missing' | 'extra' | 'decision' | 'request' | 'verify' | 'send' | 'restore' = ''
  get next() {
    return !this.restored ? 0 : !this.corrected ? 1 : 2
  }
  get locks() {
    return Number(!!this.restored) + Number(this.corrected)
  }
  get recorded() {
    return this.scannedReplay || this.auditReplay
  }
  get verified() {
    return this.accepted.size
  }
  open(station: number) {
    this.station = station
    this.error = ''
    this.stage =
      station === 0
        ? this.restored
          ? 'restored'
          : this.edit
            ? 'edit'
            : this.copy
              ? 'masked'
              : this.scanned
                ? 'select'
                : 'scan'
        : this.corrected
          ? 'corrected'
          : this.review
            ? 'claims'
            : 'audit'
  }
  select(answer: string) {
    if (this.selected.has(answer)) this.selected.delete(answer)
    else this.selected.add(answer)
    this.error = ''
  }
  cancel() {
    this.controller?.abort()
    this.pending = undefined
    this.error = ''
    if (this.preview) {
      const ticket = this.preview.ticket
      this.preview = undefined
      this.stage = 'masked'
      void post('cloud-cancel', { ...this.copy, ticket }).catch(() => {})
    }
  }
  simulate() {
    if (!this.copy) return
    this.cancel()
    this.cloud = false
    this.events.push({ job: 'simulate', status: 'ok' })
    this.edit = this.copy.masked.replace(
      'She reported that there was less fatigue',
      'She reported less fatigue',
    )
    this.stage = 'edit'
  }
  decide(correct: boolean) {
    if (!this.review) return false
    const claim = this.review.rows[this.inspected]
    this.events.push({
      job: correct ? 'correct' : 'keep',
      status: correct === claim.yes ? 'failed' : 'ok',
    })
    if (correct === claim.yes) {
      this.error = 'decision'
      return false
    }
    this.error = ''
    this.accepted.add(this.inspected)
    this.inspected = this.review.rows.findIndex((_, i) => !this.accepted.has(i))
    if (this.inspected < 0) {
      this.corrected = true
      this.stage = 'corrected'
      this.inspected = 0
    }
    return true
  }
  async run(job: Job) {
    if (this.pending) return false
    this.error = ''
    if (job === 'prepare') {
      if (dossier.identifiers.some((m) => !this.selected.has(m.text))) this.error = 'missing'
      else if (this.selected.size !== dossier.identifiers.length) this.error = 'extra'
      if (this.error) return false
    }
    const controller = (this.controller = new AbortController())
    const signal = controller.signal
    const replay = this.replay
    this.pending = job
    const start = performance.now()
    let success = false
    try {
      switch (job) {
        case 'scan': {
          const scan = await post<{ matches: Match[] }>('scan', { replay }, signal)
          if (signal.aborted) return false
          this.suggestions = scan.matches
          this.scanned = true
          this.scannedReplay = replay
          this.selected.clear()
          this.stage = 'select'
          break
        }
        case 'prepare': {
          const value = await post<Copy>(job, { selected: [...this.selected] }, signal)
          if (signal.aborted) return false
          this.copy = value
          this.stage = 'masked'
          break
        }
        case 'cloud-preview': {
          if (!this.copy || this.scannedReplay || replay) return false
          const value = await post<Preview>(job, this.copy, signal)
          if (signal.aborted) return false
          this.preview = value
          this.stage = 'consent'
          break
        }
        case 'cloud-send': {
          if (!this.preview || this.scannedReplay || replay) return false
          const ticket = this.preview.ticket
          this.preview = undefined
          this.stage = 'masked'
          const result = await post<{ edit: string }>(
            job,
            { ...this.copy, ticket, approved: true },
            signal,
          )
          if (signal.aborted) return false
          this.edit = result.edit
          this.cloud = true
          this.stage = 'edit'
          break
        }
        case 'restore': {
          const result = await post<{ text: string }>(job, { ...this.copy, edit: this.edit }, signal)
          if (signal.aborted) return false
          this.restored = result.text
          this.stage = 'restored'
          break
        }
        case 'audit': {
          const audit = await post<Audit>(job, { replay }, signal)
          if (signal.aborted) return false
          // The authored animation can only play when the two PDFs actually
          // establish its numbers and Spark verifies the proposed correction.
          const [enrolled, fatigue] = audit.rows
          const first = enrolled.evidence[0],
            proof = fatigue.evidence[0]
          if (
            !enrolled.yes ||
            first?.kind !== 'supports' ||
            !first.quote.includes('80') ||
            fatigue.yes ||
            proof?.kind !== 'contradicts' ||
            !proof.quote.includes('13%') ||
            !fatigue.correction?.sentence.includes('13%') ||
            fatigue.correction.sentence.includes('30%') ||
            !fatigue.correction.sources.includes(proof.paper)
          ) {
            this.error = 'verify'
            return false
          }
          this.review = audit
          this.auditReplay = replay
          this.inspected = 0
          this.accepted.clear()
          this.stage = 'claims'
          break
        }
      }
      success = true
      return true
    } catch {
      if (!signal.aborted)
        this.error = job === 'cloud-send' ? 'send' : job === 'restore' ? 'restore' : 'request'
      return false
    } finally {
      this.events.push({
        job,
        ms: Math.round(performance.now() - start),
        replay: replay && (job === 'scan' || job === 'audit'),
        status: signal.aborted ? 'cancelled' : success ? 'ok' : 'failed',
      })
      if (this.controller === controller) this.pending = undefined
    }
  }

  private privacy() {
    const local = action('simulate', tr('Simulate edit locally', '模拟本地编辑'))
    let highlighted = passage(dossier.note)
    for (const span of this.selected) {
      const text = esc(span)
      highlighted = highlighted.replace(text, '<mark>' + text + '</mark>')
    }
    const original = group(reviewText(), highlighted)
    const masked = group(tr('Masked excerpt', '脱敏文本'), passage(this.copy?.masked || ''))
    switch (this.stage) {
      case 'scan':
        return [
          tr('Protect the case note', '保护病例信息'),
          original + group(analysisText(), dossier.claims.map(passage).join('')),
          note(
            tr(
              'Scan the private paragraph locally. The literature review stays separate.',
              '仅在本机扫描病例段落。文献综述将单独核验。',
            ),
          ),
          action('scan', tr('Scan with Spark', '使用 Spark 扫描'), true),
        ]
      case 'select': {
        const items = [
          ...new Set([
            ...dossier.identifiers.map((m) => m.text),
            'less fatigue',
            'follow-up program',
            ...this.suggestions.map((m) => m.text),
          ]),
        ]
        const choices = items
          .map((s, i) => {
            const match = this.suggestions.find((m) => m.text === s)
            const checked = this.selected.has(s)
            return `<button class="choice" data-action="item" data-item="${esc(s)}" aria-pressed="${checked}">
            <span class="box">${checked ? icon('check') : ''}</span>${esc(s)}
            <small>${match ? esc(match.kind) : i < 4 ? tr('Check', '核对') : ''}</small></button>`
          })
          .join('')
        return [
          tr('Which details stay private?', '哪些内容需要保密？'),
          original +
            group(
              tr('Select identifiers', '选择身份信息'),
              '<div class="choices">' + choices + '</div>',
            ),
          note(
            tr(
              'Spark flagged ' +
                this.suggestions.length +
                ' details. Keep the clinical finding in the text.',
              'Spark 建议了 ' + this.suggestions.length + ' 处。保护身份信息，保留临床含义。',
            ),
          ),
          action('prepare', tr('Mask selection', '隐藏所选内容'), true),
        ]
      }
      case 'masked':
        return [
          tr('Inspect the outgoing copy', '检查待发送副本'),
          original + masked,
          note(
            tr(
              'Only fictional data is allowed. The original and the key stay on this device. No data has been sent by this step.',
              '仅限虚构数据。原文与映射表保留在本机。此步骤不会发送数据。',
            ),
          ),
          action('revise', tr('Change selection', '重新选择')) +
            local +
            (!this.scannedReplay && !this.replay
              ? action('cloud-preview', tr('Review OpenAI prompt', '查看 OpenAI 提示词'), true)
              : ''),
        ]
      case 'consent': {
        const preview = this.preview!
        return [
          tr('Approve a single cloud edit', '授权单次云端编辑'),
          group(esc(preview.provider + ' · ' + preview.model), '<pre>' + esc(preview.prompt) + '</pre>'),
          note(
            tr(
              'This sends the prompt above using your signed-in account and quota. Approval expires in three minutes.',
              '这将使用已登录账户及其额度发送上方提示词。授权三分钟后过期。',
            ),
          ) +
            `<label class="confirm"><input type="checkbox" id="approve">${tr('I checked the exact text and confirm this is fictional data.', '我已核对全文并确认这是虚构数据。')}</label>`,
          action('cancel', tr('Cancel', '取消')) +
            '<button disabled data-action="cloud-send" class="primary">' +
            tr('Send once to OpenAI', '向 OpenAI 发送一次') +
            '</button>',
        ]
      }
      case 'edit':
        return [
          tr('Review the edit', '审核编辑结果'),
          masked + group(this.cloud ? 'OpenAI' : simulated(), passage(this.edit)),
          note(
            this.cloud
              ? tr('Check meaning and placeholders before restoration.', '还原前请检查含义和占位符。')
              : tr(
                  'A local example edit was applied. No cloud call was made for this edit.',
                  '已应用本地示例编辑，未调用云端。',
                ),
          ),
          (this.cloud ? local : '') + action('restore', tr('Restore locally', '本机还原'), true),
        ]
      default:
        return [
          tr('Identifiers restored locally', '身份信息已在本机还原'),
          original + group(tr('Edited private copy', '已编辑的私密副本'), passage(this.restored)),
          note(
            tr(
              'The private original is unchanged. Only the separate literature review enters the archive.',
              '私密原件保持不变。仅文献综述部分进入档案库。',
            ),
          ),
          '',
        ]
    }
  }

  private evidence() {
    if (this.stage === 'audit') {
      return [
        tr('Trace each claim', '追溯每条论断'),
        group(analysisText(), dossier.claims.map(passage).join('')) +
          group(
            tr('Archive · 2 fictional papers', '档案库 · 两篇虚构论文'),
            ['Reed-2024', 'Lin-2025'].map((p) => paperLink(p + '.pdf')).join(''),
          ),
        note(
          tr(
            'Spark checks both claims against the original PDF passages on this device.',
            'Spark 将在本机对照 PDF 原文核验两条论断。',
          ),
        ),
        action('audit', tr('Check both claims', '核验两条论断'), true),
      ]
    }
    if (this.stage === 'corrected') {
      return [
        tr('Evidence verified', '证据已核实'),
        group(tr('Revised literature review', '修订后的文献综述'), this.literature()),
        note(
          tr(
            'Two sources checked. One numerical error corrected in your working copy.',
            '已核对两个来源，并在工作副本中更正了一处数值错误。',
          ),
        ),
        '',
      ]
    }
    const audit = this.review!,
      c = audit.rows[this.inspected]
    const proof = c.evidence[0],
      source = audit.papers[proof.paper]
    const claims = audit.rows
      .map(
        (
          row,
          i,
        ) => `<button class="claim" data-action="claim-${i}" aria-pressed="${i === this.inspected}" ${this.accepted.has(i) ? 'disabled' : ''}>
      <span class="micro">${this.accepted.has(i) ? icon('check') : '0' + (i + 1)}</span><span lang="en">${esc(this.accepted.has(i) ? this.revised(row) : row.raw)}</span></button>`,
      )
      .join('')
    return [
      tr('Does the paper support this?', '原文支持这条论断吗？'),
      group(tr('Draft claims', '初稿论断'), claims) +
        group(
          esc(source.title),
          `<p class="byline">${esc(source.authors)} · ${esc(source.year)} · ${tr('Page', '页码')} ${proof.page}</p>
        <blockquote lang="en">${esc(proof.quote)}</blockquote>${paperLink(source.file)}
        ${c.correction ? '<h4>' + tr('Verified revision', '已核实的修订') + '</h4>' + passage(c.correction.sentence) : ''}`,
        ),
      note(
        tr(
          'Choose the wording that the quoted passage establishes.',
          '请根据引文选择有证据支持的表述。',
        ),
      ),
      action('keep', tr('Keep original', '保留原文')) +
        action('correct', tr('Correct the claim', '更正论断')),
    ]
  }
  private revised(row: Claim) {
    if (!row.correction) return row.raw
    return row.correction.sentence.replace(/\.$/, '') + ' ' + row.raw.slice(row.raw.lastIndexOf('('))
  }
  literature() {
    return this.review!.rows.map((r) => passage(this.revised(r))).join('')
  }
  manuscript() {
    return group(reviewText(), passage(this.restored)) + group(analysisText(), this.literature())
  }
  reviewContent(finish: string) {
    const [title, body, help, buttons] = this.station === 0 ? this.privacy() : this.evidence()
    const two = (body.match(/class="sheet"/g) || []).length === 2
    const waiting = this.pending
    const message = {
      missing: tr(
        'An identifier is still visible. Check the name, record, clinic and date.',
        '仍有信息未隐藏，请核对姓名、病历号、诊所和日期。',
      ),
      extra: tr(
        'Keep the clinical finding and program visible for editing.',
        '请保留临床结果与项目名称以便编辑。',
      ),
      decision: tr(
        'That choice conflicts with the source. Compare the numbers in the quotation.',
        '这个选择与原文不符。请对照引文中的数字。',
      ),
      request: tr(
        'No result available. Check the local services and retry.',
        '未收到结果，请检查本机服务并重试。',
      ),
      verify: tr(
        'Spark could not verify the expected evidence. Retry or inspect the recorded run.',
        'Spark 未能核实预期证据。请重试或查看录制结果。',
      ),
      send: tr(
        'No usable reply. A send may have occurred. Check sign-in and review again, or simulate locally.',
        '未收到可用回复。请求可能已发送。请检查登录状态并重新审核，或使用本地模拟。',
      ),
      restore: tr(
        'Restoration blocked. The edit changed a protected value. Try a local edit.',
        '还原已阻止。编辑改变了受保护的内容。请尝试本地编辑。',
      ),
      '': '',
    }[this.error]
    const replay = this.replay || (this.station === 0 ? this.scannedReplay : this.auditReplay)
    const retryReplay =
      (waiting === 'scan' ||
        waiting === 'audit' ||
        (!!message && (this.stage === 'scan' || this.stage === 'audit'))) &&
      !replay
    const decision = `<div class="decision">${waiting ? '' : help}
          ${message ? '<p class="alert" role="alert">' + message + '</p>' : ''}
          ${waiting ? `<p role="status" class="busy"><i></i>${waiting === 'cloud-send' ? tr('Waiting for OpenAI. Leaving cannot recall a sent request.', '等待 OpenAI 回复。离开无法撤回已发送的请求。') : waiting === 'audit' ? tr('Checking PDF passages with Spark…', '正在使用 Spark 核对 PDF 原文…') : waiting === 'scan' ? tr('Scanning locally with Spark…', 'Spark 正在本机扫描…') : tr('Processing locally…', '正在本机处理…')}</p>` : ''}
          <div class="actions">${waiting ? '' : buttons || finish}${retryReplay ? action('replay', tr('Use recorded results', '使用录制结果')) : ''}</div>
        </div>`
    return { title, body, two, replay, decision }
  }
  render() {
    const { title, body, two, replay, decision } = this.reviewContent(
      action('leave', tr('Return to the vault', '返回金库'), true),
    )
    return `<section class="terminal scroll" data-step="${this.stage}">
      <div class="workspace">
        <div class="eyebrow">${icon(this.station ? 'book' : 'lock')} 0${this.station + 1} / ${stationName(this.station)}</div>
        <div class="terminalHeading"><h2>${title}</h2><span class="tag ${replay ? 'replay' : ''}">${replay ? labelReplay() : tr('Fictional case', '虚构病例')} · RV-481</span></div>
        <div class="panels ${two ? 'pair' : ''}">${body}</div>
        ${decision}
        ${!['restored', 'corrected'].includes(this.stage) ? action('leave', tr('Back to facility', '返回研究中心')) : ''}
      </div>
    </section>`
  }
}
export function paperLink(file: string) {
  return `<a class="paperLink" target="_blank" rel="noopener" href="/papers/${encodeURIComponent(file)}">${icon('file')}${esc(file)}${icon('external')}</a>`
}
