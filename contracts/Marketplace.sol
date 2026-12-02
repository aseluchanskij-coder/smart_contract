// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract Marketplace {
    enum State {   // busenos:
        Created,    // 0: Sutartis sukurta, prekė dar nepaskelbta
        Listed,     // 1: Pardavėjas paskelbė prekę ir kainą
        Paid,       // 2: Pirkėjas užsakė ir sumokėjo į sutartį
        Confirmed,  // 3: Pardavėjas patvirtino ir paskyrė kurjerį
        Delivered,  // 4: Kurjeris pažymėjo, kad prekė pristatyta
        Completed,  // 5: Pirkėjas patvirtino gavimą (galutinė būsena)
        Cancelled   // 6: Pirkėjas atšaukė užsakymą (galutinė būsena)
    }

    address public seller; //cia kad be komisijos turetume skaitymo funkcija, kad nevykdyti veltui transakcijos
    address public buyer;
    address public courier;

    string public itemName;
    uint256 public priceWei; //nenaudojam(ir nera) float ar double, nes skirtingi kompiuteriai galetu juos apvalint, kas sugriautu konsensusa
    State public currentState;

    mapping(address => uint256) public pendingWithdrawals;  //maisos lentele kaip map/unorderedmap uint jam priklausanti pinigu suma

    event ItemListed(address indexed seller, string itemName, uint256 priceWei);
    event OrderPaid(address indexed buyer, uint256 amountWei);
    event OrderConfirmed(address indexed seller, address indexed courier);              //indexed leisfiltruot ivykius veliau, reikia nes i kintamuosius paprastus kainuos daug gas, su situ naudos maziau nes saugoma kaip event i transakcijos kvita
    event OrderDelivered(address indexed courier);
    event OrderCompleted(address indexed buyer, address indexed seller, uint256 amountWei);
    event OrderCancelled(address indexed buyer, uint256 refundWei);
    event FundsWithdrawn(address indexed recipient, uint256 amountWei);

    modifier onlySeller() {             // modifier cia vietoj if salygos kurio nereik kartoti daug karto ir rasyti salygos, labiau kaip funkcijos apvalkalas
        require(msg.sender == seller, "Veiksma gali atlikti tik pardavejas");
        _;
    }           //require cia kaip assert cpp, tai saugumo mechanizmas, pvz jei kurjerio funkcijja kvies pirkejas, bus false ir ji nevyks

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

    constructor() { //konstruktorius
        seller = msg.sender;            //globalus kintamasis, saugo vartotojo varda kuris iskviete funkcija,
        currentState = State.Created;         //kadangi konstruktoriu iskviecia zmogus idiegiantis sutarti,mes ji uzrasome kaip pardaveja
    }

    function listItem(string memory _itemName, uint256 _priceWei)       //memory laikina atmintis, atlaisvinama kai funkcija baigia darba
        external      // kvieciam isoreje, ne sutarties viduje, maziau valgo gas nei public
        onlySeller
        inState(State.Created)
    {
        require(bytes(_itemName).length > 0, "Prekes pavadinimas negali buti tuscias");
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

    function withdraw() external {
        uint256 amount = pendingWithdrawals[msg.sender];
        require(amount > 0, "Nera lesu atsiemimui");

        pendingWithdrawals[msg.sender] = 0;

        (bool success, ) = payable(msg.sender).call{value: amount}("");
        require(success, "Pervedimas nepavyko");

        emit FundsWithdrawn(msg.sender, amount);
    }
}