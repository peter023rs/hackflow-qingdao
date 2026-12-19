# LocalMind｜ResearchVault 科研证据工作台

**HackFlows S1 青岛站 · Agent 赛道 · B 组全学科科研**

[English & installation](README.en.md) · [技术架构](#architecture) · [本地体验](#demo) · [三分钟演示](JUDGE_DEMO.md) · [邀请参赛团队入驻](#join)

[![HackFlows 青岛站 3D 主会场全景，夕阳穿过侧窗照亮参赛工位和主舞台](output/visuals/hackflow-qingdao/07-Hall-preview.webp)](output/visuals/hackflow-qingdao/07-Hall.webp)

<p align="center">
  <a href="output/visuals/hackflow-qingdao/04-Entrance.webp"><img src="output/visuals/hackflow-qingdao/04-Entrance-preview.webp" width="32%" alt="青岛工业互联网会展中心入口，立面格栅映在前排车辆上"></a>
  <a href="output/visuals/hackflow-qingdao/08-Sunset.webp"><img src="output/visuals/hackflow-qingdao/08-Sunset-preview.webp" width="32%" alt="日落时分，窗框的影子投在长桌和过道上"></a>
  <a href="output/visuals/hackflow-qingdao/09-Night.webp"><img src="output/visuals/hackflow-qingdao/09-Night-preview.webp" width="32%" alt="夜幕下的主会场，舞台大屏和顶灯映在地面上"></a>
</p>

*青岛工业互联网会展中心 · 3D 会场实机画面。下排从左至右为入口、日落和夜场。点击任意画面查看 4K 原图。*

[观看会场漫游](output/protocol-zero/venue-to-vault.webm) · [找到 LocalMind 展位](output/protocol-zero/localmind_conference_4k.jpg) · [在本机进入会场](#demo)

> “Transformer 在 WMT 2014 英译德任务上取得了 41.8 BLEU。”
>
> 论文是真的，作者和年份都对，原文里也确实有 41.8。你会接受这条引用吗？

打开《Attention Is All You Need》的[第 1 页摘要和第 8 页实验结果](papers/paper5-transformer-attention.pdf)，就能发现 **41.8 对应英译法，英译德的成绩是 28.4**。LocalMind 开发了 ResearchVault，帮助研究者在交稿前发现这类容易被忽略的错误，并把判断依据留给下一位复核者。

## 一、项目背景

写论文时，一句话的依据可能分散在几十篇 PDF、几版实验表格和一份不能随意外发的原始记录里。到了导师审稿、合作者复核或自己返修时，往往要重新寻找四个答案。

- **引用对吗？** 找到了相同的数字，还要核对指标、实验条件、比较对象和结论方向。
- **数据算得出来吗？** 表格换过版本，筛选条件或分母变了，稿件里的结果可能还停留在上一版。
- **哪些内容可以交给 AI？** 一段待润色的材料里，可能同时出现身份信息和必须准确保留的数值。
- **别人能复核吗？** 只留下一段修改后的文字，很难解释原句为什么改、证据在哪、结果怎么算。

## 二、项目介绍

ResearchVault 把**文献核查、数据复算和隐私审阅**放在同一套本地工具里。研究者选择资料，星火模型协助理解问题，程序从原文取证或根据原始数据计算，最后由作者决定是否接受修改。

我们还用 3D 重建了本届黑客松的青岛会场。参观者可以在会场里找到 LocalMind，和虚拟队员交流，坐下体验核查流程。想直接验证技术效果，也可以跳过会场，让系统现场检查一句英文论断。

## 三、核心功能

### 01｜从论文原句核查引用

在[文献工作区](CITATION_DEMO.md)导入可检索的 PDF，或从[公开文献库](papers/README.md)选择资料。内置 16 份 PDF，其中 3 份中文、13 份英文。中英文都支持检索和原文问答，目前逐句核查支持英文稿件和英文文献。

系统会区分原文支持、原文矛盾、证据只覆盖部分条件、引错论文和证据不足。点击一条结果，可以查看高亮原句、上下文、文件名和 PDF 页码。即使另一篇论文支持这个结论，原来的错误归引仍会被标出。

<details>
<summary>查看图解 · 疲劳评分下降了 30% 还是 13%？</summary>

![虚构示例中，作者打开引文对应的 PDF 页，把初稿中的 30% 更正为 13%。](output/visuals/hackflow-qingdao/02-citations-zh.png)

</details>

### 02｜用原始数据复算结论

在[科学分析工作区](SCIENTIFIC_DEMO.md)导入 CSV 或 XLSX，确认实测列、预测列和单位。在材料硬度示例中，三次预测误差分别为 +1、−2、+3 HV。取绝对值再求平均，得到 **(1 + 2 + 3) ÷ 3 = 2.00 HV**，与稿件中报告的 0.15 HV 不符。

研究者可以继续查看残差图、散点图和误差分布。在引文工作区复算表格统计量时，还可以展开查看参与计算的行号、筛选条件、公式和文件摘要。

<details>
<summary>查看图解 · 预测硬度与实测值相差多少？</summary>

![从三组实测值与预测值计算平均绝对误差，复核稿件中的硬度数据。](output/visuals/hackflow-qingdao/03-science-zh.png)

</details>

### 03｜先审阅脱敏内容，再授权润色

[隐私工作区](MEDICAL_DEMO.md)用虚构病历演示处理过程。星火和本地规则标出可能的身份信息，用户检查并补选后，系统用占位符替换原文。选择 AStudio 润色时，一次授权在十分钟内允许读取一次脱敏稿、提交一次修改。返回稿通过占位符、行位置和数值检查后，用户可在本机恢复原文。

> **请只使用虚构病历。** 自动识别可能漏掉敏感信息。AStudio 等外部客户端可能把获准读取的内容发送给云端模型。原文与占位符映射留在本机，发送前仍需逐字检查预览。

<details>
<summary>查看图解 · 谁能看到患者的姓名？</summary>

![虚构姓名在本机被替换为占位符，用户检查润色结果后在本机恢复姓名。](output/visuals/hackflow-qingdao/01-privacy-zh.png)

</details>

### 04｜保留原稿、修改决定和复核证据

支持 Word、LaTeX、Markdown 和纯文本稿件。作者可以逐条采纳或撤销建议，把修改写入副本，并导出独立的 HTML 核查报告。报告保留原始论断、证据、页码、修改决定和已执行的数据检查。可选 APA 7、IEEE、Nature、Vancouver 和 GB/T 7714 等引用格式。

[查看本次英译德核查报告](output/astudio/transformer-audit.html) · [查看 AStudio 本地调用记录](researchvault/citations/web/astudio-run.json)

### 05｜走进青岛黑客松会场

我们参考现场影像重建了入口立面、主舞台、倾斜的灯带和成排的工位。切换到「会场灯光」可以看到现场封闭的西墙。日落和夜场则是我们对同一空间的创作，虚拟侧窗让光线掠过桌面，落在过道的地面上。[了解场景建模与光照](game/README.md#reference-material-and-rendering)

在[网页版 3D 会场](game/README.md)按 **B** 搜索真实队名，选中后，主舞台大屏会切换到对应的开幕式名单页。按 **J** 可以与模拟评委小岚交流，或进入引文挑战。选择「互动会场」后，还可以走到 LocalMind 展位，按 **E** 入座。

## 四、项目创新点

1. **让模型选择证据，让程序从原文取句。** 模型返回候选句编号，程序按编号取出 PDF 中的文本，降低模型抄错数字、改写引文或截断句子的风险。
2. **把“论文写了什么”和“数据能否复现”分开核查。** 文献原句可以证明作者报告过某个结果。要独立复算，还需要原始数据、计算方法和筛选条件。
3. **把不同权限交给不同工具。** 公开论文核查只读取目录中的指定 PDF，私人文献库由用户选择，脱敏稿另行授权。评审页面无法打开个人保存的文献库。
4. **让评委现场改变问题。** 评委可以把 41.8 改成 28.4，或换一篇论文，重新运行核查。现场结果与预先录制的工具调用分开展示。

<a id="architecture"></a>

## 五、技术架构

三个工作区共用本机的 **Spark X2.6-4B**。Python 服务通过 llama.cpp 调用模型，浏览器负责展示证据和收集用户决定。AStudio 通过 MCP 调用同一套核查逻辑。

```mermaid
flowchart TD
    A["3D 会场 · LocalMind 展位"] --> B["浏览器科研工作台"]
    B --> C["文献核查"]
    B --> D["科学分析"]
    B --> E["隐私审阅"]
    F["AStudio · 公开论文 Skill"] --> G["只读 MCP 工具"]
    G --> C
    C --> H["检索候选段落，星火判断论断与原文的关系"]
    H --> I["从 PDF 取出原句，核对页码、数值和归引"]
    D --> J["星火辅助选列，用户确认后由本地程序复算"]
    E --> K["本地识别与替换，用户审阅授权范围"]
    I --> L["作者复核"]
    J --> L
    K --> L
    L --> M["保存工作副本或导出核查报告"]
```

<a id="start-citation-review-with-semantic-search"></a>

### 文献如何进入索引

- **[英文检索](researchvault/citations/vectors.py)** 将按页切分的段落送入 MiniLM，生成 384 维向量，通过 sqlite-vec 检索，再结合加权关键词排序。未安装向量模型时仍可使用关键词检索。
- **[中文检索](rag.py)** 按页码和章节组织文本，使用 BGE 和 Chroma 检索。模型不可用时回退到 TF-IDF。混合文献库按查询语言选择检索范围。
- **[证据判定](researchvault/citations/audit.py)** 结合原句、数字、研究条件和被引文献检查论断。存在冲突时保留反例，证据不足时不自动补引。会议发表年份和 arXiv 修订年份可分别记录。
- **[本地存储](researchvault/citations/library.py)** 仅在用户选择保存文献库时，将 PDF、段落、元数据和可用的英文向量写入本机 SQLite。该数据库未加密，需妥善保管。

[安装中英文语义检索组件](README.en.md#start-citation-review-with-semantic-search)

<a id="use-researchvault-in-astudio"></a>

### AStudio 如何完成一次核查

选择 [`@researchvault-public`](skills/researchvault-public/SKILL.md) 后，智能体可通过[公开论文 MCP 服务](researchvault/citations/public.py)执行下列步骤。未指定文件时，可先用 `list_public_papers` 查找文献。

1. `search_public_paper` 在指定 PDF 内检索翻译任务和 BLEU 指标。
2. `verify_public_claim` 检查原句，判断 41.8 是否属于英译德。
3. `confirm_public_quote` 重新打开对应 PDF 页，逐字比对提取的引文。
4. 再次调用 `verify_public_claim`，复核改成 28.4 后的句子。

[配置 AStudio 与下载 Skill](JUDGE_DEMO.md#astudio) · [个人文献库与脱敏编辑配置](README.en.md#use-researchvault-in-astudio)

### 数据、隐私与会场如何衔接

[科学分析模块](rv_visual/analysis.py)负责确认任务和数据列，[绘图模块](rv_visual/plots.py)根据计算结果生成图表。[脱敏模块](researchvault/masking.py)维护占位符与原文的对应关系，[授权模块](researchvault/astudio.py)控制临时访问。浏览器会场使用 TypeScript、Three.js 和 WebGL 2，[展位电脑](game/src/research/desk.ts)通过[本机服务](researchvault/game.py)接入这些工作区。另有 [Unreal Engine 会场版本](unreal/README.md)。

### 我们怎样验证

[开发用例](output/public-benchmark.json)通过 18/18，另选 4 篇论文设计的[独立用例](output/public-holdout.json)通过 8/8。两次测试共返回 35 条引文，重新打开对应 PDF 页后全部匹配。用例涵盖数字互换、错误归引、否定关系和无证据情形。

这些结果来自人工挑选的小样本。引文匹配只能说明文字确实在对应页面出现。扫描件、图表、跨段论证和复杂排版仍可能影响核查，研究者需要检查上下文和研究方法。

## 六、应用场景

- **论文写作与组会审稿**　把有争议的一句话投到屏幕上，打开原始文献，核对实验对象、条件和指标。
- **材料与工程实验**　对照实测值和预测值重算误差，检查单位、异常点和报告精度。
- **科研教学**　让学生先判断一条引用是否成立，再用公开论文验证，练习区分“证据不足”和“原文明确反驳”。
- **团队协作**　把工作副本和核查报告交给下一位作者，让对方能追到具体页码、数据行和修改理由。

<a id="demo"></a>

## 七、项目体验

**免安装预览**　[从会场走到工作台](output/protocol-zero/venue-to-vault.webm) · [会场漫游与对话](output/protocol-zero/walk_stop_and_chat.webm) · [引文核查图解](output/visuals/hackflow-qingdao/02-citations-zh.png) · [数据复算图解](output/visuals/hackflow-qingdao/03-science-zh.png) · [隐私审阅图解](output/visuals/hackflow-qingdao/01-privacy-zh.png)

**本地交互体验**　克隆仓库，在项目根目录按系统选择命令。首次启动会安装依赖并下载约 3.54 GB 的星火模型，建议预留至少 6 GB 空间。运行期间请保持终端开启。

```bash
git clone https://github.com/peter023rs/hackflow-qingdao.git
cd hackflow-qingdao
```

| 体验入口 | macOS | Windows PowerShell |
| --- | --- | --- |
| [公开论文挑战](http://127.0.0.1:8769/) | `./start.sh --judge` | `.\start.cmd --judge` |
| [3D 会场与全部工作区](http://127.0.0.1:8767/venue.html) | `./start.sh --game` | `.\start.cmd --game` |
| [个人文献库](http://127.0.0.1:8766/) | `./start.sh --citations` | `.\start.cmd --citations` |
| [虚构病历脱敏](http://127.0.0.1:8765/) | `./start.sh` | `.\start.cmd` |
| [科学分析](http://127.0.0.1:8768/) | `./start.sh --scientific` | `.\start.cmd --scientific` |

首次体验建议先运行 `--judge`，点击 **Review with Spark**，再点 **Open PDF** 核对原文。展开 **Inspect recorded AStudio CLI calls** 可查看此前使用 AStudio 自带命令行客户端与本地星火模型完成的调用记录。运行 3D 会场还需要 Node.js 22.12+、npm 和支持 WebGL 2 的浏览器。

[完整安装说明](README.en.md#installation-details) · [评审与复现实验指南](JUDGE_DEMO.md) · [会场操作说明](game/README.md)

<a id="join"></a>

## 八、未来展望

### 邀请本届 Agent 赛道的伙伴，把作品带回青岛会场

我们按照开幕式第 47 至 49 页的名单，在 3D 会场里保留了全部 **79 条真实队名记录**。现在按 **B** 就能搜到自己的队名。我们希望下一步，大家还能走到那张桌子前，亲手试一试你们在黑客松里做出的产品。

**我们诚邀本届 HackFlows 青岛站 Agent 赛道的每支队伍，一起把自己的作品放进这座 3D 会场。** 我们设想由团队自己选择展示方式，可以是一段演示视频、一个在线体验入口，也可以是能在展位电脑上直接操作的产品。比赛结束后，没来得及逛完现场的人，仍然可以回到会场，发现当时错过的作品。

目前已实现[队名搜索与大屏展示](game/src/venue/program.ts)，其他团队的产品接入还在规划中。有兴趣的伙伴，欢迎[在 GitHub Issues 留言](https://github.com/peter023rs/hackflow-qingdao/issues/new)，写下**参赛队名、作品简介和可公开的体验链接**。也欢迎在留言里告诉我们，你们最想让参观者亲手试哪一步。

### 继续完善科研核查

- 把逐句核查扩展到中文稿件、跨语言引用、论文表格和图中数据。
- 记录数据版本、计算参数和修改历史，让合作者能重新执行同一次检查。
- 扩充跨学科测试集，请不同领域的研究者标注证据边界，公开典型误判和漏检案例。

## 九、我们的愿景

我们希望，下一位读到论文的人能从一句结论回到原文和数据，下一位走进青岛会场的人也能从一个队名找到一件可以亲手体验的作品。

**让科研结论经得起复核，让黑客松的作品在散场后依然有人使用。**
