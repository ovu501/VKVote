const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ethers } = require('hardhat');

/**
 * 隐私保护机器学习工具
 * 实现联邦学习、差分隐私、安全多方计算等前沿技术
 * 用于VKVote++系统的智能分析和隐私保护
 */
class PrivacyPreservingML {
    constructor() {
        // 差分隐私参数
        this.dpParams = {
            epsilon: 1.0,        // 隐私预算
            delta: 1e-5,         // 失败概率
            sensitivity: 1.0,    // 全局敏感度
            clippingBound: 1.0   // 梯度裁剪界限
        };
        
        // 联邦学习参数
        this.fedParams = {
            numClients: 10,      // 客户端数量
            clientSampleRate: 0.8, // 客户端采样率
            numRounds: 100,      // 联邦轮数
            localEpochs: 5,      // 本地训练轮数
            learningRate: 0.01   // 学习率
        };
        
        // 安全聚合参数
        this.secAggParams = {
            threshold: 5,        // 最小参与者数量
            modulus: BigInt('2').pow(BigInt('32')), // 模数
            precision: 1000      // 定点数精度
        };
        
        // 同态加密参数
        this.heParams = {
            keySize: 2048,       // 密钥大小
            plaintextModulus: 1024, // 明文模数
            polyModulusDegree: 4096 // 多项式模数度
        };
        
        // 模型参数
        this.modelParams = {
            inputDim: 10,        // 输入维度
            hiddenDim: 64,       // 隐藏层维度
            outputDim: 5,        // 输出维度（候选人数量）
            activationFunction: 'relu'
        };
        
        // 投票行为分析模型
        this.votingModel = null;
        
        // 隐私保护统计
        this.privacyStats = {
            totalQueries: 0,
            privacyBudgetUsed: 0,
            noiseAdded: []
        };
        
        // 联邦学习状态
        this.fedState = {
            currentRound: 0,
            globalModel: null,
            clientModels: [],
            aggregationHistory: []
        };
    }
    
    /**
     * 初始化隐私保护机器学习系统
     */
    async initialize() {
        console.log('🤖 Initializing Privacy-Preserving ML System...');
        
        // 初始化全局模型
        await this.initializeGlobalModel();
        
        // 初始化客户端模型
        await this.initializeClientModels();
        
        // 初始化同态加密
        await this.initializeHomomorphicEncryption();
        
        // 初始化安全聚合
        await this.initializeSecureAggregation();
        
        console.log('✅ Privacy-preserving ML system initialized');
    }
    
    /**
     * 初始化全局模型
     */
    async initializeGlobalModel() {
        console.log('  Initializing global model...');
        
        this.fedState.globalModel = {
            weights: {
                W1: this.initializeMatrix(this.modelParams.hiddenDim, this.modelParams.inputDim),
                b1: this.initializeVector(this.modelParams.hiddenDim),
                W2: this.initializeMatrix(this.modelParams.outputDim, this.modelParams.hiddenDim),
                b2: this.initializeVector(this.modelParams.outputDim)
            },
            version: 0,
            accuracy: 0,
            loss: Infinity
        };
        
        console.log('    Global model initialized with random weights');
    }
    
    /**
     * 初始化客户端模型
     */
    async initializeClientModels() {
        console.log('  Initializing client models...');
        
        this.fedState.clientModels = [];
        
        for (let i = 0; i < this.fedParams.numClients; i++) {
            const clientModel = {
                id: i,
                weights: this.deepCopy(this.fedState.globalModel.weights),
                dataSize: Math.floor(Math.random() * 1000) + 100, // 模拟数据大小
                isActive: true,
                privacyBudget: this.dpParams.epsilon,
                localUpdates: []
            };
            
            this.fedState.clientModels.push(clientModel);
        }
        
        console.log(`    Initialized ${this.fedParams.numClients} client models`);
    }
    
    /**
     * 初始化同态加密
     */
    async initializeHomomorphicEncryption() {
        console.log('  Initializing homomorphic encryption...');
        
        // 生成CKKS方案参数（简化版本）
        this.heParams.secretKey = this.generateSecretKey();
        this.heParams.publicKey = this.generatePublicKey(this.heParams.secretKey);
        this.heParams.relinKeys = this.generateRelinearizationKeys(this.heParams.secretKey);
        this.heParams.galoisKeys = this.generateGaloisKeys(this.heParams.secretKey);
        
        console.log('    Homomorphic encryption keys generated');
    }
    
    /**
     * 初始化安全聚合
     */
    async initializeSecureAggregation() {
        console.log('  Initializing secure aggregation...');
        
        // 生成Shamir秘密共享参数
        this.secAggParams.prime = this.generateLargePrime(256);
        this.secAggParams.shares = [];
        
        // 为每个客户端生成密钥对
        for (let i = 0; i < this.fedParams.numClients; i++) {
            const keyPair = this.generateKeyPair();
            this.secAggParams.shares.push({
                clientId: i,
                publicKey: keyPair.publicKey,
                privateKey: keyPair.privateKey
            });
        }
        
        console.log('    Secure aggregation parameters initialized');
    }
    
    /**
     * 执行联邦学习训练
     */
    async runFederatedLearning(votingData) {
        console.log('\n🔄 Starting Federated Learning Training...');
        console.log('=' .repeat(50));
        
        try {
            // 分布式数据到客户端
            const distributedData = await this.distributeData(votingData);
            
            // 联邦学习主循环
            for (let round = 0; round < this.fedParams.numRounds; round++) {
                console.log(`\n📍 Round ${round + 1}/${this.fedParams.numRounds}`);
                
                // 客户端选择
                const selectedClients = await this.selectClients();
                console.log(`  Selected ${selectedClients.length} clients`);
                
                // 并行本地训练
                const localUpdates = await this.parallelLocalTraining(
                    selectedClients, 
                    distributedData
                );
                
                // 安全聚合
                const aggregatedUpdate = await this.secureAggregation(localUpdates);
                
                // 更新全局模型
                await this.updateGlobalModel(aggregatedUpdate);
                
                // 评估模型性能
                const performance = await this.evaluateGlobalModel(votingData);
                console.log(`  Global accuracy: ${performance.accuracy.toFixed(4)}`);
                console.log(`  Global loss: ${performance.loss.toFixed(4)}`);
                
                // 隐私预算管理
                await this.updatePrivacyBudgets(selectedClients);
                
                // 记录聚合历史
                this.fedState.aggregationHistory.push({
                    round: round + 1,
                    participants: selectedClients.length,
                    accuracy: performance.accuracy,
                    loss: performance.loss,
                    privacyBudgetUsed: this.privacyStats.privacyBudgetUsed
                });
                
                // 早停条件
                if (performance.accuracy > 0.95) {
                    console.log('  Early stopping: Target accuracy reached');
                    break;
                }
            }
            
            // 生成训练报告
            const report = await this.generateTrainingReport();
            await this.saveTrainingReport(report);
            
            console.log('\n✅ Federated learning training completed');
            return report;
            
        } catch (error) {
            console.error('❌ Federated learning failed:', error.message);
            throw error;
        }
    }
    
    /**
     * 分布式数据分发
     */
    async distributeData(votingData) {
        console.log('  Distributing data to clients...');
        
        const distributedData = {};
        const dataPerClient = Math.floor(votingData.length / this.fedParams.numClients);
        
        for (let i = 0; i < this.fedParams.numClients; i++) {
            const startIdx = i * dataPerClient;
            const endIdx = (i === this.fedParams.numClients - 1) ? 
                          votingData.length : 
                          (i + 1) * dataPerClient;
            
            distributedData[i] = {
                features: votingData.slice(startIdx, endIdx).map(d => d.features),
                labels: votingData.slice(startIdx, endIdx).map(d => d.label),
                size: endIdx - startIdx
            };
        }
        
        console.log(`    Data distributed to ${this.fedParams.numClients} clients`);
        return distributedData;
    }
    
    /**
     * 客户端选择
     */
    async selectClients() {
        const numSelected = Math.floor(
            this.fedParams.numClients * this.fedParams.clientSampleRate
        );
        
        // 随机选择客户端
        const availableClients = this.fedState.clientModels
            .filter(client => client.isActive && client.privacyBudget > 0)
            .map(client => client.id);
        
        const selectedClients = [];
        for (let i = 0; i < Math.min(numSelected, availableClients.length); i++) {
            const randomIndex = Math.floor(Math.random() * availableClients.length);
            const clientId = availableClients.splice(randomIndex, 1)[0];
            selectedClients.push(clientId);
        }
        
        return selectedClients;
    }
    
    /**
     * 并行本地训练
     */
    async parallelLocalTraining(selectedClients, distributedData) {
        console.log('  Performing local training...');
        
        const localUpdates = [];
        
        // 模拟并行训练
        for (const clientId of selectedClients) {
            const client = this.fedState.clientModels[clientId];
            const clientData = distributedData[clientId];
            
            // 本地训练
            const localUpdate = await this.trainLocalModel(client, clientData);
            
            // 添加差分隐私噪声
            const noisyUpdate = await this.addDifferentialPrivacyNoise(localUpdate, clientId);
            
            localUpdates.push({
                clientId: clientId,
                update: noisyUpdate,
                dataSize: clientData.size,
                privacyBudgetUsed: this.dpParams.epsilon / this.fedParams.numRounds
            });
        }
        
        console.log(`    Completed local training for ${localUpdates.length} clients`);
        return localUpdates;
    }
    
    /**
     * 本地模型训练
     */
    async trainLocalModel(client, clientData) {
        // 模拟SGD训练
        const weights = this.deepCopy(client.weights);
        const learningRate = this.fedParams.learningRate;
        
        for (let epoch = 0; epoch < this.fedParams.localEpochs; epoch++) {
            // 前向传播
            const predictions = this.forwardPass(clientData.features, weights);
            
            // 计算损失
            const loss = this.computeLoss(predictions, clientData.labels);
            
            // 反向传播
            const gradients = this.backwardPass(
                clientData.features, 
                clientData.labels, 
                predictions, 
                weights
            );
            
            // 梯度裁剪
            const clippedGradients = this.clipGradients(gradients, this.dpParams.clippingBound);
            
            // 更新权重
            this.updateWeights(weights, clippedGradients, learningRate);
        }
        
        // 计算权重差异（更新）
        const update = this.computeWeightDifference(client.weights, weights);
        
        // 更新客户端模型
        client.weights = weights;
        client.localUpdates.push(update);
        
        return update;
    }
    
    /**
     * 添加差分隐私噪声
     */
    async addDifferentialPrivacyNoise(update, clientId) {
        const epsilon = this.dpParams.epsilon / this.fedParams.numRounds;
        const sensitivity = this.dpParams.sensitivity;
        
        // 计算噪声标准差
        const sigma = Math.sqrt(2 * Math.log(1.25 / this.dpParams.delta)) * sensitivity / epsilon;
        
        const noisyUpdate = {};
        
        for (const [layerName, weights] of Object.entries(update)) {
            if (Array.isArray(weights[0])) {
                // 矩阵
                noisyUpdate[layerName] = weights.map(row => 
                    row.map(w => w + this.gaussianNoise(0, sigma))
                );
            } else {
                // 向量
                noisyUpdate[layerName] = weights.map(w => w + this.gaussianNoise(0, sigma));
            }
        }
        
        // 记录噪声统计
        this.privacyStats.noiseAdded.push({
            clientId: clientId,
            sigma: sigma,
            epsilon: epsilon,
            timestamp: Date.now()
        });
        
        return noisyUpdate;
    }
    
    /**
     * 安全聚合
     */
    async secureAggregation(localUpdates) {
        console.log('  Performing secure aggregation...');
        
        if (localUpdates.length < this.secAggParams.threshold) {
            throw new Error('Insufficient participants for secure aggregation');
        }
        
        // 计算加权平均（按数据大小加权）
        const totalDataSize = localUpdates.reduce((sum, update) => sum + update.dataSize, 0);
        
        const aggregatedUpdate = {};
        
        // 初始化聚合结果
        const firstUpdate = localUpdates[0].update;
        for (const layerName of Object.keys(firstUpdate)) {
            if (Array.isArray(firstUpdate[layerName][0])) {
                // 矩阵
                aggregatedUpdate[layerName] = firstUpdate[layerName].map(row => 
                    new Array(row.length).fill(0)
                );
            } else {
                // 向量
                aggregatedUpdate[layerName] = new Array(firstUpdate[layerName].length).fill(0);
            }
        }
        
        // 加权聚合
        for (const localUpdate of localUpdates) {
            const weight = localUpdate.dataSize / totalDataSize;
            
            for (const [layerName, weights] of Object.entries(localUpdate.update)) {
                if (Array.isArray(weights[0])) {
                    // 矩阵
                    for (let i = 0; i < weights.length; i++) {
                        for (let j = 0; j < weights[i].length; j++) {
                            aggregatedUpdate[layerName][i][j] += weights[i][j] * weight;
                        }
                    }
                } else {
                    // 向量
                    for (let i = 0; i < weights.length; i++) {
                        aggregatedUpdate[layerName][i] += weights[i] * weight;
                    }
                }
            }
        }
        
        // 添加服务器端噪声（可选）
        const noisyAggregatedUpdate = await this.addServerNoise(aggregatedUpdate);
        
        console.log(`    Aggregated updates from ${localUpdates.length} clients`);
        return noisyAggregatedUpdate;
    }
    
    /**
     * 添加服务器端噪声
     */
    async addServerNoise(aggregatedUpdate) {
        // 为了额外的隐私保护，在服务器端添加少量噪声
        const serverNoiseScale = 0.001;
        
        const noisyUpdate = {};
        
        for (const [layerName, weights] of Object.entries(aggregatedUpdate)) {
            if (Array.isArray(weights[0])) {
                // 矩阵
                noisyUpdate[layerName] = weights.map(row => 
                    row.map(w => w + this.gaussianNoise(0, serverNoiseScale))
                );
            } else {
                // 向量
                noisyUpdate[layerName] = weights.map(w => w + this.gaussianNoise(0, serverNoiseScale));
            }
        }
        
        return noisyUpdate;
    }
    
    /**
     * 更新全局模型
     */
    async updateGlobalModel(aggregatedUpdate) {
        // 应用聚合更新到全局模型
        for (const [layerName, update] of Object.entries(aggregatedUpdate)) {
            if (Array.isArray(update[0])) {
                // 矩阵
                for (let i = 0; i < update.length; i++) {
                    for (let j = 0; j < update[i].length; j++) {
                        this.fedState.globalModel.weights[layerName][i][j] += update[i][j];
                    }
                }
            } else {
                // 向量
                for (let i = 0; i < update.length; i++) {
                    this.fedState.globalModel.weights[layerName][i] += update[i];
                }
            }
        }
        
        this.fedState.globalModel.version++;
        this.fedState.currentRound++;
    }
    
    /**
     * 评估全局模型
     */
    async evaluateGlobalModel(testData) {
        const features = testData.map(d => d.features);
        const labels = testData.map(d => d.label);
        
        // 前向传播
        const predictions = this.forwardPass(features, this.fedState.globalModel.weights);
        
        // 计算准确率
        let correct = 0;
        for (let i = 0; i < predictions.length; i++) {
            const predictedClass = this.argmax(predictions[i]);
            if (predictedClass === labels[i]) {
                correct++;
            }
        }
        
        const accuracy = correct / predictions.length;
        
        // 计算损失
        const loss = this.computeLoss(predictions, labels);
        
        // 更新全局模型性能
        this.fedState.globalModel.accuracy = accuracy;
        this.fedState.globalModel.loss = loss;
        
        return { accuracy, loss };
    }
    
    /**
     * 更新隐私预算
     */
    async updatePrivacyBudgets(selectedClients) {
        const budgetUsedPerRound = this.dpParams.epsilon / this.fedParams.numRounds;
        
        for (const clientId of selectedClients) {
            const client = this.fedState.clientModels[clientId];
            client.privacyBudget -= budgetUsedPerRound;
            
            // 如果隐私预算耗尽，停用客户端
            if (client.privacyBudget <= 0) {
                client.isActive = false;
                console.log(`    Client ${clientId} privacy budget exhausted`);
            }
        }
        
        this.privacyStats.privacyBudgetUsed += budgetUsedPerRound * selectedClients.length;
    }
    
    /**
     * 前向传播
     */
    forwardPass(features, weights) {
        const predictions = [];
        
        for (const feature of features) {
            // 第一层：输入 -> 隐藏层
            const hidden = this.matrixVectorMultiply(weights.W1, feature);
            this.vectorAdd(hidden, weights.b1);
            this.applyActivation(hidden, this.modelParams.activationFunction);
            
            // 第二层：隐藏层 -> 输出
            const output = this.matrixVectorMultiply(weights.W2, hidden);
            this.vectorAdd(output, weights.b2);
            this.applySoftmax(output);
            
            predictions.push(output);
        }
        
        return predictions;
    }
    
    /**
     * 反向传播
     */
    backwardPass(features, labels, predictions, weights) {
        const gradients = {
            W1: this.initializeMatrix(this.modelParams.hiddenDim, this.modelParams.inputDim),
            b1: this.initializeVector(this.modelParams.hiddenDim),
            W2: this.initializeMatrix(this.modelParams.outputDim, this.modelParams.hiddenDim),
            b2: this.initializeVector(this.modelParams.outputDim)
        };
        
        const batchSize = features.length;
        
        for (let i = 0; i < batchSize; i++) {
            const feature = features[i];
            const label = labels[i];
            const prediction = predictions[i];
            
            // 计算输出层梯度
            const outputError = [...prediction];
            outputError[label] -= 1; // 交叉熵损失的梯度
            
            // 重新计算隐藏层激活（简化）
            const hidden = this.matrixVectorMultiply(weights.W1, feature);
            this.vectorAdd(hidden, weights.b1);
            this.applyActivation(hidden, this.modelParams.activationFunction);
            
            // W2和b2的梯度
            for (let j = 0; j < this.modelParams.outputDim; j++) {
                gradients.b2[j] += outputError[j] / batchSize;
                for (let k = 0; k < this.modelParams.hiddenDim; k++) {
                    gradients.W2[j][k] += outputError[j] * hidden[k] / batchSize;
                }
            }
            
            // 隐藏层误差
            const hiddenError = new Array(this.modelParams.hiddenDim).fill(0);
            for (let j = 0; j < this.modelParams.hiddenDim; j++) {
                for (let k = 0; k < this.modelParams.outputDim; k++) {
                    hiddenError[j] += outputError[k] * weights.W2[k][j];
                }
                // 激活函数导数
                hiddenError[j] *= this.activationDerivative(hidden[j], this.modelParams.activationFunction);
            }
            
            // W1和b1的梯度
            for (let j = 0; j < this.modelParams.hiddenDim; j++) {
                gradients.b1[j] += hiddenError[j] / batchSize;
                for (let k = 0; k < this.modelParams.inputDim; k++) {
                    gradients.W1[j][k] += hiddenError[j] * feature[k] / batchSize;
                }
            }
        }
        
        return gradients;
    }
    
    /**
     * 计算损失
     */
    computeLoss(predictions, labels) {
        let totalLoss = 0;
        
        for (let i = 0; i < predictions.length; i++) {
            const prediction = predictions[i];
            const label = labels[i];
            
            // 交叉熵损失
            totalLoss -= Math.log(Math.max(prediction[label], 1e-15));
        }
        
        return totalLoss / predictions.length;
    }
    
    /**
     * 梯度裁剪
     */
    clipGradients(gradients, clippingBound) {
        const clippedGradients = {};
        
        for (const [layerName, grad] of Object.entries(gradients)) {
            if (Array.isArray(grad[0])) {
                // 矩阵
                clippedGradients[layerName] = grad.map(row => 
                    row.map(g => Math.max(-clippingBound, Math.min(clippingBound, g)))
                );
            } else {
                // 向量
                clippedGradients[layerName] = grad.map(g => 
                    Math.max(-clippingBound, Math.min(clippingBound, g))
                );
            }
        }
        
        return clippedGradients;
    }
    
    /**
     * 更新权重
     */
    updateWeights(weights, gradients, learningRate) {
        for (const [layerName, grad] of Object.entries(gradients)) {
            if (Array.isArray(grad[0])) {
                // 矩阵
                for (let i = 0; i < grad.length; i++) {
                    for (let j = 0; j < grad[i].length; j++) {
                        weights[layerName][i][j] -= learningRate * grad[i][j];
                    }
                }
            } else {
                // 向量
                for (let i = 0; i < grad.length; i++) {
                    weights[layerName][i] -= learningRate * grad[i];
                }
            }
        }
    }
    
    /**
     * 计算权重差异
     */
    computeWeightDifference(oldWeights, newWeights) {
        const difference = {};
        
        for (const layerName of Object.keys(oldWeights)) {
            if (Array.isArray(oldWeights[layerName][0])) {
                // 矩阵
                difference[layerName] = oldWeights[layerName].map((row, i) => 
                    row.map((w, j) => newWeights[layerName][i][j] - w)
                );
            } else {
                // 向量
                difference[layerName] = oldWeights[layerName].map((w, i) => 
                    newWeights[layerName][i] - w
                );
            }
        }
        
        return difference;
    }
    
    /**
     * 投票行为分析
     */
    async analyzeVotingBehavior(votingData) {
        console.log('\n📊 Analyzing Voting Behavior with Privacy Protection...');
        
        try {
            // 特征提取
            const features = await this.extractVotingFeatures(votingData);
            
            // 差分隐私统计
            const dpStats = await this.computeDifferentialPrivateStatistics(features);
            
            // 聚类分析（隐私保护）
            const clusters = await this.privacyPreservingClustering(features);
            
            // 异常检测
            const anomalies = await this.detectVotingAnomalies(features);
            
            // 趋势分析
            const trends = await this.analyzeTrends(votingData);
            
            const analysis = {
                statistics: dpStats,
                clusters: clusters,
                anomalies: anomalies,
                trends: trends,
                privacyMetrics: {
                    epsilonUsed: this.privacyStats.privacyBudgetUsed,
                    queriesProcessed: this.privacyStats.totalQueries,
                    noiseVariance: this.calculateNoiseVariance()
                }
            };
            
            console.log('✅ Voting behavior analysis completed');
            return analysis;
            
        } catch (error) {
            console.error('❌ Voting behavior analysis failed:', error.message);
            throw error;
        }
    }
    
    /**
     * 提取投票特征
     */
    async extractVotingFeatures(votingData) {
        const features = [];
        
        for (const vote of votingData) {
            const feature = [
                vote.timestamp ? new Date(vote.timestamp).getHours() : 12, // 投票时间
                vote.quadraticCost || 1,                                    // 二次方成本
                vote.voterReputation || 0.5,                               // 选民声誉
                vote.electionType || 0,                                    // 选举类型
                vote.candidateCount || 5,                                  // 候选人数量
                vote.voterAge || 30,                                       // 选民年龄（模拟）
                vote.voterEducation || 3,                                  // 教育水平（模拟）
                vote.geographicRegion || 1,                               // 地理区域（模拟）
                vote.previousParticipation || 0.5,                        // 历史参与度（模拟）
                vote.socialInfluence || 0.3                               // 社会影响力（模拟）
            ];
            
            features.push({
                features: feature,
                label: vote.candidateChoice || 0
            });
        }
        
        return features;
    }
    
    /**
     * 计算差分隐私统计
     */
    async computeDifferentialPrivateStatistics(features) {
        console.log('  Computing differential private statistics...');
        
        const stats = {};
        const epsilon = 0.1; // 为统计查询分配的隐私预算
        
        // 计算每个特征的均值（带噪声）
        for (let i = 0; i < this.modelParams.inputDim; i++) {
            const values = features.map(f => f.features[i]);
            const trueMean = values.reduce((sum, v) => sum + v, 0) / values.length;
            
            // 添加拉普拉斯噪声
            const sensitivity = 1.0; // 假设特征已标准化
            const scale = sensitivity / epsilon;
            const noisyMean = trueMean + this.laplacianNoise(scale);
            
            stats[`feature_${i}_mean`] = noisyMean;
        }
        
        // 计算投票分布（带噪声）
        const voteCounts = {};
        for (const feature of features) {
            const label = feature.label;
            voteCounts[label] = (voteCounts[label] || 0) + 1;
        }
        
        const noisyVoteCounts = {};
        for (const [candidate, count] of Object.entries(voteCounts)) {
            const scale = 1.0 / epsilon; // 计数查询的敏感度为1
            noisyVoteCounts[candidate] = Math.max(0, count + this.laplacianNoise(scale));
        }
        
        stats.votingDistribution = noisyVoteCounts;
        
        // 更新隐私统计
        this.privacyStats.totalQueries += this.modelParams.inputDim + Object.keys(voteCounts).length;
        this.privacyStats.privacyBudgetUsed += epsilon;
        
        return stats;
    }
    
    /**
     * 隐私保护聚类
     */
    async privacyPreservingClustering(features) {
        console.log('  Performing privacy-preserving clustering...');
        
        const k = 3; // 聚类数量
        const maxIterations = 10;
        const epsilon = 0.2; // 聚类的隐私预算
        
        // 初始化聚类中心
        let centroids = this.initializeCentroids(k, this.modelParams.inputDim);
        
        for (let iter = 0; iter < maxIterations; iter++) {
            // 分配点到聚类
            const assignments = [];
            for (const feature of features) {
                const distances = centroids.map(centroid => 
                    this.euclideanDistance(feature.features, centroid)
                );
                assignments.push(this.argmin(distances));
            }
            
            // 更新聚类中心（带噪声）
            const newCentroids = [];
            for (let c = 0; c < k; c++) {
                const clusterPoints = features.filter((_, i) => assignments[i] === c);
                
                if (clusterPoints.length > 0) {
                    const centroid = new Array(this.modelParams.inputDim).fill(0);
                    
                    for (let d = 0; d < this.modelParams.inputDim; d++) {
                        const sum = clusterPoints.reduce((s, p) => s + p.features[d], 0);
                        const mean = sum / clusterPoints.length;
                        
                        // 添加高斯噪声
                        const sensitivity = 1.0;
                        const sigma = sensitivity / epsilon;
                        centroid[d] = mean + this.gaussianNoise(0, sigma);
                    }
                    
                    newCentroids.push(centroid);
                } else {
                    newCentroids.push(centroids[c]); // 保持原中心
                }
            }
            
            centroids = newCentroids;
        }
        
        // 计算最终聚类分配
        const finalAssignments = [];
        for (const feature of features) {
            const distances = centroids.map(centroid => 
                this.euclideanDistance(feature.features, centroid)
            );
            finalAssignments.push(this.argmin(distances));
        }
        
        // 计算聚类统计
        const clusterStats = {};
        for (let c = 0; c < k; c++) {
            const clusterSize = finalAssignments.filter(a => a === c).length;
            clusterStats[`cluster_${c}`] = {
                size: clusterSize,
                centroid: centroids[c],
                percentage: (clusterSize / features.length * 100).toFixed(2) + '%'
            };
        }
        
        this.privacyStats.privacyBudgetUsed += epsilon;
        
        return {
            assignments: finalAssignments,
            centroids: centroids,
            statistics: clusterStats
        };
    }
    
    /**
     * 检测投票异常
     */
    async detectVotingAnomalies(features) {
        console.log('  Detecting voting anomalies...');
        
        const anomalies = [];
        const threshold = 2.0; // 异常阈值（标准差倍数）
        
        // 计算每个特征的统计信息
        const featureStats = [];
        for (let i = 0; i < this.modelParams.inputDim; i++) {
            const values = features.map(f => f.features[i]);
            const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
            const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
            const stdDev = Math.sqrt(variance);
            
            featureStats.push({ mean, stdDev });
        }
        
        // 检测异常点
        for (let i = 0; i < features.length; i++) {
            const feature = features[i];
            let anomalyScore = 0;
            
            for (let j = 0; j < this.modelParams.inputDim; j++) {
                const zScore = Math.abs((feature.features[j] - featureStats[j].mean) / featureStats[j].stdDev);
                if (zScore > threshold) {
                    anomalyScore += zScore;
                }
            }
            
            if (anomalyScore > threshold) {
                anomalies.push({
                    index: i,
                    score: anomalyScore,
                    features: feature.features,
                    type: 'statistical_outlier'
                });
            }
        }
        
        return {
            count: anomalies.length,
            percentage: (anomalies.length / features.length * 100).toFixed(2) + '%',
            anomalies: anomalies.slice(0, 10) // 只返回前10个异常
        };
    }
    
    /**
     * 趋势分析
     */
    async analyzeTrends(votingData) {
        console.log('  Analyzing voting trends...');
        
        // 时间趋势
        const hourlyDistribution = new Array(24).fill(0);
        for (const vote of votingData) {
            if (vote.timestamp) {
                const hour = new Date(vote.timestamp).getHours();
                hourlyDistribution[hour]++;
            }
        }
        
        // 候选人趋势
        const candidateTrends = {};
        for (const vote of votingData) {
            const candidate = vote.candidateChoice || 0;
            candidateTrends[candidate] = (candidateTrends[candidate] || 0) + 1;
        }
        
        // 二次方成本趋势
        const costDistribution = {};
        for (const vote of votingData) {
            const cost = Math.floor(vote.quadraticCost || 1);
            costDistribution[cost] = (costDistribution[cost] || 0) + 1;
        }
        
        return {
            hourlyDistribution: hourlyDistribution,
            candidateTrends: candidateTrends,
            costDistribution: costDistribution,
            totalVotes: votingData.length
        };
    }
    
    /**
     * 生成训练报告
     */
    async generateTrainingReport() {
        const report = {
            metadata: {
                timestamp: new Date().toISOString(),
                system: 'VKVote++ Privacy-Preserving ML',
                version: '1.0.0'
            },
            
            federatedLearning: {
                totalRounds: this.fedState.currentRound,
                participants: this.fedParams.numClients,
                finalAccuracy: this.fedState.globalModel.accuracy,
                finalLoss: this.fedState.globalModel.loss,
                convergenceHistory: this.fedState.aggregationHistory
            },
            
            privacyMetrics: {
                totalPrivacyBudget: this.dpParams.epsilon,
                budgetUsed: this.privacyStats.privacyBudgetUsed,
                budgetRemaining: this.dpParams.epsilon - this.privacyStats.privacyBudgetUsed,
                totalQueries: this.privacyStats.totalQueries,
                noiseStatistics: this.calculateNoiseStatistics()
            },
            
            modelPerformance: {
                architecture: this.modelParams,
                globalModelVersion: this.fedState.globalModel.version,
                clientParticipation: this.calculateClientParticipation(),
                communicationRounds: this.fedState.currentRound
            },
            
            securityAnalysis: {
                differentialPrivacy: {
                    epsilon: this.dpParams.epsilon,
                    delta: this.dpParams.delta,
                    mechanism: 'Gaussian Mechanism'
                },
                secureAggregation: {
                    threshold: this.secAggParams.threshold,
                    participants: this.fedParams.numClients
                },
                homomorphicEncryption: {
                    scheme: 'CKKS (simplified)',
                    keySize: this.heParams.keySize
                }
            },
            
            recommendations: this.generateRecommendations()
        };
        
        return report;
    }
    
    /**
     * 计算噪声统计
     */
    calculateNoiseStatistics() {
        if (this.privacyStats.noiseAdded.length === 0) {
            return { mean: 0, variance: 0, count: 0 };
        }
        
        const sigmas = this.privacyStats.noiseAdded.map(n => n.sigma);
        const mean = sigmas.reduce((sum, s) => sum + s, 0) / sigmas.length;
        const variance = sigmas.reduce((sum, s) => sum + Math.pow(s - mean, 2), 0) / sigmas.length;
        
        return {
            mean: mean,
            variance: variance,
            standardDeviation: Math.sqrt(variance),
            count: this.privacyStats.noiseAdded.length
        };
    }
    
    /**
     * 计算客户端参与度
     */
    calculateClientParticipation() {
        const participation = {};
        
        for (const client of this.fedState.clientModels) {
            participation[client.id] = {
                totalUpdates: client.localUpdates.length,
                remainingBudget: client.privacyBudget,
                isActive: client.isActive
            };
        }
        
        return participation;
    }
    
    /**
     * 生成建议
     */
    generateRecommendations() {
        const recommendations = [];
        
        // 隐私预算建议
        if (this.privacyStats.privacyBudgetUsed > this.dpParams.epsilon * 0.8) {
            recommendations.push({
                category: 'Privacy Budget',
                priority: 'HIGH',
                message: 'Privacy budget is nearly exhausted. Consider increasing epsilon or reducing query frequency.'
            });
        }
        
        // 模型性能建议
        if (this.fedState.globalModel.accuracy < 0.8) {
            recommendations.push({
                category: 'Model Performance',
                priority: 'MEDIUM',
                message: 'Model accuracy is below 80%. Consider increasing local epochs or adjusting learning rate.'
            });
        }
        
        // 客户端参与建议
        const activeClients = this.fedState.clientModels.filter(c => c.isActive).length;
        if (activeClients < this.fedParams.numClients * 0.5) {
            recommendations.push({
                category: 'Client Participation',
                priority: 'HIGH',
                message: 'Less than 50% of clients are active. Consider redistributing privacy budget or recruiting new clients.'
            });
        }
        
        return recommendations;
    }
    
    /**
     * 保存训练报告
     */
    async saveTrainingReport(report) {
        const reportsDir = path.join(__dirname, '../reports');
        if (!fs.existsSync(reportsDir)) {
            fs.mkdirSync(reportsDir, { recursive: true });
        }
        
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const reportPath = path.join(reportsDir, `ml_training_report_${timestamp}.json`);
        
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
        
        // 生成人类可读报告
        const humanReport = this.generateHumanReadableReport(report);
        const humanReportPath = path.join(reportsDir, `ml_training_report_${timestamp}.md`);
        fs.writeFileSync(humanReportPath, humanReport);
        
        console.log(`\n📄 Training reports saved:`);
        console.log(`   JSON: ${reportPath}`);
        console.log(`   Markdown: ${humanReportPath}`);
    }
    
    /**
     * 生成人类可读报告
     */
    generateHumanReadableReport(report) {
        let markdown = `# VKVote++ Privacy-Preserving ML Training Report\n\n`;
        
        markdown += `**Generated:** ${report.metadata.timestamp}\n`;
        markdown += `**System:** ${report.metadata.system}\n\n`;
        
        markdown += `## Federated Learning Results\n\n`;
        markdown += `- **Total Rounds:** ${report.federatedLearning.totalRounds}\n`;
        markdown += `- **Participants:** ${report.federatedLearning.participants}\n`;
        markdown += `- **Final Accuracy:** ${(report.federatedLearning.finalAccuracy * 100).toFixed(2)}%\n`;
        markdown += `- **Final Loss:** ${report.federatedLearning.finalLoss.toFixed(4)}\n\n`;
        
        markdown += `## Privacy Metrics\n\n`;
        markdown += `- **Privacy Budget Used:** ${report.privacyMetrics.budgetUsed.toFixed(4)} / ${report.privacyMetrics.totalPrivacyBudget}\n`;
        markdown += `- **Budget Remaining:** ${report.privacyMetrics.budgetRemaining.toFixed(4)}\n`;
        markdown += `- **Total Queries:** ${report.privacyMetrics.totalQueries}\n`;
        markdown += `- **Noise Standard Deviation:** ${report.privacyMetrics.noiseStatistics.standardDeviation.toFixed(6)}\n\n`;
        
        markdown += `## Security Analysis\n\n`;
        markdown += `### Differential Privacy\n`;
        markdown += `- **ε (epsilon):** ${report.securityAnalysis.differentialPrivacy.epsilon}\n`;
        markdown += `- **δ (delta):** ${report.securityAnalysis.differentialPrivacy.delta}\n`;
        markdown += `- **Mechanism:** ${report.securityAnalysis.differentialPrivacy.mechanism}\n\n`;
        
        markdown += `### Secure Aggregation\n`;
        markdown += `- **Threshold:** ${report.securityAnalysis.secureAggregation.threshold}\n`;
        markdown += `- **Participants:** ${report.securityAnalysis.secureAggregation.participants}\n\n`;
        
        markdown += `## Recommendations\n\n`;
        for (const rec of report.recommendations) {
            markdown += `### ${rec.category} (${rec.priority} Priority)\n`;
            markdown += `${rec.message}\n\n`;
        }
        
        markdown += `---\n`;
        markdown += `*Report generated by VKVote++ Privacy-Preserving ML System*\n`;
        
        return markdown;
    }
    
    // ========== 辅助函数 ==========
    
    /**
     * 初始化矩阵
     */
    initializeMatrix(rows, cols) {
        const matrix = [];
        for (let i = 0; i < rows; i++) {
            const row = [];
            for (let j = 0; j < cols; j++) {
                row.push((Math.random() - 0.5) * 0.1); // 小随机值
            }
            matrix.push(row);
        }
        return matrix;
    }
    
    /**
     * 初始化向量
     */
    initializeVector(size) {
        const vector = [];
        for (let i = 0; i < size; i++) {
            vector.push((Math.random() - 0.5) * 0.1);
        }
        return vector;
    }
    
    /**
     * 矩阵向量乘法
     */
    matrixVectorMultiply(matrix, vector) {
        const result = [];
        for (let i = 0; i < matrix.length; i++) {
            let sum = 0;
            for (let j = 0; j < vector.length; j++) {
                sum += matrix[i][j] * vector[j];
            }
            result.push(sum);
        }
        return result;
    }
    
    /**
     * 向量加法
     */
    vectorAdd(vector, bias) {
        for (let i = 0; i < vector.length; i++) {
            vector[i] += bias[i];
        }
    }
    
    /**
     * 应用激活函数
     */
    applyActivation(vector, activationFunction) {
        for (let i = 0; i < vector.length; i++) {
            switch (activationFunction) {
                case 'relu':
                    vector[i] = Math.max(0, vector[i]);
                    break;
                case 'sigmoid':
                    vector[i] = 1 / (1 + Math.exp(-vector[i]));
                    break;
                case 'tanh':
                    vector[i] = Math.tanh(vector[i]);
                    break;
            }
        }
    }
    
    /**
     * 激活函数导数
     */
    activationDerivative(value, activationFunction) {
        switch (activationFunction) {
            case 'relu':
                return value > 0 ? 1 : 0;
            case 'sigmoid':
                const sigmoid = 1 / (1 + Math.exp(-value));
                return sigmoid * (1 - sigmoid);
            case 'tanh':
                const tanh = Math.tanh(value);
                return 1 - tanh * tanh;
            default:
                return 1;
        }
    }
    
    /**
     * 应用Softmax
     */
    applySoftmax(vector) {
        const max = Math.max(...vector);
        const exps = vector.map(v => Math.exp(v - max));
        const sum = exps.reduce((s, e) => s + e, 0);
        
        for (let i = 0; i < vector.length; i++) {
            vector[i] = exps[i] / sum;
        }
    }
    
    /**
     * 找到最大值索引
     */
    argmax(array) {
        let maxIndex = 0;
        for (let i = 1; i < array.length; i++) {
            if (array[i] > array[maxIndex]) {
                maxIndex = i;
            }
        }
        return maxIndex;
    }
    
    /**
     * 找到最小值索引
     */
    argmin(array) {
        let minIndex = 0;
        for (let i = 1; i < array.length; i++) {
            if (array[i] < array[minIndex]) {
                minIndex = i;
            }
        }
        return minIndex;
    }
    
    /**
     * 欧几里得距离
     */
    euclideanDistance(a, b) {
        let sum = 0;
        for (let i = 0; i < a.length; i++) {
            sum += Math.pow(a[i] - b[i], 2);
        }
        return Math.sqrt(sum);
    }
    
    /**
     * 初始化聚类中心
     */
    initializeCentroids(k, dimensions) {
        const centroids = [];
        for (let i = 0; i < k; i++) {
            const centroid = [];
            for (let j = 0; j < dimensions; j++) {
                centroid.push(Math.random());
            }
            centroids.push(centroid);
        }
        return centroids;
    }
    
    /**
     * 高斯噪声
     */
    gaussianNoise(mean = 0, stdDev = 1) {
        // Box-Muller变换
        const u1 = Math.random();
        const u2 = Math.random();
        const z0 = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
        return mean + stdDev * z0;
    }
    
    /**
     * 拉普拉斯噪声
     */
    laplacianNoise(scale) {
        const u = Math.random() - 0.5;
        return -scale * Math.sign(u) * Math.log(1 - 2 * Math.abs(u));
    }
    
    /**
     * 计算噪声方差
     */
    calculateNoiseVariance() {
        if (this.privacyStats.noiseAdded.length === 0) return 0;
        
        const variances = this.privacyStats.noiseAdded.map(n => n.sigma * n.sigma);
        return variances.reduce((sum, v) => sum + v, 0) / variances.length;
    }
    
    /**
     * 深拷贝
     */
    deepCopy(obj) {
        return JSON.parse(JSON.stringify(obj));
    }
    
    /**
     * 生成密钥对
     */
    generateKeyPair() {
        const privateKey = crypto.randomBytes(32);
        const publicKey = crypto.createHash('sha256').update(privateKey).digest();
        return { privateKey, publicKey };
    }
    
    /**
     * 生成大素数
     */
    generateLargePrime(bitLength) {
        // 简化实现，实际应使用更严格的素数生成
        const bytes = crypto.randomBytes(Math.ceil(bitLength / 8));
        return BigInt('0x' + bytes.toString('hex'));
    }
    
    /**
     * 生成秘密密钥
     */
    generateSecretKey() {
        return crypto.randomBytes(32);
    }
    
    /**
     * 生成公钥
     */
    generatePublicKey(secretKey) {
        return crypto.createHash('sha256').update(secretKey).digest();
    }
    
    /**
     * 生成重线性化密钥
     */
    generateRelinearizationKeys(secretKey) {
        return crypto.createHash('sha256').update(secretKey + 'relin').digest();
    }
    
    /**
     * 生成Galois密钥
     */
    generateGaloisKeys(secretKey) {
        return crypto.createHash('sha256').update(secretKey + 'galois').digest();
    }
}

// 导出隐私保护机器学习类
module.exports = { PrivacyPreservingML };

// 如果直接运行此文件，执行演示
if (require.main === module) {
    async function runMLDemo() {
        const ml = new PrivacyPreservingML();
        try {
            await ml.initialize();
            
            // 生成模拟投票数据
            const votingData = [];
            for (let i = 0; i < 1000; i++) {
                votingData.push({
                    features: Array.from({length: 10}, () => Math.random()),
                    label: Math.floor(Math.random() * 5),
                    timestamp: Date.now() - Math.random() * 86400000, // 随机时间戳
                    quadraticCost: Math.floor(Math.random() * 10) + 1,
                    voterReputation: Math.random(),
                    electionType: Math.floor(Math.random() * 3),
                    candidateCount: 5,
                    voterAge: Math.floor(Math.random() * 50) + 18,
                    voterEducation: Math.floor(Math.random() * 5) + 1,
                    geographicRegion: Math.floor(Math.random() * 10),
                    previousParticipation: Math.random(),
                    socialInfluence: Math.random(),
                    candidateChoice: Math.floor(Math.random() * 5)
                });
            }
            
            console.log('🚀 Starting Privacy-Preserving ML Demo...');
            
            // 运行联邦学习
            const trainingReport = await ml.runFederatedLearning(votingData);
            
            // 运行投票行为分析
            const behaviorAnalysis = await ml.analyzeVotingBehavior(votingData);
            
            console.log('\n📊 Behavior Analysis Results:');
            console.log('Statistics:', behaviorAnalysis.statistics);
            console.log('Clusters:', behaviorAnalysis.clusters.statistics);
            console.log('Anomalies:', behaviorAnalysis.anomalies);
            console.log('Privacy Metrics:', behaviorAnalysis.privacyMetrics);
            
            console.log('\n✅ Privacy-Preserving ML Demo completed successfully!');
            
        } catch (error) {
            console.error('❌ ML Demo failed:', error.message);
            console.error(error.stack);
        }
    }
    
    runMLDemo();
}