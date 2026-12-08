# ADR-262: Připomínky měření KRI a podnět při trvajícím překročení

Stav: **přijato** (v1.175.0). Navazuje na ADR-058 (podněty k přehodnocení), ADR-257 a ADR-261.

## Kontext

Ruční ukazatele se přestávají měřit a stav „neaktuální“ nikoho neupozorní. Podnět z KRI navíc zmizel po potvrzení
rizika beze změny, i když ukazatel zůstal přes práh – rozhodnutí vlastníka tak překročení trvale „umlčelo“.

## Rozhodnutí

1. Nový druh povinnosti `kri_measure`: ruční ukazatel otevřeného rizika, termín = poslední měření (nebo založení)
   + perioda. Klíč obsahuje datum posledního měření – po zápisu hodnoty vznikne nová povinnost s novým termínem.
   Automatické ukazatele (ADR-261) se nepřipomínají.
2. Podnět z KRI se počítá jako dosud z hodnoty zapsané po základně rizika. Je-li poslední hodnota stále ve
   varování / překročení a zapsaná před základnou, vznikne podnět s datem základna + 30 dní (lhůta rozhodnutí), jakmile
   tento den nastane. Vlastník tak rozhoduje o trvajícím překročení nejvýš jednou za 30 dní.

## Důsledky

- Bez migrace. Povinnost se objeví v přehledu povinností, souhrnech a monitoru „povinnosti po termínu“.
