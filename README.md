# VKVote++: 具有表现力和去中心化身份的匿名投票协议

## 概述

VKVote++是一个先进的匿名投票系统，结合了零知识证明、二次方投票和去中心化身份注册。该系统解决了传统投票系统的两个核心问题：

1. **表达偏好强度**：通过二次方投票(QV)机制，选民可以表达对不同选项的偏好强度
2. **去中心化信任**：移除对可信管理员的依赖，实现完全去中心化的选民注册

## 核心特性

### 🗳️ 二次方投票 (Quadratic Voting)
- 每个选民拥有固定数量的"声誉积分"(Voice Credits)
- 投k票需要花费k²个积分
- 鼓励选民理性分配投票权重，抑制极端势力

### 🔐 零知识隐私保护
- 使用zk-SNARKs证明投票有效性
- 保护选民身份和投票选择隐私
- 防止双重投票

### 🌐 去中心化注册
- 无需可信管理员
- 任何人都可以在注册期内参与
- 通过质押机制防止女巫攻击
- 链上验证注册过程的公正性

### 🛡️ 安全保障
- Merkle树验证选民身份
- 唯一nullifier防止重复投票
- 智能合约自动验证投票规则

## 系统架构

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   ZK Circuit    │    │  Smart Contract │    │  Merkle Tree    │
│   (QVVote.circom)│    │  (VKVote_Plus)  │    │   (Off-chain)   │
├─────────────────┤    ├─────────────────┤    ├─────────────────┤
│ • 身份验证       │    │ • 注册管理       │    │ • 选民承诺       │
│ • 二次方投票     │    │ • 选举创建       │    │ • 身份证明       │
│ • 隐私保护       │    │ • 投票验证       │    │ • 去中心化构建   │
│ • 防重复投票     │    │ • 结果统计       │    │ • 公开验证       │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

## 工作流程

### 1. 注册阶段
```mermaid
sequenceDiagram
    participant Admin as 管理员
    participant Contract as 智能合约
    participant Voter as 选民
    participant Tree as Merkle树
    
    Admin->>Contract: startRegistration(duration)
    Voter->>Contract: register(commitment) + stake
    Contract->>Contract: 验证承诺唯一性
    Contract->>Tree: 收集所有承诺
    Admin->>Contract: finalizeRegistration(merkleRoot)
```

### 2. 投票阶段
```mermaid
sequenceDiagram
    participant Admin as 管理员
    participant Contract as 智能合约
    participant Voter as 选民
    participant Circuit as ZK电路
    
    Admin->>Contract: createElection(proposals)
    Voter->>Circuit: 生成ZK证明
    Circuit->>Voter: proof + publicInputs
    Voter->>Contract: vote(proof, commitment)
    Contract->>Contract: 验证证明和规则
```

## 技术实现

### 智能合约 (VKVote_Plus.sol)
- **注册管理**：开启/关闭注册，验证质押，防止重复注册
- **选举管理**：创建选举，设置提案，管理投票期
- **投票验证**：验证ZK证明，检查nullifier，累计投票权重
- **结果统计**：计算最终结果，公布获胜提案

### ZK电路 (QVVote.circom)
```circom
template QVVote(levels) {
    // 私有输入
    signal private input secret;          // 选民密钥
    signal private input nullifier;       // 防重复投票
    signal private input voiceCredits;    // 声誉积分
    signal private input voteWeight;      // 投票权重
    signal private input proposalId;      // 提案ID
    signal private input pathElements[levels];  // Merkle路径
    signal private input pathIndices[levels];   // Merkle索引
    
    // 公开输入
    signal public input merkleRoot;       // Merkle根
    signal public input nullifierHash;    // Nullifier哈希
    signal public input newVoteCommitment; // 投票承诺
    signal public input externalNullifier; // 选举标识符
    
    // 验证逻辑
    // 1. 验证选民身份在Merkle树中
    // 2. 验证nullifier防止重复投票
    // 3. 验证二次方投票成本计算
    // 4. 验证投票承诺
}
```

### 工具函数 (merkleTree.js)
- **Merkle树构建**：从选民承诺构建Merkle树
- **证明生成**：为每个选民生成Merkle证明
- **哈希函数**：使用Poseidon哈希确保电路兼容性
- **投票工具**：计算二次方成本，生成承诺

## 安装和使用

### 环境要求
- Node.js >= 16.0.0
- npm >= 8.0.0
- Hardhat
- Circom 2.0+

### 安装依赖
```bash
cd ZKVote
npm install
```

### 编译合约
```bash
npx hardhat compile
```

### 部署系统
```bash
# 部署到本地网络
npx hardhat node
npx hardhat run scripts/deploy.js --network localhost

# 部署到测试网
npx hardhat run scripts/deploy.js --network goerli
```

### 运行演示
```bash
npx hardhat run scripts/demo.js --network localhost
```

## 使用示例

### 1. 启动注册
```javascript
const vkVotePlus = await ethers.getContractAt('VKVotePlus', contractAddress);

// 开启10分钟注册期
await vkVotePlus.startRegistration(600);
```

### 2. 选民注册
```javascript
const { generateCommitment } = require('./scripts/merkleTree');

// 生成身份承诺
const secret = ethers.utils.randomBytes(32);
const nullifier = ethers.utils.randomBytes(32);
const commitment = generateCommitment(secret, nullifier);

// 注册并质押
await vkVotePlus.register(commitment, { value: ethers.utils.parseEther('0.01') });
```

### 3. 完成注册
```javascript
const { VKVoteMerkleTree } = require('./scripts/merkleTree');

// 构建Merkle树
const merkleTree = new VKVoteMerkleTree(16);
const treeData = merkleTree.buildTree(commitments);

// 完成注册
await vkVotePlus.finalizeRegistration(treeData.root, 100); // 100声誉积分
```

### 4. 创建选举
```javascript
// 创建选举
const description = '选择最佳区块链平台';
const duration = 3600; // 1小时
const proposalIds = [1, 2, 3]; // 以太坊、比特币、Solana

await vkVotePlus.createElection(description, duration, proposalIds);
```

### 5. 投票
```javascript
// 生成ZK证明（需要实际的电路编译）
const proof = await generateProof({
    secret,
    nullifier,
    voiceCredits: 100,
    voteWeight: 5,
    proposalId: 1,
    pathElements,
    pathIndices,
    merkleRoot,
    externalNullifier
});

// 投票
await vkVotePlus.vote(
    electionId,
    proposalId,
    voteWeight,
    nullifierHash,
    voteCommitment,
    proof
);
```

## 二次方投票示例

假设选民有100个声誉积分：

| 投票权重 | 成本 | 剩余积分 | 说明 |
|---------|------|----------|------|
| 1票     | 1    | 99       | 轻微支持 |
| 5票     | 25   | 75       | 中等支持 |
| 10票    | 100  | 0        | 强烈支持（用完所有积分） |

这种机制鼓励选民：
- 将积分分配给多个关心的提案
- 避免将所有积分投给单一选项
- 更真实地反映偏好强度

## 安全考虑

### 隐私保护
- ✅ 选民身份完全匿名
- ✅ 投票选择不可追踪
- ✅ 使用零知识证明保护敏感信息

### 防攻击机制
- ✅ 质押机制防止女巫攻击
- ✅ Nullifier防止双重投票
- ✅ Merkle证明验证选民资格
- ✅ 智能合约自动执行规则

### 去中心化保证
- ✅ 无需可信第三方
- ✅ 链上验证所有操作
- ✅ 开源代码可审计
- ✅ 社区可验证Merkle树构建

## 项目结构

```
ZKVote/
├── circuits/
│   ├── QVVote.circom          # ZK电路实现
│   └── input.js               # 电路输入生成
├── contracts/
│   ├── VKVote_Plus.sol        # 主合约
│   └── Verifier.sol           # ZK验证器
├── scripts/
│   ├── deploy.js              # 部署脚本
│   ├── demo.js                # 演示脚本
│   └── merkleTree.js          # Merkle树工具
├── hardhat.config.js          # Hardhat配置
├── package.json               # 项目依赖
└── README.md                  # 项目文档
```

## 贡献指南

1. Fork 项目
2. 创建功能分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 开启 Pull Request

## 许可证

本项目采用 MIT 许可证 - 查看 [LICENSE](LICENSE) 文件了解详情。

## 致谢

- [Circom](https://github.com/iden3/circom) - 零知识电路编译器
- [snarkjs](https://github.com/iden3/snarkjs) - JavaScript zk-SNARK 实现
- [OpenZeppelin](https://openzeppelin.com/) - 安全智能合约库
- [Hardhat](https://hardhat.org/) - 以太坊开发环境

## 联系方式

如有问题或建议，请通过以下方式联系：
- 创建 GitHub Issue
- 发送邮件至项目维护者

---

**VKVote++** - 让每一票都有分量，让每个声音都被听见 🗳️✨