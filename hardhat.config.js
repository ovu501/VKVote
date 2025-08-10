require("@nomicfoundation/hardhat-toolbox");

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.19",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    hardhat: {
      // For local development, we might need a larger block gas limit
      // for deploying the verifier contract and running zk proofs
      blockGasLimit: 30000000,
      accounts: {
        count: 20, // Generate 20 accounts for testing
        accountsBalance: "10000000000000000000000" // 10000 ETH per account
      }
    },
    localhost: {
      url: "http://127.0.0.1:8545",
      accounts: "remote"
    },
    goerli: {
      url: process.env.GOERLI_URL || "",
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
      gasPrice: 20000000000, // 20 gwei
    },
    sepolia: {
      url: process.env.SEPOLIA_URL || "",
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
      gasPrice: 20000000000, // 20 gwei
    }
  },
  mocha: {
    timeout: 60000 // 60 seconds timeout for tests
  },
  gasReporter: {
    enabled: process.env.REPORT_GAS !== undefined,
    currency: "USD",
  },
  etherscan: {
    apiKey: process.env.ETHERSCAN_API_KEY,
  },
};