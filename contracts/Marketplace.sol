// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract Marketplace {
    enum State {
        Created,    // 0: Sutartis sukurta, prekė dar nepaskelbta
        Listed,     // 1: Pardavėjas paskelbė prekę ir kainą
        Paid,       // 2: Pirkėjas užsakė ir sumokėjo į sutartį
        Confirmed,  // 3: Pardavėjas patvirtino ir paskyrė kurjerį
        Delivered,  // 4: Kurjeris pažymėjo, kad prekė pristatyta
        Completed,  // 5: Pirkėjas patvirtino gavimą (galutinė būsena)
        Cancelled   // 6: Pirkėjas atšaukė užsakymą (galutinė būsena)
    }

    // v0.3: immutable sutaupo gas skaitant pardavejo adresa
    address public immutable seller;
    address public buyer;
    address public courier;

    string public itemName;
    uint256 public priceWei;
    State public currentState;

    // v0.3: Reentrancy uzrakto busena (1 = atrakinta, 2 = uzrakinta)
    uint256 private unlocked = 1;

    mapping(address => uint256) public pendingWithdrawals;

    event ItemListed(address indexed seller, string itemName, uint256 priceWei);
    event OrderPaid(address indexed buyer, uint256 amountWei);
    event OrderConfirmed(address indexed seller, address indexed courier);
    event OrderDelivered(address indexed courier);
    event OrderCompleted(address indexed buyer, address indexed seller, uint256 amountWei);
    event OrderCancelled(address indexed buyer, uint256 refundWei);
    event FundsWithdrawn(address indexed recipient, uint256 amountWei);

    modifier onlySeller() {
        require(msg.sender == seller, "Veiksma gali atlikti tik pardavejas");
        _;
    }

    modifier onlyBuyer() {
        require(msg.sender == buyer, "Veiksma gali atlikti tik pirkejas");
        _;
    }

    modifier onlyCourier() {
        require(msg.sender == courier, "Veiksma gali atlikti tik kurjeris");
        _;
    }

    modifier inState(State _expectedState) {
        require(currentState == _expectedState, "Veiksmas negalimas dabartineje busenoje");
        _;
    }

    // v0.3: Papildoma apsauga nuo pakartotinio iskvietimo (Reentrancy Guard)
    modifier nonReentrant() {
        require(unlocked == 1, "Pakartotinis kvietimas uzblokuotas");
        unlocked = 2;
        _;
        unlocked = 1;
    }

    constructor() {
        seller = msg.sender;
        currentState = State.Created;
    }

    // v0.3: Apsauga nuo atsitiktiniu tiesioginiu ETH pervedimu i sutarti
    receive() external payable {
        revert("Tiesioginis ETH pervedimas negalimas, naudokite buyItem()");
    }

    fallback() external payable {
        revert("Nezinoma funkcija");
    }

    function listItem(string memory _itemName, uint256 _priceWei)
        external
        onlySeller
        inState(State.Created)
    {
        require(bytes(_itemName).length > 0, "Prekes pavadinimas negali buti tuscias");
        require(bytes(_itemName).length <= 100, "Prekes pavadinimas per ilgas");
        require(_priceWei > 0, "Kaina turi buti didesne uz 0");

        itemName = _itemName;
        priceWei = _priceWei;
        currentState = State.Listed;

        emit ItemListed(seller, _itemName, _priceWei);
    }

    function buyItem()
        external
        payable
        inState(State.Listed)
    {
        require(msg.sender != seller, "Pardavejas negali pirkti savo prekes");
        require(msg.value == priceWei, "Pervesta suma neatitinka prekes kainos");

        buyer = msg.sender;
        currentState = State.Paid;

        emit OrderPaid(buyer, msg.value);
    }

    function confirmAndAssignCourier(address _courier)
        external
        onlySeller
        inState(State.Paid)
    {
        require(_courier != address(0), "Neteisingas kurjerio adresas");
        require(_courier != seller && _courier != buyer, "Kurjeris negali buti pardavejas ar pirkejas");

        courier = _courier;
        currentState = State.Confirmed;

        emit OrderConfirmed(seller, _courier);
    }

    function markDelivered()
        external
        onlyCourier
        inState(State.Confirmed)
    {
        currentState = State.Delivered;

        emit OrderDelivered(courier);
    }

    function confirmReceipt()
        external
        onlyBuyer
        inState(State.Delivered)
    {
        currentState = State.Completed;
        pendingWithdrawals[seller] += priceWei;

        emit OrderCompleted(buyer, seller, priceWei);
    }

    function cancelOrder()
        external
        onlyBuyer
        inState(State.Paid)
    {
        currentState = State.Cancelled;
        pendingWithdrawals[buyer] += priceWei;

        emit OrderCancelled(buyer, priceWei);
    }

    function withdraw() external nonReentrant {
        uint256 amount = pendingWithdrawals[msg.sender];
        require(amount > 0, "Nera lesu atsiemimui");

        pendingWithdrawals[msg.sender] = 0;

        (bool success, ) = payable(msg.sender).call{value: amount}("");
        require(success, "Pervedimas nepavyko");

        emit FundsWithdrawn(msg.sender, amount);
    }
}