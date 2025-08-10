const { expect } = require('chai');
const { ethers } = require('hardhat');
const { VKVoteMerkleTree, generateCommitment, generateNullifierHash, generateVoteCommitment, calculateQuadraticCost } = require('../scripts/merkleTree');

/**
 * @title VKVote++ Test Suite
 * @dev Comprehensive tests for the VKVote++ voting system
 */

describe('VKVote++ System', function () {
    let vkVotePlus;
    let verifier;
    let owner;
    let voters;
    let merkleTree;
    let voterData;

    const REGISTRATION_STAKE = ethers.utils.parseEther('0.01');
    const VOICE_CREDITS = 100;
    const TREE_LEVELS = 16;

    beforeEach(async function () {
        // Get signers
        [owner, ...voters] = await ethers.getSigners();

        // Deploy mock verifier
        const MockVerifier = await ethers.getContractFactory('MockVerifier');
        verifier = await MockVerifier.deploy();
        await verifier.deployed();

        // Deploy VKVotePlus
        const VKVotePlus = await ethers.getContractFactory('VKVotePlus');
        vkVotePlus = await VKVotePlus.deploy(verifier.address);
        await vkVotePlus.deployed();

        // Initialize Merkle tree
        merkleTree = new VKVoteMerkleTree(TREE_LEVELS);

        // Generate voter data
        voterData = [];
        for (let i = 0; i < 5; i++) {
            const secret = ethers.utils.randomBytes(32);
            const nullifier = ethers.utils.randomBytes(32);
            const commitment = generateCommitment(
                ethers.BigNumber.from(secret).toString(),
                ethers.BigNumber.from(nullifier).toString()
            );

            voterData.push({
                secret: ethers.BigNumber.from(secret).toString(),
                nullifier: ethers.BigNumber.from(nullifier).toString(),
                commitment: commitment,
                address: voters[i].address
            });
        }
    });

    describe('Contract Deployment', function () {
        it('Should deploy with correct initial state', async function () {
            expect(await vkVotePlus.verifier()).to.equal(verifier.address);
            expect(await vkVotePlus.registrationOpen()).to.be.false;
            expect(await vkVotePlus.registrationFinalized()).to.be.false;
            expect(await vkVotePlus.currentElectionId()).to.equal(0);
            expect(await vkVotePlus.registrationCount()).to.equal(0);
        });

        it('Should set correct registration stake', async function () {
            expect(await vkVotePlus.registrationStake()).to.equal(REGISTRATION_STAKE);
        });
    });

    describe('Registration Phase', function () {
        describe('Starting Registration', function () {
            it('Should allow owner to start registration', async function () {
                const duration = 3600; // 1 hour
                await expect(vkVotePlus.startRegistration(duration))
                    .to.emit(vkVotePlus, 'Registered')
                    .to.not.be.reverted;

                expect(await vkVotePlus.registrationOpen()).to.be.true;
                
                const deadline = await vkVotePlus.registrationDeadline();
                const currentTime = (await ethers.provider.getBlock('latest')).timestamp;
                expect(deadline).to.be.closeTo(currentTime + duration, 5);
            });

            it('Should not allow non-owner to start registration', async function () {
                await expect(
                    vkVotePlus.connect(voters[0]).startRegistration(3600)
                ).to.be.revertedWith('Ownable: caller is not the owner');
            });

            it('Should not allow starting registration twice', async function () {
                await vkVotePlus.startRegistration(3600);
                await expect(
                    vkVotePlus.startRegistration(3600)
                ).to.be.revertedWith('Registration already started or finalized');
            });
        });

        describe('Voter Registration', function () {
            beforeEach(async function () {
                await vkVotePlus.startRegistration(3600);
            });

            it('Should allow voters to register with valid commitment', async function () {
                const voter = voterData[0];
                
                await expect(
                    vkVotePlus.connect(voters[0]).register(voter.commitment, {
                        value: REGISTRATION_STAKE
                    })
                ).to.emit(vkVotePlus, 'Registered')
                .withArgs(voters[0].address, voter.commitment, anyValue);

                expect(await vkVotePlus.registrationCount()).to.equal(1);
                
                const registration = await vkVotePlus.registrations(0);
                expect(registration.commitment).to.equal(voter.commitment);
                expect(registration.voter).to.equal(voters[0].address);
            });

            it('Should reject registration with insufficient stake', async function () {
                const voter = voterData[0];
                
                await expect(
                    vkVotePlus.connect(voters[0]).register(voter.commitment, {
                        value: ethers.utils.parseEther('0.005') // Half the required stake
                    })
                ).to.be.revertedWith('Insufficient stake');
            });

            it('Should reject registration with zero commitment', async function () {
                await expect(
                    vkVotePlus.connect(voters[0]).register(0, {
                        value: REGISTRATION_STAKE
                    })
                ).to.be.revertedWith('Invalid commitment');
            });

            it('Should reject duplicate commitments', async function () {
                const voter = voterData[0];
                
                // First registration should succeed
                await vkVotePlus.connect(voters[0]).register(voter.commitment, {
                    value: REGISTRATION_STAKE
                });

                // Second registration with same commitment should fail
                await expect(
                    vkVotePlus.connect(voters[1]).register(voter.commitment, {
                        value: REGISTRATION_STAKE
                    })
                ).to.be.revertedWith('Commitment already registered');
            });

            it('Should register multiple voters', async function () {
                for (let i = 0; i < voterData.length; i++) {
                    await vkVotePlus.connect(voters[i]).register(voterData[i].commitment, {
                        value: REGISTRATION_STAKE
                    });
                }

                expect(await vkVotePlus.registrationCount()).to.equal(voterData.length);
            });
        });

        describe('Finalizing Registration', function () {
            beforeEach(async function () {
                await vkVotePlus.startRegistration(1); // 1 second for quick testing
                
                // Register all voters
                for (let i = 0; i < voterData.length; i++) {
                    await vkVotePlus.connect(voters[i]).register(voterData[i].commitment, {
                        value: REGISTRATION_STAKE
                    });
                }

                // Wait for registration to end
                await new Promise(resolve => setTimeout(resolve, 2000));
            });

            it('Should allow owner to finalize registration', async function () {
                const commitments = voterData.map(v => v.commitment);
                const treeData = merkleTree.buildTree(commitments);

                await expect(
                    vkVotePlus.finalizeRegistration(treeData.root, VOICE_CREDITS)
                ).to.emit(vkVotePlus, 'RegistrationFinalized')
                .withArgs(treeData.root, voterData.length, VOICE_CREDITS);

                expect(await vkVotePlus.registrationFinalized()).to.be.true;
                expect(await vkVotePlus.registrationOpen()).to.be.false;
                expect(await vkVotePlus.finalizedMerkleRoot()).to.equal(treeData.root);
            });

            it('Should not allow finalizing before registration ends', async function () {
                await vkVotePlus.startRegistration(3600); // Start new long registration
                
                const commitments = voterData.map(v => v.commitment);
                const treeData = merkleTree.buildTree(commitments);

                await expect(
                    vkVotePlus.finalizeRegistration(treeData.root, VOICE_CREDITS)
                ).to.be.revertedWith('Registration period not ended');
            });
        });
    });

    describe('Election Phase', function () {
        beforeEach(async function () {
            // Complete registration phase
            await vkVotePlus.startRegistration(1);
            
            for (let i = 0; i < voterData.length; i++) {
                await vkVotePlus.connect(voters[i]).register(voterData[i].commitment, {
                    value: REGISTRATION_STAKE
                });
            }

            await new Promise(resolve => setTimeout(resolve, 2000));

            const commitments = voterData.map(v => v.commitment);
            const treeData = merkleTree.buildTree(commitments);
            await vkVotePlus.finalizeRegistration(treeData.root, VOICE_CREDITS);

            // Generate Merkle proofs for all voters
            for (let voter of voterData) {
                voter.merkleProof = merkleTree.getProof(voter.commitment);
            }
        });

        describe('Creating Elections', function () {
            it('Should allow owner to create election', async function () {
                const description = 'Test Election';
                const duration = 3600;
                const proposalIds = [1, 2, 3];

                await expect(
                    vkVotePlus.createElection(description, duration, proposalIds)
                ).to.emit(vkVotePlus, 'ElectionCreated');

                expect(await vkVotePlus.currentElectionId()).to.equal(1);

                const election = await vkVotePlus.getElection(1);
                expect(election[0]).to.equal(description); // description
                expect(election[3]).to.deep.equal(proposalIds); // proposalIds
            });

            it('Should not allow creating election before registration finalized', async function () {
                // Deploy new contract without finalized registration
                const newVKVotePlus = await (await ethers.getContractFactory('VKVotePlus')).deploy(verifier.address);
                
                await expect(
                    newVKVotePlus.createElection('Test', 3600, [1, 2, 3])
                ).to.be.revertedWith('Registration not finalized');
            });
        });

        describe('Voting', function () {
            let electionId;
            let externalNullifier;

            beforeEach(async function () {
                const description = 'Test Election';
                const duration = 3600;
                const proposalIds = [1, 2, 3];

                await vkVotePlus.createElection(description, duration, proposalIds);
                electionId = await vkVotePlus.currentElectionId();
                
                // Get external nullifier (would be set by contract)
                // For testing, we'll use a mock value
                externalNullifier = ethers.utils.keccak256(
                    ethers.utils.defaultAbiCoder.encode(
                        ['uint256', 'uint256'],
                        [electionId, (await ethers.provider.getBlock('latest')).timestamp]
                    )
                );
            });

            it('Should allow valid vote with mock proof', async function () {
                const voter = voterData[0];
                const proposalId = 1;
                const voteWeight = 5;
                const cost = calculateQuadraticCost(voteWeight);

                expect(cost).to.be.lessThanOrEqual(VOICE_CREDITS);

                const nullifierHash = generateNullifierHash(voter.nullifier, externalNullifier);
                const voteCommitment = generateVoteCommitment(proposalId, voteWeight, voter.commitment);
                const mockProof = [1, 2, 3, 4, 5, 6, 7, 8]; // Mock proof

                await expect(
                    vkVotePlus.vote(
                        electionId,
                        proposalId,
                        voteWeight,
                        nullifierHash,
                        voteCommitment,
                        mockProof
                    )
                ).to.emit(vkVotePlus, 'VoteCast')
                .withArgs(nullifierHash, proposalId, voteCommitment, anyValue);
            });

            it('Should reject double voting', async function () {
                const voter = voterData[0];
                const proposalId = 1;
                const voteWeight = 5;
                const nullifierHash = generateNullifierHash(voter.nullifier, externalNullifier);
                const voteCommitment = generateVoteCommitment(proposalId, voteWeight, voter.commitment);
                const mockProof = [1, 2, 3, 4, 5, 6, 7, 8];

                // First vote should succeed
                await vkVotePlus.vote(
                    electionId,
                    proposalId,
                    voteWeight,
                    nullifierHash,
                    voteCommitment,
                    mockProof
                );

                // Second vote with same nullifier should fail
                await expect(
                    vkVotePlus.vote(
                        electionId,
                        proposalId,
                        voteWeight,
                        nullifierHash,
                        voteCommitment,
                        mockProof
                    )
                ).to.be.revertedWith('Vote already cast');
            });

            it('Should reject vote for invalid proposal', async function () {
                const voter = voterData[0];
                const invalidProposalId = 999;
                const voteWeight = 5;
                const nullifierHash = generateNullifierHash(voter.nullifier, externalNullifier);
                const voteCommitment = generateVoteCommitment(invalidProposalId, voteWeight, voter.commitment);
                const mockProof = [1, 2, 3, 4, 5, 6, 7, 8];

                await expect(
                    vkVotePlus.vote(
                        electionId,
                        invalidProposalId,
                        voteWeight,
                        nullifierHash,
                        voteCommitment,
                        mockProof
                    )
                ).to.be.revertedWith('Invalid proposal ID');
            });
        });

        describe('Election Results', function () {
            let electionId;

            beforeEach(async function () {
                await vkVotePlus.createElection('Test Election', 1, [1, 2, 3]); // 1 second duration
                electionId = await vkVotePlus.currentElectionId();
                
                // Wait for election to end
                await new Promise(resolve => setTimeout(resolve, 2000));
            });

            it('Should allow finalizing election after end time', async function () {
                await expect(
                    vkVotePlus.finalizeElection(electionId)
                ).to.emit(vkVotePlus, 'ElectionEnded');

                const election = await vkVotePlus.getElection(electionId);
                expect(election[4]).to.be.true; // finalized
            });

            it('Should return correct results', async function () {
                await vkVotePlus.finalizeElection(electionId);
                
                const results = await vkVotePlus.getElectionResults(electionId);
                expect(results).to.have.length(3);
                expect(results[0]).to.equal(0); // No votes cast
                expect(results[1]).to.equal(0);
                expect(results[2]).to.equal(0);
            });
        });
    });

    describe('Utility Functions', function () {
        describe('Quadratic Cost Calculation', function () {
            it('Should calculate correct quadratic costs', function () {
                expect(calculateQuadraticCost(1)).to.equal(1);
                expect(calculateQuadraticCost(2)).to.equal(4);
                expect(calculateQuadraticCost(5)).to.equal(25);
                expect(calculateQuadraticCost(10)).to.equal(100);
            });
        });

        describe('Merkle Tree Operations', function () {
            it('Should build valid Merkle tree', function () {
                const commitments = voterData.map(v => v.commitment);
                const treeData = merkleTree.buildTree(commitments);
                
                expect(treeData.root).to.be.a('string');
                expect(treeData.levels).to.equal(TREE_LEVELS);
                expect(treeData.totalLeaves).to.equal(commitments.length);
            });

            it('Should generate valid proofs', function () {
                const commitments = voterData.map(v => v.commitment);
                merkleTree.buildTree(commitments);
                
                for (let commitment of commitments) {
                    const proof = merkleTree.getProof(commitment);
                    expect(merkleTree.verifyProof(proof)).to.be.true;
                }
            });
        });
    });

    describe('Stake Management', function () {
        beforeEach(async function () {
            await vkVotePlus.startRegistration(1);
            
            for (let i = 0; i < voterData.length; i++) {
                await vkVotePlus.connect(voters[i]).register(voterData[i].commitment, {
                    value: REGISTRATION_STAKE
                });
            }

            await new Promise(resolve => setTimeout(resolve, 2000));

            const commitments = voterData.map(v => v.commitment);
            const treeData = merkleTree.buildTree(commitments);
            await vkVotePlus.finalizeRegistration(treeData.root, VOICE_CREDITS);
        });

        it('Should allow voters to withdraw stake after registration', async function () {
            const initialBalance = await voters[0].getBalance();
            
            const tx = await vkVotePlus.connect(voters[0]).withdrawStake();
            const receipt = await tx.wait();
            const gasUsed = receipt.gasUsed.mul(receipt.effectiveGasPrice);
            
            const finalBalance = await voters[0].getBalance();
            const expectedBalance = initialBalance.add(REGISTRATION_STAKE).sub(gasUsed);
            
            expect(finalBalance).to.be.closeTo(expectedBalance, ethers.utils.parseEther('0.001'));
        });

        it('Should not allow withdrawing stake twice', async function () {
            await vkVotePlus.connect(voters[0]).withdrawStake();
            
            await expect(
                vkVotePlus.connect(voters[0]).withdrawStake()
            ).to.be.revertedWith('No stake to withdraw');
        });
    });
});

// Helper function for testing events with any value
const anyValue = require('@nomicfoundation/hardhat-chai-matchers/withArgs');

// Mock Verifier contract for testing
const MockVerifierSource = `
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

contract MockVerifier {
    function verifyProof(
        uint256[2] memory a,
        uint256[2][2] memory b,
        uint256[2] memory c,
        uint256[4] memory input
    ) public pure returns (bool) {
        // Mock implementation - always returns true for testing
        return true;
    }
}
`;

// Write mock verifier if it doesn't exist
const fs = require('fs');
const path = require('path');
const mockVerifierPath = path.join(__dirname, '../contracts/MockVerifier.sol');
if (!fs.existsSync(mockVerifierPath)) {
    fs.writeFileSync(mockVerifierPath, MockVerifierSource);
}