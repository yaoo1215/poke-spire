# 宝可梦尖塔 · PokéSpire (V0.1)

纯前端单机宝可梦卡牌构筑肉鸽网页游戏（支持电脑与手机竖屏直接游玩，本地自动存档）。

直接玩：https://yaoo1215.github.io/poke-spire/

## 当前版本特性 (V0.1)
- **可玩角色**：小火龙 → 火恐龙 → 喷火龙（12 层试炼，第 4 / 8 层触发里程碑进化）
- **极简初始牌组**：5 张「抓」+ 5 张「格挡」
- **可扩展牌库架构**：取消复杂属性克制，属性即流派，底层拆分为「通用基础牌 + 同属性共通牌池 + 精灵专属技」
- **野生宝可梦敌人**：无牌库、预设招式循环 + 回合意图预告（绿毛虫、波波、小拉达、超音蝠、穿山鼠、阿柏蛇及 3 位阶段首领）
- **手机端友好**：竖屏一屏同排战场 + 横向滑动手牌栏 + 点击查看特性与携带道具详情 + `localStorage` 本地自动存档

## 本地运行
```bash
npm install
npm run dev
```

## 自动部署到 GitHub Pages
仓库已内置 `.github/workflows/deploy.yml`：
1. 在 GitHub 新建 `poke-spire` 仓库并推送到 `main` 分支。
2. 在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
3. 之后每次向 `main` 分支 `git push`，都会自动构建并更新线上游玩链接。
