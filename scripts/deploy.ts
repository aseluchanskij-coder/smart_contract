import fs from "node:fs";
import { network } from "hardhat";

async function main() {
  const { ethers } = await network.connect();
  const [seller] = await ethers.getSigners();

  const marketplace: any = await ethers.deployContract("Marketplace", [], seller);
  await marketplace.waitForDeployment();

  const contractAddress = await marketplace.getAddress();

  const tx1 = await marketplace.connect(seller).listItem("Elektrinis paspirtukas", ethers.parseEther("0.5"), 3600); //V
  await tx1.wait(); 

  const tx2 = await marketplace.connect(seller).listItem("Dviratis", ethers.parseEther("0.3"), 120); //V
  await tx2.wait(); 

  const artifact = JSON.parse(
    fs.readFileSync("artifacts/contracts/Marketplace.sol/Marketplace.json", "utf8")
  );

  const configContent = `const CONTRACT_ADDRESS = "${contractAddress}";\nconst CONTRACT_ABI = ${JSON.stringify(artifact.abi, null, 2)};\n`;
  fs.writeFileSync("frontend/contract-config.js", configContent);

  console.log("Marketplace deployed to:", contractAddress);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});