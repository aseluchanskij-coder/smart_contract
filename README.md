# Smart_contract

Prieš pradedant susipažinimą su Solidity kalba, reikia susiinstaliuot viską ko gali prireikti darbui. Visų pirma patikriname ar turime Node.js (v0.2) su komanda "node -v && npm -v". Kadangi aš ankstesniuose darbuose esu juos naudojęs, nieko instaliuot nereikejo. Vėliau panaudojau komanda,kuri sukuria packageg.json failą, kuriame bus saugomos projekto bibliotekos, "npm init -y". Etherium kūrimo ir testavimo aplinka - "npm install --save-dev hardhat @nomicfoundation/hardhat-toolbox". Sukuriame "Hardhat" naudojant šią komandą: "npx hardhat --init". Veliau konsolėje atsakom į klausimus, pasirinkau Typescript. Visur spaudžiame "Y" (yes), ir dalis aplinkos paruošta. Sukuriame sutarčių aplankalą ir jame esantį failą "Marketplace.sol".

## Kodas

Išsiaiškinus kaip maždaug reikia rašyti kodą, sukuriau objektą kaip c++ klasę, tik cia tai vadinasi contract. Tada sukūriau būsenas, kintamuosius, konstruktorių.

## Testai

Kadangi kiekviena klaida gali kainuoti tikrais pinigais (ne mūsų tinkle), reikia prieš tai patikrinti testais. Sukursime kelias testines pinigines: seller, buyer, courier. Vėliau idiegiame Hardhat įskiepį su komanda: npm install --save-dev @nomicfoundation/hardhat-ethers ethers

# Diegimo scenarijus