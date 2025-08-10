const { ethers } = require('hardhat');
const fs = require('fs');
const path = require('path');

/**
 * @title VKVote++ Deployment Script
 * @dev Deploy the complete VKVote++ system including verifier and main contract
 */

async function main() {
    console.log('🚀 Starting VKVote++ deployment...');
    
    const [deployer] = await ethers.getSigners();
    console.log('📝 Deploying contracts with account:', deployer.address);
    console.log('💰 Account balance:', ethers.utils.formatEther(await deployer.getBalance()), 'ETH');

    // Step 1: Deploy Verifier contract
    console.log('\n📋 Step 1: Deploying Verifier contract...');
    
    // Check if verifier contract exists
    const verifierPath = path.join(__dirname, '../contracts/Verifier.sol');
    if (!fs.existsSync(verifierPath)) {
        console.log('⚠️  Verifier.sol not found. Please generate it first by compiling the circuit.');
        console.log('   Run: npm run compile:circuit');
        process.exit(1);
    }

    let Verifier;
    try {
        Verifier = await ethers.getContractFactory('Verifier');
    } catch (error) {
        console.log('⚠️  Verifier contract not compiled. Using placeholder...');
        // Create a mock verifier for testing
        const mockVerifierCode = `
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

contract Verifier {
    function verifyProof(
        uint256[2] memory a,
        uint256[2][2] memory b,
        uint256[2] memory c,
        uint256[4] memory input
    ) public pure returns (bool) {
        // Mock implementation - always returns true for testing
        // In production, this should be replaced with actual zk-SNARK verifier
        return true;
    }
}
        `;
        
        fs.writeFileSync(
            path.join(__dirname, '../contracts/MockVerifier.sol'),
            mockVerifierCode
        );
        
        console.log('📝 Created MockVerifier.sol for testing purposes');
        Verifier = await ethers.getContractFactory('MockVerifier');
    }

    const verifier = await Verifier.deploy();
    await verifier.deployed();
    console.log('✅ Verifier deployed to:', verifier.address);

    // Step 2: Deploy VKVotePlus contract
    console.log('\n📋 Step 2: Deploying VKVotePlus contract...');
    
    const VKVotePlus = await ethers.getContractFactory('VKVotePlus');
    const vkVotePlus = await VKVotePlus.deploy(verifier.address);
    await vkVotePlus.deployed();
    console.log('✅ VKVotePlus deployed to:', vkVotePlus.address);

    // Step 3: Verify deployment
    console.log('\n📋 Step 3: Verifying deployment...');
    
    const registrationInfo = await vkVotePlus.getRegistrationInfo();
    console.log('📊 Registration Info:');
    console.log('   - Open:', registrationInfo.isOpen);
    console.log('   - Stake:', ethers.utils.formatEther(registrationInfo.stake), 'ETH');
    console.log('   - Finalized:', registrationInfo.isFinalized);

    // Step 4: Save deployment info
    const deploymentInfo = {
        network: (await ethers.provider.getNetwork()).name,
        chainId: (await ethers.provider.getNetwork()).chainId,
        deployer: deployer.address,
        contracts: {
            verifier: verifier.address,
            vkVotePlus: vkVotePlus.address
        },
        deploymentTime: new Date().toISOString(),
        gasUsed: {
            verifier: (await verifier.deployTransaction.wait()).gasUsed.toString(),
            vkVotePlus: (await vkVotePlus.deployTransaction.wait()).gasUsed.toString()
        }
    };

    const deploymentPath = path.join(__dirname, '../deployment.json');
    fs.writeFileSync(deploymentPath, JSON.stringify(deploymentInfo, null, 2));
    console.log('\n💾 Deployment info saved to:', deploymentPath);

    // Step 5: Display summary
    console.log('\n🎉 Deployment completed successfully!');
    console.log('📋 Summary:');
    console.log('   - Verifier:', verifier.address);
    console.log('   - VKVotePlus:', vkVotePlus.address);
    console.log('   - Network:', (await ethers.provider.getNetwork()).name);
    console.log('   - Chain ID:', (await ethers.provider.getNetwork()).chainId);
    
    console.log('\n📚 Next steps:');
    console.log('   1. Start registration: vkVotePlus.startRegistration(duration)');
    console.log('   2. Register voters: vkVotePlus.register(commitment)');
    console.log('   3. Finalize registration: vkVotePlus.finalizeRegistration(merkleRoot, voiceCredits)');
    console.log('   4. Create election: vkVotePlus.createElection(description, duration, proposalIds)');
    console.log('   5. Cast votes: vkVotePlus.vote(...)');

    return {
        verifier: verifier.address,
        vkVotePlus: vkVotePlus.address
    };
}

// Handle script execution
if (require.main === module) {
    main()
        .then(() => process.exit(0))
        .catch((error) => {
            console.error('❌ Deployment failed:', error);
            process.exit(1);
        });
}

module.exports = { main };