import { network } from "hardhat";

async function main() {
  const { ethers } = await network.connect();

  //paimame 3 paskyras is viet tinklo
  const [seller, buyer, courier] = await ethers.getSigners();

  console.log("Diegiama Marketplace sutartis...");
  console.log("Pardavejo (Seller) adresas:", seller.address);
  console.log("Pirkejo (Buyer) adresas:", buyer.address);
  console.log("Kurjerio (Courier) adresas:", courier.address);

  //diegiame sutarti pardavejo vardu
  const marketplace: any = await ethers.deployContract("Marketplace", [], seller);
  await marketplace.waitForDeployment();

  const contractAddress = await marketplace.getAddress();
  console.log("\nSutartis sekmingai idiegta adresu:", contractAddress);

  // pradiniai duomenis
  const initialItem = "Elektrinis paspirtukas";
  const initialPrice = ethers.parseEther("0.5"); // 0.5 ETH

  const tx = await marketplace.connect(seller).listItem(initialItem, initialPrice);
  await tx.wait();

  console.log(`Pradine preke paskelbta: "${initialItem}", kaina: 0.5 ETH (${initialPrice} wei)`);
  console.log("Dabartine sutarties busena (1 = Listed):", await marketplace.currentState());
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});