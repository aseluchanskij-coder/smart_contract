const SUPPORTED_NETWORKS = {
  31337n: "Hardhat Localhost",
  11155111n: "Sepolia Testnet"
};
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

const STATE_LABELS = [
  "0 – Listed (Paskelbta, laukiama pirkėjo)",
  "1 – Paid (Apmokėta, lėšos užrakintos)",
  "2 – Confirmed (Patvirtinta, paskirtas kurjeris)",
  "3 – Delivered (Pristatyta, laukiama gavimo patvirtinimo)",
  "4 – Completed (Užbaigta)",
  "5 – Cancelled (Atšaukta)",
  "6 – Refunded (Grąžinta dėl vėlavimo)" 
];

let provider = null;
let signer = null;
let contract = null;
let currentAccount = null;
let selectedOrderId = 1; 
let allOrders = []; 

const connectBtn = document.getElementById("connectBtn");
const refreshBtn = document.getElementById("refreshBtn");
const statusBanner = document.getElementById("statusBanner");

const accountAddressEl = document.getElementById("accountAddress");
const networkInfoEl = document.getElementById("networkInfo");
const userRoleEl = document.getElementById("userRole");
const walletBalanceEl = document.getElementById("walletBalance");
const pendingBalanceEl = document.getElementById("pendingBalance");

const newItemNameInput = document.getElementById("newItemName"); 
const newItemPriceInput = document.getElementById("newItemPrice"); 
const newItemDurationInput = document.getElementById("newItemDuration"); 
const listItemBtn = document.getElementById("listItemBtn"); 

const orderCountLabel = document.getElementById("orderCountLabel"); 
const ordersListEl = document.getElementById("ordersList"); 
const selectedOrderTitle = document.getElementById("selectedOrderTitle"); 

const orderStateEl = document.getElementById("orderState");
const itemNameEl = document.getElementById("itemName");
const itemPriceEl = document.getElementById("itemPrice");
const deadlineInfoEl = document.getElementById("deadlineInfo"); 
const sellerAddrEl = document.getElementById("sellerAddr");
const buyerAddrEl = document.getElementById("buyerAddr");
const courierAddrEl = document.getElementById("courierAddr");
const contractAddrEl = document.getElementById("contractAddr");

const buyBtn = document.getElementById("buyBtn");
const cancelBtn = document.getElementById("cancelBtn");
const confirmReceiptBtn = document.getElementById("confirmReceiptBtn");
const claimRefundBtn = document.getElementById("claimRefundBtn"); 
const confirmOrderBtn = document.getElementById("confirmOrderBtn");
const courierInput = document.getElementById("courierInput");
const deliverBtn = document.getElementById("deliverBtn");
const withdrawBtn = document.getElementById("withdrawBtn");

const buyerHintEl = document.getElementById("buyerHint");
const sellerHintEl = document.getElementById("sellerHint");
const courierHintEl = document.getElementById("courierHint");
const withdrawHintEl = document.getElementById("withdrawHint");

function showBanner(message, type = "info") {
  statusBanner.textContent = message;
  statusBanner.className = "banner " + type;
}

function hideBanner() {
  statusBanner.className = "banner hidden";
}

function parseError(err) {
  if (err?.code === "ACTION_REJECTED" || err?.code === 4001) {
    return "Transakcija buvo atšaukta MetaMask piniginėje.";
  }
  if (err?.code === "INSUFFICIENT_FUNDS") {
    return "Nepakanka ETH lėšų piniginėje pirkimui ir tinklo mokesčiui (gas).";
  }
  if (err?.reason) {
    return 'Sutartis atmetė veiksmą: "' + err.reason + '"';
  }
  if (err?.revert?.args?.[0]) {
    return 'Sutartis atmetė veiksmą: "' + err.revert.args[0] + '"';
  }
  if (err?.shortMessage) {
    return "Klaida: " + err.shortMessage;
  }
  return "Įvyko klaida: " + (err?.message || err);
}

function updateStepper(stateNum) {
  const steps = document.querySelectorAll(".step");
  steps.forEach((stepEl) => {
    const stepVal = Number(stepEl.dataset.step);
    stepEl.className = "step";

    if (stateNum === 5 || stateNum === 6) { 
      if (stepVal <= 1) stepEl.classList.add("cancelled"); 
    } else if (stateNum === 4) { 
      stepEl.classList.add("done");
    } else if (stepVal < stateNum) {
      stepEl.classList.add("done");
    } else if (stepVal === stateNum) {
      stepEl.classList.add("active");
    }
  });
}

function updateActionControls(order, nowSec, pendingWei) { 
  const stateNum = Number(order.state); 
  const acc = currentAccount.toLowerCase();
  const isSeller = acc === order.seller.toLowerCase(); 
  const isBuyer = order.buyer !== ZERO_ADDRESS && acc === order.buyer.toLowerCase(); 
  const isCourier = order.courier !== ZERO_ADDRESS && acc === order.courier.toLowerCase(); 
  const isExpired = order.deadline > 0n && nowSec > order.deadline; 

  buyBtn.disabled = !(stateNum === 0 && !isSeller); 
  cancelBtn.disabled = !(stateNum === 1 && isBuyer); 
  confirmReceiptBtn.disabled = !(stateNum === 3 && isBuyer); 
  claimRefundBtn.disabled = !((stateNum === 1 || stateNum === 2) && isBuyer && isExpired); 

  if (stateNum === 0 && !isSeller) { 
    buyerHintEl.textContent = "Prekė laisva – galite ją nupirkti.";
  } else if ((stateNum === 1 || stateNum === 2) && isBuyer && isExpired) { 
    buyerHintEl.textContent = "Pristatymo terminas pasibaigė! Galite susigrąžinti lėšas."; 
  } else if (stateNum === 1 && isBuyer) { 
    buyerHintEl.textContent = "Užsakymas apmokėtas. Galite atšaukti, kol pardavėjas nepatvirtino.";
  } else if (stateNum === 3 && isBuyer) { 
    buyerHintEl.textContent = "Kurjeris pristatė siuntą – patvirtinkite gavimą.";
  } else {
    buyerHintEl.textContent = "Šiuo metu pirkėjo veiksmų šiai paskyrai / būsenai nėra.";
  }

  const canConfirm = stateNum === 1 && isSeller && !isExpired; 
  confirmOrderBtn.disabled = !canConfirm;
  courierInput.disabled = !canConfirm;
  sellerHintEl.textContent = canConfirm
    ? "Pirkėjas apmokėjo užsakymą – įveskite kurjerio adresą ir patvirtinkite."
    : "Patvirtinti užsakymą galima tik pardavėjui būsenoje 'Paid' iki termino pabaigos."; 

  const canDeliver = stateNum === 2 && isCourier && !isExpired; 
  deliverBtn.disabled = !canDeliver;
  courierHintEl.textContent = canDeliver
    ? "Siunta priskirta jums – pristatę paspauskite mygtuką."
    : "Pristatymą gali patvirtinti tik priskirtas kurjeris būsenoje 'Confirmed' iki termino pabaigos."; 

  const hasFunds = pendingWei > 0n;
  withdrawBtn.disabled = !hasFunds;
  withdrawHintEl.textContent = hasFunds
    ? "Turite " + ethers.formatEther(pendingWei) + " ETH atsiėmimui!"
    : "Šiuo metu šiai paskyrai atsiimtinų lėšų sutartyje nėra.";
}

function renderOrdersCatalog() { 
  ordersListEl.innerHTML = ""; 
  if (allOrders.length === 0) { 
    const emptyMsg = document.createElement("p"); 
    emptyMsg.className = "hint"; 
    emptyMsg.textContent = "Dar nėra paskelbtų prekių. Paskelbkite pirmąją prekę aukščiau!"; 
    ordersListEl.appendChild(emptyMsg); 
    return; 
  } 

  allOrders.forEach((order) => { 
    const idNum = Number(order.id); 
    const stateNum = Number(order.state); 
    const card = document.createElement("div"); 
    card.className = idNum === selectedOrderId ? "order-card selected" : "order-card"; 

    const titleDiv = document.createElement("div"); 
    titleDiv.className = "order-card-title"; 
    titleDiv.textContent = "#" + idNum + " – " + order.itemName; 

    const priceDiv = document.createElement("div"); 
    priceDiv.className = "order-card-meta"; 
    priceDiv.textContent = "Kaina: " + ethers.formatEther(order.priceWei) + " ETH"; 

    const durationDiv = document.createElement("div"); 
    durationDiv.className = "order-card-meta"; 
    durationDiv.textContent = "Terminas: " + (Number(order.deliveryDuration) / 60) + " min."; 

    const badgeSpan = document.createElement("span"); 
    badgeSpan.className = "order-card-badge"; 
    badgeSpan.textContent = STATE_LABELS[stateNum].split(" (")[0]; 

    card.appendChild(titleDiv); 
    card.appendChild(priceDiv); 
    card.appendChild(durationDiv); 
    card.appendChild(badgeSpan); 

    card.addEventListener("click", () => { 
      selectedOrderId = idNum; 
      loadContractData(); 
    }); 
    ordersListEl.appendChild(card); 
  }); 
} 

async function connectWallet() {
  if (typeof CONTRACT_ADDRESS === "undefined" || typeof CONTRACT_ABI === "undefined") {
    showBanner("Nerastas contract-config.js! Pirmiausia paleiskite 'npx hardhat run scripts/deploy.ts --network localhost'.", "error");
    return;
  }

  if (!window.ethereum) {
    showBanner("Nerastas MetaMask plėtinys! Įdiekite MetaMask naršyklėje.", "error");
    return;
  }

  try {
    showBanner("Jungiamasi prie MetaMask...", "info");
    provider = new ethers.BrowserProvider(window.ethereum);
    await provider.send("eth_requestAccounts", []);
    await updateConnectionState();
  } catch (err) {
    showBanner(parseError(err), "error");
  }
}

async function updateConnectionState() {
  if (!provider) return;

  const network = await provider.getNetwork();
  signer = await provider.getSigner();
  currentAccount = await signer.getAddress();

  accountAddressEl.textContent = currentAccount;
  connectBtn.textContent = "Prisijungta: " + currentAccount.slice(0, 6) + "..." + currentAccount.slice(-4);

  const networkName = SUPPORTED_NETWORKS[network.chainId];

  if (!networkName) {
    networkInfoEl.textContent = "Netinkamas tinklas (Chain ID: " + network.chainId + ")";
    networkInfoEl.style.color = "#dc2626";
    showBanner(
      "Netinkamas tinklas! MetaMask piniginėje pasirinkite Hardhat Localhost (31337) arba Sepolia Testnet (11155111). Dabartinis: " + network.chainId + ".",
      "error"
    );
    return;
  }

  networkInfoEl.textContent = networkName + " (Chain ID: " + network.chainId + ")";
  networkInfoEl.style.color = "#16a34a";
  hideBanner();

  networkInfoEl.textContent = "Hardhat Localhost (Chain ID: " + network.chainId + ")";
  networkInfoEl.style.color = "#16a34a";
  hideBanner();

  newItemNameInput.disabled = false; 
  newItemPriceInput.disabled = false; 
  newItemDurationInput.disabled = false; 
  listItemBtn.disabled = false; 

  contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
  contractAddrEl.textContent = CONTRACT_ADDRESS;

  await loadContractData();
}

async function loadContractData() {
  if (!contract || !provider) return;

  try {
    const [countBig, pendingWei, ethBalWei, latestBlock] = await Promise.all([ 
      contract.orderCount(), 
      contract.pendingWithdrawals(currentAccount), 
      provider.getBalance(currentAccount), 
      provider.getBlock("latest") 
    ]); 

    const count = Number(countBig); 
    const nowSec = BigInt(latestBlock.timestamp); 
    orderCountLabel.textContent = count.toString(); 
    walletBalanceEl.textContent = Number(ethers.formatEther(ethBalWei)).toFixed(4) + " ETH";
    pendingBalanceEl.textContent = ethers.formatEther(pendingWei) + " ETH";

    const orderPromises = []; 
    for (let i = 1; i <= count; i++) { 
      orderPromises.push(contract.orders(i)); 
    } 
    allOrders = await Promise.all(orderPromises); 

    if (count === 0) { 
      renderOrdersCatalog(); 
      return; 
    } 

    if (selectedOrderId < 1 || selectedOrderId > count) { 
      selectedOrderId = count; 
    } 

    renderOrdersCatalog(); 

    const order = allOrders[selectedOrderId - 1]; 
    const stateNum = Number(order.state); 

    selectedOrderTitle.textContent = "#" + selectedOrderId + " (" + order.itemName + ")"; 
    itemNameEl.textContent = order.itemName; 
    itemPriceEl.textContent = ethers.formatEther(order.priceWei) + " ETH (" + order.priceWei.toString() + " wei)"; 
    orderStateEl.textContent = STATE_LABELS[stateNum] || ("Būsena #" + stateNum);

    if (order.deadline > 0n) { 
      const deadlineDate = new Date(Number(order.deadline) * 1000).toLocaleTimeString("lt-LT"); 
      const expiredText = nowSec > order.deadline ? " (PASIBAIGĖ)" : " (Galioja)"; 
      deadlineInfoEl.textContent = (Number(order.deliveryDuration) / 60) + " min. | Iki " + deadlineDate + expiredText; 
    } else { 
      deadlineInfoEl.textContent = (Number(order.deliveryDuration) / 60) + " min. po apmokėjimo"; 
    } 

    sellerAddrEl.textContent = order.seller; 
    buyerAddrEl.textContent = order.buyer === ZERO_ADDRESS ? "Dar nepriskirtas" : order.buyer; 
    courierAddrEl.textContent = order.courier === ZERO_ADDRESS ? "Dar nepriskirtas" : order.courier; 

    const accLower = currentAccount.toLowerCase();
    if (accLower === order.seller.toLowerCase()) { 
      userRoleEl.textContent = "Pardavėjas (Seller)";
    } else if (order.buyer !== ZERO_ADDRESS && accLower === order.buyer.toLowerCase()) { 
      userRoleEl.textContent = "Pirkėjas (Buyer)";
    } else if (order.courier !== ZERO_ADDRESS && accLower === order.courier.toLowerCase()) { 
      userRoleEl.textContent = "Kurjeris (Courier)";
    } else {
      userRoleEl.textContent = "Kitas vartotojas (gali pirkti, jei prekė laisva)";
    }

    updateStepper(stateNum);
    updateActionControls(order, nowSec, pendingWei); 
  } catch (err) {
    showBanner(
      "Nepavyko nuskaityti sutarties duomenų. Patikrinkite, ar veikia 'npx hardhat node' ir ar sutartis įdiegta.",
      "error"
    );
    console.error(err);
  }
}

async function executeTransaction(actionDescription, txCallback) {
  if (!contract) {
    showBanner("Pirmiausia prisijunkite su MetaMask!", "error");
    return;
  }

  try {
    showBanner("Laukiama patvirtinimo MetaMask piniginėje (" + actionDescription + ")...", "info");
    const tx = await txCallback();

    showBanner("Transakcija išsiųsta (" + tx.hash.slice(0, 10) + "...). Laukiama įtraukimo į bloką...", "info");
    await tx.wait();

    showBanner("Sėkmingai įvykdyta: " + actionDescription + "!", "success");
    await loadContractData();
  } catch (err) {
    showBanner(parseError(err), "error");
  }
}

connectBtn.addEventListener("click", connectWallet);
refreshBtn.addEventListener("click", async () => {
  await loadContractData();
  showBanner("Duomenys atnaujinti iš blokų grandinės.", "info");
});

listItemBtn.addEventListener("click", async () => { 
  const name = newItemNameInput.value.trim(); 
  const priceEth = newItemPriceInput.value.trim(); 
  const durationMin = Number(newItemDurationInput.value); 

  if (!name || !priceEth || Number(priceEth) <= 0 || durationMin < 1) { 
    showBanner("Užpildykite teisingą prekės pavadinimą, kainą (> 0) ir terminą (>= 1 min.).", "error"); 
    return; 
  } 

  const priceWei = ethers.parseEther(priceEth); 
  const durationSec = Math.floor(durationMin * 60); 

  await executeTransaction("Naujos prekės paskelbimas", async () => { 
    const tx = await contract.listItem(name, priceWei, durationSec); 
    newItemNameInput.value = ""; 
    newItemPriceInput.value = ""; 
    return tx; 
  }); 

  selectedOrderId = Number(await contract.orderCount()); 
  await loadContractData(); 
}); 

buyBtn.addEventListener("click", () => {
  const order = allOrders[selectedOrderId - 1]; 
  executeTransaction("Prekės #" + selectedOrderId + " pirkimas", () => 
    contract.buyItem(selectedOrderId, { value: order.priceWei }) 
  ); 
});

cancelBtn.addEventListener("click", () => {
  executeTransaction("Užsakymo #" + selectedOrderId + " atšaukimas", () => 
    contract.cancelOrder(selectedOrderId) 
  ); 
});

confirmOrderBtn.addEventListener("click", () => {
  const courierAddress = courierInput.value.trim();
  if (!ethers.isAddress(courierAddress)) {
    showBanner("Įveskite teisingą kurjerio Ethereum piniginės adresą (0x...).", "error");
    return;
  }
  executeTransaction("Užsakymo #" + selectedOrderId + " patvirtinimas", () => 
    contract.confirmAndAssignCourier(selectedOrderId, courierAddress) 
  ); 
});

deliverBtn.addEventListener("click", () => {
  executeTransaction("Užsakymo #" + selectedOrderId + " pristatymo patvirtinimas", () => 
    contract.markDelivered(selectedOrderId) 
  ); 
});

confirmReceiptBtn.addEventListener("click", () => {
  executeTransaction("Prekės #" + selectedOrderId + " gavimo patvirtinimas", () => 
    contract.confirmReceipt(selectedOrderId) 
  ); 
});

claimRefundBtn.addEventListener("click", () => { 
  executeTransaction("Lėšų grąžinimas dėl vėlavimo (#" + selectedOrderId + ")", () => 
    contract.claimTimeoutRefund(selectedOrderId) 
  ); 
}); 

withdrawBtn.addEventListener("click", () => {
  executeTransaction("Lėšų atsiėmimas", () => contract.withdraw());
});

if (window.ethereum) {
  window.ethereum.on("accountsChanged", async (accounts) => {
    if (accounts.length === 0) {
      accountAddressEl.textContent = "Neprisijungta";
      showBanner("MetaMask paskyra atjungta.", "error");
    } else {
      await updateConnectionState();
      showBanner("Paskyra pakeista – duomenys ir leidžiami mygtukai atnaujinti.", "info");
    }
  });

  window.ethereum.on("chainChanged", () => {
    window.location.reload();
  });
}