# Smart_contract

Prieš pradedant susipažinimą su Solidity kalba, reikia susiinstaliuot viską ko gali prireikti darbui. Visų pirma patikriname ar turime Node.js (v0.2) su komanda "node -v && npm -v". Kadangi aš ankstesniuose darbuose esu juos naudojęs, nieko instaliuot nereikejo. Vėliau panaudojau komanda,kuri sukuria packageg.json failą, kuriame bus saugomos projekto bibliotekos, "npm init -y". Etherium kūrimo ir testavimo aplinka - "npm install --save-dev hardhat @nomicfoundation/hardhat-toolbox". Sukuriame "Hardhat" naudojant šią komandą: "npx hardhat --init". Veliau konsolėje atsakom į klausimus, pasirinkau Typescript. Visur spaudžiame "Y" (yes), ir dalis aplinkos paruošta. Sukuriame sutarčių aplankalą ir jame esantį failą "Marketplace.sol".

## Modelio aprašymas ir taisyklės

**Sprendžiama problema:** Perkantiems internetu dažnai kyla pasitikėjimo problema – pirkėjas bijo pervesti pinigus iš anksto, kad negaus prekės, o pardavėjas nenori išsiųsti prekės negavęs apmokėjimo. Išmanioji sutartis (`Marketplace.sol`) veikia kaip automatizuotas tarpininkas (*escrow* seifas), kuris laikinai užrakina pirkėjo lėšas ir išmoka jas pardavėjui tik tada, kai pristatymas patvirtinamas.

**Dalyviai ir jų teisės:**
* **Pardavėjas (`seller`):** Sukuria sutartį, paskelbia prekę ir jos kainą (`listItem`), patvirtina pirkėjo užsakymą bei paskiria kurjerį (`confirmAndAssignCourier`), o sėkmingai užbaigus procesą – atsiima uždirbtas lėšas (`withdraw`).
* **Pirkėjas (`buyer`):** Nuperka paskelbtą prekę pervesdamas tikslią ETH sumą į sutartį (`buyItem`), patvirtina prekės gavimą (`confirmReceipt`), arba atšaukia užsakymą, kol pardavėjas jo dar nepatvirtino (`cancelOrder`), ir susigrąžina pinigus (`withdraw`).
* **Kurjeris (`courier`):** Pardavėjo paskirtas dalyvis, kuris pristatęs prekę pažymi jos pristatymo faktą sutartyje (`markDelivered`).

**Proceso taisyklės ir būsenos:**
* Užsakymas pereina griežtai apibrėžtas būsenas: `Created` $\rightarrow$ `Listed` $\rightarrow$ `Paid` $\rightarrow$ `Confirmed` $\rightarrow$ `Delivered` $\rightarrow$ `Completed` (arba `Cancelled` iš būsenos `Paid`).
* Veiksmai tikrinami modifikatoriais (`onlySeller`, `onlyBuyer`, `onlyCourier`, `inState`): svetimi adresai ar veiksmai netinkamoje būsenoje yra atmetami (`require`).
* Priimama mokėjimo suma privalo tiksliai atitikti nustatytą prekės kainą sveikaisiais *wei* vienetais (`msg.value == priceWei`).
* Lėšos išmokamos pagal *Pull-Payment* principą (`pendingWithdrawals`), todėl niekas negali atsiimti svetimų pinigų ar išsiimti tos pačios sumos du kartus.

## Sekų diagrama

Žemiau pateikta pagrindinio sėkmingo scenarijaus ir alternatyvaus atšaukimo scenarijaus seka (GitHub automatiškai atvaizduoja šią diagramą):

![alt text](Seku_diagrama.png)

# V0.2 sąsaja

Sąsajai kurti naudosiu Javascript, Html ir Css. Tačiau prieš pradedant kurti sąsają, reikėjo pridėti tris papildomus testus, kai suma neatitinka prekės kainos, kai bandoma atšaukti po patvirtinimo, ir dvigubas lėšų atsiėmimas.
Iš pradžių pats pirmas naujai sukurtas testas nepraėjo:

![alt text](nepavyko.png) 

Peržiūrėjus .ts failą, pamačiau kad šioje eilutėje trūko 'prekes' žodžio:
/Pervesta suma neatitinka prekes kainos/
Toliau visi testai sėkmingai perėjo patikrą, ir toliau galima bandyti paleisti vietinį tinklą ir MetaMask.
Atnaujinus šiek tiek ts kodą, pasileidau du terminalus kad sukurti vietinį tinklą kuris laikytųsi ilgiau nei darant su hardhat, ir juose įvedame dvi komandas:
1. npx hardhat node
2. npx hardhat run scripts/deploy.ts --network localhost

Toliau atsisiunčiau plėtinį google chrome, MetaMask. Importavau paskyrą su private key iš terminalo su 10000 balansu:
![alt text](paskyra.png).
Taip padarome su dar dviejom paskyrom. O toliau kuriame html ir css, sukuriame struktura ir pradėjau rašyti frontendo scriptą. Kad žiūrėti html ir css pakeitimus, naudojau VScode plėtinį "Live server", patogumo sumetimais. Tačiau galima naudoti ir šią komandą: 

npx http-server frontend -p 8080

Paleidus diegimo skriptą `scripts/deploy.ts`, sutartis įdiegiama vietiniame tinkle ir automatiškai paskelbiama pradinė prekė (*Elektrinis paspirtukas*, kurio kaina`0.5 ETH`). Skriptas iš `artifacts/contracts/Marketplace.sol/Marketplace.json` nuskaito sukompiliuotą ABI ir kartu su nauju sutarties adresu įrašo į failą `frontend/contract-config.js`, kurį užkrauna `frontend/index.html`.

### Komandu sąrašas

testų paleidimas:

npx hardhat test

Tinklo vietinio paleidimas (reikia dviejų terminalų):

Pirmąjame terminale: npx hardhat node

Antrąjame: npx hardhat run scripts/deploy.ts --network localhost

## MetaMask paruošimas

Atsidarius svetainėje MetaMask "extension" mums reikia pridėti tinklą, naudojau: http://127.0.0.1:8545
Http naudojau, nes veikia be SSL protokolo/sertifikato.
Chain ID: 31337, Valiuta: ETH.

Kai mes įvykdome 'npx hardhat node' paimame iš sugeneruotų paskyrų tris, pvz. tris pirmas, mano atveju account numeriais: #0, #1 ir #2. Ir MetaMask įdedame jų privačiuosius raktus, ir patogumui juos galime pavadinti pirkėju, pardavėju bei kurjeriu(aš naudoju angliškus atitikmenis).

# Sutarties eiga sukurtame HTML

Paleidus svetainę per live server, patenkame į mano sukurtos svetainės aplinką. Spaudžiame prisijungti prie MetaMask su Buyer paskyra ir spaudžiame nupirkti prekę. MetaMask perjungiame paskyrą į seller ir mes įvedame courier adresą (laikome kad kurjerio adresą mums pateikia kokia nors įmonė kuri būtų kaip tarpininkas). Po šių veiksmu mūsų būsena turi būti confirmed (patvirtinta), tad mes užėjus į courier paskyra patvirtiname pristatymą, būsena atsinaujina. Tada buyer patvirtina gavimą, ko pasekoje būsena vėl atsinaujina. Ir perjungus paskyrą į seller (pardavėjas) galima atsiimti lėšas. Kadangi duomenys "hardcodinti" visi šie veiksmai kolkas gali būti atliekami tik su viena preke (paspirtuku), kurios kaina 0.5 ETH (skaičiavimams naudoju wei).

# V0.2 Sąsajos vaizdas

![alt text](Sasaja.png)

![alt text](Sasaja2.png)

Peržvelgus sąsają, buvo priimtas sprendimas vėliau ją patobulinti ir pridėti tam tikrų funkcionalumų, kaip: 

1. Aktyvus mygtukai. Dabar sąsajoje visus mygtukus galima paspausti ir gali klaidinti jeigu dabartinė rolė pasirinkta kurjeris, o mes galime paspausti nupirkti prekę. Šis sprendimas orientuotas, kad išvengti galimų klaidų.
2. Šiuo metu, nėra galimybės sukurti/pridėti naujų prekių. Šiuo metu yra viena prekė "Paspirtukas" kurios kaina 0.5 ETH. Tad reikės papildyti šią vietą, kad atitiktų papildomų užduočių reikalavimus.

# V0.3 

Paklausius DI (Gemini Hydrogen) įkėlus V0.3 sąlygos nuotrauką, Marketplace.sol ir Marketplace.test.ts failus ir paklausius ką būtų galimą patobulint, tačiau išlaikant struktūrą (kad būtų galima atlikti V0.2 testus) gavau tokį atsakymą: 

![alt text](V03.png)

Taip pat man pasiulė paildyti UI, kad būtų progress bar.
Taip pat paprašiau, kad DI įvardintų padarytus pakeitimus: 

![alt text](sarasas.png)
![alt text](sarasas2.png)

Atlikus pridėtų testų patikra, papildomi 5 testai taip pat praeina patikrą:

![alt text](testaiv03.png)

Taip pat ir apskaiciuoja panaudotą gas:

![alt text](gas.png)

Dabartinis UI atrodo taip:

![alt text](uinew1.png)
![alt text](uinew2.png)
![alt text](uinew3.png)
![alt text](uinew4.png)
![alt text](uinew5.png)

# V0.2 ir V0.3 versijų palyginimas

Palyginimas atliktas naudojant tas pačias pradines sąlygas (Hardhat vietinis tinklas, Chain ID `31337`, pradinė prekė *Elektrinis paspirtukas* už `0.5 ETH`) bei paleidus visus 6 pradinius `v0.2` automatinius testus be jokių pakeitimų.

## Automatiniai testai

Abejose versijose pirmi 6 testai sėkmingai praeina.

* **`listItem()`:** `95 323 gas` (`v0.2`) $\rightarrow$ ~`93 200 gas` (`v0.3`) — sumažėjo ~2 100 *gas*, nes `onlySeller` modifikatorius skaito `immutable` kintamąjį iš baitkodo vietoje brangios `SLOAD` operacijos.
* **`buyItem()`:** `54 690 gas` (`v0.2`) $\rightarrow$ ~`52 600 gas` (`v0.3`) — sumažėjo ~2 100 *gas* dėl tos pačios `immutable seller` optimizacijos.
* **`confirmAndAssignCourier()`:** sumažėjo ~2 100 *gas* dėl `onlySeller` (`immutable`) patikros.
* **`markDelivered()` ir `confirmReceipt()`:** nepakito (išliko tos pačios `storage` operacijos ir įvykiai).
* **`withdraw()`:** padidėjo ~5 100 *gas*, nes pridėtas `nonReentrant` užraktas (`unlocked` kintamojo keitimas iš `1` į `2` ir atgal).
* **Sutarties įdiegimas (*Deploy*):** padidėjo ~15 000–20 000 *gas* dėl papildomo `unlocked = 1` kintamojo inicijavimo bei `receive()` / `fallback()` funkcijų baitkodo.

# Papildomos užduotis

## Pirmoji papildoma užduotis

### Idėjos


Visų pirma norėjau realizuoti prekių "listingą", tad sukursiu order logiką. Pardavėjas mano puslapyje supildys formą ir galės 'listint' prekę. Po to puslapyje atsiras naujos prekės, kurios bus kaip pasirinkimas pirkėjui. Kadangi daugiau negalėjau sugalvot originalesnių įdėjų, paėmiau iš sąlygos, o būtent: pristatymo terminas ir pinigų gražinimas vėluojant. Kadangi dabar yra pakankamai nemaža spraga - pirkėjui sumokėjus už prekę, kurjeris ar pardavėjas gali nieko nespausti ir netvirtinti, tokiu atveju pinigai užsišaldo ir galima pasakyt pradingsta.

### Realizavimas

Norint išplėsti pradinę logiką, sutartį pertvarkiau taip, kad joje būtų galima saugoti ne vieną, o daug skirtingų prekių ir užsakymų. Tam sukūriau atskirą užsakymo struktūrą, kurioje kiekviena prekė gauna savo unikalų numerį, pardavėją, kainą ir būseną, o pačioje svetainėje pridėjau formą bei prekių katalogą, kad pardavėjas galėtų patogiai įkelti naują prekę, o pirkėjai – išsirinkti norimą. Taip pat įdiegiau pristatymo terminų kontrolę: skelbdamas prekę pardavėjas nurodo pristatymo trukmę minutėmis, kuri pradedama skaičiuoti pirkėjui apmokėjus užsakymą. Jei prekė nepristatoma iki nustatyto laiko pabaigos, pirkėjas gali susigrąžinti savo pinigus, todėl lėšos niekada neįstringa sutartyje. Visi šie pakeitimai buvo patikrinti papildomais automatiniais testais, įskaitant laiko pasukimą į priekį.

## Antroji papildoma užduotis

Kadangi dizainas man atrodė aiškus, pridėjau tik prisitaikymą prie ekranų, mažinant ekrano dydį mūsų grid tampa vienu stulpeliu (telefono atveju). Reikėjo truputi papildyti css stilių ir html klasę pridėti.

## Trečioji papildoma užduotis

Per MetaMask naudosiu tris testines papildomas paskyras kurias sukuriau anksčiau, jas esu pavadinęs 1,2,3.
Per faucet, primaininau 0,9 sepolia ETH, ir daviau antrai ir trečiai paskyrai dalį.

Išmanioji sutartis buvo sėkmingai įdiegta į viešąjį Ethereum Sepolia testinį tinklą adresu 0x2f80B1D14578a953bFE024a2Eb8dcbf89031f420 (https://sepolia.etherscan.io/address/0x2f80B1D14578a953bFE024a2Eb8dcbf89031f420), o vietinė interneto sąsaja buvo prijungta prie šio tinklo per MetaMask piniginę. Pasiėmus nemokamo testinio ETH iš faceut ir pasiruošus tris atskiras paskyras pardavėjui, pirkėjui bei kurjeriui, per DApp sąsają buvo pilnai atliktas visas pagrindinis užsakymo scenarijus nuo prekės nupirkimo ir kurjerio priskyrimo iki pristatymo patvirtinimo bei lėšų atsiėmimo. Visos įvykdytos transakcijos ir sutarties sugeneruoti įvykiai sėkmingai užfiksuoti Sepolia Etherscan blokų naršyklėje ir pasiekiami nurodytoje sutarties nuorodoje.

Žingsniu seka nuotraukomis:
![alt text](sepolia1.png)
![alt text](sepolia2.png)
![alt text](sepolia3.png)
![alt text](sepolia4.png)
![alt text](sepolia5.png)
![alt text](sepolia6.png)
![alt text](sepolia7.png)

### Transakcijų nuorodos

https://sepolia.etherscan.io/tx/0x84c75c9e831865da52fe2420e8565b9b08b222da2815f1ceb9aca8d01be8c61b

https://sepolia.etherscan.io/tx/0x95c33969a7ce23814345a15c9ce97609037c07aa7aa6afa06b98f75f0047c4f3

https://sepolia.etherscan.io/tx/0x4e32a08d1f60a43c6e0c908e82debf9531383972fc22c43f6bc35eb69880ec54

https://sepolia.etherscan.io/tx/0x633e776574ec0f7ab0ba5c9ff96539e2561613fee1dcce9bda22d334cef057f2



## Ketvirtoji papildoma užduotis



# Naudoti šaltiniai:

