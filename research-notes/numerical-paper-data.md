# Research papers with numerical data on GitHub

## Chemistry

### FreeSolv | Reproduce a published error statistic

Duarte Ramos Matos et al., [Approaches for Calculating Solvation Free Energies and Enthalpies Demonstrated with an Update of the FreeSolv Database](https://pmc.ncbi.nlm.nih.gov/articles/PMC5648357/) (2017), Figure 2 and the accompanying results.

[GitHub data, v0.5](https://github.com/MobleyLab/FreeSolv/blob/v0.5/database.txt) · [Raw text](https://raw.githubusercontent.com/MobleyLab/FreeSolv/v0.5/database.txt) · [Release history and data license](https://github.com/MobleyLab/FreeSolv#license)

The paper's file has 643 records. Skip the three header lines and split on semicolons. Columns 4 and 6 give experimental and calculated hydration free energies in kcal/mol. Columns 5 and 7 give their uncertainties. For ethanol the measured and calculated values are -5.00 and -3.39 kcal/mol.

I averaged the absolute differences across all 643 records and multiplied by 4.184 to convert to kJ/mol. The result was 4.6647 kJ/mol, which rounds to the paper's 4.7 kJ/mol. The authors later removed a duplicate, so [v0.52](https://github.com/MobleyLab/FreeSolv/blob/v0.52/database.txt) has 642 records. The maintainers specify CC BY 4.0 for data they can license and flag possible upstream restrictions.

### AqSolDB | Compare measured and predicted solubility

Sorkun, Khetan and Er, [AqSolDB, a curated reference set of aqueous solubility and 2D descriptors for a diverse set of compounds](https://www.nature.com/articles/s41597-019-0151-1) (2019).

[GitHub inputs](https://github.com/mcsorkun/AqSolDB/tree/master/data) · [Dataset E CSV](https://github.com/mcsorkun/AqSolDB/blob/master/data/dataset-E.csv) · [Data license, CC0](https://github.com/mcsorkun/AqSolDB/blob/master/data/LICENSE)

Dataset E contains 1,291 rows with paired Solubility and Prediction values in logS. For example, n-pentane has -3.18 measured and -2.54 predicted. The [authors' workflow](https://github.com/mcsorkun/AqSolDB) combines nine inputs. The [final curated dataset](https://doi.org/10.7910/DVN/OVHAW8) contains 9,982 unique compounds and is hosted on Harvard Dataverse.

### GAUCHE | Predict chemical reaction yields

[GAUCHE: A Library for Gaussian Processes in Chemistry](https://proceedings.neurips.cc/paper_files/paper/2023/file/f2b1b2e974fa5ea622dd87f22815f423-Paper-Conference.pdf) (NeurIPS 2023) uses two reaction datasets to evaluate prediction models.

- [Buchwald-Hartwig CSV](https://github.com/leojklarner/gauche/blob/main/gauche/datasets/reactions/DreherDoyle.csv) has 3,955 numerical yields on a 0 to 100 scale.
- [Suzuki-Miyaura CSV](https://github.com/leojklarner/gauche/blob/main/gauche/datasets/reactions/SuzukiMiyaura.csv) has 5,760 numerical yields on a 0 to 1 scale.

Both files name the column yield. Multiply the Suzuki-Miyaura values by 100 before comparing percentages. The [repository](https://github.com/leojklarner/gauche) has an MIT license. I could not confirm a separate license for the underlying third-party measurements.

## AI and computer science

### METR | Trace a model's score to a single attempt

Kwa et al., [Measuring AI Ability to Complete Long Software Tasks](https://arxiv.org/abs/2503.14499) (2025).

[GitHub run records, Time Horizon 1.0](https://github.com/METR/eval-analysis-public/blob/main/reports/time-horizon-1-0/data/raw/runs.jsonl) · [Field descriptions](https://github.com/METR/eval-analysis-public#data-format) · [Versions and data terms](https://metr.org/time-horizons/)

Each line contains one run. Compare score_binarized (0 or 1) with human_minutes (expert task duration), or use score_cont for partial credit. The file also includes model, task_id, run_id and generation_cost. A simple success rate by duration is a descriptive check. The paper uses a fitted curve to estimate the duration at which a model succeeds half the time. METR lists CC BY 4.0 for the data and plots on its results page. Its 1.0 series includes later measurements, so filter the models before replicating the original paper.

### Language model performance

Ruan, Maddison and Hashimoto, [Observational Scaling Laws and the Predictability of Language Model Performance](https://arxiv.org/pdf/2405.10938) (NeurIPS 2024), used standard benchmark scores to predict how models perform on other tasks.

The [base model CSV](https://raw.githubusercontent.com/ryoungj/ObsScaling/main/eval_results/base_llm_benchmark_eval.csv) has 148 rows with model size, pretraining data size, estimated training compute and eight benchmark columns. For example, the MMLU scores for Llama 2 models with 7, 13 and 70 billion parameters are 0.438, 0.543 and 0.698, rounded to three decimals. The [authors' repository](https://github.com/ryoungj/ObsScaling) documents the addition of more models and links each analysis notebook to the paper. The [repository license](https://github.com/ryoungj/ObsScaling/blob/main/LICENSE) is Apache 2.0.

### Electricity demand and temperature forecasting (restricted reuse)

Zhou et al., [Informer: Beyond Efficient Transformer for Long Sequence Time-Series Forecasting](https://arxiv.org/pdf/2012.07436#page=5) (AAAI 2021), used ETTh1 to test whether models could forecast power transformer oil temperature from hourly observations.

The [ETTh1 CSV](https://raw.githubusercontent.com/zhouhaoyi/ETDataset/main/ETT-small/ETTh1.csv) has 17,420 hourly records. Each timestamp has six load measurements and one oil temperature value (`OT`). The first three oil temperature readings are 30.531, 27.787 and 27.787, rounded to three decimals. The [dataset license](https://github.com/zhouhaoyi/ETDataset/blob/main/LICENSE) is CC BY-ND 4.0, which allows attributed sharing of the original data but restricts redistribution of adaptations.
