import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";

describe("Marketplace", function () {
  it("Sekminga eiga: paskelbimas, pirkimas, pristatymas, lesu atsiemimas", async function () {
    const { ethers } = await network.connect();
    // imame 3 testines pinigines
    const [seller, buyer, courier] = await ethers.getSigners();

    // selleris diegia sutarti
    const marketplace: any = await ethers.deployContract("Marketplace", [], seller);
    const price = ethers.parseEther("1.0"); 

    // selleris listina preke
    await marketplace.connect(seller).listItem("Dviratis", price);
    assert.equal(await marketplace.itemName(), "Dviratis");
    assert.equal(await marketplace.currentState(), 1n); /// pirma busena

    //buyeris nuperka preke ir perveda 1 eth
    await marketplace.connect(buyer).buyItem({ value: price });
    assert.equal(await marketplace.currentState(), 2n); 

    //selleris patvirtina ir renkasi kurjeri
    await marketplace.connect(seller).confirmAndAssignCourier(courier.address);
    assert.equal(await marketplace.currentState(), 3n); 

    //kurjeris pazymi pristatyma
    await marketplace.connect(courier).markDelivered();
    assert.equal(await marketplace.currentState(), 4n); 

    //  buyer  patvirtina ir pirkejas gauna pinigus
    await marketplace.connect(buyer).confirmReceipt();
    assert.equal(await marketplace.currentState(), 5n); // busena 5
    assert.equal(await marketplace.pendingWithdrawals(seller.address), price);

    // pardavejas pasiima pinigus
    await marketplace.connect(seller).withdraw();
    assert.equal(await marketplace.pendingWithdrawals(seller.address), 0n);
  });

  it("Neleistinas veiksmas: svetimas adresas negali patvirtinti pristatymo", async function () {
    const { ethers } = await network.connect();
    const [seller, buyer, courier, stranger] = await ethers.getSigners();

    const marketplace: any = await ethers.deployContract("Marketplace", [], seller);
    const price = ethers.parseEther("0.5");

    await marketplace.connect(seller).listItem("Knyga", price);
    await marketplace.connect(buyer).buyItem({ value: price });
    await marketplace.connect(seller).confirmAndAssignCourier(courier.address);

    
    await assert.rejects(
      async () => {
        await marketplace.connect(stranger).markDelivered();
      },
      /Veiksma gali atlikti tik kurjeris/
    );
  });

  it("Atsaukimas: pirkejas atsaukia uzsakyma pries patvirtinima ir atgauna lesas", async function () {
    const { ethers } = await network.connect();
    const [seller, buyer] = await ethers.getSigners();

    const marketplace: any = await ethers.deployContract("Marketplace", [], seller);
    const price = ethers.parseEther("2.0");

    await marketplace.connect(seller).listItem("Monitorius", price);
    await marketplace.connect(buyer).buyItem({ value: price });

    // galima atsaukt pirkejui kol pardavejas nepatvirtina
    await marketplace.connect(buyer).cancelOrder();
    assert.equal(await marketplace.currentState(), 6n); // 6 - State Cancelled
    assert.equal(await marketplace.pendingWithdrawals(buyer.address), price);

    // pirkejas pasiima savo eth
    await marketplace.connect(buyer).withdraw();
    assert.equal(await marketplace.pendingWithdrawals(buyer.address), 0n);
  });
  it("Netinkami duomenys: pervesta suma neatitinka prekes kainos", async function () {
    const { ethers } = await network.connect();
    const [seller, buyer] = await ethers.getSigners();

    const marketplace: any = await ethers.deployContract("Marketplace", [], seller);
    const price = ethers.parseEther("1.0");
    const wrongPrice = ethers.parseEther("0.4");

    await marketplace.connect(seller).listItem("Telefonas", price);

    // bandoma sumoketi maziau negu reikia
    await assert.rejects(
      async () => {
        await marketplace.connect(buyer).buyItem({ value: wrongPrice });
      },
      /Pervesta suma neatitinka prekes kainos/
    );
  });

  it("Neteisinga veiksmu tvarka: negalima atsaukti po pardavejo patvirtinimo", async function () {
    const { ethers } = await network.connect();
    const [seller, buyer, courier] = await ethers.getSigners();

    const marketplace: any = await ethers.deployContract("Marketplace", [], seller);
    const price = ethers.parseEther("1.0");

    await marketplace.connect(seller).listItem("Stalas", price);
    await marketplace.connect(buyer).buyItem({ value: price });
    //patvirtintas uzsakymas, jau confirmed busena
    await marketplace.connect(seller).confirmAndAssignCourier(courier.address);

    //pirkejas bando atsaukti (kai jau nebeturi but galima)
    await assert.rejects(
      async () => {
        await marketplace.connect(buyer).cancelOrder();
      },
      /Veiksmas negalimas dabartineje busenoje/
    );
  });

  it("Pakartotinis veiksmas: lesu negalima atsiimti du kartus", async function () {
    const { ethers } = await network.connect();
    const [seller, buyer, courier] = await ethers.getSigners();

    const marketplace: any = await ethers.deployContract("Marketplace", [], seller);
    const price = ethers.parseEther("1.0");

    await marketplace.connect(seller).listItem("Kede", price);
    await marketplace.connect(buyer).buyItem({ value: price });
    await marketplace.connect(seller).confirmAndAssignCourier(courier.address);
    await marketplace.connect(courier).markDelivered();
    await marketplace.connect(buyer).confirmReceipt();

    //pirmas atsiėmimas pavyksta
    await marketplace.connect(seller).withdraw();

    //antras bandymas, turi nepavykti
    await assert.rejects(
      async () => {
        await marketplace.connect(seller).withdraw();
      },
      /Nera lesu atsiemimui/
    );
  });
});