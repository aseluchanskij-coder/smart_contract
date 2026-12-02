// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract Marketplace {
    enum State {.   // busenos:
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

    constructor() {. //konstruktorius
        seller = msg.sender;            //globalus kintamasis, saugo vartotojo varda kuris iskviete funkcija,
        currentState = State.Created;         //kadangi konstruktoriu iskviecia zmogus idiegiantis sutarti,mes ji uzrasome kaip pardaveja
    }
}