const EXPECTED_CHAIN_ID = 31337n; // Hardhat Localhost Chain ID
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
const pendingBalanceEl = document.getElementById("pendingBalance");

const orderStateEl = document.getElementById("orderState");
const itemNameEl = document.getElementById("itemName");
const itemPriceEl = document.getElementById("itemPrice");
const sellerAddrEl = document.getElementById("sellerAddr");
const buyerAddrEl = document.getElementById("buyerAddr");
const courierAddrEl = document.getElementById("courierAddr");
const contractAddrEl = document.getElementById("contractAddr");

// Pranešimų rodymas vartotojui
function showBanner(message, type = "info") {
  statusBanner.textContent = message;
  statusBanner.className = `banner ${type}`;
}

function hideBanner() {
  statusBanner.className = "banner hidden";
}

// Klaidų apdorojimas (MetaMask atšaukimas vs sutarties require klaida)
function parseError(err) {
  if (err?.code === "ACTION_REJECTED" || err?.code === 4001) {
    return "Transakcija buvo atšaukta MetaMask piniginėje.";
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

// Prisijungimas prie MetaMask
async function connectWallet() {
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

// Atnaujina paskyros, tinklo ir sutarties būseną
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

// Nuskaito duomenis iš išmaniosios sutarties
async function loadContractData() {
  if (!contract) return;

  try {
    const [name, stateIndex, seller, buyer, courier] = await Promise.all([
      contract.itemName(),
      contract.currentState(),
      contract.seller(),
      contract.buyer(),
      contract.courier()
    ]);

    // Kainos nuskaitymas (suderinta su galimais kintamojo pavadinimais)
    if (typeof contract.itemPrice === "function") {
      currentPriceWei = await contract.itemPrice();
    } else if (typeof contract.priceWei === "function") {
      currentPriceWei = await contract.priceWei();
    } else if (typeof contract.price === "function") {
      currentPriceWei = await contract.price();
    }

    // Lėšų atsiėmimui nuskaitymas
    let pendingWei = 0n;
    if (typeof contract.pendingWithdrawals === "function") {
      pendingWei = await contract.pendingWithdrawals(currentAccount);
    }

    itemNameEl.textContent = name || "Nenurodyta";
    itemPriceEl.textContent = `${ethers.formatEther(currentPriceWei)} ETH (${currentPriceWei.toString()} wei)`;
    orderStateEl.textContent = STATE_LABELS[Number(stateIndex)] || `Būsena #${stateIndex}`;

    sellerAddrEl.textContent = seller;
    buyerAddrEl.textContent = buyer === ZERO_ADDRESS ? "Dar nepriskirtas" : buyer;
    courierAddrEl.textContent = courier === ZERO_ADDRESS ? "Dar nepriskirtas" : courier;
    pendingBalanceEl.textContent = `${ethers.formatEther(pendingWei)} ETH`;

    // Nustatome prisijungusio vartotojo rolę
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
  } catch (err) {
    showBanner(
      "Nepavyko nuskaityti sutarties duomenų. Patikrinkite, ar veikia 'npx hardhat node' ir ar sutartis įdiegta.",
      "error"
    );
    console.error(err);
  }
}

// Bendras transakcijos vykdymo įrankis (atskiria laukimą nuo patvirtinto rezultato)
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

// Mygtukų paspaudimų susiejimas
connectBtn.addEventListener("click", connectWallet);
refreshBtn.addEventListener("click", async () => {
  await loadContractData();
  showBanner("Duomenys atnaujinti iš blokų grandinės.", "info");
});

document.getElementById("buyBtn").addEventListener("click", () => {
  executeTransaction("Prekės pirkimas", () =>
    contract.buyItem({ value: currentPriceWei })
  );
});

document.getElementById("cancelBtn").addEventListener("click", () => {
  executeTransaction("Užsakymo atšaukimas", () => contract.cancelOrder());
});

document.getElementById("confirmOrderBtn").addEventListener("click", () => {
  const courierAddress = document.getElementById("courierInput").value.trim();
  if (!ethers.isAddress(courierAddress)) {
    showBanner("Įveskite teisingą kurjerio Ethereum piniginės adresą (0x...).", "error");
    return;
  }
  executeTransaction("Užsakymo patvirtinimas ir kurjerio paskyrimas", () =>
    contract.confirmAndAssignCourier(courierAddress)
  );
});

document.getElementById("deliverBtn").addEventListener("click", () => {
  executeTransaction("Pristatymo patvirtinimas", () => contract.markDelivered());
});

document.getElementById("confirmReceiptBtn").addEventListener("click", () => {
  executeTransaction("Prekės gavimo patvirtinimas", () => contract.confirmReceipt());
});

document.getElementById("withdrawBtn").addEventListener("click", () => {
  executeTransaction("Lėšų atsiėmimas", () => contract.withdraw());
});

// Automatinis reagavimas į paskyros ar tinklo pakeitimą MetaMask piniginėje
if (window.ethereum) {
  window.ethereum.on("accountsChanged", async (accounts) => {
    if (accounts.length === 0) {
      accountAddressEl.textContent = "Neprisijungta";
      showBanner("MetaMask paskyra atjungta.", "error");
    } else {
      await updateConnectionState();
      showBanner("Paskyra pakeista – duomenys atnaujinti.", "info");
    }
  });

  window.ethereum.on("chainChanged", () => {
    window.location.reload();
  });
}