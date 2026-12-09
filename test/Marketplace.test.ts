import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";

describe("Marketplace", function () {
  it("Sekminga eiga ir keliu prekiu valdymas", async function () { 
    const { ethers } = await network.connect();
    const [seller1, buyer1, courier, seller2] = await ethers.getSigners(); 

    const marketplace: any = await ethers.deployContract("Marketplace", [], seller1);
    const price1 = ethers.parseEther("1.0");
    const price2 = ethers.parseEther("0.4"); 

    await marketplace.connect(seller1).listItem("Dviratis", price1, 3600); 
    await marketplace.connect(seller2).listItem("Knyga", price2, 1800); 
    assert.equal(await marketplace.orderCount(), 2n); 

    const order1Before = await marketplace.orders(1); 
    assert.equal(order1Before.itemName, "Dviratis"); 
    assert.equal(order1Before.state, 0n); 

    await marketplace.connect(buyer1).buyItem(1, { value: price1 }); 
    assert.equal((await marketplace.orders(1)).state, 1n); 
    assert.equal((await marketplace.orders(2)).state, 0n); 

    await marketplace.connect(seller1).confirmAndAssignCourier(1, courier.address); 
    assert.equal((await marketplace.orders(1)).state, 2n); 

    await marketplace.connect(courier).markDelivered(1); 
    assert.equal((await marketplace.orders(1)).state, 3n); 

    await marketplace.connect(buyer1).confirmReceipt(1); 
    assert.equal((await marketplace.orders(1)).state, 4n); 
    assert.equal(await marketplace.pendingWithdrawals(seller1.address), price1);

    await marketplace.connect(seller1).withdraw();
    assert.equal(await marketplace.pendingWithdrawals(seller1.address), 0n);
  });

  it("Neleistinas veiksmas: svetimas adresas negali patvirtinti pristatymo", async function () {
    const { ethers } = await network.connect();
    const [seller, buyer, courier, stranger] = await ethers.getSigners();

    const marketplace: any = await ethers.deployContract("Marketplace", [], seller);
    const price = ethers.parseEther("0.5");

    await marketplace.connect(seller).listItem("Knyga", price, 3600); 
    await marketplace.connect(buyer).buyItem(1, { value: price }); 
    await marketplace.connect(seller).confirmAndAssignCourier(1, courier.address); 

    await assert.rejects(
      async () => {
        await marketplace.connect(stranger).markDelivered(1); 
      },
      /Veiksma gali atlikti tik kurjeris/
    );
  });

  it("Atsaukimas: pirkejas atsaukia uzsakyma pries patvirtinima ir atgauna lesas", async function () {
    const { ethers } = await network.connect();
    const [seller, buyer] = await ethers.getSigners();

    const marketplace: any = await ethers.deployContract("Marketplace", [], seller);
    const price = ethers.parseEther("2.0");

    await marketplace.connect(seller).listItem("Monitorius", price, 3600); 
    await marketplace.connect(buyer).buyItem(1, { value: price }); 

    await marketplace.connect(buyer).cancelOrder(1); 
    assert.equal((await marketplace.orders(1)).state, 5n); 
    assert.equal(await marketplace.pendingWithdrawals(buyer.address), price);

    await marketplace.connect(buyer).withdraw();
    assert.equal(await marketplace.pendingWithdrawals(buyer.address), 0n);
  });

  it("Netinkami duomenys: pervesta suma neatitinka prekes kainos", async function () {
    const { ethers } = await network.connect();
    const [seller, buyer] = await ethers.getSigners();

    const marketplace: any = await ethers.deployContract("Marketplace", [], seller);
    const price = ethers.parseEther("1.0");
    const wrongPrice = ethers.parseEther("0.4");

    await marketplace.connect(seller).listItem("Telefonas", price, 3600); 

    await assert.rejects(
      async () => {
        await marketplace.connect(buyer).buyItem(1, { value: wrongPrice }); 
      },
      /Pervesta suma neatitinka prekes kainos/
    );
  });

  it("Neteisinga veiksmu tvarka: negalima atsaukti po pardavejo patvirtinimo", async function () {
    const { ethers } = await network.connect();
    const [seller, buyer, courier] = await ethers.getSigners();

    const marketplace: any = await ethers.deployContract("Marketplace", [], seller);
    const price = ethers.parseEther("1.0");

    await marketplace.connect(seller).listItem("Stalas", price, 3600); 
    await marketplace.connect(buyer).buyItem(1, { value: price }); 
    await marketplace.connect(seller).confirmAndAssignCourier(1, courier.address); 

    await assert.rejects(
      async () => {
        await marketplace.connect(buyer).cancelOrder(1); 
      },
      /Veiksmas negalimas dabartineje busenoje/
    );
  });

  it("Pakartotinis veiksmas: lesu negalima atsiimti du kartus", async function () {
    const { ethers } = await network.connect();
    const [seller, buyer, courier] = await ethers.getSigners();

    const marketplace: any = await ethers.deployContract("Marketplace", [], seller);
    const price = ethers.parseEther("1.0");

    await marketplace.connect(seller).listItem("Kede", price, 3600); 
    await marketplace.connect(buyer).buyItem(1, { value: price }); 
    await marketplace.connect(seller).confirmAndAssignCourier(1, courier.address); 
    await marketplace.connect(courier).markDelivered(1); 
    await marketplace.connect(buyer).confirmReceipt(1); 

    await marketplace.connect(seller).withdraw();

    await assert.rejects(
      async () => {
        await marketplace.connect(seller).withdraw();
      },
      /Nera lesu atsiemimui/
    );
  });

  it("Pardavejas negali nusipirkti savo paties prekes", async function () {
    const { ethers } = await network.connect();
    const [seller] = await ethers.getSigners();

    const marketplace: any = await ethers.deployContract("Marketplace", [], seller);
    const price = ethers.parseEther("1.0");
    await marketplace.connect(seller).listItem("Paspirtukas", price, 3600); 

    await assert.rejects(
      async () => {
        await marketplace.connect(seller).buyItem(1, { value: price }); 
      },
      /Pardavejas negali pirkti savo prekes/
    );
  });

  it("Pristatymo terminas: neleidzia atsiimti lesu anksciau laiko, o pavelavus grazina pirkejui", async function () { 
    const { ethers, provider } = await network.connect(); 
    const [seller, buyer, courier] = await ethers.getSigners(); 

    const marketplace: any = await ethers.deployContract("Marketplace", [], seller); 
    const price = ethers.parseEther("0.8"); 

    await marketplace.connect(seller).listItem("Kompiuteris", price, 120); 
    await marketplace.connect(buyer).buyItem(1, { value: price }); 
    await marketplace.connect(seller).confirmAndAssignCourier(1, courier.address); 

    await assert.rejects( 
      async () => { 
        await marketplace.connect(buyer).claimTimeoutRefund(1); 
      }, 
      /Pristatymo terminas dar nepasibaige/ 
    ); 

    await provider.send("evm_increaseTime", [125]); 
    await provider.send("evm_mine", []); 

    await assert.rejects( 
      async () => { 
        await marketplace.connect(courier).markDelivered(1); 
      }, 
      /Pristatymo terminas jau pasibaige/ 
    ); 

    await marketplace.connect(buyer).claimTimeoutRefund(1); 
    assert.equal((await marketplace.orders(1)).state, 6n); 
    assert.equal(await marketplace.pendingWithdrawals(buyer.address), price); 

    await marketplace.connect(buyer).withdraw(); 
    assert.equal(await marketplace.pendingWithdrawals(buyer.address), 0n); 
  }); 
});