import { network } from "hardhat";
import fs from "node:fs";
import path from "node:path";

async function main() {
  const { ethers } = await network.connect();

  //pasiimame 3 testines paskyras is vietinio tinklo
  const [seller, buyer, courier] = await ethers.getSigners();

  console.log("Diegiama Marketplace sutartis...");
  console.log("Pardavejo (Seller) adresas:", seller.address);
  console.log("Pirkejo (Buyer) adresas:   ", buyer.address);
  console.log("Kurjerio (Courier) adresas:", courier.address);

  //idiegiame sutarti pardavejo vardu
  const marketplace: any = await ethers.deployContract("Marketplace", [], seller);
  await marketplace.waitForDeployment();

  const contractAddress = await marketplace.getAddress();
  console.log("\nSutartis sekmingai idiegta adresu:", contractAddress);

  //nustatome pradinius duomenis: paskelbiame pirmą prekę
  const initialItem = "Elektrinis paspirtukas";
  const initialPrice = ethers.parseEther("0.5"); // 0.5 ETH

  const tx = await marketplace.connect(seller).listItem(initialItem, initialPrice);
  await tx.wait();

  console.log(`Pradine preke paskelbta: "${initialItem}", kaina: 0.5 ETH`);

  //nuskaitome sukompiliuota ABI ir išsaugome kartu su adresu frontend aplanke
  const artifactPath = path.join(
    process.cwd(),
    "artifacts/contracts/Marketplace.sol/Marketplace.json"
  );
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));

  const configContent = `// Šis failas sugeneruotas automatiškai paleidus scripts/deploy.ts
const CONTRACT_ADDRESS = "${contractAddress}";
const CONTRACT_ABI = ${JSON.stringify(artifact.abi, null, 2)};
`;

  fs.writeFileSync(
    path.join(process.cwd(), "frontend/contract-config.js"),
    configContent
  );
  console.log("Konfiguracija issaugota faile: frontend/contract-config.js");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});