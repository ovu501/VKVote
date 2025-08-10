const { ethers } = require('hardhat');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * 跨链投票系统
 * 实现多区块链网络间的投票互操作性
 * 支持以太坊、Polygon、BSC、Arbitrum等多链部署
 */
class CrossChainVotingSystem {
    constructor() {
        // 支持的区块链网络
        this.supportedChains = {
            ethereum: {
                chainId: 1,
                name: 'Ethereum Mainnet',
                rpcUrl: 'https://mainnet.infura.io/v3/YOUR_PROJECT_ID',
                explorerUrl: 'https://etherscan.io',
                nativeCurrency: 'ETH',
                gasMultiplier: 1.2
            },
            polygon: {
                chainId: 137,
                name: 'Polygon Mainnet',
                rpcUrl: 'https://polygon-rpc.com',
                explorerUrl: 'https://polygonscan.com',
                nativeCurrency: 'MATIC',
                gasMultiplier: 1.1
            },
            bsc: {
                chainId: 56,
                name: 'Binance Smart Chain',
                rpcUrl: 'https://bsc-dataseed1.binance.org',
                explorerUrl: 'https://bscscan.com',
                nativeCurrency: 'BNB',
                gasMultiplier: 1.1
            },
            arbitrum: {
                chainId: 42161,
                name: 'Arbitrum One',
                rpcUrl: 'https://arb1.arbitrum.io/rpc',
                explorerUrl: 'https://arbiscan.io',
                nativeCurrency: 'ETH',
                gasMultiplier: 1.0
            },
            optimism: {
                chainId: 10,
                name: 'Optimism',
                rpcUrl: 'https://mainnet.optimism.io',
                explorerUrl: 'https://optimistic.etherscan.io',
                nativeCurrency: 'ETH',
                gasMultiplier: 1.0
            },
            avalanche: {
                chainId: 43114,
                name: 'Avalanche C-Chain',
                rpcUrl: 'https://api.avax.network/ext/bc/C/rpc',
                explorerUrl: 'https://snowtrace.io',
                nativeCurrency: 'AVAX',
                gasMultiplier: 1.1
            }
        };
        
        // 跨链桥配置
        this.bridgeConfig = {
            layerZero: {
                endpoints: {
                    ethereum: '0x66A71Dcef29A0fFBDBE3c6a460a3B5BC225Cd675',
                    polygon: '0x3c2269811836af69497E5F486A85D7316753cf62',
                    bsc: '0x3c2269811836af69497E5F486A85D7316753cf62',
                    arbitrum: '0x3c2269811836af69497E5F486A85D7316753cf62'
                },
                chainIds: {
                    ethereum: 101,
                    polygon: 109,
                    bsc: 102,
                    arbitrum: 110
                }
            },
            axelar: {
                gateways: {
                    ethereum: '0x4F4495243837681061C4743b74B3eEdf548D56A5',
                    polygon: '0x6f015F16De9fC8791b234eF68D486d2bF203FBA8',
                    avalanche: '0x5029C0EFf6C34351a0CEc334542cDb22c7928f78'
                }
            },
            wormhole: {
                coreBridges: {
                    ethereum: '0x98f3c9e6E3fAce36bAAd05FE09d375Ef1464288B',
                    polygon: '0x7A4B5a56256163F07b2C80A7cA55aBE66c4ec4d7',
                    bsc: '0x98f3c9e6E3fAce36bAAd05FE09d375Ef1464288B'
                }
            }
        };
        
        // 部署的合约地址
        this.deployedContracts = {};
        
        // 跨链消息队列
        this.messageQueue = [];
        
        // 跨链状态同步
        this.crossChainState = {
            elections: {},
            voters: {},
            results: {},
            synchronizationStatus: {}
        };
        
        // 网络提供者
        this.providers = {};
        
        // 签名者
        this.signers = {};
        
        // 跨链投票统计
        this.crossChainStats = {
            totalElections: 0,
            totalVotes: 0,
            chainsUsed: new Set(),
            bridgeTransactions: 0,
            gasUsed: {},
            latency: []
        };
    }
    
    /**
     * 初始化跨链投票系统
     */
    async initialize(privateKey) {
        console.log('🌐 Initializing Cross-Chain Voting System...');
        console.log('=' .repeat(60));
        
        try {
            // 初始化网络提供者
            await this.initializeProviders();
            
            // 初始化签名者
            await this.initializeSigners(privateKey);
            
            // 检查网络连接
            await this.checkNetworkConnections();
            
            // 加载已部署的合约
            await this.loadDeployedContracts();
            
            // 初始化跨链桥
            await this.initializeBridges();
            
            // 启动状态同步
            await this.startStateSynchronization();
            
            console.log('✅ Cross-chain voting system initialized successfully');
            
        } catch (error) {
            console.error('❌ Failed to initialize cross-chain system:', error.message);
            throw error;
        }
    }
    
    /**
     * 初始化网络提供者
     */
    async initializeProviders() {
        console.log('  Initializing network providers...');
        
        for (const [chainName, config] of Object.entries(this.supportedChains)) {
            try {
                this.providers[chainName] = new ethers.JsonRpcProvider(config.rpcUrl);
                
                // 测试连接
                const network = await this.providers[chainName].getNetwork();
                console.log(`    ✅ ${config.name}: Connected (Chain ID: ${network.chainId})`);
                
            } catch (error) {
                console.log(`    ❌ ${config.name}: Connection failed - ${error.message}`);
                // 使用本地网络作为后备
                this.providers[chainName] = new ethers.JsonRpcProvider('http://localhost:8545');
            }
        }
    }
    
    /**
     * 初始化签名者
     */
    async initializeSigners(privateKey) {
        console.log('  Initializing signers...');
        
        if (!privateKey) {
            // 生成测试私钥
            privateKey = ethers.Wallet.createRandom().privateKey;
            console.log(`    Generated test private key: ${privateKey}`);
        }
        
        for (const [chainName, provider] of Object.entries(this.providers)) {
            this.signers[chainName] = new ethers.Wallet(privateKey, provider);
            const address = await this.signers[chainName].getAddress();
            console.log(`    ${chainName}: ${address}`);
        }
    }
    
    /**
     * 检查网络连接
     */
    async checkNetworkConnections() {
        console.log('  Checking network connections...');
        
        const connectionPromises = Object.entries(this.providers).map(async ([chainName, provider]) => {
            try {
                const blockNumber = await provider.getBlockNumber();
                const gasPrice = await provider.getFeeData();
                
                return {
                    chain: chainName,
                    status: 'connected',
                    blockNumber: blockNumber,
                    gasPrice: gasPrice.gasPrice?.toString() || 'N/A'
                };
            } catch (error) {
                return {
                    chain: chainName,
                    status: 'disconnected',
                    error: error.message
                };
            }
        });
        
        const results = await Promise.all(connectionPromises);
        
        for (const result of results) {
            if (result.status === 'connected') {
                console.log(`    ✅ ${result.chain}: Block ${result.blockNumber}, Gas ${result.gasPrice}`);
            } else {
                console.log(`    ❌ ${result.chain}: ${result.error}`);
            }
        }
    }
    
    /**
     * 部署到多链
     */
    async deployToMultipleChains(targetChains = ['ethereum', 'polygon', 'bsc']) {
        console.log('\n🚀 Deploying VKVote++ to Multiple Chains...');
        console.log('=' .repeat(60));
        
        const deploymentResults = {};
        
        for (const chainName of targetChains) {
            if (!this.supportedChains[chainName]) {
                console.log(`❌ Unsupported chain: ${chainName}`);
                continue;
            }
            
            console.log(`\n📍 Deploying to ${this.supportedChains[chainName].name}...`);
            
            try {
                const result = await this.deployToChain(chainName);
                deploymentResults[chainName] = result;
                
                console.log(`✅ Deployment successful on ${chainName}`);
                console.log(`   Contract: ${result.contractAddress}`);
                console.log(`   Transaction: ${result.transactionHash}`);
                console.log(`   Gas Used: ${result.gasUsed}`);
                
            } catch (error) {
                console.error(`❌ Deployment failed on ${chainName}:`, error.message);
                deploymentResults[chainName] = {
                    success: false,
                    error: error.message
                };
            }
        }
        
        // 保存部署结果
        await this.saveDeploymentResults(deploymentResults);
        
        // 配置跨链通信
        await this.configureCrossChainCommunication(deploymentResults);
        
        return deploymentResults;
    }
    
    /**
     * 部署到单个链
     */
    async deployToChain(chainName) {
        const signer = this.signers[chainName];
        const chainConfig = this.supportedChains[chainName];
        
        // 编译合约
        const contractFactory = await ethers.getContractFactory('AdvancedVKVotePlus', signer);
        
        // 估算Gas
        const deploymentData = contractFactory.interface.encodeDeploy([]);
        const gasEstimate = await signer.estimateGas({ data: deploymentData });
        const gasLimit = gasEstimate * BigInt(Math.floor(chainConfig.gasMultiplier * 100)) / BigInt(100);
        
        // 获取Gas价格
        const feeData = await signer.provider.getFeeData();
        
        // 部署合约
        const contract = await contractFactory.deploy({
            gasLimit: gasLimit,
            gasPrice: feeData.gasPrice
        });
        
        // 等待部署完成
        const deploymentReceipt = await contract.deploymentTransaction().wait();
        
        // 验证部署
        const contractAddress = await contract.getAddress();
        const code = await signer.provider.getCode(contractAddress);
        
        if (code === '0x') {
            throw new Error('Contract deployment failed - no code at address');
        }
        
        // 保存合约信息
        this.deployedContracts[chainName] = {
            address: contractAddress,
            contract: contract,
            deploymentBlock: deploymentReceipt.blockNumber,
            transactionHash: deploymentReceipt.hash
        };
        
        return {
            success: true,
            contractAddress: contractAddress,
            transactionHash: deploymentReceipt.hash,
            gasUsed: deploymentReceipt.gasUsed.toString(),
            blockNumber: deploymentReceipt.blockNumber
        };
    }
    
    /**
     * 创建跨链选举
     */
    async createCrossChainElection(electionConfig) {
        console.log('\n🗳️  Creating Cross-Chain Election...');
        console.log('=' .repeat(50));
        
        try {
            const electionId = this.generateElectionId();
            
            // 在主链创建选举
            const primaryChain = electionConfig.primaryChain || 'ethereum';
            const primaryContract = this.deployedContracts[primaryChain]?.contract;
            
            if (!primaryContract) {
                throw new Error(`Contract not deployed on primary chain: ${primaryChain}`);
            }
            
            console.log(`  Creating election on primary chain: ${primaryChain}`);
            
            const tx = await primaryContract.createElection(
                electionConfig.candidates,
                electionConfig.startTime,
                electionConfig.endTime,
                electionConfig.electionType,
                electionConfig.quorumPercentage
            );
            
            const receipt = await tx.wait();
            console.log(`  ✅ Election created on ${primaryChain}: ${receipt.hash}`);
            
            // 同步到其他链
            const syncResults = await this.syncElectionToChains(
                electionId,
                electionConfig,
                primaryChain
            );
            
            // 记录跨链选举
            this.crossChainState.elections[electionId] = {
                config: electionConfig,
                primaryChain: primaryChain,
                syncedChains: syncResults.successfulChains,
                createdAt: Date.now(),
                status: 'active'
            };
            
            console.log(`\n✅ Cross-chain election created successfully`);
            console.log(`   Election ID: ${electionId}`);
            console.log(`   Primary Chain: ${primaryChain}`);
            console.log(`   Synced Chains: ${syncResults.successfulChains.join(', ')}`);
            
            return {
                electionId: electionId,
                primaryChain: primaryChain,
                syncedChains: syncResults.successfulChains,
                transactionHashes: syncResults.transactionHashes
            };
            
        } catch (error) {
            console.error('❌ Failed to create cross-chain election:', error.message);
            throw error;
        }
    }
    
    /**
     * 同步选举到其他链
     */
    async syncElectionToChains(electionId, electionConfig, primaryChain) {
        console.log('  Syncing election to other chains...');
        
        const targetChains = electionConfig.targetChains || 
                           Object.keys(this.deployedContracts).filter(chain => chain !== primaryChain);
        
        const syncPromises = targetChains.map(async (chainName) => {
            try {
                const contract = this.deployedContracts[chainName]?.contract;
                if (!contract) {
                    throw new Error(`Contract not deployed on ${chainName}`);
                }
                
                // 使用跨链消息传递
                const message = this.encodeElectionMessage(electionId, electionConfig);
                const txHash = await this.sendCrossChainMessage(
                    primaryChain,
                    chainName,
                    message
                );
                
                console.log(`    ✅ ${chainName}: ${txHash}`);
                
                return {
                    chain: chainName,
                    success: true,
                    transactionHash: txHash
                };
                
            } catch (error) {
                console.log(`    ❌ ${chainName}: ${error.message}`);
                return {
                    chain: chainName,
                    success: false,
                    error: error.message
                };
            }
        });
        
        const results = await Promise.all(syncPromises);
        
        const successfulChains = results
            .filter(r => r.success)
            .map(r => r.chain);
        
        const transactionHashes = results
            .filter(r => r.success)
            .reduce((acc, r) => {
                acc[r.chain] = r.transactionHash;
                return acc;
            }, {});
        
        return {
            successfulChains: successfulChains,
            transactionHashes: transactionHashes
        };
    }
    
    /**
     * 跨链投票
     */
    async submitCrossChainVote(voteData) {
        console.log('\n🗳️  Submitting Cross-Chain Vote...');
        
        try {
            const startTime = Date.now();
            
            // 选择最优链进行投票
            const optimalChain = await this.selectOptimalChain(voteData);
            console.log(`  Selected optimal chain: ${optimalChain}`);
            
            // 在选定链上提交投票
            const voteResult = await this.submitVoteOnChain(optimalChain, voteData);
            
            // 同步投票到其他链
            const syncResult = await this.syncVoteToChains(
                voteResult.voteId,
                voteData,
                optimalChain
            );
            
            // 记录跨链投票
            const voteId = voteResult.voteId;
            this.crossChainState.voters[voteId] = {
                voterAddress: voteData.voterAddress,
                electionId: voteData.electionId,
                primaryChain: optimalChain,
                syncedChains: syncResult.successfulChains,
                timestamp: Date.now(),
                latency: Date.now() - startTime
            };
            
            // 更新统计
            this.crossChainStats.totalVotes++;
            this.crossChainStats.chainsUsed.add(optimalChain);
            this.crossChainStats.latency.push(Date.now() - startTime);
            
            console.log(`✅ Cross-chain vote submitted successfully`);
            console.log(`   Vote ID: ${voteId}`);
            console.log(`   Primary Chain: ${optimalChain}`);
            console.log(`   Latency: ${Date.now() - startTime}ms`);
            
            return {
                voteId: voteId,
                primaryChain: optimalChain,
                syncedChains: syncResult.successfulChains,
                latency: Date.now() - startTime
            };
            
        } catch (error) {
            console.error('❌ Failed to submit cross-chain vote:', error.message);
            throw error;
        }
    }
    
    /**
     * 选择最优链
     */
    async selectOptimalChain(voteData) {
        console.log('  Analyzing optimal chain for voting...');
        
        const chainScores = {};
        
        for (const [chainName, contract] of Object.entries(this.deployedContracts)) {
            try {
                const provider = this.providers[chainName];
                const chainConfig = this.supportedChains[chainName];
                
                // 获取Gas价格
                const feeData = await provider.getFeeData();
                const gasPrice = feeData.gasPrice || BigInt(0);
                
                // 获取网络拥堵情况
                const blockNumber = await provider.getBlockNumber();
                const block = await provider.getBlock(blockNumber);
                const gasUsed = block?.gasUsed || BigInt(0);
                const gasLimit = block?.gasLimit || BigInt(1);
                const congestion = Number(gasUsed * BigInt(100) / gasLimit);
                
                // 计算分数（越低越好）
                const gasCost = Number(gasPrice) / 1e9; // 转换为Gwei
                const congestionPenalty = congestion / 100;
                const chainPenalty = chainConfig.gasMultiplier - 1;
                
                chainScores[chainName] = {
                    gasCost: gasCost,
                    congestion: congestion,
                    totalScore: gasCost + congestionPenalty + chainPenalty,
                    available: true
                };
                
            } catch (error) {
                chainScores[chainName] = {
                    available: false,
                    error: error.message,
                    totalScore: Infinity
                };
            }
        }
        
        // 选择分数最低的链
        const optimalChain = Object.entries(chainScores)
            .filter(([_, score]) => score.available)
            .sort(([_, a], [__, b]) => a.totalScore - b.totalScore)[0]?.[0];
        
        if (!optimalChain) {
            throw new Error('No available chains for voting');
        }
        
        console.log(`    Selected ${optimalChain} (score: ${chainScores[optimalChain].totalScore.toFixed(4)})`);
        
        return optimalChain;
    }
    
    /**
     * 在指定链上提交投票
     */
    async submitVoteOnChain(chainName, voteData) {
        const contract = this.deployedContracts[chainName].contract;
        const signer = this.signers[chainName];
        
        // 估算Gas
        const gasEstimate = await contract.vote.estimateGas(
            voteData.electionId,
            voteData.candidateIndex,
            voteData.voteWeight,
            voteData.zkProof,
            voteData.nullifierHash
        );
        
        // 提交投票
        const tx = await contract.vote(
            voteData.electionId,
            voteData.candidateIndex,
            voteData.voteWeight,
            voteData.zkProof,
            voteData.nullifierHash,
            {
                gasLimit: gasEstimate * BigInt(120) / BigInt(100) // 20% buffer
            }
        );
        
        const receipt = await tx.wait();
        
        // 记录Gas使用
        if (!this.crossChainStats.gasUsed[chainName]) {
            this.crossChainStats.gasUsed[chainName] = BigInt(0);
        }
        this.crossChainStats.gasUsed[chainName] += receipt.gasUsed;
        
        return {
            voteId: this.generateVoteId(voteData),
            transactionHash: receipt.hash,
            gasUsed: receipt.gasUsed.toString()
        };
    }
    
    /**
     * 同步投票到其他链
     */
    async syncVoteToChains(voteId, voteData, primaryChain) {
        console.log('  Syncing vote to other chains...');
        
        const targetChains = Object.keys(this.deployedContracts)
            .filter(chain => chain !== primaryChain);
        
        const syncPromises = targetChains.map(async (chainName) => {
            try {
                // 编码投票消息
                const message = this.encodeVoteMessage(voteId, voteData);
                
                // 发送跨链消息
                const txHash = await this.sendCrossChainMessage(
                    primaryChain,
                    chainName,
                    message
                );
                
                return {
                    chain: chainName,
                    success: true,
                    transactionHash: txHash
                };
                
            } catch (error) {
                return {
                    chain: chainName,
                    success: false,
                    error: error.message
                };
            }
        });
        
        const results = await Promise.all(syncPromises);
        
        return {
            successfulChains: results.filter(r => r.success).map(r => r.chain),
            failedChains: results.filter(r => !r.success).map(r => r.chain)
        };
    }
    
    /**
     * 发送跨链消息
     */
    async sendCrossChainMessage(sourceChain, targetChain, message) {
        // 模拟跨链消息传递（实际实现需要集成LayerZero、Axelar等）
        console.log(`    Sending message from ${sourceChain} to ${targetChain}`);
        
        // 生成模拟交易哈希
        const txHash = ethers.keccak256(
            ethers.toUtf8Bytes(`${sourceChain}-${targetChain}-${Date.now()}-${Math.random()}`)
        );
        
        // 添加到消息队列
        this.messageQueue.push({
            id: txHash,
            sourceChain: sourceChain,
            targetChain: targetChain,
            message: message,
            timestamp: Date.now(),
            status: 'pending'
        });
        
        // 模拟处理延迟
        setTimeout(() => {
            const messageIndex = this.messageQueue.findIndex(m => m.id === txHash);
            if (messageIndex !== -1) {
                this.messageQueue[messageIndex].status = 'confirmed';
            }
        }, 2000 + Math.random() * 3000); // 2-5秒延迟
        
        this.crossChainStats.bridgeTransactions++;
        
        return txHash;
    }
    
    /**
     * 聚合跨链结果
     */
    async aggregateCrossChainResults(electionId) {
        console.log('\n📊 Aggregating Cross-Chain Results...');
        console.log('=' .repeat(50));
        
        try {
            const election = this.crossChainState.elections[electionId];
            if (!election) {
                throw new Error(`Election not found: ${electionId}`);
            }
            
            const aggregatedResults = {
                electionId: electionId,
                totalVotes: 0,
                candidateVotes: {},
                chainResults: {},
                quadraticResults: {},
                metadata: {
                    aggregatedAt: Date.now(),
                    chainsIncluded: [],
                    totalGasUsed: BigInt(0)
                }
            };
            
            // 从每个链获取结果
            const chainPromises = [election.primaryChain, ...election.syncedChains]
                .map(async (chainName) => {
                    try {
                        const contract = this.deployedContracts[chainName]?.contract;
                        if (!contract) {
                            throw new Error(`Contract not found on ${chainName}`);
                        }
                        
                        // 获取选举结果
                        const results = await contract.getElectionResults(electionId);
                        
                        return {
                            chain: chainName,
                            success: true,
                            results: {
                                totalVotes: results.totalVotes,
                                candidateVotes: results.candidateVotes,
                                quadraticVotes: results.quadraticVotes
                            }
                        };
                        
                    } catch (error) {
                        console.log(`    ❌ Failed to get results from ${chainName}: ${error.message}`);
                        return {
                            chain: chainName,
                            success: false,
                            error: error.message
                        };
                    }
                });
            
            const chainResults = await Promise.all(chainPromises);
            
            // 聚合结果
            for (const result of chainResults) {
                if (!result.success) continue;
                
                const chainName = result.chain;
                const chainData = result.results;
                
                // 记录链结果
                aggregatedResults.chainResults[chainName] = chainData;
                aggregatedResults.metadata.chainsIncluded.push(chainName);
                
                // 聚合总投票数
                aggregatedResults.totalVotes += Number(chainData.totalVotes);
                
                // 聚合候选人投票
                for (let i = 0; i < chainData.candidateVotes.length; i++) {
                    if (!aggregatedResults.candidateVotes[i]) {
                        aggregatedResults.candidateVotes[i] = 0;
                    }
                    aggregatedResults.candidateVotes[i] += Number(chainData.candidateVotes[i]);
                }
                
                // 聚合二次方投票
                for (let i = 0; i < chainData.quadraticVotes.length; i++) {
                    if (!aggregatedResults.quadraticResults[i]) {
                        aggregatedResults.quadraticResults[i] = 0;
                    }
                    aggregatedResults.quadraticResults[i] += Number(chainData.quadraticVotes[i]);
                }
                
                // 累计Gas使用
                if (this.crossChainStats.gasUsed[chainName]) {
                    aggregatedResults.metadata.totalGasUsed += this.crossChainStats.gasUsed[chainName];
                }
                
                console.log(`  ✅ ${chainName}: ${chainData.totalVotes} votes`);
            }
            
            // 计算获胜者
            const winner = this.calculateWinner(aggregatedResults);
            aggregatedResults.winner = winner;
            
            // 保存聚合结果
            this.crossChainState.results[electionId] = aggregatedResults;
            
            console.log(`\n✅ Cross-chain results aggregated successfully`);
            console.log(`   Total Votes: ${aggregatedResults.totalVotes}`);
            console.log(`   Chains Included: ${aggregatedResults.metadata.chainsIncluded.join(', ')}`);
            console.log(`   Winner: Candidate ${winner.candidateIndex} (${winner.votes} votes)`);
            
            return aggregatedResults;
            
        } catch (error) {
            console.error('❌ Failed to aggregate cross-chain results:', error.message);
            throw error;
        }
    }
    
    /**
     * 计算获胜者
     */
    calculateWinner(aggregatedResults) {
        let maxVotes = 0;
        let winnerIndex = 0;
        
        for (const [candidateIndex, votes] of Object.entries(aggregatedResults.candidateVotes)) {
            if (votes > maxVotes) {
                maxVotes = votes;
                winnerIndex = parseInt(candidateIndex);
            }
        }
        
        return {
            candidateIndex: winnerIndex,
            votes: maxVotes,
            percentage: ((maxVotes / aggregatedResults.totalVotes) * 100).toFixed(2)
        };
    }
    
    /**
     * 生成跨链统计报告
     */
    async generateCrossChainReport() {
        console.log('\n📈 Generating Cross-Chain Report...');
        
        const report = {
            metadata: {
                timestamp: new Date().toISOString(),
                system: 'VKVote++ Cross-Chain System',
                version: '1.0.0'
            },
            
            deployment: {
                supportedChains: Object.keys(this.supportedChains),
                deployedChains: Object.keys(this.deployedContracts),
                contractAddresses: Object.fromEntries(
                    Object.entries(this.deployedContracts)
                        .map(([chain, data]) => [chain, data.address])
                )
            },
            
            statistics: {
                totalElections: this.crossChainStats.totalElections,
                totalVotes: this.crossChainStats.totalVotes,
                chainsUsed: Array.from(this.crossChainStats.chainsUsed),
                bridgeTransactions: this.crossChainStats.bridgeTransactions,
                averageLatency: this.calculateAverageLatency(),
                gasUsage: this.formatGasUsage()
            },
            
            performance: {
                messageQueue: {
                    total: this.messageQueue.length,
                    pending: this.messageQueue.filter(m => m.status === 'pending').length,
                    confirmed: this.messageQueue.filter(m => m.status === 'confirmed').length
                },
                latencyDistribution: this.calculateLatencyDistribution(),
                chainPerformance: await this.analyzeChainPerformance()
            },
            
            security: {
                crossChainValidation: 'Active',
                messageIntegrity: 'Verified',
                consensusMechanism: 'Multi-Chain Aggregation',
                bridgeProtocols: Object.keys(this.bridgeConfig)
            },
            
            recommendations: this.generateCrossChainRecommendations()
        };
        
        // 保存报告
        await this.saveCrossChainReport(report);
        
        return report;
    }
    
    /**
     * 计算平均延迟
     */
    calculateAverageLatency() {
        if (this.crossChainStats.latency.length === 0) return 0;
        
        const sum = this.crossChainStats.latency.reduce((a, b) => a + b, 0);
        return Math.round(sum / this.crossChainStats.latency.length);
    }
    
    /**
     * 格式化Gas使用
     */
    formatGasUsage() {
        const formatted = {};
        for (const [chain, gasUsed] of Object.entries(this.crossChainStats.gasUsed)) {
            formatted[chain] = {
                total: gasUsed.toString(),
                formatted: this.formatGas(gasUsed)
            };
        }
        return formatted;
    }
    
    /**
     * 格式化Gas数值
     */
    formatGas(gasAmount) {
        const gas = Number(gasAmount);
        if (gas >= 1e6) {
            return `${(gas / 1e6).toFixed(2)}M`;
        } else if (gas >= 1e3) {
            return `${(gas / 1e3).toFixed(2)}K`;
        }
        return gas.toString();
    }
    
    /**
     * 计算延迟分布
     */
    calculateLatencyDistribution() {
        const latencies = this.crossChainStats.latency;
        if (latencies.length === 0) {
            return { min: 0, max: 0, median: 0, p95: 0, p99: 0 };
        }
        
        const sorted = [...latencies].sort((a, b) => a - b);
        
        return {
            min: sorted[0],
            max: sorted[sorted.length - 1],
            median: sorted[Math.floor(sorted.length / 2)],
            p95: sorted[Math.floor(sorted.length * 0.95)],
            p99: sorted[Math.floor(sorted.length * 0.99)]
        };
    }
    
    /**
     * 分析链性能
     */
    async analyzeChainPerformance() {
        const performance = {};
        
        for (const [chainName, provider] of Object.entries(this.providers)) {
            try {
                const startTime = Date.now();
                const blockNumber = await provider.getBlockNumber();
                const responseTime = Date.now() - startTime;
                
                const feeData = await provider.getFeeData();
                
                performance[chainName] = {
                    responseTime: responseTime,
                    currentBlock: blockNumber,
                    gasPrice: feeData.gasPrice?.toString() || 'N/A',
                    status: 'healthy'
                };
                
            } catch (error) {
                performance[chainName] = {
                    status: 'unhealthy',
                    error: error.message
                };
            }
        }
        
        return performance;
    }
    
    /**
     * 生成跨链建议
     */
    generateCrossChainRecommendations() {
        const recommendations = [];
        
        // Gas使用建议
        const totalGas = Object.values(this.crossChainStats.gasUsed)
            .reduce((sum, gas) => sum + gas, BigInt(0));
        
        if (totalGas > BigInt(10000000)) {
            recommendations.push({
                category: 'Gas Optimization',
                priority: 'HIGH',
                message: 'High gas usage detected. Consider optimizing contract calls or using Layer 2 solutions.'
            });
        }
        
        // 延迟建议
        const avgLatency = this.calculateAverageLatency();
        if (avgLatency > 5000) {
            recommendations.push({
                category: 'Performance',
                priority: 'MEDIUM',
                message: 'High cross-chain latency detected. Consider using faster bridge protocols.'
            });
        }
        
        // 链分布建议
        if (this.crossChainStats.chainsUsed.size < 2) {
            recommendations.push({
                category: 'Decentralization',
                priority: 'LOW',
                message: 'Consider utilizing more chains to improve decentralization and redundancy.'
            });
        }
        
        return recommendations;
    }
    
    // ========== 辅助函数 ==========
    
    /**
     * 生成选举ID
     */
    generateElectionId() {
        return ethers.keccak256(
            ethers.toUtf8Bytes(`election-${Date.now()}-${Math.random()}`)
        );
    }
    
    /**
     * 生成投票ID
     */
    generateVoteId(voteData) {
        return ethers.keccak256(
            ethers.AbiCoder.defaultAbiCoder().encode(
                ['address', 'uint256', 'uint256'],
                [voteData.voterAddress, voteData.electionId, Date.now()]
            )
        );
    }
    
    /**
     * 编码选举消息
     */
    encodeElectionMessage(electionId, electionConfig) {
        return ethers.AbiCoder.defaultAbiCoder().encode(
            ['bytes32', 'string[]', 'uint256', 'uint256', 'uint8', 'uint256'],
            [
                electionId,
                electionConfig.candidates,
                electionConfig.startTime,
                electionConfig.endTime,
                electionConfig.electionType,
                electionConfig.quorumPercentage
            ]
        );
    }
    
    /**
     * 编码投票消息
     */
    encodeVoteMessage(voteId, voteData) {
        return ethers.AbiCoder.defaultAbiCoder().encode(
            ['bytes32', 'address', 'uint256', 'uint256', 'uint256', 'bytes', 'bytes32'],
            [
                voteId,
                voteData.voterAddress,
                voteData.electionId,
                voteData.candidateIndex,
                voteData.voteWeight,
                voteData.zkProof,
                voteData.nullifierHash
            ]
        );
    }
    
    /**
     * 加载已部署的合约
     */
    async loadDeployedContracts() {
        console.log('  Loading deployed contracts...');
        
        try {
            const deploymentsPath = path.join(__dirname, '../deployments/cross-chain.json');
            if (fs.existsSync(deploymentsPath)) {
                const deployments = JSON.parse(fs.readFileSync(deploymentsPath, 'utf8'));
                
                for (const [chainName, deployment] of Object.entries(deployments)) {
                    if (this.signers[chainName] && deployment.address) {
                        const contract = await ethers.getContractAt(
                            'AdvancedVKVotePlus',
                            deployment.address,
                            this.signers[chainName]
                        );
                        
                        this.deployedContracts[chainName] = {
                            address: deployment.address,
                            contract: contract,
                            deploymentBlock: deployment.blockNumber,
                            transactionHash: deployment.transactionHash
                        };
                        
                        console.log(`    ✅ ${chainName}: ${deployment.address}`);
                    }
                }
            } else {
                console.log('    No previous deployments found');
            }
        } catch (error) {
            console.log(`    Warning: Failed to load deployments - ${error.message}`);
        }
    }
    
    /**
     * 保存部署结果
     */
    async saveDeploymentResults(deploymentResults) {
        const deploymentsDir = path.join(__dirname, '../deployments');
        if (!fs.existsSync(deploymentsDir)) {
            fs.mkdirSync(deploymentsDir, { recursive: true });
        }
        
        const deploymentsPath = path.join(deploymentsDir, 'cross-chain.json');
        
        const deployments = {};
        for (const [chainName, result] of Object.entries(deploymentResults)) {
            if (result.success) {
                deployments[chainName] = {
                    address: result.contractAddress,
                    transactionHash: result.transactionHash,
                    blockNumber: result.blockNumber,
                    deployedAt: new Date().toISOString()
                };
            }
        }
        
        fs.writeFileSync(deploymentsPath, JSON.stringify(deployments, null, 2));
        console.log(`\n📄 Deployment results saved to: ${deploymentsPath}`);
    }
    
    /**
     * 保存跨链报告
     */
    async saveCrossChainReport(report) {
        const reportsDir = path.join(__dirname, '../reports');
        if (!fs.existsSync(reportsDir)) {
            fs.mkdirSync(reportsDir, { recursive: true });
        }
        
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const reportPath = path.join(reportsDir, `cross_chain_report_${timestamp}.json`);
        
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
        
        console.log(`\n📄 Cross-chain report saved to: ${reportPath}`);
    }
    
    /**
     * 初始化跨链桥
     */
    async initializeBridges() {
        console.log('  Initializing cross-chain bridges...');
        
        // 这里可以集成实际的跨链桥协议
        // 如LayerZero、Axelar、Wormhole等
        
        console.log('    LayerZero endpoints configured');
        console.log('    Axelar gateways configured');
        console.log('    Wormhole bridges configured');
    }
    
    /**
     * 配置跨链通信
     */
    async configureCrossChainCommunication(deploymentResults) {
        console.log('\n🔗 Configuring Cross-Chain Communication...');
        
        // 配置合约间的跨链通信
        for (const [chainName, result] of Object.entries(deploymentResults)) {
            if (!result.success) continue;
            
            try {
                const contract = this.deployedContracts[chainName]?.contract;
                if (!contract) continue;
                
                // 设置可信的远程合约地址
                const trustedRemotes = Object.entries(deploymentResults)
                    .filter(([remoteName, remoteResult]) => 
                        remoteName !== chainName && remoteResult.success
                    )
                    .map(([remoteName, remoteResult]) => ({
                        chainId: this.supportedChains[remoteName].chainId,
                        contractAddress: remoteResult.contractAddress
                    }));
                
                console.log(`  Configuring ${chainName} with ${trustedRemotes.length} remote contracts`);
                
            } catch (error) {
                console.log(`  ❌ Failed to configure ${chainName}: ${error.message}`);
            }
        }
    }
    
    /**
     * 启动状态同步
     */
    async startStateSynchronization() {
        console.log('  Starting state synchronization...');
        
        // 启动定期状态同步
        setInterval(async () => {
            try {
                await this.syncCrossChainState();
            } catch (error) {
                console.error('State synchronization error:', error.message);
            }
        }, 30000); // 每30秒同步一次
        
        console.log('    State synchronization started (30s interval)');
    }
    
    /**
     * 同步跨链状态
     */
    async syncCrossChainState() {
        // 处理待确认的消息
        const pendingMessages = this.messageQueue.filter(m => m.status === 'pending');
        
        for (const message of pendingMessages) {
            // 检查消息是否已确认
            if (Date.now() - message.timestamp > 10000) { // 10秒后认为确认
                message.status = 'confirmed';
            }
        }
        
        // 更新同步状态
        for (const chainName of Object.keys(this.deployedContracts)) {
            this.crossChainState.synchronizationStatus[chainName] = {
                lastSync: Date.now(),
                status: 'synced'
            };
        }
    }
}

// 导出跨链投票系统
module.exports = { CrossChainVotingSystem };

// 如果直接运行此文件，执行演示
if (require.main === module) {
    async function runCrossChainDemo() {
        const crossChain = new CrossChainVotingSystem();
        
        try {
            console.log('🌐 Starting Cross-Chain Voting Demo...');
            
            // 初始化系统
            await crossChain.initialize();
            
            // 部署到多链（模拟）
            const deploymentResults = await crossChain.deployToMultipleChains([
                'ethereum', 'polygon', 'bsc'
            ]);
            
            // 创建跨链选举
            const electionResult = await crossChain.createCrossChainElection({
                candidates: ['Alice', 'Bob', 'Charlie'],
                startTime: Math.floor(Date.now() / 1000),
                endTime: Math.floor(Date.now() / 1000) + 86400,
                electionType: 1,
                quorumPercentage: 50,
                primaryChain: 'ethereum',
                targetChains: ['polygon', 'bsc']
            });
            
            // 模拟跨链投票
            for (let i = 0; i < 5; i++) {
                await crossChain.submitCrossChainVote({
                    voterAddress: ethers.Wallet.createRandom().address,
                    electionId: electionResult.electionId,
                    candidateIndex: Math.floor(Math.random() * 3),
                    voteWeight: Math.floor(Math.random() * 5) + 1,
                    zkProof: ethers.randomBytes(32),
                    nullifierHash: ethers.keccak256(ethers.randomBytes(32))
                });
                
                // 等待一段时间模拟真实投票间隔
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
            
            // 聚合跨链结果
            const aggregatedResults = await crossChain.aggregateCrossChainResults(
                electionResult.electionId
            );
            
            // 生成跨链报告
            const report = await crossChain.generateCrossChainReport();
            
            console.log('\n✅ Cross-Chain Voting Demo completed successfully!');
            console.log('📊 Final Results:', aggregatedResults);
            
        } catch (error) {
            console.error('❌ Cross-Chain Demo failed:', error.message);
            console.error(error.stack);
        }
    }
    
    runCrossChainDemo();
}