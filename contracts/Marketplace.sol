// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract Marketplace {
    enum State {
        Listed,
        Paid,
        Confirmed,
        Delivered,
        Completed,
        Cancelled,
        Refunded
    }

    struct Order { 
        uint256 id; 
        address seller; 
        address buyer; 
        address courier; 
        string itemName; 
        uint256 priceWei; 
        uint256 deliveryDuration; 
        uint256 deadline; 
        State state; 
    } 

    uint256 public orderCount; 
    mapping(uint256 => Order) public orders; 
    mapping(address => uint256) public pendingWithdrawals;

    uint256 private unlocked = 1;

    event ItemListed(uint256 indexed orderId, address indexed seller, string itemName, uint256 priceWei, uint256 deliveryDuration); 
    event OrderPaid(uint256 indexed orderId, address indexed buyer, uint256 amountWei, uint256 deadline); 
    event OrderConfirmed(uint256 indexed orderId, address indexed seller, address indexed courier); 
    event OrderDelivered(uint256 indexed orderId, address indexed courier); 
    event OrderCompleted(uint256 indexed orderId, address indexed buyer, address indexed seller, uint256 amountWei); 
    event OrderCancelled(uint256 indexed orderId, address indexed buyer, uint256 refundWei); 
    event OrderRefunded(uint256 indexed orderId, address indexed buyer, uint256 refundWei); 
    event FundsWithdrawn(address indexed recipient, uint256 amountWei);

    modifier orderExists(uint256 _orderId) { 
        require(_orderId > 0 && _orderId <= orderCount, "Uzsakymas neegzistuoja"); 
        _; 
    } 

    modifier onlySeller(uint256 _orderId) { 
        require(msg.sender == orders[_orderId].seller, "Veiksma gali atlikti tik pardavejas"); 
        _;
    }

    modifier onlyBuyer(uint256 _orderId) { 
        require(msg.sender == orders[_orderId].buyer, "Veiksma gali atlikti tik pirkejas"); 
        _;
    }

    modifier onlyCourier(uint256 _orderId) { 
        require(msg.sender == orders[_orderId].courier, "Veiksma gali atlikti tik kurjeris"); 
        _;
    }

    modifier inState(uint256 _orderId, State _expectedState) { 
        require(orders[_orderId].state == _expectedState, "Veiksmas negalimas dabartineje busenoje"); 
        _;
    }

    modifier nonReentrant() {
        require(unlocked == 1, "Pakartotinis kvietimas uzblokuotas");
        unlocked = 2;
        _;
        unlocked = 1;
    }

    receive() external payable {
        revert("Tiesioginis ETH pervedimas negalimas, naudokite buyItem()");
    }

    fallback() external payable {
        revert("Nezinoma funkcija");
    }

    function listItem(string memory _itemName, uint256 _priceWei, uint256 _deliveryDuration) 
        external
    {
        require(bytes(_itemName).length > 0, "Prekes pavadinimas negali buti tuscias");
        require(bytes(_itemName).length <= 100, "Prekes pavadinimas per ilgas");
        require(_priceWei > 0, "Kaina turi buti didesne uz 0");
        require(_deliveryDuration >= 60, "Pristatymo terminas turi buti bent 60 sek."); 

        orderCount++; 
        orders[orderCount] = Order({ 
            id: orderCount, 
            seller: msg.sender, 
            buyer: address(0), 
            courier: address(0), 
            itemName: _itemName, 
            priceWei: _priceWei, 
            deliveryDuration: _deliveryDuration, 
            deadline: 0, 
            state: State.Listed 
        }); 

        emit ItemListed(orderCount, msg.sender, _itemName, _priceWei, _deliveryDuration); 
    }

    function buyItem(uint256 _orderId) 
        external
        payable
        orderExists(_orderId) 
        inState(_orderId, State.Listed) 
    {
        Order storage order = orders[_orderId]; 
        require(msg.sender != order.seller, "Pardavejas negali pirkti savo prekes"); 
        require(msg.value == order.priceWei, "Pervesta suma neatitinka prekes kainos"); 

        order.buyer = msg.sender; 
        order.state = State.Paid; 
        order.deadline = block.timestamp + order.deliveryDuration; 

        emit OrderPaid(_orderId, msg.sender, msg.value, order.deadline); 
    }

    function confirmAndAssignCourier(uint256 _orderId, address _courier) 
        external
        orderExists(_orderId) 
        onlySeller(_orderId) 
        inState(_orderId, State.Paid) 
    {
        Order storage order = orders[_orderId]; 
        require(block.timestamp <= order.deadline, "Pristatymo terminas jau pasibaige"); 
        require(_courier != address(0), "Neteisingas kurjerio adresas");
        require(_courier != order.seller && _courier != order.buyer, "Kurjeris negali buti pardavejas ar pirkejas"); 

        order.courier = _courier; 
        order.state = State.Confirmed; 

        emit OrderConfirmed(_orderId, order.seller, _courier); 
    }

    function markDelivered(uint256 _orderId) 
        external
        orderExists(_orderId) 
        onlyCourier(_orderId) 
        inState(_orderId, State.Confirmed) 
    {
        Order storage order = orders[_orderId]; 
        require(block.timestamp <= order.deadline, "Pristatymo terminas jau pasibaige"); 
        order.state = State.Delivered; 

        emit OrderDelivered(_orderId, order.courier); 
    }

    function confirmReceipt(uint256 _orderId) 
        external
        orderExists(_orderId) 
        onlyBuyer(_orderId) 
        inState(_orderId, State.Delivered) 
    {
        Order storage order = orders[_orderId]; 
        order.state = State.Completed; 
        pendingWithdrawals[order.seller] += order.priceWei; 

        emit OrderCompleted(_orderId, order.buyer, order.seller, order.priceWei); 
    }

    function cancelOrder(uint256 _orderId) 
        external
        orderExists(_orderId) 
        onlyBuyer(_orderId) 
        inState(_orderId, State.Paid) 
    {
        Order storage order = orders[_orderId]; 
        order.state = State.Cancelled; 
        pendingWithdrawals[order.buyer] += order.priceWei; 

        emit OrderCancelled(_orderId, order.buyer, order.priceWei); 
    }

    function claimTimeoutRefund(uint256 _orderId) 
        external 
        orderExists(_orderId) 
        onlyBuyer(_orderId) 
    { 
        Order storage order = orders[_orderId]; 
        require(order.state == State.Paid || order.state == State.Confirmed, "Grazinimas del velavimo negalimas sioje busenoje"); 
        require(block.timestamp > order.deadline, "Pristatymo terminas dar nepasibaige"); 

        order.state = State.Refunded; 
        pendingWithdrawals[order.buyer] += order.priceWei; 

        emit OrderRefunded(_orderId, order.buyer, order.priceWei); 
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