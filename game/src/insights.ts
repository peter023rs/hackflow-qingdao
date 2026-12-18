import { esc, icon, tr } from './ui'
import { type Mission, paperLink } from './mission'
import dossier from '../fixtures/case.json'
import capture from '../fixtures/review.ndjson?raw'
import { type Instrument, instrument } from './schematics'

type Document = { file: string; title: string; authors: string; year: string; bytes: number }
type Passage = { paper: number; page: number; text: string; terms: string[]; vector: number[] }
export type Snapshot = {
  library: { name: string; id: string; indexBytes: number }
  papers: Document[]
  passages: Passage[]
  retrieval: string
  rankings: { paper: number; score: number; overlap: number }[][]
  vectorBytes: number
  schema: Record<string, string>
}
export type Totals = { libraries: number; papers: number; bytes: number }
export type Table = 'libraries' | 'papers' | 'passages' | 'embeddings' | 'map' | 'claims'
type Node = {
  graphic: Instrument
  label: string
  service: string
  description: string
  example: string
  table: Table
}
const captured: NonNullable<Mission['review']>['rows'] = capture
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line).row)
  .filter(Boolean)
export function inspectButton(key: string, label: string, attrs = '') {
  return `<button type="button" data-inspect="${key}" ${attrs}>${label}</button>`
}
const display = (title: string, value: string) =>
  `<div class="reading"><small>${title}</small>${value}</div>`
const rows = (pairs: string[][]) =>
  pairs.map(([k, v]) => `<div class="field"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')
const tokens = (m: Mission) =>
  dossier.identifiers.map(({ text, kind }, i) => ({
    text,
    kind,
    token:
      m.copy?.masked.match(/\[RV_[A-Z]+_[A-F0-9]{10}_\d+\]/g)?.[i] ?? '[' + kind + '_' + (i + 1) + ']',
  }))
const mapping = (m: Mission) =>
  tokens(m)
    .map(
      ({ text, token }) =>
        `<div class="mapping"><span>${esc(text)}</span>${icon('arrow')}<code>${esc(token)}</code></div>`,
    )
    .join('')
const withNumber = (value: string) => esc(value).replace(/\b(30%|13%|80\b)/g, '<strong>$1</strong>')
export const groupName = (table: Table) =>
  ({
    libraries: tr('Library', '文献库'),
    papers: tr('PDF files', 'PDF 文件'),
    passages: tr('Passages', '文献片段'),
    embeddings: tr('Embeddings', '向量'),
    map: tr('Mask map', '脱敏映射'),
    claims: tr('Evidence', '证据'),
  })[table]
export function mapNodes(m: Mission, privacy: boolean, s?: Snapshot): Node[] {
  const tag = tr('Example', '示例')
  const run = tr('This run', '本次任务')
  const mask = tokens(m).reduce((str, pair) => str.replace(pair.text, pair.token), dossier.note)
  const verified = m.review?.rows ?? captured
  const mismatch = verified[1]
  const quote = mismatch.evidence[0].quote
  const proofLabel = m.review
    ? m.auditReplay
      ? tr('Recorded review', '录制核验')
      : run
    : tr('Recorded example', '录制示例')
  const service = s?.retrieval ?? tr('Local index', '本机索引')
  if (privacy)
    return [
      {
        graphic: 'note',
        label: tr('Private note', '私密病例'),
        service: 'Browser · :8767',
        table: 'map',
        description: tr(
          'The game separates the case note from the two research claims. Only this paragraph enters the privacy scan.',
          '游戏将病例与两条研究论断分开，仅将这段病例交给隐私扫描服务。',
        ),
        example: display(tr('Fictional case · RV-481', '虚构病例 · RV-481'), dossier.note),
      },
      {
        graphic: 'chip',
        label: tr('Find identifiers', '识别身份信息'),
        service: 'Spark + rules · :8765',
        table: 'map',
        description: tr(
          'The privacy service asks local Spark on port 18088 for exact spans. Pattern rules also check dates, IDs and contact details. The player reviews the suggestions.',
          '隐私服务调用本机 18088 端口的 Spark 提取原文片段。规则补查日期、编号和联系方式，最终由玩家核对。',
        ),
        example: display(
          m.scanned
            ? m.scannedReplay
              ? tr('Recorded suggestions', '录制建议')
              : run
            : tr('Expected identifiers', '预期识别项'),
          rows((m.scanned ? m.suggestions : dossier.identifiers).map((i) => [i.kind, i.text])),
        ),
      },
      {
        graphic: 'mask',
        label: tr('Replace values', '替换敏感值'),
        service: 'Review.prepare()',
        table: 'map',
        description: tr(
          'Each selected value gets a placeholder tied to one revision. The local review can rebuild the mapping. It never goes into the citation database.',
          '每个选中值都替换为当前版本专用的占位符。映射可由本机审核数据重建，不写入文献数据库。',
        ),
        example: display(m.copy ? run : tr('Simplified example', '简化示例'), mapping(m)),
      },
      {
        graphic: 'gate',
        label: tr('Review & approve', '预览与授权'),
        service: 'MCP · single use',
        table: 'map',
        description: tr(
          'A cloud edit needs your approval of the exact masked prompt. A three-minute ticket binds its contents and model. Changing the copy invalidates approval.',
          '云端编辑需明确授权完整脱敏提示词。三分钟内有效的一次性凭证绑定提示词与模型，更改文本会使授权失效。',
        ),
        example: display(m.copy ? tr('Masked excerpt', '脱敏片段') : tag, esc(mask)),
      },
      {
        graphic: 'cloud',
        label: tr('Optional edit', '可选云端编辑'),
        service: 'Codex → OpenAI',
        table: 'map',
        description: tr(
          'The local MCP broker hands only the approved editing prompt to Codex. The original values and map stay here. Simulation skips the external service.',
          '本机 MCP 代理仅将已批准的编辑提示词传给 Codex，原值和映射保留在本机。本地模拟跳过外部服务。',
        ),
        example: display(
          m.edit
            ? m.cloud
              ? 'OpenAI'
              : tr('Simulated edit', '模拟编辑')
            : tr('Cloud boundary', '云端边界'),
          m.edit
            ? esc(m.edit)
            : rows([
                [tr('May leave', '可发送'), tr('Prompt + masked copy', '提示词与脱敏副本')],
                [tr('Stays here', '保留在本机'), tr('Original + map', '原文与映射')],
              ]),
        ),
      },
      {
        graphic: 'restore',
        label: tr('Restore locally', '本机还原'),
        service: 'Review.restore()',
        table: 'map',
        description: tr(
          'Local checks compare token order, line positions, measurements and clinical qualifiers. A mismatch blocks restoration. A human still reviews the result.',
          '本机核对占位符顺序、行号、测量值与临床限定词。不匹配则停止还原，最终仍需人工复核。',
        ),
        example: display(
          m.restored ? run : tag,
          esc(m.restored || dossier.note.replace('that there was less', 'less')),
        ),
      },
    ]
  return [
    {
      graphic: 'books',
      label: tr('Read papers', '读取论文'),
      service: 'pypdf · :8766',
      table: 'papers',
      description: tr(
        'The citation service reads the two English PDFs locally. It keeps the filename, paper metadata and page number with each passage.',
        '引文服务在本机读取两篇英文 PDF。每个片段都关联文件名、论文信息与页码。',
      ),
      example: display(
        tr('Fictional papers', '虚构论文'),
        paperLink('Lin-2025.pdf') + paperLink('Reed-2024.pdf'),
      ),
    },
    {
      graphic: 'database',
      label: tr('Build index', '构建索引'),
      service,
      table: 'embeddings',
      description: tr(
        'Overlapping passages retain exact page text and keywords. When installed, MiniLM adds a vector per passage for local similarity search. Saving a library to disk is optional.',
        '按页切分重叠片段，保留原始文字和关键词。安装 MiniLM 后，每段还会生成向量用于本机相似度搜索。文献库可选择保存到磁盘。',
      ),
      example: display(
        tr('Demo index', '演示索引'),
        s
          ? rows([
              [tr('Documents', '论文'), String(s.papers.length)],
              [tr('Passages', '片段'), String(s.passages.length)],
              [
                tr('Vector size', '向量维度'),
                s.vectorBytes ? String(s.passages[0].vector.length) : tr('Keywords only', '仅关键词'),
              ],
            ])
          : service,
      ),
    },
    {
      graphic: 'search',
      label: tr('Retrieve passages', '检索片段'),
      service: 'Library.ranked()',
      table: 'passages',
      description: tr(
        'The index ranks candidate passages by weighted keyword overlap and optional vector similarity. Relevance measures a match in topic. The number can still be wrong.',
        '索引根据关键词加权重合度与可选向量相似度排列候选片段。相关性仅表示主题相近，数字仍可能有误。',
      ),
      example: display(
        tr('Demo retrieval · claim 02', '演示检索 · 论断 02'),
        withNumber(mismatch.raw) + (s ? rankings(s, 1) : ''),
      ),
    },
    {
      graphic: 'compare',
      label: tr('Compare claim', '比对论断'),
      service: 'Spark · :18088',
      table: 'claims',
      description: tr(
        'Local Spark compares the claim and passage for the same outcome and conditions. Here both discuss fatigue, but the reported reduction differs.',
        '本机 Spark 对照相同指标与条件下的原文和论断。两者均涉及疲劳，但报告的降幅不同。',
      ),
      example: display(proofLabel, compareNumbers()),
    },
    {
      graphic: 'quote',
      label: tr('Verify quote', '验证引文'),
      service: 'audit.assess()',
      table: 'passages',
      description: tr(
        'The reviewer checks that the quotation occurs in the indexed page text, then checks shared terms and numbers. Open the PDF to confirm the result yourself.',
        '审核程序检查引文是否真实存在于索引页中，并检查共同词汇与数字。可以打开 PDF 人工核对。',
      ),
      example: display(
        proofLabel + ' · Lin, p. 1',
        '“' + withNumber(quote) + '”' + paperLink('Lin-2025.pdf'),
      ),
    },
    {
      graphic: 'restore',
      label: tr('Correct the copy', '修订副本'),
      service: 'audit.correction()',
      table: 'claims',
      description: tr(
        'Spark checks its rewrite against the exact quote in a separate pass. Only the player can apply that revision to the working copy.',
        'Spark 再次根据原文核验改写后的句子。只有玩家确认后才会将修订应用到工作副本。',
      ),
      example: display(
        m.accepted.has(1) ? tr('Applied locally', '已在本机应用') : proofLabel,
        withNumber(mismatch.correction!.sentence),
      ),
    },
  ]
}
function compareNumbers() {
  return `<div class="comparison">${[
    [tr('Draft', '初稿'), 30],
    [tr('Source', '原文'), 13],
  ]
    .map(
      ([name, value]) =>
        `<div><span>${name}</span><svg viewBox="0 0 30 2" preserveAspectRatio="none" aria-hidden="true"><rect width="${value}" height="2" fill="currentColor"/></svg><b>${value}%</b></div>`,
    )
    .join('')}</div>`
}
function rankings(data: Snapshot, claim: number) {
  return data.rankings[claim]
    .map(
      ({ paper, score }) =>
        `<div class="score"><span>${esc(data.papers[paper].file)}</span><meter min="0" max="1" value="${score}" aria-label="${tr('Retrieval score', '检索得分')}"></meter><b>${score.toFixed(3)}</b></div>`,
    )
    .join('')
}

export function flowDiagram(nodes: Node[], step: number) {
  return nodes
    .map(
      (n, i) => `<div class="component" data-index="${i}">
    ${inspectButton('step-' + i, `<span class="ordinal">0${i + 1}</span>${instrument(n.graphic)}<b>${n.label}</b><small>${esc(n.service)}</small>`, `aria-pressed="${step === i}"`)}
    ${i === 5 ? '' : `<span class="wire ${step === i ? 'transmitting' : ''}" aria-hidden="true"></span>`}</div>`,
    )
    .join('')
}
export function nodeDetail(node: Node, step: number) {
  return `<div class="stepHead"><span class="micro">${tr('Stage', '步骤')} 0${step + 1} / 06</span>
    <div>${inspectButton('prev', icon('back'), `aria-label="${tr('Previous stage', '上一步')}"`)}${inspectButton('next', icon('arrow'), `aria-label="${tr('Next stage', '下一步')}"`)}</div></div>
    <h3>${node.label}</h3><p>${node.description}</p>${node.example}
    ${inspectButton('table-' + node.table, icon('database') + tr('Inspect ', '查看') + groupName(node.table) + icon('arrow'), 'class="inspectLink"')}`
}
const bytes = (n: number) => n.toLocaleString('en-US') + ' B'
const link = (id: string, text: string) => inspectButton(id, text + icon('arrow'), 'class="inspectLink"')
const choose = (labels: string[], current: number) =>
  `<div class="recordPick">${labels.map((label, i) => inspectButton('row-' + i, esc(label), `aria-pressed="${i === current}"`)).join('')}</div>`
function vectorView(p: Passage) {
  const data = p.vector
  if (!data.length)
    return `<p>${tr('This index uses keywords. Install the optional MiniLM model to inspect embedding vectors.', '当前索引使用关键词。安装可选 MiniLM 模型后可查看向量。')}</p>`
  const max = Math.max(...data.map(Math.abs))
  const bars = data
    .map(
      (v, i) =>
        `<path d="M${i * 3 + 1} 82v${(-v * 76) / max}" stroke="${v < 0 ? '#ffb176' : '#77f7fa'}" stroke-width="2"><title>${i + 1} · ${v.toFixed(6)}</title></path>`,
    )
    .join('')
  return `<div class="vector">
    <div class="stepHead"><b>MiniLM · ${data.length} × float32</b><span>± ${max.toFixed(3)}</span></div>
    <svg viewBox="0 0 ${data.length * 3} 164" role="img" aria-label="${tr('Embedding values around zero', '围绕零分布的向量分量')}"><path d="M0 82H${data.length * 3}" stroke="#7299aa"/>${bars}</svg>
    <input type="range" value="1" min="1" max="${data.length}" aria-label="${tr('Dimension', '维度')}">
    <div class="stepHead"><span>${tr('Dimension', '维度')} <output>1 · ${data[0].toFixed(6)}</output></span><span>${tr('Above / below zero', '正值 / 负值')}</span></div>
  </div>`
}
function record(m: Mission, s: Snapshot, table: Table, i: number) {
  if (table === 'libraries')
    return `<div class="libraryIntro">${instrument('database')}<div><h3>${esc(s.library.name)}</h3><code>libraries · ${s.library.id}</code></div></div>
    ${rows([
      [tr('PDF files', 'PDF 文件'), String(s.papers.length)],
      [tr('Searchable passages', '可检索片段'), String(s.passages.length)],
      [tr('Compressed index', '压缩索引'), bytes(s.library.indexBytes)],
      [tr('Vector storage', '向量存储'), bytes(s.vectorBytes)],
    ])}
    <p>${tr('This in-memory SQLite database uses the same schema as the citation workspace. It contains only the two fictional papers. The saved library on disk is separate.', '此内存 SQLite 数据库使用文献工作台的实际表结构，只包含两篇虚构论文。磁盘上的个人文献库与此隔离。')}</p>
    <details><summary>${tr('Show SQLite schema', '查看 SQLite 表结构')}</summary>${Object.values(
      s.schema,
    )
      .map((sql) => '<pre>' + esc(sql) + '</pre>')
      .join('')}</details>
    ${link('table-papers', tr('Browse papers', '浏览论文'))}`
  if (table === 'map')
    return `<h3>${m.copy ? tr('Current placeholders', '当前占位符') : tr('Example placeholders', '占位符示例')}</h3><p>${m.copy ? tr('These are the actual substitutions for this revision. They stay in the local review.', '下方为当前版本的真实替换值，仅保留在本机审核流程中。') : tr('Simplified example. Mask the note to see the exact replacements for your run.', '下方为简化示例。完成脱敏后可查看本次任务的实际替换值。')}</p>
    ${mapping(m)}
    ${display(tr('Masked excerpt', '脱敏片段'), esc(m.copy?.masked ?? tokens(m).reduce((v, p) => v.replace(p.text, p.token), dossier.note)))}
    ${link('privacy', tr('Follow the privacy flow', '查看脱敏流程'))}`
  const audit = m.review?.rows ?? captured
  if (table === 'claims') {
    const row = audit[i],
      e = row.evidence[0]
    return (
      choose([tr('01 · Enrollment', '01 · 入组人数'), tr('02 · Fatigue', '02 · 疲劳评分')], i) +
      display(tr('Draft', '初稿'), withNumber(row.raw)) +
      display(esc(s.papers[e.paper].file) + ' · p. ' + e.page, '“' + withNumber(e.quote) + '”') +
      `<h3>${row.yes ? tr('Supported', '原文支持') : tr('Contradiction', '原文矛盾')}</h3>${row.correction ? compareNumbers() : ''}
      <p>${tr('Retrieval score measures relevance, not truth.', '检索得分只反映主题相关性。')}</p>${rankings(s, i)}
      ${link('passage-' + e.paper, tr('Inspect source passage', '查看原文片段'))}`
    )
  }
  const passage = s.passages[i],
    paper = s.papers[table === 'papers' ? i : passage.paper]
  const picker = choose(
    (table === 'papers' ? s.papers : s.passages.map((p) => s.papers[p.paper])).map((p) => p.file),
    i,
  )
  if (table === 'papers')
    return (
      picker +
      `<h3>${esc(paper.title)}</h3>` +
      rows([
        [tr('Author', '作者'), paper.authors],
        [tr('Year', '年份'), paper.year],
        ['PDF · BLOB', bytes(paper.bytes)],
        [tr('Library key', '文献库键'), s.library.id],
      ]) +
      paperLink(paper.file) +
      link('passage-' + i, tr('See indexed text', '查看索引文本'))
    )
  if (table === 'embeddings')
    return (
      picker +
      vectorView(passage) +
      `<p>${tr('Vectors encode passages for similarity search. Each component is a coordinate. Spark still checks the original passage before accepting a citation.', '向量将片段编码以供相似度检索。每个分量都是一个坐标。引用前，Spark 仍需核对原文。')}</p>` +
      link('passage-' + passage.paper, tr('See input text', '查看输入文本'))
    )
  const quote = audit
    .flatMap((r) => r.evidence)
    .find((e) => e.paper === passage.paper && passage.text.includes(e.quote))?.quote
  const text = quote
    ? esc(passage.text).replace(esc(quote), '<mark>' + esc(quote) + '</mark>')
    : esc(passage.text)
  return (
    picker +
    `<div class="stepHead"><b>${esc(paper.title)} · p. ${passage.page}</b>${paperLink(paper.file)}</div>
  <p class="sourceText" lang="en">${text}</p>
  <details><summary>${passage.terms.length} ${tr('indexed terms', '个索引词')}</summary><code>${passage.terms.map(esc).join(' · ')}</code></details>` +
    (s.vectorBytes ? link('vector-' + i, tr('View embedding', '查看向量')) : '')
  )
}
export function database(
  m: Mission,
  s: Snapshot,
  table: Table,
  row: number,
  totals?: Totals | 'loading' | 'error',
) {
  const tableButton = (id: Table, count: number) =>
    inspectButton(
      'table-' + id,
      groupName(id) + '<span>' + count + '</span>',
      `aria-pressed="${table === id}"`,
    )
  const source = {
    libraries: 'SQLite · libraries',
    papers: 'SQLite · papers',
    passages: 'libraries.idx · zlib / JSON',
    embeddings: 'SQLite · embeddings.vectors',
    map: tr('Local memory · No SQL storage', '本机内存 · 不写入数据库'),
    claims:
      m.review && !m.auditReplay ? tr('Live review', '实时核验') : tr('Recorded review', '录制核验'),
  }[table]
  return `<div class="dbView">
    <nav class="tables">
      <div class="micro">SQLite · :memory:</div>
      ${tableButton('libraries', 1)}${tableButton('papers', s.papers.length)}
      ${tableButton('passages', s.passages.length)}${tableButton('embeddings', s.vectorBytes ? s.passages.length : 0)}
      <div class="micro">${tr('Session data', '会话数据')}</div>
      ${tableButton('map', tokens(m).length)}${tableButton('claims', dossier.claims.length)}
      <div class="localTotals"><small>${tr('Saved on this device', '本机已保存')}</small>
      ${
        typeof totals === 'object'
          ? rows([
              [tr('Libraries', '文献库'), String(totals.libraries)],
              [tr('PDF files', 'PDF 文件'), String(totals.papers)],
              [tr('PDF size', 'PDF 大小'), bytes(totals.bytes)],
            ])
          : ''
      }
      ${totals === 'error' ? tr('Unable to read totals.', '无法读取统计。') : ''}
      ${inspectButton('totals', totals === 'loading' ? tr('Loading…', '加载中…') : totals ? tr('Hide totals', '隐藏统计') : tr('Show totals only', '仅显示数量'), totals === 'loading' ? 'disabled' : '')}</div>
    </nav>
    <article class="records"><div class="stepHead"><span class="micro">${source}</span><small>${tr('Read only', '只读')}</small></div>
      ${record(m, s, table, row)}
    </article>
  </div>`
}

export function runLog(m: Mission) {
  const labels = {
    scan: tr('Find identifiers', '识别身份信息'),
    prepare: tr('Mask case note', '病例脱敏'),
    restore: tr('Restore locally', '本机还原'),
    'cloud-preview': tr('Prepare approval', '准备授权'),
    'cloud-send': tr('Request cloud edit', '请求云端编辑'),
    audit: tr('Check both citations', '核对引文'),
    simulate: tr('Simulate edit', '模拟编辑'),
    keep: tr('Keep original', '保留原文'),
    correct: tr('Correct claim', '更正论断'),
  }
  const maxTime = Math.max(1, ...m.events.map((e) => e.ms ?? 0))
  return `<div class="log"><header><h3>${tr('Current mission', '本次任务')}</h3>
    <p>${tr('Request times include local processing and network waits. Opening a diagram never runs the service.', '用时包含本地处理及网络等待。打开架构图不会调用推理服务。')}</p></header>
    ${!m.events.length && !m.pending ? `<div class="logEmpty">${instrument('chip')}<b>${tr('No operations yet', '暂无操作')}</b><p>${tr('Start a scan or a citation check to see timings and decisions here.', '运行扫描或核对引文后，可在此查看耗时和审核决定。')}</p></div>` : ''}
    ${m.events
      .map(({ job, ms, replay, status }, index) => {
        const kind = replay
          ? tr('Replay', '录制')
          : job === 'cloud-send'
            ? 'OpenAI'
            : job === 'simulate'
              ? tr('Simulation', '模拟')
              : job === 'scan' || job === 'audit'
                ? 'Spark'
                : tr('Local', '本机')
        const result =
          status === 'ok'
            ? tr('Done', '完成')
            : status === 'cancelled'
              ? tr('Stopped', '停止')
              : tr('Review', '待核对')
        return `<div class="logLine"><small>${String(index + 1).padStart(2, '0')}</small><b>${labels[job]}</b><span>${kind}</span><em class="${status}">${result}</em>
        ${ms !== undefined ? `<meter min="0" max="${maxTime}" value="${ms}" aria-label="${labels[job]}"></meter><code>${ms} ms</code>` : '<span></span><code>' + tr('Player', '玩家') + '</code>'}</div>`
      })
      .join('')}
    ${m.pending ? '<p role="status">' + labels[m.pending] + '…</p>' : ''}
    ${m.events.some((e) => e.job === 'cloud-send') ? '<p>' + tr('Stopping a request does not retract a send.', '停止请求无法撤回已发送的数据。') + '</p>' : ''}
  </div>`
}
