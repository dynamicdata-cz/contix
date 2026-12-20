# ADR-292: Certifikát interní CA pro koncentrátor – otisk v CONTIXu, ověření ve skriptu

Stav: **přijato** (v1.216.0, instalační skripty agenta 0.10.0). Navazuje na [ADR-177](ADR-177-agenti-a-koncentratory.md)
a [ADR-287](ADR-287-contix-box.md) (CONTIX Box).

## Kontext

CONTIX v režimu interní CA (Caddy `tls internal`) má certifikát, kterému server koncentrátoru napoprvé nevěří.
Registrace koncentrátoru pak skončí chybou `x509: certificate signed by unknown authority`. Správce musel certifikát
CA najít (CONTIX ho nabízí na `/.well-known/contix-ca.pem`, ale v rozhraní koncentrátoru to nebylo vidět), přenést
ho na server a nainstalovat – při instalaci CONTIX Boxu to byl nejpomalejší krok. Zároveň se ukázalo, že
registrační kód v příkazu (`--code ctxr_…`) snadno skončí ve zprávách a výpisech, které správce posílá dál.

## Rozhodnutí

1. **CONTIX u registračního kódu koncentrátoru** zobrazí, je-li k dispozici `/.well-known/contix-ca.pem`, odkaz
   na kořenový certifikát a jeho **otisk SHA-256** (hash DER, stejný jako `openssl x509 -noout -fingerprint -sha256`;
   počítá ho prohlížeč – `pemCertFingerprint` v `shared/agentProtocol.ts`). Prohlížeč certifikát stahuje přes
   spojení, kterému už důvěřuje, takže otisk je ze stejného zdroje, ze kterého správce CONTIX používá.
2. **Instalační příkaz** v CONTIXu obsahuje `--ca-fingerprint <otisk>` a **neobsahuje registrační kód**.
3. **`install-concentrator.sh --ca-fingerprint`** (agent 0.10): stáhne certifikát z `<url>/.well-known/contix-ca.pem`
   bez ověření TLS (certifikát se teprve stahuje), spočítá otisk a jen při shodě ho nainstaluje do
   `/usr/local/share/ca-certificates/contix-ca.crt` a spustí `update-ca-certificates`. Při neshodě skončí chybou
   a nic neinstaluje. Otisk přijímá s dvojtečkami i bez, velkými i malými písmeny, s předponou `SHA256:` i bez.
   Důvěra tedy nestojí na stažení, ale na otisku přeneseném z CONTIXu (stejný princip jako `--ca-fingerprint`
   u agenta vůči CA zóny koncentrátoru).
4. **Registrační kód na výzvu:** bez `--code` se skript na kód zeptá bez zobrazení (`stty -echo`); kód nezůstane
   v historii shellu ani ve výpisu. `--code` dál funguje (automatizace, starší postupy).
5. Program koncentrátoru a agenta se nemění; `AGENT_LATEST_VERSION` zůstává 0.9.0, aby CONTIX nehlásil
   zastaralé agenty kvůli změně jen v instalačních skriptech.

## Důsledky

- U CONTIXu s veřejným certifikátem (Let's Encrypt, firemní CA, kterou servery znají) se otisk nezobrazí a příkaz
  je bez `--ca-fingerprint`.
- Skripty z vydání do 0.9 parametr `--ca-fingerprint` ani výzvu na kód neznají – text u příkazu na to upozorňuje.
- Jméno CONTIXu musí být ze serveru koncentrátoru přeložitelné (DNS nebo `/etc/hosts`); to skript neřeší.
