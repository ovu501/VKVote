# VKVote++ 快速开始指南

本指南将帮助您在几分钟内运行VKVote++演示系统。

## 🚀 快速启动

### 1. 安装依赖
```bash
cd ZKVote
npm install
```

### 2. 启动本地区块链
```bash
# 终端1：启动Hardhat本地网络
npm run node
```

### 3. 部署合约
```bash
# 终端2：部署VKVote++系统
npm run deploy:local
```

### 4. 运行演示
```bash
# 运行完整的投票演示
npm run demo
```

## 📋 演示流程

演示将自动执行以下步骤：

1. **加载合约** - 连接到已部署的VKVote++合约
2. **生成选民** - 创建5个演示选民账户
3. **开启注册** - 启动1分钟的注册期
4. **选民注册** - 所有选民提交身份承诺并质押ETH
5. **构建Merkle树** - 从所有注册承诺构建Merkle树
6. **完成注册** - 将Merkle根记录到合约中
7. **创建选举** - 创建"选择最佳区块链"投票
8. **模拟投票** - 选民使用二次方投票进行投票
9. **统计结果** - 显示最终投票结果

## 🗳️ 投票示例

演示中的投票分配：
- 选民0：5票给以太坊（成本：25积分）
- 选民1：3票给比特币（成本：9积分）
- 选民2：7票给以太坊（成本：49积分）
- 选民3：4票给Solana（成本：16积分）
- 选民4：2票给以太坊（成本：4积分）

**预期结果**：以太坊获胜（14票），比特币第二（3票），Solana第三（4票）

## 🔧 手动测试

如果您想手动测试系统功能：

### 1. 编译合约
```bash
npm run compile
```

### 2. 运行测试
```bash
npm test
```

### 3. 清理构建文件
```bash
npm run clean
```

## 📊 监控投票过程

在演示运行时，您将看到详细的日志输出：

```
🚀 Starting VKVote++ Demo
==================================================
📋 Loading deployed contracts...
✅ Contracts loaded successfully
   - VKVotePlus: 0x5FbDB2315678afecb367f032d93F642f64180aa3

👥 Generating 5 demo voters...
   Voter 0: 1234567890...
   Voter 1: 2345678901...
   ...
✅ Demo voters generated

📝 Starting registration period (1 minutes)...
✅ Registration started
   Transaction: 0xabc123...

📋 Registering demo voters...
   Registering voter 0 with commitment 1234567890...
   ✅ Voter 0 registered (0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266)
   ...
✅ All voters registered

🌳 Building Merkle tree and finalizing registration...
   Merkle root: 0x789def...
   Total voters: 5
✅ Registration finalized
   Transaction: 0xdef456...

🗳️ Creating demo election...
✅ Election created
   Election ID: 1
   Description: Demo Election: Choose your favorite blockchain
   Duration: 30 minutes
   Proposals: 1, 2, 3
   Transaction: 0x456789...

🗳️ Simulating voting...
⚠️ Note: Using mock proofs for demonstration
   Voter 0 voting 5 for proposal 1 (cost: 25)
   ✅ Vote cast successfully (remaining credits: 75)
   ...
✅ Voting simulation completed

📊 Finalizing election and showing results...
✅ Election finalized
📊 Results:
   Proposal 1 (Ethereum): 14 votes
   Proposal 2 (Bitcoin): 3 votes
   Proposal 3 (Solana): 4 votes
🏆 Winner: Ethereum with 14 votes

🎉 Demo completed successfully!
==================================================
```

## 🔍 理解二次方投票

二次方投票的核心思想是让投票成本随投票数量平方增长：

| 投票数 | 成本 | 累计成本 | 说明 |
|--------|------|----------|------|
| 1票    | 1    | 1        | 轻微偏好 |
| 2票    | 4    | 5        | 中等偏好 |
| 3票    | 9    | 14       | 较强偏好 |
| 5票    | 25   | 39       | 强烈偏好 |
| 10票   | 100  | 139      | 极强偏好（用完所有积分）|

这种机制鼓励选民：
- 将积分分配给多个关心的提案
- 避免将所有积分投给单一选项
- 更真实地反映偏好强度

## 🛠️ 故障排除

### 常见问题

**Q: 部署失败，提示"Verifier contract not found"**
A: 这是正常的，脚本会自动创建MockVerifier用于演示。在生产环境中需要编译实际的ZK电路。

**Q: 演示运行失败，提示网络连接错误**
A: 确保本地Hardhat网络正在运行（`npm run node`）。

**Q: 测试失败**
A: 运行`npm run clean`清理构建文件，然后重新编译。

**Q: 想要在测试网部署**
A: 复制`.env.example`到`.env`，填入您的网络配置，然后运行`npm run deploy:goerli`。

### 获取帮助

如果遇到问题：
1. 检查Node.js版本（需要>=16.0.0）
2. 确保所有依赖已正确安装
3. 查看控制台错误信息
4. 参考完整的README.md文档

## 🎯 下一步

演示成功运行后，您可以：

1. **研究代码**：查看`contracts/`和`scripts/`目录下的实现
2. **修改参数**：调整选民数量、投票权重、声誉积分等
3. **扩展功能**：添加新的提案类型或投票规则
4. **部署到测试网**：在真实的区块链网络上测试
5. **集成前端**：构建用户友好的Web界面

祝您使用愉快！🎉