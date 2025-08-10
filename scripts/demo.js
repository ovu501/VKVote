const { ethers } = require('hardhat');
const { VKVoteMerkleTree, generateCommitment, generateNullifierHash, generateVoteCommitment, calculateQuadraticCost } = require('./merkleTree');
const fs = require('fs');
const path = require('path');

/**
 * @title VKVote++ Demo Script
 * @dev Demonstrates the complete workflow of VKVote++ system
 */

class VKVoteDemo {
    constructor() {
        this.vkVotePlus = null;
        this.verifier = null;
        this.merkleTree = new VKVoteMerkleTree(16);
        this.voters = [];
        this.deploymentInfo = null;
    }

    /**
     * Load deployed contracts
     */
    async loadContracts() {
        console.log('📋 Loading deployed contracts...');
        
        const deploymentPath = path.join(__dirname, '../deployment.json');
        if (!fs.existsSync(deploymentPath)) {
            throw new Error('Deployment info not found. Please run deploy script first.');
        }

        this.deploymentInfo = JSON.parse(fs.readFileSync(deploymentPath, 'utf8'));
        
        const VKVotePlus = await ethers.getContractFactory('VKVotePlus');
        this.vkVotePlus = VKVotePlus.attach(this.deploymentInfo.contracts.vkVotePlus);
        
        console.log('✅ Contracts loaded successfully');
        console.log('   - VKVotePlus:', this.vkVotePlus.address);
    }

    /**
     * Generate demo voters with random secrets and nullifiers
     */
    generateDemoVoters(count = 5) {
        console.log(`\n👥 Generating ${count} demo voters...`);
        
        this.voters = [];
        for (let i = 0; i < count; i++) {
            const secret = ethers.utils.randomBytes(32);
            const nullifier = ethers.utils.randomBytes(32);
            const commitment = generateCommitment(
                ethers.BigNumber.from(secret).toString(),
                ethers.BigNumber.from(nullifier).toString()
            );
            
            this.voters.push({
                id: i,
                secret: ethers.BigNumber.from(secret).toString(),
                nullifier: ethers.BigNumber.from(nullifier).toString(),
                commitment: commitment,
                voiceCredits: 100 // Default voice credits
            });
            
            console.log(`   Voter ${i}: ${commitment.slice(0, 10)}...`);
        }
        
        console.log('✅ Demo voters generated');
    }

    /**
     * Start registration period
     */
    async startRegistration(durationInMinutes = 10) {
        console.log(`\n📝 Starting registration period (${durationInMinutes} minutes)...`);
        
        const duration = durationInMinutes * 60; // Convert to seconds
        const tx = await this.vkVotePlus.startRegistration(duration);
        await tx.wait();
        
        console.log('✅ Registration started');
        console.log('   Transaction:', tx.hash);
    }

    /**
     * Register all demo voters
     */
    async registerVoters() {
        console.log('\n📋 Registering demo voters...');
        
        const [deployer, ...signers] = await ethers.getSigners();
        const registrationStake = await this.vkVotePlus.registrationStake();
        
        for (let i = 0; i < this.voters.length; i++) {
            const voter = this.voters[i];
            const signer = signers[i] || deployer; // Use deployer if not enough signers
            
            console.log(`   Registering voter ${i} with commitment ${voter.commitment.slice(0, 10)}...`);
            
            const tx = await this.vkVotePlus.connect(signer).register(voter.commitment, {
                value: registrationStake
            });
            await tx.wait();
            
            voter.address = signer.address;
            console.log(`   ✅ Voter ${i} registered (${signer.address})`);
        }
        
        console.log('✅ All voters registered');
    }

    /**
     * Build Merkle tree and finalize registration
     */
    async finalizeRegistration() {
        console.log('\n🌳 Building Merkle tree and finalizing registration...');
        
        // Get all commitments
        const commitments = this.voters.map(v => v.commitment);
        
        // Build Merkle tree
        const treeData = this.merkleTree.buildTree(commitments);
        console.log('   Merkle root:', treeData.root);
        console.log('   Total voters:', treeData.totalLeaves);
        
        // Generate proofs for all voters
        for (let voter of this.voters) {
            voter.merkleProof = this.merkleTree.getProof(voter.commitment);
        }
        
        // Finalize registration on contract
        const voiceCredits = 100;
        const tx = await this.vkVotePlus.finalizeRegistration(treeData.root, voiceCredits);
        await tx.wait();
        
        console.log('✅ Registration finalized');
        console.log('   Transaction:', tx.hash);
        
        // Export tree data
        this.merkleTree.exportTree(
            path.join(__dirname, '../merkle_tree.json'),
            commitments
        );
    }

    /**
     * Create a demo election
     */
    async createElection() {
        console.log('\n🗳️  Creating demo election...');
        
        const description = 'Demo Election: Choose your favorite blockchain';
        const durationInMinutes = 30;
        const duration = durationInMinutes * 60;
        const proposalIds = [1, 2, 3]; // Ethereum, Bitcoin, Solana
        
        const tx = await this.vkVotePlus.createElection(description, duration, proposalIds);
        await tx.wait();
        
        const electionId = await this.vkVotePlus.currentElectionId();
        
        console.log('✅ Election created');
        console.log('   Election ID:', electionId.toString());
        console.log('   Description:', description);
        console.log('   Duration:', durationInMinutes, 'minutes');
        console.log('   Proposals:', proposalIds.join(', '));
        console.log('   Transaction:', tx.hash);
        
        return electionId;
    }

    /**
     * Simulate voting by demo voters
     */
    async simulateVoting(electionId) {
        console.log('\n🗳️  Simulating voting...');
        
        const election = await this.vkVotePlus.getElection(electionId);
        const externalNullifier = election[4]; // This would be the external nullifier
        
        // For demo purposes, we'll simulate votes without actual ZK proofs
        console.log('⚠️  Note: Using mock proofs for demonstration');
        
        const votes = [
            { voter: 0, proposalId: 1, weight: 5 }, // Voter 0: 5 votes for Ethereum (cost: 25)
            { voter: 1, proposalId: 2, weight: 3 }, // Voter 1: 3 votes for Bitcoin (cost: 9)
            { voter: 2, proposalId: 1, weight: 7 }, // Voter 2: 7 votes for Ethereum (cost: 49)
            { voter: 3, proposalId: 3, weight: 4 }, // Voter 3: 4 votes for Solana (cost: 16)
            { voter: 4, proposalId: 1, weight: 2 }, // Voter 4: 2 votes for Ethereum (cost: 4)
        ];
        
        for (let vote of votes) {
            const voter = this.voters[vote.voter];
            const cost = calculateQuadraticCost(vote.weight);
            
            console.log(`   Voter ${vote.voter} voting ${vote.weight} for proposal ${vote.proposalId} (cost: ${cost})`);
            
            if (cost > voter.voiceCredits) {
                console.log(`   ❌ Voter ${vote.voter} doesn't have enough voice credits`);
                continue;
            }
            
            // Generate nullifier hash
            const nullifierHash = generateNullifierHash(voter.nullifier, externalNullifier);
            
            // Generate vote commitment
            const voteCommitment = generateVoteCommitment(
                vote.proposalId,
                vote.weight,
                voter.commitment
            );
            
            // Mock proof (in real implementation, this would be generated by the circuit)
            const mockProof = [1, 2, 3, 4, 5, 6, 7, 8];
            
            try {
                const tx = await this.vkVotePlus.vote(
                    electionId,
                    vote.proposalId,
                    vote.weight,
                    nullifierHash,
                    voteCommitment,
                    mockProof
                );
                await tx.wait();
                
                voter.voiceCredits -= cost;
                console.log(`   ✅ Vote cast successfully (remaining credits: ${voter.voiceCredits})`);
            } catch (error) {
                console.log(`   ❌ Vote failed:`, error.message);
            }
        }
        
        console.log('✅ Voting simulation completed');
    }

    /**
     * Finalize election and show results
     */
    async finalizeElection(electionId) {
        console.log('\n📊 Finalizing election and showing results...');
        
        // Wait a bit to simulate election end
        console.log('   Waiting for election to end...');
        
        // For demo, we'll manually end the election
        // In real scenario, we'd wait for the actual end time
        
        try {
            const tx = await this.vkVotePlus.finalizeElection(electionId);
            await tx.wait();
            
            const results = await this.vkVotePlus.getElectionResults(electionId);
            
            console.log('✅ Election finalized');
            console.log('📊 Results:');
            console.log('   Proposal 1 (Ethereum):', results[0].toString(), 'votes');
            console.log('   Proposal 2 (Bitcoin):', results[1].toString(), 'votes');
            console.log('   Proposal 3 (Solana):', results[2].toString(), 'votes');
            
            // Determine winner
            const maxVotes = Math.max(...results.map(r => parseInt(r.toString())));
            const winnerIndex = results.findIndex(r => parseInt(r.toString()) === maxVotes);
            const proposals = ['Ethereum', 'Bitcoin', 'Solana'];
            
            console.log('🏆 Winner:', proposals[winnerIndex], 'with', maxVotes, 'votes');
            
        } catch (error) {
            console.log('❌ Election finalization failed:', error.message);
        }
    }

    /**
     * Run complete demo
     */
    async runDemo() {
        try {
            console.log('🚀 Starting VKVote++ Demo');
            console.log('=' .repeat(50));
            
            await this.loadContracts();
            this.generateDemoVoters(5);
            await this.startRegistration(1); // 1 minute registration
            await this.registerVoters();
            
            // Wait a bit for registration to end
            console.log('\n⏳ Waiting for registration period to end...');
            await new Promise(resolve => setTimeout(resolve, 2000));
            
            await this.finalizeRegistration();
            const electionId = await this.createElection();
            await this.simulateVoting(electionId);
            
            // Wait a bit before finalizing
            console.log('\n⏳ Waiting before finalizing election...');
            await new Promise(resolve => setTimeout(resolve, 2000));
            
            await this.finalizeElection(electionId);
            
            console.log('\n🎉 Demo completed successfully!');
            console.log('=' .repeat(50));
            
        } catch (error) {
            console.error('❌ Demo failed:', error);
            throw error;
        }
    }
}

// Run demo if script is executed directly
async function main() {
    const demo = new VKVoteDemo();
    await demo.runDemo();
}

if (require.main === module) {
    main()
        .then(() => process.exit(0))
        .catch((error) => {
            console.error(error);
            process.exit(1);
        });
}

module.exports = { VKVoteDemo };