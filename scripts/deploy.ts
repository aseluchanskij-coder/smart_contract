import fs from "node:fs";
import { network } from "hardhat";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { ethers } = await network.connect();
  const [seller] = await ethers.getSigners();
  const net = await ethers.provider.getNetwork();
  const isSepolia = net.chainId === 11155111n;

  console.log("Diegiama sutartis...");
  const marketplace: any = await ethers.deployContract("Marketplace", [], seller);
  await marketplace.waitForDeployment();
  const contractAddress = await marketplace.getAddress();
  console.log("Sutartis įdiegta adresu:", contractAddress);

  // Išsaugome adresą iškart, kad frontend jau turėtų teisingą nuorodą
  const artifact = JSON.parse(
    fs.readFileSync("artifacts/contracts/Marketplace.sol/Marketplace.json", "utf8")
  );
  const configContent = `const CONTRACT_ADDRESS = "${contractAddress}";\nconst CONTRACT_ABI = ${JSON.stringify(artifact.abi, null, 2)};\n`;
  fs.writeFileSync("frontend/contract-config.js", configContent);

  if (isSepolia) {
    console.log("Laukiama 5 sek., kol Sepolia mazgas sinchronizuosis...");
    await sleep(5000);
  }

  console.log("Pridedama 1 prekė...");
  const tx1 = await marketplace.connect(seller).listItem(
    "Elektrinis paspirtukas",
    ethers.parseEther(isSepolia ? "0.001" : "0.5"),
    3600
  );
  await tx1.wait();

  if (isSepolia) await sleep(5000);

  console.log("Pridedama 2 prekė...");
  const tx2 = await marketplace.connect(seller).listItem(
    "Dviratis",
    ethers.parseEther(isSepolia ? "0.0005" : "0.3"),
    isSepolia ? 3600 : 120
  );
  await tx2.wait();

  console.log("VISKAS PAVYKO! Sutarties adresas:", contractAddress);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});