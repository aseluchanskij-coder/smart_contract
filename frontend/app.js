const EXPECTED_CHAIN_ID = 31337n;
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

const STATE_LABELS = [
  "0 – Created (Sukurta, nepaskelbta)",
  "1 – Listed (Paskelbta, laukiama pirkėjo)",
  "2 – Paid (Apmokėta, lėšos užrakintos)",
  "3 – Confirmed (Patvirtinta, paskirtas kurjeris)",
  "4 – Delivered (Pristatyta, laukiama gavimo patvirtinimo)",
  "5 – Completed (Užbaigta)",
  "6 – Cancelled (Atšaukta)"
];

let provider = null;
let signer = null;
let contract = null;
let currentAccount = null;
let currentPriceWei = 0n;

// DOM elementai
const connectBtn = document.getElementById("connectBtn");
const refreshBtn = document.getElementById("refreshBtn");
const statusBanner = document.getElementById("statusBanner");

const accountAddressEl = document.getElementById("accountAddress");
const networkInfoEl = document.getElementById("networkInfo");
const userRoleEl = document.getElementById("userRole");
const walletBalanceEl = document.getElementById("walletBalance");
const pendingBalanceEl = document.getElementById("pendingBalance");

const orderStateEl = document.getElementById("orderState");
const itemNameEl = document.getElementById("itemName");
const itemPriceEl = document.getElementById("itemPrice");
const sellerAddrEl = document.getElementById("sellerAddr");
const buyerAddrEl = document.getElementById("buyerAddr");
const courierAddrEl = document.getElementById("courierAddr");
const contractAddrEl = document.getElementById("contractAddr");

// Veiksmų mygtukai ir užuominos
const buyBtn = document.getElementById("buyBtn");
const cancelBtn = document.getElementById("cancelBtn");
const confirmReceiptBtn = document.getElementById("confirmReceiptBtn");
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
  statusBanner.className = `banner ${type}`;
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
    return `Sutartis atmetė veiksmą: "${err.reason}"`;
  }
  if (err?.revert?.args?.[0]) {
    return `Sutartis atmetė veiksmą: "${err.revert.args[0]}"`;
  }
  if (err?.shortMessage) {
    return `Klaida: ${err.shortMessage}`;
  }
  return `Įvyko klaida: ${err?.message || err}`;
}

function updateStepper(stateNum) {
  const steps = document.querySelectorAll(".step");
  steps.forEach((stepEl) => {
    const stepVal = Number(stepEl.dataset.step);
    stepEl.className = "step";

    if (stateNum === 6) {
      if (stepVal <= 2) stepEl.classList.add("cancelled");
    } else if (stateNum === 5) {
      stepEl.classList.add("done");
    } else if (stepVal < stateNum) {
      stepEl.classList.add("done");
    } else if (stepVal === stateNum) {
      stepEl.classList.add("active");
    }
  });
}

// v0.3: Dinamiškai įjungia tik tuos mygtukus, kurie leidžiami dabartinei rolei ir būsenai
function updateActionControls(stateNum, seller, buyer, courier, pendingWei) {
  const acc = currentAccount.toLowerCase();
  const isSeller = acc === seller.toLowerCase();
  const isBuyer = buyer !== ZERO_ADDRESS && acc === buyer.toLowerCase();
  const isCourier = courier !== ZERO_ADDRESS && acc === courier.toLowerCase();

  // Pirkėjo veiksmai
  buyBtn.disabled = !(stateNum === 1 && !isSeller);
  cancelBtn.disabled = !(stateNum === 2 && isBuyer);
  confirmReceiptBtn.disabled = !(stateNum === 4 && isBuyer);

  if (stateNum === 1 && !isSeller) {
    buyerHintEl.textContent = "Prekė laisva – galite ją nupirkti.";
  } else if (stateNum === 2 && isBuyer) {
    buyerHintEl.textContent = "Užsakymas apmokėtas. Galite atšaukti, kol pardavėjas nepatvirtino.";
  } else if (stateNum === 4 && isBuyer) {
    buyerHintEl.textContent = "Kurjeris pristatė siuntą – patvirtinkite gavimą.";
  } else {
    buyerHintEl.textContent = "Šiuo metu pirkėjo veiksmų šiai paskyrai / būsenai nėra.";
  }

  // Pardavėjo veiksmai
  const canConfirm = stateNum === 2 && isSeller;
  confirmOrderBtn.disabled = !canConfirm;
  courierInput.disabled = !canConfirm;
  sellerHintEl.textContent = canConfirm
    ? "Pirkėjas apmokėjo užsakymą – įveskite kurjerio adresą ir patvirtinkite."
    : "Patvirtinti užsakymą galima tik pardavėjui būsenoje 'Paid'.";

  // Kurjerio veiksmai
  const canDeliver = stateNum === 3 && isCourier;
  deliverBtn.disabled = !canDeliver;
  courierHintEl.textContent = canDeliver
    ? "Siunta priskirta jums – pristatę paspauskite mygtuką."
    : "Pristatymą gali patvirtinti tik priskirtas kurjeris būsenoje 'Confirmed'.";

  // Lėšų atsiėmimas
  const hasFunds = pendingWei > 0n;
  withdrawBtn.disabled = !hasFunds;
  withdrawHintEl.textContent = hasFunds
    ? `Turite ${ethers.formatEther(pendingWei)} ETH atsiėmimui!`
    : "Šiuo metu šiai paskyrai atsiimtinų lėšų sutartyje nėra.";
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
  connectBtn.textContent = `Prisijungta: ${currentAccount.slice(0, 6)}...${currentAccount.slice(-4)}`;

  if (network.chainId !== EXPECTED_CHAIN_ID) {
    networkInfoEl.textContent = `Netinkamas tinklas (Chain ID: ${network.chainId})`;
    networkInfoEl.style.color = "#dc2626";
    showBanner(
      `Netinkamas tinklas! MetaMask piniginėje pasirinkite Hardhat Localhost (Chain ID: 31337). Dabartinis: ${network.chainId}.`,
      "error"
    );
    return;
  }

  networkInfoEl.textContent = `Hardhat Localhost (Chain ID: ${network.chainId})`;
  networkInfoEl.style.color = "#16a34a";
  hideBanner();

  contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
  contractAddrEl.textContent = CONTRACT_ADDRESS;

  await loadContractData();
}

async function loadContractData() {
  if (!contract || !provider) return;

  try {
    const [name, priceWei, stateIndex, seller, buyer, courier, pendingWei, ethBalWei] =
      await Promise.all([
        contract.itemName(),
        contract.priceWei(),
        contract.currentState(),
        contract.seller(),
        contract.buyer(),
        contract.courier(),
        contract.pendingWithdrawals(currentAccount),
        provider.getBalance(currentAccount)
      ]);

    const stateNum = Number(stateIndex);
    currentPriceWei = priceWei;

    itemNameEl.textContent = name || "Nenurodyta";
    itemPriceEl.textContent = `${ethers.formatEther(priceWei)} ETH (${priceWei.toString()} wei)`;
    orderStateEl.textContent = STATE_LABELS[stateNum] || `Būsena #${stateNum}`;

    sellerAddrEl.textContent = seller;
    buyerAddrEl.textContent = buyer === ZERO_ADDRESS ? "Dar nepriskirtas" : buyer;
    courierAddrEl.textContent = courier === ZERO_ADDRESS ? "Dar nepriskirtas" : courier;

    walletBalanceEl.textContent = `${Number(ethers.formatEther(ethBalWei)).toFixed(4)} ETH`;
    pendingBalanceEl.textContent = `${ethers.formatEther(pendingWei)} ETH`;

    const accLower = currentAccount.toLowerCase();
    if (accLower === seller.toLowerCase()) {
      userRoleEl.textContent = "Pardavėjas (Seller)";
    } else if (buyer !== ZERO_ADDRESS && accLower === buyer.toLowerCase()) {
      userRoleEl.textContent = "Pirkėjas (Buyer)";
    } else if (courier !== ZERO_ADDRESS && accLower === courier.toLowerCase()) {
      userRoleEl.textContent = "Kurjeris (Courier)";
    } else {
      userRoleEl.textContent = "Kitas vartotojas (gali pirkti, jei prekė laisva)";
    }

    updateStepper(stateNum);
    updateActionControls(stateNum, seller, buyer, courier, pendingWei);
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
    showBanner(`Laukiama patvirtinimo MetaMask piniginėje (${actionDescription})...`, "info");
    const tx = await txCallback();

    showBanner(`Transakcija išsiųsta (${tx.hash.slice(0, 10)}...). Laukiama įtraukimo į bloką...`, "info");
    await tx.wait();

    showBanner(`Sėkmingai įvykdyta: ${actionDescription}!`, "success");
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

buyBtn.addEventListener("click", () => {
  executeTransaction("Prekės pirkimas", () => contract.buyItem({ value: currentPriceWei }));
});

cancelBtn.addEventListener("click", () => {
  executeTransaction("Užsakymo atšaukimas", () => contract.cancelOrder());
});

confirmOrderBtn.addEventListener("click", () => {
  const courierAddress = courierInput.value.trim();
  if (!ethers.isAddress(courierAddress)) {
    showBanner("Įveskite teisingą kurjerio Ethereum piniginės adresą (0x...).", "error");
    return;
  }
  executeTransaction("Užsakymo patvirtinimas ir kurjerio paskyrimas", () =>
    contract.confirmAndAssignCourier(courierAddress)
  );
});

deliverBtn.addEventListener("click", () => {
  executeTransaction("Pristatymo patvirtinimas", () => contract.markDelivered());
});

confirmReceiptBtn.addEventListener("click", () => {
  executeTransaction("Prekės gavimo patvirtinimas", () => contract.confirmReceipt());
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