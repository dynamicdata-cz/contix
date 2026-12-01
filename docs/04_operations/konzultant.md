# Konzultantský přehled (v1.124)

Instance CONTIXu u zákazníka může jednou denně posílat **souhrn stavu** do instance konzultanta.
Posílají se jen počty a stav (ne názvy rizik, incidentů, aktiv ani osob) – viz ADR-215.

## U konzultanta

1. Administrace → **Konzultant** → **Přidat klienta** → zadejte název.
2. Zkopírujte zobrazený **token** (`cxc_…`) – zobrazí se jen jednou.

## U zákazníka

1. Administrace → **Konzultant** → **Odesílání souhrnu konzultantovi**.
2. Adresa instance konzultanta (např. `https://contix.konzultant.cz`) a token.
3. **Náhled odesílaných dat** – zkontrolujte, co se posílá.
4. Zapněte „Odesílat souhrn jednou denně“, **Uložit**, **Odeslat teď**.

Instance zákazníka musí mít přístup na adresu konzultanta (HTTPS ven). Dovnitř se nic neotevírá.
Nový token (např. po reinstalaci) vydá konzultant tlačítkem **Nový token** – starý přestane platit.
