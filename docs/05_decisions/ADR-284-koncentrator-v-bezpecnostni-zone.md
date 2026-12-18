# ADR-284: Koncentrátor v bezpečnostní zóně

Stav: **přijato** (v1.204.0). Navazuje na [ADR-177](ADR-177-agenti-a-koncentratory.md) (agenti a koncentrátory),
[ADR-181](ADR-181-mapa-propojeni.md) (mapa propojení) a [ADR-191](ADR-191-bezpecnostni-zony.md) (bezpečnostní zóny).

## Kontext

Koncentrátor měl „zónu“ jen jako volný text (kancelář, DMZ, OT). Bezpečnostní zóny (katalog zón společnosti s úrovní
důvěry, zařazení aktiv podle IP) s ním nebyly propojené: mapa propojení seskupovala agenty podle textového štítku
a CONTIX nevěděl, ve které zóně koncentrátor stojí ani zda agent posílá data přes koncentrátor jiné zóny – tedy
přes hranici, kterou má segmentace hlídat (vyhl. 409/2025, segmentace sítě).

## Rozhodnutí

1. **Bezpečnostní zóna koncentrátoru** (`connections.config.securityZoneId`, bez migrace):
   - ručně zvolená zóna společnosti koncentrátoru (bez společnosti = kořenová); API ověří, že zóna patří této společnosti;
   - jinak **odvozená** ze zóny aktiva serveru koncentrátoru: agent stejného koncentrátoru se stejným jménem
     hostitele, nebo aktivum s tímto hostname ve společnosti koncentrátoru (`securityZoneSource` = `host`);
   - textový štítek zóny zůstává (koncentrátor ho dostává při registraci) jako popisek.
2. **Agent** nese zónu svého aktiva (`AgentDto.securityZone`).
3. **Přechod zón** (`zoneCrossing`): agent v jiné zóně než koncentrátor.
   - `warn`: data ze zóny s vyšší důvěrou do méně důvěryhodné, nebo riziková hranice podle pravidel mapy zón
     (`zoneFlowLevel` = high, např. do správy nebo OT);
   - `info`: jiný přechod (např. o úroveň výš k serverům) – běžné u sdíleného koncentrátoru.
4. **Mapa propojení**: pruh = bezpečnostní zóna koncentrátoru („Servery · důvěra 3“, barva zóny), pořadí podle důvěry;
   koncentrátor bez zóny = pruh podle štítku a informace `no_security_zone`. U agenta důvod `zone_cross`.
5. **Mapa zón**: koncentrátory ve svých zónách (počet agentů a kolik z jiné zóny), u serveru s agentem v nápovědě
   koncentrátor, přes který hlásí; přechod `warn` je na štítku aktiva vyznačený.

## Důsledky

- Koncentrátory bez aktiva serveru zónu neodvodí – správce ji zvolí v Administrace → Konektory → Koncentrátory a agenti.
- Přechod zón zatím není nález monitoringu (jen stav na mapě); nález `zone_*` lze doplnit, až bude jasné, které
  přechody organizace povolují (analogie řízených přechodů u vazeb aktiv).
