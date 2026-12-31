import { expect, request, test, type Locator, type Page } from "@playwright/test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { ADMIN, CELLAR_PORT } from "./playwright.config";

/** Hlavní průchody aplikací – přihlášení, evidence aktiv a rizik, shoda, administrace, bez chyb v konzoli. */
test.describe.configure({ mode: "serial" });

let page: Page;
const errors: string[] = [];

/** Výběr položky: nativní <select> podle popisku, výběr s vyhledáváním (v1.74) napsáním a klikem na položku. */
async function choose(loc: Locator, label: string) {
  if ((await loc.evaluate((e) => e.tagName)) === "SELECT") return void (await loc.selectOption({ label }));
  const text = label.replace(/ \([^)]*\)$/, "");
  await loc.click();
  await loc.fill(text);
  await page.getByRole("listbox").getByRole("option").filter({ hasText: text }).first().click();
}
/** První nabízená položka výběru s vyhledáváním. */
/** Rozbalí souhrnnou lištu (v1.150), pokud je sbalená – podrobné karty přehledu jsou za ní. */
async function expandBar(testId: string) {
  const b = page.getByTestId(testId).getByRole("button").first();
  if ((await b.getAttribute("aria-expanded")) !== "true") await b.click();
}
/** Rozbalí panel dalších filtrů (v1.150), pokud je sbalený. */
async function moreFilters() {
  const b = page.getByTestId("more-filters");
  if ((await b.getAttribute("aria-expanded")) !== "true") await b.click();
}
async function chooseFirst(loc: Locator) {
  if ((await loc.evaluate((e) => e.tagName)) === "SELECT") return void (await loc.selectOption({ index: 1 }));
  await loc.click();
  await page.getByRole("listbox").getByRole("option").first().click();
}

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  // potvrzovací dialog CONTIXu (v1.06) – stejně jako dřív `dialog.accept()` u window.confirm akci potvrdit
  await page.addLocatorHandler(page.getByRole("alertdialog"), async (d) => {
    await d.getByRole("button").last().click();
  });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/401|Failed to load resource/.test(m.text())) errors.push(m.text());
  });
});
test.afterAll(async () => page.close());

test("přihlášení administrátora a přehled", async () => {
  await page.goto("/");
  await page.locator("input[type=email]").fill(ADMIN.email);
  await page.locator("input[type=password]").fill("spatne-heslo");
  await page.locator("button[type=submit]").click();
  await expect(page.getByText(/neplatn|nesprávn/i)).toBeVisible();
  await page.locator("input[type=password]").fill(ADMIN.password);
  await page.locator("button[type=submit]").click();
  // úvodní prohlídka při prvním přihlášení
  await expect(page.getByRole("dialog", { name: "Úvodní prohlídka" })).toBeVisible();
  await page.getByRole("button", { name: "Další" }).click();
  await page.getByRole("button", { name: "Přeskočit" }).click();
  await expect(page.getByRole("dialog", { name: "Úvodní prohlídka" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Přehled", exact: true })).toBeVisible();
  await expect(page.getByText("Administrátor").first()).toBeVisible();
});

test("nápověda k obrazovce a průvodce nastavením", async () => {
  await page.goto("/policies");
  await page.getByRole("button", { name: "Nápověda" }).click();
  await expect(page.getByRole("dialog", { name: "Nápověda" })).toBeVisible();
  // první téma k obrazovce Správa dokumentace se otevře rovnou
  await expect(page.getByRole("dialog", { name: "Nápověda" }).getByText(/Gestor|Správa dokumentace/).first()).toBeVisible();
  await page.keyboard.press("Escape");
  // nová instalace (v1.73): Přehled nabízí průvodce prvním nastavením, z něj vede odkaz na kontrolní seznam
  await page.goto("/");
  await page.getByTestId("dash-wizard").getByRole("link", { name: /Otevřít průvodce/ }).click();
  await expect(page.getByTestId("wiz-steps")).toBeVisible();
  await page.getByTestId("wiz-nav-finish").click();
  await page.getByRole("link", { name: /Kontrolní seznam nastavení/ }).click();
  await expect(page.getByText("Kroky nastavení")).toBeVisible();
  await expect(page.getByText("Bezpečnostní politika a dokumentace").first()).toBeVisible();
});

test("ruční evidence aktiva", async () => {
  await page.goto("/assets/new");
  await page.getByLabel("Název *").fill("E2E mzdový server");
  await page.getByLabel("Typ aktiva").selectOption("server");
  await page.getByLabel("Kritičnost").selectOption("high");
  await page.getByRole("button", { name: "Uložit" }).click();
  await expect(page).toHaveURL(/\/assets\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "E2E mzdový server" })).toBeVisible();
  await page.goto("/assets");
  // .first(): při opakování skupiny testů v CI (retries) už aktivum z prvního pokusu existuje
  await expect(page.getByText("E2E mzdový server").first()).toBeVisible();
  // filtr podle vlastníka (v1.165)
  // méně častá kritéria za tlačítkem Filtry (v1.197)
  await page.getByTestId("asset-filters").getByTestId("more-filters").click();
  await expect(page.getByTestId("assets-owner-filter").locator("input")).toHaveAttribute("placeholder", "Vlastník: kdokoli");
});

test("založení rizika", async () => {
  await page.goto("/risks/new");
  await page.getByLabel("Kód", { exact: true }).fill("R-E2E");
  await page.getByLabel("Název rizika").fill("Ransomware na mzdovém serveru");
  await page.getByRole("button", { name: "Založit riziko" }).click();
  await expect(page).toHaveURL(/\/risks\/[0-9a-f-]{36}$/);
  await page.goto("/risks");
  await expect(page.getByText("Ransomware na mzdovém serveru")).toBeVisible();
});

test("hierarchie rizik: strategické → provozní a strom se souhrnem (v1.166)", async () => {
  await page.goto("/risks/new");
  await page.getByLabel("Kód", { exact: true }).fill("S-E2E");
  await page.getByLabel("Název rizika").fill("E2E Kontinuita výroby");
  await page.getByLabel("Úroveň řízení").selectOption("strategic");
  await page.getByTestId("risk-hierarchy-fields").getByRole("button", { name: "ISO 9001", exact: true }).click();
  await page.getByRole("button", { name: "Založit riziko" }).click();
  await expect(page).toHaveURL(/\/risks\/[0-9a-f-]{36}$/);
  await page.goto("/risks/new");
  await page.getByLabel("Kód", { exact: true }).fill("O-E2E");
  await page.getByLabel("Název rizika").fill("E2E Porucha lisu");
  await choose(page.getByTestId("risk-hierarchy-fields").getByRole("combobox", { name: "Nadřazené riziko" }), "S-E2E E2E Kontinuita výroby");
  await page.getByRole("button", { name: "Založit riziko" }).click();
  await expect(page).toHaveURL(/\/risks\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("risk-path")).toContainText("E2E Kontinuita výroby");
  await page.goto("/risks");
  await page.getByTestId("subnav").getByRole("link", { name: "Hierarchie" }).click();
  await expect(page).toHaveURL(/\/risks\/hierarchy/);
  // výchozí schéma (organigram), pak seznam
  await expect(page.getByTestId("risk-schema").getByTestId("risk-box-S-E2E")).toContainText("Strategické");
  await expect(page.getByTestId("risk-schema").getByTestId("risk-box-O-E2E")).toBeVisible();
  // simulace „co kdyby“ (v1.168): provozní riziko ohodnotíme „kritické“ → strategické se změní
  await page.getByTestId("risk-sim-toggle").click();
  await page.getByTestId("risk-schema").getByTestId("risk-box-O-E2E").click();
  await page.getByTestId("risk-sim-pick").getByRole("button", { name: "kritické" }).click();
  await expect(page.getByTestId("risk-sim-result")).toContainText("Změní se nejhorší úroveň u 1 strategického rizika");
  await expect(page.getByTestId("risk-box-S-E2E")).toContainText("Návrh z větve: kritické");
  await page.getByTestId("risk-sim-toggle").click();
  await page.getByTestId("risk-hierarchy-view").getByRole("button", { name: "Seznam" }).click();
  const node = page.getByTestId("risk-node-S-E2E");
  await expect(node).toContainText("Strategické");
  await expect(node).toContainText("1 riziko pod tím");
  await expect(page.getByTestId("risk-node-O-E2E")).toBeVisible();
  await page.getByTestId("risk-hierarchy-systems").getByRole("button", { name: "ISO 9001", exact: true }).click();
  await expect(page.getByTestId("risk-node-S-E2E")).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("bow-tie diagram rizika: příčiny, bariéry a následky (v1.169)", async () => {
  await page.goto("/risks");
  await page.getByText("Ransomware na mzdovém serveru").first().click();
  await expect(page).toHaveURL(/\/risks\/[0-9a-f-]{36}/);
  await page.getByRole("tab", { name: "Bow-tie" }).click();
  const bt = page.getByTestId("risk-bowtie");
  await expect(bt.getByTestId("risk-bowtie-event")).toContainText("Ransomware na mzdovém serveru");
  await bt.getByTestId("risk-bowtie-edit").click();
  await bt.getByTestId("risk-bowtie-causes").getByRole("button", { name: "Přidat" }).click();
  await bt.getByTestId("risk-bowtie-causes").getByRole("textbox").last().fill("Phishing na účetní");
  await bt.getByTestId("risk-bowtie-cons").getByRole("button", { name: "Přidat" }).click();
  await bt.getByTestId("risk-bowtie-cons").getByRole("textbox").last().fill("Nevyplacené mzdy");
  await bt.getByTestId("risk-bowtie-save").click();
  const dia = bt.getByTestId("risk-bowtie-diagram");
  await expect(dia).toContainText("Phishing na účetní");
  await expect(dia).toContainText("Nevyplacené mzdy");
  await expect(dia.locator("svg path").first()).toBeAttached();
  await page.reload();
  await expect(page.getByTestId("risk-bowtie-diagram")).toContainText("Phishing na účetní");
  // účinnost bariéry z hodnocení opatření (v1.178)
  const riskId = page.url().match(/risks\/([0-9a-f-]{36})/)![1];
  const ctl = await (await page.request.post("/api/controls", { data: { name: "E2E bow-tie offline záloha", status: "implemented", effectiveness: "effective" } })).json();
  const cur = await (await page.request.get(`/api/risks/${riskId}`)).json();
  expect((await page.request.patch(`/api/risks/${riskId}`, { data: { controlIds: [...cur.controls.map((x: { id: string }) => x.id), ctl.id] } })).ok()).toBe(true);
  await page.reload();
  const box = page.getByTestId("risk-bowtie-diagram").getByText("E2E bow-tie offline záloha").locator("xpath=ancestor::div[contains(@class,'border-2')][1]");
  await expect(box).toContainText("účinná");
  await expect(box).toContainText("Hodnocení opatření: účinné (bez testu)");
  await expect(page.getByTestId("risk-bowtie-eff")).toContainText("účinné");
  // neověřené opatření: test účinnosti naplánovaný přímo z diagramu (v1.183)
  const ctl2 = await (await page.request.post("/api/controls", { data: { name: "E2E bow-tie neověřené školení", status: "implemented" } })).json();
  const cur2 = await (await page.request.get(`/api/risks/${riskId}`)).json();
  await page.request.patch(`/api/risks/${riskId}`, { data: { controlIds: [...cur2.controls.map((x: { id: string }) => x.id), ctl2.id] } });
  await page.reload();
  await page.getByTestId(`bt-plan-${ctl2.id}`).click();
  await page.getByRole("link", { name: "Otevřít test →" }).click();
  await expect(page).toHaveURL(/\/controls\/tests\/[0-9a-f-]{36}/);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("ukazatele rizika (KRI): prahy, měření a podnět k přehodnocení (v1.170)", async () => {
  await page.goto("/risks");
  await page.getByText("Ransomware na mzdovém serveru").first().click();
  await expect(page).toHaveURL(/\/risks\/[0-9a-f-]{36}/);
  await page.getByRole("tab", { name: "Ukazatele (KRI)" }).click();
  const box = page.getByTestId("risk-kris");
  await box.getByTestId("risk-kri-add").click();
  const form = box.getByTestId("risk-kri-form");
  await form.getByLabel("Název ukazatele").fill("Fluktuace mzdové účtárny");
  await form.getByLabel("Jednotka").fill("%");
  await form.getByLabel("Práh varování").fill("10");
  await form.getByLabel("Práh překročení").fill("20");
  await form.getByTestId("risk-kri-save").click();
  const item = box.getByTestId("risk-kri-Fluktuace mzdové účtárny");
  await expect(item).toContainText("neměřeno");
  await item.getByLabel("Hodnota Fluktuace mzdové účtárny").fill("25");
  await item.getByTestId("risk-kri-record").click();
  await expect(item).toContainText("překročeno");
  await expect(item.getByTestId("risk-kri-last")).toContainText("25 %");
  await expect(item).toContainText("podnět k přehodnocení");
  // import CSV (v1.174)
  await item.getByTestId("risk-kri-import-toggle").click();
  await item.getByTestId("risk-kri-import").getByRole("textbox").fill("datum;hodnota\n1. 10. 2026;8,5\n2026-11-01;9");
  await item.getByTestId("risk-kri-import-run").click();
  await expect(item.getByTestId("risk-kri-import-result")).toContainText("Importováno hodnot: 2");
  // ukazatel z dat CONTIX (v1.174)
  await box.getByTestId("risk-kri-add").click();
  await box.getByTestId("risk-kri-source").selectOption("contix:kev_exposed");
  await expect(form.getByLabel("Název ukazatele")).toHaveValue("Aktiva se zneužívanou zranitelností (KEV)");
  await form.getByLabel("Práh varování").fill("1");
  await form.getByLabel("Práh překročení").fill("3");
  await form.getByTestId("risk-kri-save").click();
  await expect(box.getByTestId("risk-kri-Aktiva se zneužívanou zranitelností (KEV)").getByTestId("risk-kri-auto")).toContainText("Z dat CONTIX");
  await page.getByRole("tab", { name: "Přehled" }).click();
  await expect(page.getByText("Fluktuace mzdové účtárny").first()).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("rizika: souhrnná lišta a záložky modulů (v1.147)", async () => {
  await page.goto("/risks");
  const bar = page.getByTestId("risk-summary-bar");
  await expect(bar).toContainText("Přehled rizik");
  // výchozí stav sbalený – tabulka je hned pod lištou
  await expect(page.getByText("Rizika podle úrovně")).toBeHidden();
  await bar.getByRole("button").click();
  await expect(page.getByText("Rizika podle úrovně")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Rizika podle úrovně")).toBeVisible();
  await page.getByTestId("risk-summary-bar").getByRole("button").click();
  await expect(page.getByText("Rizika podle úrovně")).toBeHidden();
  // opatření a aktiva: podsekce jako záložky pod nadpisem
  await page.goto("/controls");
  await page.getByTestId("subnav").getByRole("link", { name: "Testy a důkazy" }).click();
  await expect(page).toHaveURL(/\/controls\/assurance/);
  await expect(page.getByTestId("subnav").getByRole("link", { name: "Katalog opatření" })).toBeVisible();
  await page.goto("/assets");
  await page.getByTestId("subnav").getByRole("link", { name: "Bezpečnostní zóny" }).click();
  await expect(page).toHaveURL(/\/assets\/zones/);
  await expect(page.getByTestId("subnav").getByRole("link", { name: "Evidence aktiv" })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("souhrnné lišty a sbalené filtry: incidenty, SOC, zranitelnosti, opatření (v1.150)", async () => {
  await page.goto("/incidents");
  const f = page.getByTestId("incident-filters");
  await expect(f.getByRole("combobox", { name: "Klasifikace" })).toBeHidden();
  await f.getByTestId("more-filters").click();
  await f.getByRole("combobox", { name: "Klasifikace" }).selectOption("incident");
  await expect(f.getByTestId("more-filters")).toContainText("1");
  await page.reload(); // rozbalení si pamatuje prohlížeč
  await expect(page.getByTestId("incident-filters").getByRole("combobox", { name: "Klasifikace" })).toBeVisible();
  await page.getByTestId("incident-filters").getByRole("combobox", { name: "Klasifikace" }).selectOption("");
  await page.getByTestId("incident-filters").getByTestId("more-filters").click();
  await expect(page.getByTestId("more-filters-panel")).toBeHidden();
  await page.goto("/soc");
  const soc = page.getByTestId("soc-summary-bar");
  await expect(soc).toContainText("Nepřevzaté");
  await expect(page.getByText("Doba do převzetí").first()).toBeVisible();
  await soc.getByRole("button", { name: /^Nepřevzaté/ }).click();
  await expect(page.getByTestId("soc-filters").getByTestId("more-filters")).toContainText("1");
  await page.goto("/vulnerabilities");
  await expect(page.getByTestId("vuln-summary-bar")).toContainText("KEV");
  await page.goto("/controls");
  await expect(page.getByRole("heading", { name: "Katalog opatření" })).toBeVisible();
  // ve skupině se míra shody vede za společnost – místo lišty je jednořádková výzva k výběru společnosti
  if ((await page.getByTestId("needs-company").count()) === 0) {
    const ctl = page.getByTestId("ctl-summary-bar");
    await expect(page.getByText("Detail požadavků →")).toBeHidden();
    await ctl.getByRole("button").first().click();
    await expect(page.getByText("Detail požadavků →")).toBeVisible();
    await ctl.getByRole("button").first().click();
  } else await expect(page.getByTestId("ctl-summary-bar")).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("rychlé vazby z detailu bez úprav: opatření, riziko, dodavatel (v1.148)", async () => {
  const H = { origin: new URL(page.url()).origin };
  const ctl = await (await page.request.post("/api/controls", { data: { code: "E2E-RV", name: "E2E rychlé vazby", status: "planned" }, headers: H })).json();
  await page.goto(`/controls/${ctl.id}`);
  const reqs = page.getByTestId("control-requirements");
  await expect(reqs.getByRole("heading", { name: "Požadavky (0)" })).toBeVisible();
  await page.getByTestId("qa-control-requirement").click();
  await page.getByRole("dialog").getByRole("textbox").fill("A.5.1");
  await page.getByTestId("qa-control-requirement-list").getByRole("button").first().click();
  await expect(reqs.getByRole("heading", { name: "Požadavky (1)" })).toBeVisible();
  await page.getByTestId("qa-control-risk").click();
  await page.getByRole("dialog").getByRole("textbox").fill("Ransomware");
  await page.getByTestId("qa-control-risk-list").getByRole("button").first().click();
  const riskLink = page.getByRole("link", { name: /Ransomware/ }).first();
  await expect(riskLink).toBeVisible();
  // stejná vazba je vidět a jde odebrat z detailu rizika
  await riskLink.click();
  const ov = page.getByTestId("risk-overview");
  await expect(ov.getByRole("link", { name: /E2E rychlé vazby/ })).toBeVisible();
  await ov.getByRole("button", { name: "Odebrat vazbu E2E-RV" }).click();
  await expect(ov.getByRole("link", { name: /E2E rychlé vazby/ })).toBeHidden();
  // dodavatel: aktivum z přehledu
  const sup = await (await page.request.post("/api/suppliers", { data: { name: "E2E Rychlé vazby s.r.o." }, headers: H })).json();
  await page.goto(`/suppliers/${sup.id}`);
  await page.getByTestId("qa-supplier-asset").click();
  const first = page.getByTestId("qa-supplier-asset-list").getByRole("button").first();
  const assetName = ((await first.locator("div").first().textContent()) ?? "").trim();
  await first.click();
  await expect(page.getByTestId("supplier-overview").getByRole("link", { name: assetName, exact: true })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("vazby z detailu aktiva a procesu: přidání, zpětné zobrazení, odebrání (v1.151)", async () => {
  const H = { origin: new URL(page.url()).origin };
  const mk = async (u: string, data: object) => (await page.request.post(u, { data, headers: H })).json();
  const a = await mk("/api/assets", { name: "E2E VZ server", assetType: "server" });
  const p = await mk("/api/processes", { name: "E2E VZ proces" });
  await mk("/api/suppliers", { name: "E2E VZ dodavatel" });
  await page.goto(`/assets/${a.id}?tab=governance`);
  const card = page.getByTestId("asset-grc");
  for (const [tid, name] of [["qa-asset-process", "E2E VZ proces"], ["qa-asset-supplier", "E2E VZ dodavatel"], ["qa-asset-control", "E2E rychlé vazby"]] as const) {
    await card.getByTestId(tid).click();
    await page.getByRole("dialog").getByRole("textbox").fill(name);
    await page.getByTestId(`${tid}-list`).getByRole("button", { name: new RegExp(name) }).first().click();
    await expect(card).toContainText(name);
  }
  // proces: záložky v adrese, aktivum a dodavatel vidět z druhé strany
  await card.getByRole("link", { name: /E2E VZ proces/ }).click();
  await page.getByRole("tab", { name: /Aktiva a dokumenty/ }).click();
  await expect(page).toHaveURL(/tab=assets/);
  await expect(page.getByRole("main")).toContainText("E2E VZ server");
  await page.getByRole("tab", { name: "Vazby" }).click();
  const sup = page.getByTestId("process-suppliers");
  await expect(sup).toContainText("Proces zatím nemá navázané dodavatele.");
  await sup.getByTestId("qa-process-supplier").click();
  await page.getByRole("dialog").getByRole("textbox").fill("E2E VZ dodavatel");
  await page.getByTestId("qa-process-supplier-list").getByRole("button").first().click();
  await expect(sup).toContainText("E2E VZ dodavatel");
  await page.reload();
  await expect(page.getByRole("tab", { name: "Vazby" })).toHaveAttribute("aria-selected", "true");
  // odebrání z aktiva se projeví i na opatření
  await page.goto(`/assets/${a.id}?tab=governance`);
  await card.getByRole("button", { name: /^Odebrat vazbu .*E2E rychlé vazby/ }).click();
  await expect(card).not.toContainText("E2E rychlé vazby");
  expect(p.id).toBeTruthy();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("prohlášení o aplikovatelnosti se načte", async () => {
  await page.goto("/controls/soa");
  await expect(page.getByRole("heading", { name: "Prohlášení o aplikovatelnosti", level: 1 })).toBeVisible();
  await expect(page.locator("table").first()).toBeVisible();
});

test("import aktiv z Excelu", async () => {
  await page.goto("/import");
  await page.locator("input[type=file]").setInputFiles("apps/api/test/fixtures/import-aktiva.xlsx");
  await page.getByRole("button", { name: "Načíst náhled" }).click();
  await expect(page.getByText("nové 2")).toBeVisible();
  await expect(page.getByText("s chybou 1")).toBeVisible();
  await page.getByRole("button", { name: "Importovat 2 záznamů" }).click();
  await expect(page.getByText(/Import dokončen: nové 2/)).toBeVisible();
  await page.goto("/assets");
  await expect(page.getByText("Účetní systém Helios")).toBeVisible();
  // útvary a funkční místa (v1.48)
  await page.goto("/import");
  await choose(page.getByRole("combobox").first(), "Útvary a funkční místa");
  await expect(page.getByRole("link", { name: /Šablona/ })).toHaveAttribute("href", /template\/positions/);
});

test("dokumentace: schválení verze, portál a potvrzení seznámení", async () => {
  const call = (path: string, body?: unknown) =>
    page.evaluate(
      async ([path, body]) => {
        const r = await fetch(`/api${path}`, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
        if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
        return r.json();
      },
      [path, body] as const,
    );
  const doc = await call("/policies", { code: "SM-E2E", title: "E2E směrnice o hesle", status: "active", classification: "internal", audience: { all: true } });
  const detail = await call(`/policies/${doc.id}/versions`, { version: "1.0", changeSummary: "První vydání", content: "# Hesla\n\nMinimálně **14 znaků**." });
  const v = detail.versions[0];
  await call(`/policies/${doc.id}/versions/${v.id}/approve`, {});
  await page.goto(`/policies/${doc.id}`);
  await expect(page.getByText("Verze a schvalování")).toBeVisible();
  await page.goto("/docs");
  await page.getByRole("link", { name: /E2E směrnice o hesle/ }).click();
  await expect(page.getByRole("heading", { name: "Hesla" })).toBeVisible();
  await page.getByRole("button", { name: /Potvrzuji seznámení/ }).click();
  await expect(page.getByText(/Seznámení potvrzeno/)).toBeVisible();

  // složky, automatické označení a rezervace k úpravě (check-out / check-in)
  const folders = await call("/policies/folders", { name: "E2E Směrnice ISMS", codePrefix: "E2E" });
  const folder = folders.find((f: { name: string }) => f.name === "E2E Směrnice ISMS");
  const d2 = await call("/policies", { title: "E2E řízení přístupu", folderId: folder.id });
  expect(d2.code).toBe("E2E-001");
  const dv = (await call(`/policies/${d2.id}/versions`, { version: "1.0", content: "Text" })).versions[0];
  await page.goto("/policies");
  await page.getByRole("button", { name: /E2E Směrnice ISMS/ }).click();
  await expect(page.getByRole("link", { name: /E2E řízení přístupu/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /E2E směrnice o hesle/ })).toHaveCount(0);
  // soubor Wordu → tlačítko „Upravit ve Wordu“ (desktopový Office se v testu nespouští)
  await page.evaluate(
    async ([id, vid]) => {
      const fd = new FormData();
      fd.set("file", new Blob(["PK"]), "pristup.docx");
      const r = await fetch(`/api/policies/${id}/versions/${vid}/files`, { method: "POST", body: fd });
      if (!r.ok) throw new Error(`upload ${r.status} ${await r.text()}`);
    },
    [d2.id, dv.id] as const,
  );
  await page.goto(`/policies/${d2.id}`);
  await expect(page.getByRole("button", { name: /Upravit ve Wordu/ })).toBeVisible();
  await page.getByRole("button", { name: /Rezervovat k úpravě/ }).click();
  await expect(page.getByText(/Máte rezervováno k úpravě/)).toBeVisible();
  await page.getByRole("button", { name: /Vrátit po úpravě/ }).click();
  await page.getByRole("button", { name: /Uvolnit bez změny souboru/ }).click();
  await expect(page.getByRole("button", { name: /Rezervovat k úpravě/ })).toBeVisible();
  expect(dv.status).toBe("draft");
  // porovnání verzí – v správě i v portálu
  const v11 = (await call(`/policies/${doc.id}/versions`, { version: "1.1", changeSummary: "Delší hesla", content: "# Hesla\n\nMinimálně **16 znaků** a MFA." })).versions[0];
  await call(`/policies/${doc.id}/versions/${v11.id}/approve`, {});
  await page.goto(`/policies/${doc.id}`);
  await page.getByRole("button", { name: /Porovnat s 1.0/ }).click();
  await expect(page.getByText(/upraveno/)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto(`/docs/${doc.id}`);
  await page.getByRole("button", { name: /Co se změnilo oproti verzi 1.0/ }).click();
  await expect(page.locator("ins").first()).toBeVisible();
  await page.goto("/policies");
  await page.getByRole("tab", { name: "Šablony" }).click();
  await expect(page.getByText("Značky v šabloně")).toBeVisible();
  await page.getByRole("tab", { name: "Skartace" }).click();
  await expect(page.getByText("Skartační lhůty")).toBeVisible();
});

test("dokumentace: hromadný import ze ZIP (náhled, mapování rolí, založení)", async () => {
  const { strToU8, zipSync } = await import("../apps/api/node_modules/fflate/esm/index.mjs");
  const csv = [
    "ID;Název;Druh;Klasifikační stupeň;Gestor;Vlastník procesu;Schvalovatel;Právní vazba;Přezkum;Nadřazený dokument;Verze;Soubor",
    "IMP-POL-01;Politika importu;Bezpečnostní politika;Interní;Manažer importu;;;§ 3;1× ročně;—;1.0;",
    "IMP-SM-01;Směrnice importu;Směrnice;Interní;Manažer importu;;;§ 6;1× ročně;IMP-POL-01;1.0;",
  ].join("\n");
  const zip = zipSync({ "sada/metadata.csv": strToU8(csv), "sada/IMP-POL-01_Politika.txt": strToU8("Text politiky") });
  await page.goto("/policies");
  await page.getByRole("tab", { name: "Hromadný import" }).click();
  await page.locator("input[type=file]").setInputFiles({ name: "sada.zip", mimeType: "application/zip", buffer: Buffer.from(zip) });
  await page.getByRole("button", { name: "Načíst náhled" }).click();
  await expect(page.getByText("založí se 2")).toBeVisible();
  await expect(page.getByText("bez souboru 1")).toBeVisible();
  await expect(page.getByText("Manažer importu")).toBeVisible();
  await page.getByRole("button", { name: "Importovat 2 dokumentů" }).click();
  await expect(page.getByText(/Založeno 2 dokumentů, nahráno 1 souborů, propojeno 1/)).toBeVisible();
  await page.getByRole("link", { name: "IMP-SM-01" }).click();
  await expect(page.getByText("Vazby dokumentu")).toBeVisible();
});

test("zeptej se dokumentace (lokální AI nahrazená testovacím serverem)", async () => {
  // testovací AI server: embedding podle slov + odpověď s citací
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const ch of req) chunks.push(ch as Buffer);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
    res.setHeader("content-type", "application/json");
    if (req.url === "/api/embeddings") {
      const vec = (t: string) => {
        const v = new Array(32).fill(0);
        for (const w of t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 3)) v[[...w.slice(0, 5)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 32, 0)] += 1;
        const n = Math.hypot(...v) || 1;
        return v.map((x) => x / n);
      };
      return res.end(JSON.stringify({ data: body.input.map((t: string, i: number) => ({ index: i, embedding: vec(t) })) }));
    }
    if (req.url === "/api/chat/completions") return res.end(JSON.stringify({ model: "test", choices: [{ message: { content: "Heslo musí mít alespoň 14 znaků [1]." } }] }));
    res.statusCode = 404;
    res.end("{}");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const port = (server.address() as AddressInfo).port;
  try {
    const call = (path: string, body?: unknown, method = body ? "POST" : "GET") =>
      page.evaluate(
        async ([path, body, method]) => {
          const r = await fetch(`/api${path}`, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
          if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
          return r.json();
        },
        [path, body, method] as const,
      );
    await call("/ai/settings", { enabled: true, provider: "openai", baseUrl: `http://127.0.0.1:${port}/api`, model: "test", docQaEnabled: true, embeddingModel: "bge-m3" }, "PATCH");
    await call("/policies/qa/reindex", {});
    for (let i = 0; i < 40; i++) {
      if ((await call("/policies/qa/index")).pending === 0) break;
      await page.waitForTimeout(250);
    }
    await page.goto("/docs");
    await page.getByLabel("Otázka na dokumentaci").fill("Kolik znaků musí mít heslo?");
    await page.getByRole("button", { name: "Zeptat se" }).click();
    await expect(page.getByText(/alespoň 14 znaků/)).toBeVisible();
    await expect(page.getByRole("link", { name: /E2E směrnice o hesle/ }).first()).toBeVisible();
    // jednotný AI vstup na Přehledu: odpověď s citací a odkazem na dokument
    await page.goto("/");
    await page.getByLabel("Dotaz pro AI asistenta").fill("Kolik znaků minimálně mají hesla?");
    await page.getByRole("button", { name: "Zeptat se" }).click();
    await expect(page.getByTestId("ai-answer")).toContainText("alespoň 14 znaků", { timeout: 15_000 });
    await expect(page.getByRole("list", { name: "Zdroje odpovědi" }).getByRole("link", { name: /E2E směrnice o hesle/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Co je po termínu?" })).toBeVisible();
    await call("/ai/settings", { enabled: false, docQaEnabled: false }, "PATCH");
  } finally {
    server.close();
  }
});

test("identity a přístupy: připojení AD, synchronizace, výjimka (testovací LDAP server)", async () => {
  // testovací Active Directory: 2 uživatelé, Domain Admins podle SID
  // @ts-expect-error – ldapjs nemá typy
  const ldap = (await import("ldapjs")).default;
  const BASE = "DC=e2e,DC=local";
  const sid = (rid: number) => {
    const b = Buffer.from([1, 5, 0, 0, 0, 0, 0, 5, 21, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0]);
    b.writeUInt32LE(rid, 24);
    return b;
  };
  const ft = (daysAgo: number) => String((BigInt(Date.now() - daysAgo * 86_400_000) + 11_644_473_600_000n) * 10_000n);
  const groups = [{ dn: `CN=Domain Admins,CN=Users,${BASE}`, attributes: { cn: "Domain Admins", distinguishedName: `CN=Domain Admins,CN=Users,${BASE}`, objectSid: sid(512), memberOf: [] } }];
  const users = [
    { dn: `CN=spravce,OU=IT,${BASE}`, attributes: { sAMAccountName: "spravce", displayName: "Správce domény", userAccountControl: "66048", lastLogonTimestamp: ft(200), pwdLastSet: ft(500), whenCreated: "20200101000000.0Z", memberOf: [`CN=Domain Admins,CN=Users,${BASE}`], objectGUID: Buffer.alloc(16, 1) } },
    { dn: `CN=novak,OU=Lide,${BASE}`, attributes: { sAMAccountName: "novak", displayName: "Jan Novák", userAccountControl: "512", lastLogonTimestamp: ft(3), pwdLastSet: ft(20), whenCreated: "20240101000000.0Z", memberOf: [], objectGUID: Buffer.alloc(16, 2) } },
  ];
  // v1.90: zakázaná stanice – v záložce Počítače, bez nálezů (nemění počty níže)
  const computers = [
    { dn: `CN=PC-E2E,OU=Stanice,${BASE}`, attributes: { cn: "PC-E2E", sAMAccountName: "PC-E2E$", dNSHostName: "pc-e2e.e2e.local", operatingSystem: "Windows 11 Pro", operatingSystemVersion: "10.0 (22631)", userAccountControl: "4098", primaryGroupID: "515", lastLogonTimestamp: ft(400), whenCreated: "20230101000000.0Z", objectGUID: Buffer.alloc(16, 9) } },
  ];
  const server = ldap.createServer();
  server.bind(BASE, (req: any, res: any, next: any) => (req.credentials === "ad-heslo" ? (res.end(), next()) : next(new ldap.InvalidCredentialsError())));
  server.search(BASE, (req: any, res: any, next: any) => {
    res.attributes = res.attributes.map((a: string) => a.toLowerCase());
    const f = req.filter.toString().toLowerCase();
    for (const e of f.includes("objectcategory=computer") ? computers : f.includes("objectclass=group") ? groups : users) res.send({ dn: e.dn, attributes: { ...e.attributes } });
    res.end();
    next();
  });
  const port: number = await new Promise((r) => server.listen(0, "127.0.0.1", () => r(server.address().port)));
  try {
    await page.goto("/identity");
    await expect(page.getByText("Zatím není připojen žádný adresář")).toBeVisible();
    await page.getByRole("button", { name: "Připojit adresář" }).click();
    await page.getByRole("button", { name: "Active Directory" }).click();
    const dlg = page.getByRole("dialog");
    await dlg.getByLabel("Název").fill("Doména E2E");
    await dlg.getByLabel(/Adresa serveru/).fill(`ldap://127.0.0.1:${port}`);
    await dlg.getByLabel(/Base DN/).fill(BASE);
    await dlg.getByLabel(/Účet pro čtení/).fill(`CN=contix,${BASE}`);
    await dlg.getByLabel(/^Heslo/).fill("spatne");
    await dlg.getByRole("button", { name: "Otestovat připojení" }).click();
    await expect(dlg.getByText(/Přihlášení k AD selhalo/)).toBeVisible();
    await dlg.getByLabel(/^Heslo/).fill("ad-heslo");
    await dlg.getByRole("button", { name: "Otestovat připojení" }).click();
    await expect(dlg.getByText(/2 uživatelských účtů/)).toBeVisible();
    await dlg.getByRole("button", { name: "Uložit" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("button", { name: "Synchronizovat" }).click();
    // synchronizace běží na pozadí – v CI pod zátěží trvá déle než výchozích 5 s (v1.144)
    await expect(page.getByText(/Načteno 2 účtů/)).toBeVisible({ timeout: 30_000 });

    await page.getByRole("button", { name: "Přehled" }).click();
    await expect(page.getByText("Kritické nálezy")).toBeVisible();
    // v1.91: objekty v adresáři – aktivní / neaktivní
    await expect(page.getByTestId("inv-acc-active")).toContainText("1");
    await expect(page.getByTestId("inv-acc-inactive")).toContainText("1");
    await page.getByRole("button", { name: /Neaktivní účet/ }).click();
    await expect(page.getByText("Co udělat:")).toBeVisible();
    await page.getByRole("button", { name: "Výjimka" }).click();
    await page.getByRole("dialog").getByLabel(/Odůvodnění/).fill("Nouzový účet v trezoru, kontrola čtvrtletně");
    await page.getByRole("button", { name: "Udělit výjimku" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByLabel("Stav").selectOption("accepted");
    await expect(page.getByText(/Nouzový účet v trezoru/)).toBeVisible();
    // v1.89: počty u filtru, dlaždice pravidel, export a reporty z filtru, hromadná výjimka
    await page.getByLabel("Stav").selectOption("open");
    await page.getByLabel("Pravidlo").selectOption("");
    await expect(page.getByTestId("idn-rule-tiles").getByRole("button").first()).toBeVisible();
    await expect(page.getByTestId("idn-rule-group-accounts")).toContainText("z 2 povolených účtů");
    await expect(page.getByLabel("Pravidlo").locator("option", { hasText: /\(\d+\)$/ }).first()).toBeAttached();
    await expect(page.getByRole("link", { name: "XLSX" })).toHaveAttribute("href", /findings\.xlsx\?status=open/);
    await page.getByRole("button", { name: "Reporty" }).click();
    const reps = page.getByTestId("idn-reports");
    await expect(reps.getByRole("link", { name: "Word" }).first()).toHaveAttribute("href", /reports\/inactive\.docx/);
    const sumUrl = await reps.getByRole("link", { name: "PDF / tisk" }).nth(2).getAttribute("href");
    const sumHtml = await page.request.get(sumUrl!);
    expect(sumHtml.status()).toBe(200);
    expect(await sumHtml.text()).toContain("Souhrn pro vedení");
    await expect(page.getByTestId("idn-report-schedule")).toContainText("Garant modulu není určen");
    await page.keyboard.press("Escape");
    // jen nález s nejnižší závažností – kritické / vysoké zůstanou pro automatický test opatření níže
    await page.locator("tbody input[type=checkbox]").last().check();
    await expect(page.getByText("Vybráno: 1")).toBeVisible();
    await page.getByRole("button", { name: "Hromadná výjimka" }).click();
    await page.getByRole("dialog").getByLabel(/Odůvodnění/).fill("Testovací doména, přezkum v e2e");
    await page.getByRole("dialog").getByRole("button", { name: "Udělit výjimku" }).click();
    await expect(page.getByText(/Výjimka udělena \d+ nálezům/)).toBeVisible();

    await page.getByRole("button", { name: "Přehled" }).click();
    await page.getByTestId("inv-acc-inactive").click();
    await expect(page.getByLabel("Aktivita")).toHaveValue("inactive");
    await expect(page.getByText("Jan Novák")).toHaveCount(0);
    await page.getByRole("button", { name: "Účty", exact: true }).click();
    await page.getByText("spravce").first().click();
    await expect(page.getByRole("dialog").getByText("Domain Admins").first()).toBeVisible();
    await page.getByRole("button", { name: "Zavřít" }).click();
    // v1.90: počítače z AD – inventář a založení aktiva
    await page.getByRole("button", { name: "Počítače", exact: true }).click();
    await expect(page.getByTestId("pc-table")).toContainText("PC-E2E");
    await expect(page.getByTestId("pc-table")).toContainText("bez aktiva");
    await page.getByTestId("pc-table").getByLabel("PC-E2E").check();
    await page.getByTestId("pc-create-assets").click();
    await expect(page.getByText("Založeno aktiv: 1, spárováno s existujícími: 0.")).toBeVisible();
    await expect(page.getByTestId("pc-table").getByRole("link", { name: "PC-E2E" })).toBeVisible();

    // toxické kombinace – formulář pravidla se otevře se seznamem skupin
    await page.getByRole("button", { name: "Toxické kombinace" }).click();
    await page.getByRole("button", { name: "Nové pravidlo" }).click();
    await expect(page.getByRole("dialog").getByText("Strana A")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Zrušit" }).click();

    // přezkum přístupů: recenzent = funkční místo administrátora
    const me = await page.evaluate(async () => (await (await fetch("/api/auth/me")).json()).user.id as string);
    await page.evaluate(async (uid) => {
      const post = (u: string, b: unknown) => fetch(u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
      const unit = await post("/api/org/units", { name: "IT E2E" });
      await post("/api/org/positions", { orgUnitId: unit.id, name: "Vlastník AD", holderIds: [uid] });
    }, me);
    await page.reload();
    await page.getByRole("button", { name: "Přezkum přístupů" }).click();
    await page.getByRole("button", { name: "Nový přezkum přístupů" }).click();
    const rd = page.getByRole("dialog");
    await choose(rd.getByLabel("Recenzent (funkční místo)"), "Vlastník AD (Administrátor)");
    await rd.getByRole("button", { name: "Zahájit přezkum" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("link", { name: /Přezkum privilegovaných účtů/ }).click();
    await expect(page.getByRole("cell", { name: /spravce/ })).toBeVisible();
    await page.getByRole("button", { name: "Odebrat" }).click();
    await page.getByRole("dialog").getByLabel(/Co odebrat/).fill("Odebrat ze skupiny Domain Admins");
    await page.getByRole("dialog").getByRole("button", { name: "Odebrat" }).click();
    await expect(page.getByText("čeká na provedení v adresáři")).toBeVisible();
      await page.getByRole("button", { name: "Uzavřít přezkum" }).click();
    await expect(page.getByText(/^Uzavřeno/)).toBeVisible();

    // automatický test opatření z kontroly účtů
    await page.evaluate(() => fetch("/api/controls", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "E2E řízení přístupu", status: "implemented" }) }));
    await page.goto("/identity/automations");
    await page.getByRole("button", { name: "Automatický test opatření" }).click();
    await choose(page.getByRole("dialog").getByRole("combobox").first(), "E2E řízení přístupu");
    await page.getByRole("dialog").getByRole("button", { name: "Uložit" }).click();
    await page.getByRole("button", { name: "Spustit nyní" }).click();
    await expect(page.getByText(/^neúčinné$/)).toBeVisible();
  } finally {
    server.close();
  }
});

test("všechny položky menu se otevřou bez chyby", async () => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Přehled", exact: true })).toBeVisible();
  await expect(page.getByTestId("today-card")).toContainText("Dnes pro vás");
  // řídicí panel pro vedení (v1.38)
  await page.goto("/management");
  await expect(page.getByTestId("executive-panel")).toContainText("Stav kybernetické bezpečnosti");
  await expect(page.getByTestId("mgmt-scorecard")).toBeVisible();
  await expect(page.getByTestId("lamp-ok")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/management.png`, fullPage: true });
  const links = await page.locator("aside nav a").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!).filter(Boolean));
  expect(links.length).toBeGreaterThan(10);
  for (const href of links) {
    await page.goto(href);
    await expect(page.locator("main h1").first(), `stránka ${href}`).toBeVisible();
    await expect(page.getByText("API není dostupné")).toHaveCount(0);
  }
  expect(errors, errors.join("\n")).toEqual([]);
});

test("legislativa: předpis EU z EUR-Lex (náhradní CELLAR)", async () => {
  const doc = `<html><body><div class="eli-container"><div class="eli-subdivision" id="art_21"><p class="oj-ti-art">Článek 21</p><div class="eli-title" id="art_21.tit_1"><p class="oj-sti-art">Opatření k řízení kybernetických bezpečnostních rizik</p></div>
<div id="021.001"><p class="oj-normal">1. Členské státy zajistí, aby základní a důležité subjekty přijaly vhodná a přiměřená technická, provozní a organizační opatření.</p></div>
<div id="021.002"><p class="oj-normal">2. Opatření zahrnují alespoň:</p><table><tbody><tr><td><p>a)</p></td><td><p>politiku analýzy rizik a politiku bezpečnosti informačních systémů;</p></td></tr></tbody></table><table><tbody><tr><td><p>b)</p></td><td><p>řešení incidentů;</p></td></tr></tbody></table></div></div>
<div class="eli-subdivision" id="art_23"><p class="oj-ti-art">Článek 23</p><div class="eli-title" id="art_23.tit_1"><p class="oj-sti-art">Oznamovací povinnosti</p></div><div id="023.001"><p class="oj-normal">1. Každý členský stát zajistí, aby základní a důležité subjekty bez zbytečného odkladu oznámily významný incident.</p></div></div></div></body></html>`;
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const ch of req) chunks.push(ch as Buffer);
    if (req.url === "/sparql") {
      const q = new URLSearchParams(Buffer.concat(chunks).toString()).get("query") ?? "";
      const lit = (value: string) => ({ type: "literal", value });
      res.setHeader("content-type", "application/sparql-results+json");
      const rows = q.includes('"32022L2555"') ? [{ c: lit("32022L2555"), d: lit("2022-12-14"), force: lit("1"), eov: lit("9999-12-31"), title: lit("Směrnice (EU) 2022/2555"), i: { type: "uri", value: `http://127.0.0.1:${CELLAR_PORT}/doc/nis2` } }] : [];
      return res.end(JSON.stringify({ results: { bindings: rows } }));
    }
    if (req.url === "/doc/nis2") return res.setHeader("content-type", "application/xhtml+xml"), res.end(doc);
    res.statusCode = 404;
    res.end();
  });
  await new Promise<void>((r) => server.listen(CELLAR_PORT, "127.0.0.1", r));
  try {
    await page.goto("/legislation");
    await page.getByRole("button", { name: "Přidat předpis" }).click();
    const dlg = page.getByRole("dialog");
    await dlg.getByRole("button", { name: "Předpisy EU" }).click();
    await dlg.getByRole("button", { name: /NIS2 – \(EU\) 2022\/2555/ }).click();
    await expect(dlg.getByLabel("Číslo CELEX, odkaz z EUR-Lex nebo ELI")).toHaveValue("32022L2555");
    await dlg.getByRole("button", { name: "Sledovat" }).click();
    await expect(dlg).toHaveCount(0);
    await page.getByRole("link", { name: "NIS2 – (EU) 2022/2555" }).click();
    await expect(page.getByRole("link", { name: /EUR-Lex/ })).toHaveAttribute("href", "https://eur-lex.europa.eu/legal-content/CS/ALL/?uri=CELEX:32022L2555");
    await expect(page.getByText("původní znění (Úř. věst. EU)").first()).toBeVisible();
    await expect(page.getByText("Čl. 21 odst. 2").first()).toBeVisible();
    await expect(page.getByText("b) řešení incidentů;").first()).toBeVisible();
  } finally {
    server.close();
  }
  expect(errors, errors.join("\n")).toEqual([]);
});

test("dodavatel: bezpečnostní dotazník – odkaz, vyplnění dodavatelem bez přihlášení, vyhodnocení", async ({ browser }) => {
  const sup = await (await page.request.post("/api/suppliers", { data: { name: "E2E Cloud s.r.o.", significant: true }, headers: { origin: new URL(page.url()).origin } })).json();
  await page.goto(`/suppliers/${sup.id}?tab=contracts`);
  await page.getByRole("button", { name: "Poslat dotazník" }).click();
  const dlg = page.getByRole("dialog", { name: "Poslat bezpečnostní dotazník" });
  await dlg.getByLabel("Rozsah dotazníku").selectOption("cz410");
  await dlg.getByRole("button", { name: "Vytvořit odkaz" }).click();
  const link = await page.getByRole("dialog", { name: "Odkaz pro dodavatele" }).getByLabel("Odkaz pro dodavatele").inputValue();
  expect(link).toMatch(/\/q\/[A-Za-z0-9_-]{30,}$/);
  await page.getByRole("dialog", { name: "Odkaz pro dodavatele" }).getByRole("button", { name: "Zavřít" }).last().click();
  await expect(page.getByText("Čeká na dodavatele")).toBeVisible();

  // dodavatel – nový kontext bez přihlášení
  const ctx = await browser.newContext();
  const sp = await ctx.newPage();
  const spErrors: string[] = [];
  sp.on("pageerror", (e) => spErrors.push(e.message));
  sp.on("dialog", (d) => d.accept());
  await sp.goto(new URL(link).pathname);
  await expect(sp.getByRole("heading", { name: "Bezpečnostní dotazník pro dodavatele" })).toBeVisible();
  await expect(sp.getByText("E2E Cloud s.r.o.")).toBeVisible();
  const groups = sp.getByRole("radiogroup");
  const n = await groups.count();
  expect(n).toBeGreaterThan(15);
  for (let i = 0; i < n; i++) await groups.nth(i).getByText(i === 0 ? "Ne" : "Ano", { exact: true }).click();
  // příloha k první otázce
  await sp.locator('input[type="file"]').first().setInputFiles({ name: "certifikat.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 e2e") });
  await expect(sp.getByText("certifikat.pdf")).toBeVisible();
  // certifikát pracovníka dodavatele s dokladem (v1.110)
  await sp.getByTestId("pq-cert-add").click();
  await sp.getByLabel("Jméno pracovníka").fill("Jan Technik");
  await sp.getByLabel("Název certifikátu / školení").fill("CCNA");
  await sp.getByLabel("Platné do").fill("2028-01-10");
  await sp.getByTestId("pq-cert-0").locator('input[type="file"]').setInputFiles({ name: "ccna.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 ccna") });
  await expect(sp.getByTestId("pq-cert-0")).toContainText("ccna.pdf");
  await sp.getByLabel("Jméno a příjmení").fill("Eva Dodavatelová");
  await sp.getByLabel("E-mail").fill("eva@e2e-cloud.test");
  await sp.getByRole("button", { name: "Uložit rozpracované" }).click();
  await expect(sp.getByText("Uloženo.")).toBeVisible();
  await sp.getByRole("button", { name: "Odevzdat dotazník" }).click();
  await expect(sp.getByText(/Děkujeme, dotazník byl odevzdán/)).toBeVisible();
  expect(spErrors).toEqual([]);
  await ctx.close();

  // vyhodnocení u dodavatele
  await page.reload();
  await expect(page.getByText("Vyplněno – k vyhodnocení")).toBeVisible();
  await page.getByRole("button", { name: /^Bezpečnostní dotazník/ }).click();
  const det = page.getByRole("dialog");
  await expect(det.getByText("Vysoké").first()).toBeVisible(); // klíčová odpověď „ne“
  await expect(det.getByRole("link", { name: "certifikat.pdf" })).toHaveCount(1);
  await expect(det.getByTestId("sq-staff-certs")).toContainText("Jan Technik – CCNA");
  await det.getByRole("button", { name: "Vyhodnotit" }).click();
  await expect(det.getByText(/^Vyhodnotil\(a\)/)).toBeVisible();
  await det.getByRole("button", { name: "Založit riziko dodavatele" }).click();
  await det.getByRole("link", { name: "Otevřít riziko založené z dotazníku" }).click();
  await expect(page.getByRole("heading", { name: /Nedostatky v zabezpečení dodavatele E2E Cloud/ })).toBeVisible();
  // trendy na přehledu
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Vývoj ukazatelů" })).toBeVisible();
  // formát grafu (v1.39): typ, období, export CSV, pamatuje si prohlížeč
  const tc = page.getByTestId("trends-dashboard");
  await tc.getByRole("button", { name: "Sloupce" }).click();
  await expect(tc.getByRole("button", { name: "Sloupce" })).toHaveAttribute("aria-pressed", "true");
  await tc.getByLabel("Období grafu").selectOption("24");
  await expect(tc).toContainText("24");
  const dl = page.waitForEvent("download");
  await tc.getByRole("button", { name: "Export" }).click();
  await page.getByRole("menuitem", { name: "Data (CSV)" }).click();
  expect((await dl).suggestedFilename()).toMatch(/\.csv$/);
  await page.reload();
  await expect(page.getByTestId("trends-dashboard").getByRole("button", { name: "Sloupce" })).toHaveAttribute("aria-pressed", "true");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("akce a úkoly: úkol u dodavatele, jednotný přehled, splnění", async () => {
  const sup = await (await page.request.post("/api/suppliers", { data: { name: "E2E Úkoly a.s." }, headers: { origin: new URL(page.url()).origin } })).json();
  await page.goto(`/suppliers/${sup.id}?tab=links`);
  await page.getByRole("button", { name: "Přidat úkol" }).click();
  const dlg = page.getByRole("dialog", { name: "Nový úkol" });
  await dlg.getByLabel("Co je potřeba udělat").fill("E2E doplnit SLA do smlouvy");
  await dlg.getByLabel("Termín").fill("2020-01-15");
  await dlg.getByRole("button", { name: "Založit úkol" }).click();
  await expect(page.getByRole("button", { name: /E2E doplnit SLA do smlouvy/ })).toBeVisible();
  await page.goto("/actions");
  await expect(page.getByRole("heading", { name: "Akce a úkoly" })).toBeVisible();
  const row = page.getByRole("row", { name: /E2E doplnit SLA do smlouvy/ });
  await expect(row).toContainText("Dodavatel: E2E Úkoly a.s.");
  await expect(row).toContainText("po termínu");
  await row.getByRole("button", { name: "E2E doplnit SLA do smlouvy" }).click();
  const det = page.getByRole("dialog", { name: /E2E doplnit SLA do smlouvy/ });
  await det.getByRole("combobox", { name: /^Stav/ }).selectOption("done");
  await det.getByLabel("Jak bylo splněno").fill("Dodatek podepsán");
  await det.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByRole("row", { name: /E2E doplnit SLA do smlouvy/ })).toHaveCount(0);
  await page.getByRole("combobox", { name: "Stav", exact: true }).selectOption("done");
  await expect(page.getByRole("row", { name: /E2E doplnit SLA do smlouvy/ })).toContainText("Splněno");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("moje práce a funkční místo: hromadné změny úkolů, předání odpovědnosti (v1.10)", async () => {
  const H = { origin: new URL(page.url()).origin };
  const post = async (url: string, data: unknown) => (await page.request.post(url, { data, headers: H })).json();
  const unit = await post("/api/org/units", { name: "E2E Útvar předání" });
  const pA = await post("/api/org/positions", { orgUnitId: unit.id, name: "E2E Odcházející" });
  await post("/api/org/positions", { orgUnitId: unit.id, name: "E2E Nástupce" });
  for (const n of [1, 2]) await post("/api/actions/tasks", { title: `E2E hromadný úkol ${n}`, ownerPositionId: pA.id, dueDate: "2031-01-0" + n });
  // hromadná změna stavu v přehledu akcí
  await page.goto("/actions");
  await page.getByPlaceholder(/Hledat/).first().fill("E2E hromadný");
  await expect(page.getByRole("row", { name: /E2E hromadný úkol/ })).toHaveCount(2);
  await page.getByRole("checkbox", { name: "Vybrat všechny úkoly" }).check();
  await expect(page.getByTestId("bulk-bar")).toContainText("Vybráno: 2");
  await page.getByTestId("bulk-bar").getByRole("button", { name: "Rozpracováno" }).click();
  await expect(page.getByText("Upraveno 2 úkolů.")).toBeVisible();
  await expect(page.getByRole("row", { name: /E2E hromadný úkol 1/ })).toContainText("Rozpracováno");
  // Moje práce – záložky
  await page.goto("/my");
  await expect(page.getByRole("heading", { name: "Moje práce" })).toBeVisible();
  // fronta (v1.37): filtry a skupiny podle naléhavosti
  await expect(page.getByRole("heading", { name: "Fronta" })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/my-queue.png`, fullPage: true });
  await expect(page.getByRole("group", { name: "Filtry fronty" }).getByRole("button", { name: /^Vše/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("tab", { name: "Moje úkoly a akce" }).click();
  await expect(page).toHaveURL(/tab=actions/);
  // funkční místo: vše, co vlastní, a předání
  await page.goto(`/organization/positions/${pA.id}`);
  await expect(page.getByRole("heading", { name: "E2E Odcházející" })).toBeVisible();
  await expect(page.getByTestId("position-usage")).toContainText("Úkoly (2)");
  await page.getByRole("button", { name: "Předat odpovědnost" }).click();
  const dlg = page.getByRole("dialog", { name: "Předat odpovědnost" });
  await choose(dlg.getByRole("combobox", { name: "Cílové funkční místo" }), "E2E Nástupce (neobsazeno)");
  await dlg.getByRole("button", { name: /^Předat \d+/ }).click();
  await expect(page.getByText("Předáno 2 položek.")).toBeVisible();
  await expect(page.getByText("Toto funkční místo zatím nic nevlastní.")).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("výjimky: kompenzační opatření a zpětná vazba u opatření (v1.11)", async () => {
  const H = { origin: new URL(page.url()).origin };
  const ctl = await (await page.request.post("/api/controls", { data: { code: "E2E-KOMP", name: "E2E kompenzační opatření", status: "implemented" }, headers: H })).json();
  const ex = await (await page.request.get("/api/exceptions")).json();
  const e = (ex.items as any[]).find((x) => x.canEdit && x.companyId === ctl.companyId);
  test.skip(!e, "žádná upravitelná výjimka");
  await page.goto("/exceptions");
  await expect(page.getByRole("columnheader", { name: "Kompenzační opatření" })).toBeVisible();
  await page.getByRole("button", { name: `Upravit kompenzační opatření: ${e.title}` }).click();
  const dlg = page.getByRole("dialog", { name: "Kompenzační opatření" });
  await choose(dlg.getByRole("combobox").first(), "E2E-KOMP E2E kompenzační opatření");
  await dlg.getByLabel(/Poznámka/).fill("Snižuje dopad");
  await dlg.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByText("Kompenzační opatření uložena.")).toBeVisible();
  await expect(page.getByRole("link", { name: "E2E-KOMP" })).toBeVisible();
  await page.goto(`/controls/${ctl.id}?tab=links`);
  await expect(page.getByText("Výjimky, které opatření kompenzuje")).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("automatické důkazy: externí kontrola s tokenem a výsledek ze skriptu (v1.13)", async () => {
  const H = { origin: new URL(page.url()).origin };
  const ctl = await (await page.request.post("/api/controls", { data: { code: "E2E-ZAL", name: "E2E zálohování", status: "implemented" }, headers: H })).json();
  await page.request.post("/api/monitors", { data: { controlId: ctl.id, kind: "external_check", name: "E2E noční záloha" }, headers: H });
  await page.goto("/controls/monitoring");
  const row = page.getByRole("row", { name: /E2E noční záloha/ });
  await expect(row.getByRole("button", { name: "Spustit teď" })).toHaveCount(0);
  await row.getByRole("button", { name: "Upravit" }).click();
  const dlg = page.getByRole("dialog", { name: "Upravit monitor" });
  await dlg.getByRole("button", { name: "Vydat token" }).click();
  const curl = await dlg.getByTestId("mon-token").locator("pre").innerText();
  expect(curl).toContain("/api/public/monitors/result");
  const token = /Bearer (cxm_[A-Za-z0-9_-]+)/.exec(curl)![1]!;
  await page.keyboard.press("Escape");
  // skript: bez cookies, jen token
  // samostatný kontext Playwrightu (ne fetch z Node): v kontejneru CI poslouchá preview jen na ::1 a Node fetch zkusí 127.0.0.1
  const script = await request.newContext({ baseURL: H.origin });
  const res = await script.post("/api/public/monitors/result", { headers: { authorization: `Bearer ${token}` }, data: { result: "pass", summary: "E2E záloha OK" } });
  expect(res.status()).toBe(201);
  await script.dispose();
  await page.reload();
  await expect(page.getByRole("row", { name: /E2E noční záloha/ })).toContainText("E2E záloha OK");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("ladění pravidel Wazuh: ruční návrh výjimky, simulace, XML (v1.14)", async () => {
  await page.goto("/soc/rules");
  const card = page.getByTestId("tuning");
  await expect(card).toContainText("Návrhy úprav pravidel Wazuh");
  await card.getByRole("button", { name: "Nový návrh úpravy" }).click();
  const dlg = page.getByRole("dialog", { name: "Nový návrh úpravy" });
  await dlg.getByLabel("Číslo pravidla Wazuh").fill("5710");
  await dlg.getByLabel("Hodnota").fill("192.0.2.10");
  await dlg.getByLabel("Zdůvodnění").fill("Interní skener zranitelností");
  await dlg.getByRole("button", { name: "Založit návrh" }).click();
  const item = card.getByTestId("tuning-item").first();
  await expect(item).toContainText("data.srcip = 192.0.2.10");
  await expect(item).toContainText("Bez simulace");
  await item.getByRole("button", { name: /Simulovat/ }).click();
  await expect(item.getByTestId("tuning-sim")).toContainText("Simulace");
  await item.getByRole("button", { name: "Zobrazit pravidlo (XML)" }).click();
  await expect(item.locator("pre")).toContainText("<srcip>192.0.2.10</srcip>");
  await expect(item).toContainText("Schválit musí jiný člověk");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("SOC: ruční alert, převzetí, playbook, ATT&CK, eskalace na incident", async () => {
  await page.goto("/soc");
  await expect(page.getByRole("heading", { name: "SOC – bezpečnostní alerty" })).toBeVisible();
  // v1.148: pás taktik je na záložce Pokrytí ATT&CK (ověřeno níže), ne nad frontou
  await expect(page.getByRole("button", { name: /Získání přihlašovacích údajů/ })).toBeHidden();
  await page.getByRole("button", { name: "Ruční alert" }).click();
  const dlg = page.getByRole("dialog", { name: "Ruční alert" });
  await dlg.getByLabel("Název", { exact: true }).fill("E2E hádání hesel na VPN");
  await dlg.getByLabel("Závažnost").selectOption("high");
  await dlg.getByLabel("Techniky MITRE ATT&CK").fill("T1110, X9");
  await expect(dlg.getByText("Neplatné ID techniky: X9")).toBeVisible();
  await dlg.getByLabel("Techniky MITRE ATT&CK").fill("T1110");
  await dlg.getByRole("button", { name: "Založit alert" }).click();
  await expect(page.getByRole("heading", { name: "E2E hádání hesel na VPN" })).toBeVisible();
  await expect(page.getByRole("link", { name: "T1110" })).toHaveAttribute("href", "https://attack.mitre.org/techniques/T1110/");
  await expect(page.getByRole("combobox", { name: "Playbook" })).toHaveValue("brute_force");
  await page.getByRole("button", { name: "Převzít" }).click();
  await expect(page.getByText("V řešení").first()).toBeVisible();
  await page.getByRole("button", { name: /^1\. Ověřit zdrojové IP/ }).click();
  await expect(page.getByText("Splněno 1 z 6 kroků")).toBeVisible();
  await page.getByLabel("Přidat poznámku").fill("Zdroj 203.0.113.7, bez úspěšného přihlášení.");
  await page.getByRole("button", { name: "Přidat poznámku" }).click();
  await expect(page.getByText("Zdroj 203.0.113.7, bez úspěšného přihlášení.")).toBeVisible();
  await page.getByRole("button", { name: "Eskalovat na incident" }).click();
  await page.getByRole("dialog", { name: "Eskalovat na incident" }).getByRole("button", { name: "Eskalovat" }).click();
  await expect(page.getByText("Eskalováno").first()).toBeVisible();
  await page.getByRole("link", { name: "E2E hádání hesel na VPN" }).click();
  await expect(page.getByRole("heading", { name: "E2E hádání hesel na VPN" })).toBeVisible();
  // incident × SOC: podklady, doplnění do formuláře a záznam o zvládání
  const isoc = page.getByTestId("incident-soc");
  await expect(isoc).toContainText("E2E hádání hesel na VPN");
  await isoc.getByRole("button", { name: "Doplnit ze SOC" }).click();
  const dd = page.getByRole("dialog", { name: "Doplnit záznam ze SOC" });
  await expect(dd.getByTestId("incident-soc-draft")).toContainText("Alerty SOC");
  await dd.getByRole("button", { name: "Převzít do formuláře" }).click();
  await page.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByText("Uloženo").first()).toBeVisible();
  const rec = await page.request.get(await page.getByRole("link", { name: /Záznam o zvládání/ }).first().getAttribute("href") ?? "");
  expect(await rec.text()).toContain("Detekce (SOC)");
  await page.goto("/soc");
  await page.getByRole("combobox", { name: "Stav" }).selectOption("accepted");
  await expect(page.getByRole("row", { name: /E2E hádání hesel na VPN/ })).toContainText("T1110");
  // pokrytí MITRE ATT&CK (v1.143): technika z alertu je zachycená, detail ukáže alerty a playbook
  await page.getByRole("tab", { name: "Pokrytí ATT&CK" }).click();
  await expect(page).toHaveURL(/\/soc\/coverage/);
  const cov = page.getByTestId("soc-coverage");
  await cov.getByRole("button", { name: /T1110 Brute Force/ }).click();
  await expect(cov.getByTestId("soc-coverage-detail")).toContainText("Zachyceno detekcí");
  await expect(cov.getByTestId("soc-coverage-detail")).toContainText("Pravidla SIEM");
  await expect(cov.getByTestId("soc-coverage-rules")).toBeVisible();
  await expect(cov.getByTestId("soc-coverage-mitigations")).toContainText("M1032 Multi-factor Authentication");
  await expect(cov.getByTestId("soc-coverage-mitigations")).toContainText("D3-MFA");
  // v1.148: záložky ve skupinách; taktiky za 30 dní jsou u pokrytí a kliknutí otevře filtrovanou frontu
  for (const g of ["Provoz", "Detekce", "Výkonnost"]) await expect(page.locator(`[data-tab-group="${g}"]`)).toBeVisible();
  await page.locator('button[title^="TA0006 "]').click();
  await expect(page.getByRole("tab", { name: "Fronta alertů" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("soc-tactic-filter")).toBeVisible();
  await page.getByTestId("soc-tactic-filter").getByRole("button", { name: "Zrušit filtr" }).click();
  await expect(page.getByTestId("soc-tactic-filter")).toBeHidden();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("SOC II: případ z vybraných alertů, lhůty, potlačení, ladění pravidel, nastavení", async () => {
  const origin = { origin: new URL(page.url()).origin };
  for (const title of ["E2E podezřelé přihlášení z VPN", "E2E nový administrátorský účet"])
    await page.request.post("/api/soc/alerts", { data: { title, severity: "high", mitreIds: title.includes("VPN") ? ["T1078"] : ["T1136"] }, headers: origin });
  await page.goto("/soc");
  await expect(page.getByRole("tab", { name: "Fronta alertů" })).toHaveAttribute("aria-selected", "true");
  const row = page.getByRole("row", { name: /E2E podezřelé přihlášení z VPN/ });
  await expect(row).toContainText("Převzetí");
  await page.getByRole("checkbox", { name: "Vybrat alert E2E podezřelé přihlášení z VPN" }).check();
  await page.getByRole("checkbox", { name: "Vybrat alert E2E nový administrátorský účet" }).check();
  await page.getByRole("button", { name: "Do případu (2)" }).click();
  const dlg = page.getByRole("dialog", { name: "Nový případ" });
  await dlg.getByLabel("Název", { exact: true }).fill("E2E zneužití účtu");
  await dlg.getByRole("button", { name: "Založit případ" }).click();
  await expect(page.getByRole("heading", { name: /SOC-\d+ E2E zneužití účtu/ })).toBeVisible();
  await expect(page.getByText("Ruční případ")).toBeVisible();
  await page.getByRole("button", { name: "Převzít" }).click();
  await expect(page.getByRole("combobox", { name: "Analytik" })).not.toHaveValue("");
  await page.getByRole("link", { name: "Zpět na případy" }).click();
  await expect(page.getByRole("tab", { name: "Případy" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("row", { name: /E2E zneužití účtu/ })).toContainText("2 otevřené / 2");
  // potlačení
  await page.getByRole("tab", { name: "Potlačení" }).click();
  await page.getByRole("button", { name: "Nové potlačení" }).click();
  const sup = page.getByRole("dialog", { name: "Nové potlačení" });
  await sup.getByLabel("Pravidlo Wazuh (ID)").fill("550");
  await sup.getByLabel("Zdůvodnění").fill("E2E plánovaná změna souborů při aktualizaci");
  await sup.getByRole("button", { name: "Potlačit" }).click();
  const srow = page.getByRole("row", { name: /E2E plánovaná změna souborů/ });
  await expect(srow).toContainText("Platné");
  await srow.getByRole("button", { name: "Zrušit" }).click();
  await expect(page.getByRole("row", { name: /E2E plánovaná změna souborů/ })).toHaveCount(0);
  // ladění pravidel a nastavení lhůt
  await page.getByRole("tab", { name: "Ladění pravidel" }).click();
  await expect(page.getByRole("combobox", { name: "Období" })).toBeVisible();
  await page.getByRole("button", { name: "Lhůty a korelace" }).click();
  const st = page.getByRole("dialog", { name: "Lhůty a korelace" });
  await expect(st.getByLabel("Převzetí (minuty) – Kritická")).toHaveValue("15");
  await st.getByLabel("Převzetí (minuty) – Kritická").fill("10");
  await st.getByRole("button", { name: "Uložit" }).click();
  await expect(st).toHaveCount(0);
  expect((await (await page.request.get("/api/soc/settings")).json()).ackMinutes.critical).toBe(10);
  // SOC III: kapitola ve zprávě pro vedení a signály u rizika
  await page.goto("/management");
  await expect(page.getByRole("heading", { name: "Bezpečnostní monitoring (SOC)" })).toBeVisible();
  await page.goto("/risks");
  await page.locator("table a[href^='/risks/']").first().click();
  await page.getByRole("tab", { name: "Vazby" }).click();
  await expect(page.getByRole("heading", { name: "Signály SOC" })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Incident: AI posouzení významnosti a návrh textů hlášení (v1.134)", async () => {
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const ch of req) body += ch;
    res.setHeader("content-type", "application/json");
    if (req.url === "/api/chat/completions") {
      const content = body.includes('\\"significance\\": {\\"inScope\\"')
        ? '{"summary":"E2E výpadek nad tolerancí.","significance":{"toleranceExceeded":true,"significanceAreas":["operational"]}}'
        : '{"summary":"E2E chybí údaje o dopadu.","containment":"E2E izolace serveru a obnova ze zálohy."}';
      return res.end(JSON.stringify({ model: "test", choices: [{ message: { content } }] }));
    }
    res.statusCode = 404;
    res.end("{}");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const port = (server.address() as AddressInfo).port;
  const origin = { origin: new URL(page.url()).origin };
  try {
    await page.request.patch("/api/ai/settings", { data: { enabled: true, provider: "openai", baseUrl: `http://127.0.0.1:${port}/api`, model: "test" }, headers: origin });
    const inc = await (await page.request.post("/api/incidents", { data: { title: "E2E výpadek portálu", description: "Portál nedostupný 10 hodin.", kind: "incident", downtimeHours: 10, detectedAt: new Date().toISOString() }, headers: origin })).json();
    await page.goto(`/incidents/${inc.id}`);
    const sig = page.getByTestId("ai-panel-incident_significance");
    await sig.getByRole("button", { name: "Navrhnout" }).click();
    await expect(sig.getByText("E2E výpadek nad tolerancí.")).toBeVisible();
    await sig.getByRole("button", { name: /Přijmout vybrané/ }).click();
    await expect(sig.getByText("Přijato").first()).toBeVisible();
    const rep = page.getByTestId("ai-panel-incident_report_draft");
    await rep.getByRole("button", { name: "Navrhnout" }).click();
    await expect(rep.getByText("E2E izolace serveru a obnova ze zálohy.")).toBeVisible();
    await rep.getByRole("button", { name: /Přijmout vybrané/ }).click();
    await expect(rep.getByText("Přijato").first()).toBeVisible();
    const fresh = await (await page.request.get(`/api/incidents/${inc.id}`)).json();
    expect(fresh).toMatchObject({ toleranceExceeded: true, significant: true, containment: "E2E izolace serveru a obnova ze zálohy." });
  } finally {
    await page.request.patch("/api/ai/settings", { data: { enabled: false }, headers: origin });
    server.close();
  }
  expect(errors, errors.join("\n")).toEqual([]);
});

test("SOC: návrh seskupení alertů → založení případu (v1.135)", async () => {
  const origin = { origin: new URL(page.url()).origin };
  await page.request.put("/api/soc/settings", { data: { autoCases: false }, headers: origin });
  try {
    const asset = await (await page.request.post("/api/assets", { data: { name: "E2E-GRP-SRV", assetType: "server" }, headers: origin })).json();
    for (const title of ["E2E GRP podezřelé přihlášení", "E2E GRP nový proces"]) await page.request.post("/api/soc/alerts", { data: { title, severity: "high", assetId: asset.id }, headers: origin });
    // stará adresa záložky (?tab=) se přesměruje na podstránku (v1.139)
    await page.goto("/soc?tab=cases");
    await expect(page).toHaveURL(/\/soc\/cases$/);
    const card = page.getByTestId("soc-groupings");
    const row = card.getByRole("listitem").filter({ hasText: "Stejný hostitel: E2E-GRP-SRV" });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Zobrazit alerty" }).click();
    await expect(row.getByText("E2E GRP nový proces")).toBeVisible();
    await row.getByRole("button", { name: "Založit případ" }).click();
    await expect(page).toHaveURL(/\/soc\/cases\//);
    await expect(page.getByText("Stejný hostitel: E2E-GRP-SRV").first()).toBeVisible();
  } finally {
    await page.request.put("/api/soc/settings", { data: { autoCases: true }, headers: origin });
  }
  expect(errors, errors.join("\n")).toEqual([]);
});

test("SOC: denní předávka směny – nastavení a náhled (v1.136)", async () => {
  const origin = { origin: new URL(page.url()).origin };
  await page.goto("/soc/response");
  await page.getByLabel("Denní předávka směny").selectOption("7");
  await page.getByRole("button", { name: "Uložit" }).click();
  await expect.poll(async () => (await (await page.request.get("/api/soc/response/settings")).json()).handoverHour).toBe(7);
  await page.getByRole("button", { name: "Náhled předávky" }).click();
  const pv = page.getByTestId("soc-handover-preview");
  await expect(pv).toContainText("Nové alerty za 24 h");
  await expect(pv).toContainText("Doporučené kroky pro další směnu");
  await page.request.put("/api/soc/response/settings", { data: { handoverHour: null }, headers: origin });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Odkazy: podstránky záložek, přesměrování starých adres, odkaz na ohlášení NÚKIB (v1.139)", async () => {
  await page.goto("/soc/cases");
  await expect(page.getByTestId("breadcrumbs")).toContainText("Případy");
  await page.getByRole("tab", { name: "Zdroje" }).click();
  await expect(page).toHaveURL(/\/soc\/sources$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/soc\/cases$/);
  await page.goto("/incidents/report");
  await expect(page).toHaveURL(/\/incidents\/new$/);
  await page.goto("/awareness?tab=certs");
  await expect(page).toHaveURL(/\/awareness\/certs$/);
  const cos = (await (await page.request.get("/api/companies")).json()) as { id: string; pack: string }[];
  const co = cos.find((c) => c.pack === "cz")!;
  await page.goto(`/admin/companies?company=${co.id}#registrace`);
  await expect(page.getByTestId("registration-card")).toBeInViewport();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Dodavatel: produkty a hrozby – produkt, návrh z aktiva, hlášení incidentu (v1.239)", async () => {
  await page.goto("/suppliers");
  const origin = { origin: new URL(page.url()).origin };
  const asset = await (await page.request.post("/api/assets", { data: { name: "E2E FW dodavatele", assetType: "network_device", manufacturer: "Example Networks", model: "Gateway 9" }, headers: origin })).json();
  const sup = await (await page.request.post("/api/suppliers", { data: { name: "E2E Hrozby dodavatele", assetIds: [asset.id] }, headers: origin })).json();
  await page.goto(`/suppliers/${sup.id}?tab=threats`);
  const panel = page.getByTestId("sth");
  await expect(panel.getByText("Zatím nejsou zadané produkty dodavatele")).toBeVisible();
  const prods = page.getByTestId("sth-products");
  await prods.getByLabel("Výrobce", { exact: true }).fill("Fortinet");
  await prods.getByLabel("Produkt", { exact: true }).fill("FortiOS");
  await prods.getByTestId("sth-add").click();
  await expect(prods.getByRole("cell", { name: "FortiOS", exact: true })).toBeVisible();
  // návrh z navázaného aktiva jedním kliknutím
  await prods.getByTestId("sth-suggestions").getByRole("button", { name: /Example Networks Gateway 9/ }).click();
  await expect(prods.getByRole("cell", { name: "Gateway 9", exact: true })).toBeVisible();
  // hlášení incidentu dodavatelem → zásah s úkolem
  const rep = page.getByTestId("sth-report");
  await rep.getByLabel("Co dodavatel oznámil").fill("Únik přihlašovacích údajů technika");
  await rep.getByRole("button", { name: "Zapsat hlášení" }).click();
  await expect(panel.getByTestId("sth-hit").filter({ hasText: "Únik přihlašovacích údajů technika" })).toContainText("hlášení dodavatele");
  await expect(page.getByRole("tab", { name: /Produkty a hrozby/ })).toContainText("1");
  await page.goto("/suppliers");
  await expect(page.getByRole("row", { name: /E2E Hrozby dodavatele/ }).getByTestId("sth-badge")).toContainText("1 aktivní hrozba");
});

test("Dodavatel: důkazy přístupů z Wombatu – napojení, stažení, manifest (v1.140)", async () => {
  const server = createServer((req, res) => {
    res.setHeader("content-type", "application/json");
    if (req.url?.startsWith("/api/contix/dukazy") && req.headers.authorization === "Bearer wcx_e2e") {
      return res.end(
        JSON.stringify({
          format: "wombat-contix-v1",
          zdroj: { produkt: "Wombat", verze: "0.16.0" },
          zakaznik: { nazev: "E2E", slug: "e2e" },
          obdobi: { od: "2026-11-01", do: "2026-11-30" },
          manifest: { verze: "1", otisk: "c".repeat(64), platnostOd: "2026-01-01", platnostDo: "2026-12-31", schvaleni: { jmeno: "E2E Schvalovatel" } },
          souhrn: { relaci: 5, zamitnuto: 0, technici: ["T1"], hodinCelkem: 3 },
          kontroly: [
            { id: "410-8-4", nazev: "E2E vzdálený přístup", stav: "doloženo", dukazy: [] },
            { id: "410-11-d", nazev: "E2E záznamy", stav: "nedoloženo", dukazy: [] },
          ],
          relace: [],
        }),
      );
    }
    res.statusCode = 401;
    res.end("{}");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const port = (server.address() as AddressInfo).port;
  const origin = { origin: new URL(page.url()).origin };
  try {
    const sup = await (await page.request.post("/api/suppliers", { data: { name: "E2E Wombat dodavatel" }, headers: origin })).json();
    await page.goto(`/suppliers/${sup.id}?tab=access`);
    const card = page.getByTestId("supplier-wombat");
    await card.getByTestId("wcx-setup").click();
    await card.getByLabel("Adresa Wombatu").fill(`http://127.0.0.1:${port}`);
    await card.getByLabel("Token (wcx_…)").fill("wcx_e2e");
    await card.getByTestId("wcx-save").click();
    await card.getByTestId("wcx-sync").click();
    await expect(card.getByTestId("wcx-checks")).toContainText("E2E vzdálený přístup");
    await expect(card.getByTestId("wcx-checks")).toContainText("Nedoloženo");
    await expect(card.getByTestId("wcx-manifest")).toContainText("E2E Schvalovatel");
    await card.getByTestId("wcx-ack").click();
    await expect(card.getByTestId("wcx-manifest")).toContainText("Potvrzeno");
    await card.getByTestId("wcx-evidence").click();
    await expect(page).toHaveURL(/\/controls\/evidence\//);
  } finally {
    server.close();
  }
  expect(errors, errors.join("\n")).toEqual([]);
});

test("DORA: klasifikace incidentu podle nař. 2024/1772 a okamžik klasifikace (v1.141)", async () => {
  const origin = { origin: new URL(page.url()).origin };
  const co = await (await page.request.post("/api/companies", { data: { name: "E2E Platební instituce a.s.", regime: "none" }, headers: origin })).json();
  await page.request.patch(`/api/companies/${co.id}`, { data: { doraEntity: true }, headers: origin });
  const inc = await (await page.request.post("/api/incidents", { data: { companyId: co.id, title: "E2E výpadek platební brány", kind: "incident", category: "dos", detectedAt: new Date().toISOString() }, headers: origin })).json();
  await page.goto(`/incidents/${inc.id}`);
  const panel = page.getByTestId("dora-classification");
  await expect(panel.getByTestId("dora-result")).toContainText("Není závažný");
  await page.getByRole("button", { name: "Upravit" }).first().click();
  await panel.getByText("Dotčeny významné služby", { exact: true }).click();
  await panel.getByTestId("dora-clientsAffected").fill("150000");
  await panel.getByTestId("dora-economicEur").fill("250000");
  await expect(panel.getByTestId("dora-result")).toContainText("Závažný incident");
  await page.getByRole("button", { name: "Uložit" }).first().click();
  await expect(panel.getByTestId("dora-classifiedAt")).not.toHaveValue("");
  const fresh = await (await page.request.get(`/api/incidents/${inc.id}`)).json();
  expect(fresh).toMatchObject({ regime: "dora", reportable: true });
  expect(fresh.dora.met).toEqual(["clients", "economic"]);
  // úklid: druhá společnost by přepnula aplikaci do souhrnu skupiny a ovlivnila další testy
  expect((await page.request.delete(`/api/incidents/${inc.id}`, { headers: origin })).status()).toBe(204);
  expect((await page.request.delete(`/api/companies/${co.id}`, { headers: origin })).status()).toBe(204);
  await page.goto("/");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Incident: úkoly z poučení – výběr a založení (v1.137)", async () => {
  const origin = { origin: new URL(page.url()).origin };
  const inc = await (await page.request.post("/api/incidents", { data: { title: "E2E únik přes sdílený odkaz", kind: "incident", detectedAt: new Date().toISOString(), lessonsLearned: "- E2E zakázat veřejné odkazy na sdílení\n- E2E proškolit uživatele OneDrive" }, headers: origin })).json();
  await page.goto(`/incidents/${inc.id}`);
  const card = page.getByTestId("incident-lesson-tasks");
  await expect(card.getByText("E2E zakázat veřejné odkazy na sdílení")).toBeVisible();
  await card.getByRole("checkbox", { name: "E2E proškolit uživatele OneDrive" }).uncheck();
  await card.getByRole("button", { name: "Založit vybrané úkoly (1)" }).click();
  await expect(page.getByText("Založeno úkolů: 1")).toBeVisible();
  const tasks = await (await page.request.get(`/api/actions/tasks?sourceKind=incident&sourceId=${inc.id}`)).json();
  expect(tasks.map((x: { title: string }) => x.title)).toEqual(["E2E zakázat veřejné odkazy na sdílení"]);
  await expect(card.getByText("E2E zakázat veřejné odkazy na sdílení")).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Aktiva: stanovený rozsah § 12 – vyjmutí s důvodem, přehled (v1.138)", async () => {
  const origin = { origin: new URL(page.url()).origin };
  const svc = await (await page.request.post("/api/assets", { data: { name: "E2E Rozsah intranet", assetType: "business_service" }, headers: origin })).json();
  await page.goto(`/assets/${svc.id}/edit`);
  await page.getByTestId("asset-scope-state").selectOption("excluded");
  await page.getByTestId("asset-scope-reason").fill("E2E interní zpravodaj bez vazby na regulovanou službu");
  await page.getByRole("button", { name: "Uložit" }).first().click();
  await expect(page.getByTestId("asset-scope")).toContainText("Vyjmuto");
  await expect(page.getByTestId("asset-scope")).toContainText("E2E interní zpravodaj");
  await page.goto("/assets/scope");
  const primary = page.getByTestId("scope-primary");
  await expect(primary.getByText("E2E Rozsah intranet")).toBeVisible();
  await expect(primary.getByText("E2E interní zpravodaj bez vazby na regulovanou službu")).toBeVisible();
  await expect(page.getByTestId("scope-kpis")).toBeVisible();
  const html = await (await page.request.get("/api/assets/scope/print.html")).text();
  expect(html).toContain("E2E Rozsah intranet");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("SOC IV: AI předběžná triáž – návrh v detailu, použití návrhu (lokální AI nahrazená testovacím serverem)", async () => {
  const server = createServer(async (req, res) => {
    for await (const _ of req);
    res.setHeader("content-type", "application/json");
    if (req.url === "/api/chat/completions")
      return res.end(JSON.stringify({ model: "test", choices: [{ message: { content: '{"verdict":"false_positive","severity":"low","confidence":"high","reasoning":"E2E plánovaný sken správce."}' } }] }));
    res.statusCode = 404;
    res.end("{}");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const port = (server.address() as AddressInfo).port;
  const origin = { origin: new URL(page.url()).origin };
  try {
    await page.request.patch("/api/ai/settings", { data: { enabled: true, provider: "openai", baseUrl: `http://127.0.0.1:${port}/api`, model: "test" }, headers: origin });
    const a = await (await page.request.post("/api/soc/alerts", { data: { title: "E2E skenování portů", severity: "medium", mitreIds: ["T1046"] }, headers: origin })).json();
    // stará adresa alertu /soc/:id → /soc/alerts/:id (v1.139)
    await page.goto(`/soc/${a.id}`);
    await expect(page).toHaveURL(new RegExp(`/soc/alerts/${a.id}$`));
    const card = page.getByTestId("soc-ai-triage");
    await expect(card.getByRole("heading", { name: "Předběžná triáž AI" })).toBeVisible();
    await card.getByRole("button", { name: /osoudit$/ }).click();
    await expect(card.getByText("E2E plánovaný sken správce.")).toBeVisible();
    await expect(card.getByTestId("ai-triage-badge")).toContainText("Falešný poplach");
    await expect(card.getByText("Vysoká jistota")).toBeVisible();
    // návrh se sám neaplikuje – alert je stále otevřený
    await expect(page.getByText("Nový").first()).toBeVisible();
    await card.getByRole("button", { name: "Použít návrh" }).click();
    const dlg = page.getByRole("dialog", { name: "Uzavřít alert" });
    await expect(dlg.getByLabel("Verdikt")).toHaveValue("false_positive");
    await expect(dlg.getByLabel("Zdůvodnění")).toHaveValue(/E2E plánovaný sken správce/);
    await dlg.getByRole("button", { name: "Uzavřít alert" }).click();
    await expect(dlg).toHaveCount(0);
    await expect(page.getByText("Falešný poplach").first()).toBeVisible();
    // fronta: sloupec a filtr Návrh AI
    await page.goto("/soc");
    await page.getByRole("combobox", { name: "Stav" }).selectOption("all");
    await moreFilters();
    await page.getByRole("combobox", { name: "Návrh AI" }).selectOption("fp");
    await expect(page.getByRole("row", { name: /E2E skenování portů/ })).toBeVisible();
  } finally {
    await page.request.patch("/api/ai/settings", { data: { enabled: false }, headers: origin });
    server.close();
  }
  expect(errors, errors.join("\n")).toEqual([]);
});

test("SOC V: zdroj alertů s tokenem a nahlášení phishingu zaměstnancem", async () => {
  await page.goto("/soc/sources");
  // veřejné zdroje hrozeb – karta a nastavení (bez stahování)
  await expect(page.getByTestId("threat-intel").getByRole("heading", { name: "Veřejné zdroje hrozeb" })).toBeVisible();
  await page.getByRole("button", { name: "Nastavení zdrojů" }).click();
  const tis = page.getByRole("dialog", { name: "Nastavení zdrojů" });
  await expect(tis.getByLabel("abuse.ch Auth-Key")).toBeVisible();
  await tis.getByRole("button", { name: "Zrušit" }).click();
  await expect(page.getByRole("tab", { name: "Zdroje" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "Nový zdroj" }).click();
  const dlg = page.getByRole("dialog", { name: "Nový zdroj" });
  await dlg.getByLabel("Název", { exact: true }).fill("E2E Suricata");
  await dlg.getByLabel("Formát").selectOption("suricata");
  await dlg.getByRole("button", { name: "Založit a zobrazit token" }).click();
  const tk = page.getByRole("dialog", { name: "Token zdroje E2E Suricata" });
  const token = await tk.getByTestId("soc-source-token").inputValue();
  expect(token).toMatch(/^cxs_/);
  await expect(tk.getByText("/api/public/soc/ingest").first()).toBeVisible();
  await tk.getByRole("button", { name: "Token mám uložený" }).click();
  const eve = JSON.stringify({ event_type: "alert", src_ip: "198.51.100.9", dest_ip: "10.9.8.7", alert: { signature_id: 2100498, signature: "E2E GPL ATTACK_RESPONSE id check returned root", severity: 2 } });
  const res = await page.request.post("/api/public/soc/ingest", { data: eve, headers: { authorization: `Bearer ${token}`, "content-type": "application/x-ndjson" } });
  expect(res.status()).toBe(202);
  await page.reload();
  await expect(page.getByRole("row", { name: /E2E Suricata/ })).toContainText("1 událostí · 1 alertů");
  await page.getByRole("tab", { name: "Fronta alertů" }).click();
  await expect(page.getByRole("row", { name: /E2E GPL ATTACK_RESPONSE/ })).toContainText("Suricata");
  // zaměstnanec nahlásí phishing s .eml
  await page.goto("/phishing");
  await expect(page.getByRole("heading", { name: "Nahlásit podezřelý e-mail (phishing)" })).toBeVisible();
  const eml = ["From: Podpora <it@firma-helpdesk.top>", "Subject: E2E Vaše schránka je plná", "Authentication-Results: mx; spf=fail; dkim=none; dmarc=fail", "Content-Type: text/plain; charset=utf-8", "", "Uvolněte místo zde: https://firma-helpdesk.top/mail", ""].join("\r\n");
  await page.getByLabel("E-mail jako soubor .eml (doporučeno)").setInputFiles({ name: "schranka.eml", mimeType: "message/rfc822", buffer: Buffer.from(eml) });
  await page.getByLabel("Poznámka").fill("Neklikal jsem.");
  await page.getByRole("button", { name: "Nahlásit", exact: true }).click();
  await expect(page.getByText("Děkujeme, hlášení předáno bezpečnostnímu týmu.")).toBeVisible();
  await page.getByRole("button", { name: "Otevřít alert v SOC" }).click();
  await expect(page.getByRole("heading", { name: "Nahlášený phishing: E2E Vaše schránka je plná" })).toBeVisible();
  const phishUrl = page.url();
  const card = page.getByTestId("soc-phishing");
  await expect(card).toContainText("SPF: fail");
  await expect(card).toContainText("hxxps://firma-helpdesk.top/mail");
  await expect(page.getByText("Hlášení zaměstnance: Neklikal jsem.")).toBeVisible();
  // IOC z nahlášeného phishingu → seznam k blokaci a feed
  const ic = page.getByTestId("soc-alert-iocs");
  await ic.getByRole("checkbox", { name: "Vybrat firma-helpdesk[.]top" }).check();
  await ic.getByRole("button", { name: "Blokovat vybrané (1)" }).click();
  await expect(ic.getByText("v seznamu")).toBeVisible();
  await page.goto("/soc/iocs");
  await expect(page.getByRole("row", { name: /firma-helpdesk\[\.\]top/ })).toContainText("Blokovat");
  await page.getByLabel("Název feedu (např. FortiGate)").fill("E2E firewall");
  await page.getByRole("button", { name: "Vytvořit feed" }).click();
  const domUrl = await page.getByTestId("ioc-feed-urls").getByRole("textbox").nth(1).inputValue();
  expect(await (await page.request.get(domUrl)).text()).toContain("firma-helpdesk.top");
  await page.getByRole("button", { name: "Token mám uložený" }).click();
  // návrh zásahu (ruční) z detailu alertu a záložka Reakce
  await page.goto(phishUrl);
  await page.getByRole("button", { name: "Navrhnout zásah" }).click();
  const pa = page.getByRole("dialog", { name: "Navrhnout zásah" });
  await pa.getByRole("combobox").first().selectOption("reset_password");
  await pa.getByLabel("Cíl (účet, zařízení…)").fill("FIRMA\\uzivatel");
  await pa.getByLabel("Důvod").fill("Uživatel mohl zadat heslo na podvodné stránce");
  await pa.getByRole("button", { name: "Odeslat ke schválení" }).click();
  await expect(page.getByTestId("soc-actions")).toContainText("Čeká na schválení");
  await page.goto("/soc/response");
  await expect(page.getByTestId("soc-actions")).toContainText("Vynutit změnu hesla");
  await expect(page.getByRole("heading", { name: "Upozornění a zásahy" })).toBeVisible();
  // výkonnost SOC a shoda AI
  await page.goto("/soc/performance");
  await expect(page.getByTestId("soc-ai-metrics").getByRole("heading", { name: "AI předběžná triáž – shoda s analytiky" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Návrh AI × rozhodnutí analytika" })).toBeVisible();
  await page.getByRole("combobox", { name: "Období" }).selectOption("30");
  await expect(page.getByRole("heading", { name: "Podle zdroje" })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("SOC XI: playbook organizace a úkoly týmu z kroků alertu", async () => {
  const headers = { origin: new URL(page.url()).origin };
  await page.goto("/soc/playbooks");
  await page.getByRole("listitem").filter({ hasText: "Útok hádáním hesel" }).getByRole("button", { name: "Přizpůsobit" }).click();
  const dlg = page.getByRole("dialog", { name: "Nový playbook" });
  await dlg.getByLabel("Název", { exact: true }).fill("E2E hesla – postup organizace");
  await dlg.getByLabel("Lhůta kroku 1 v hodinách").fill("4");
  await dlg.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByTestId("soc-playbooks")).toContainText("E2E hesla – postup organizace");
  const al = await (await page.request.post("/api/soc/alerts", { data: { title: "E2E playbook hesla", severity: "high", mitreIds: ["T1110"] }, headers })).json();
  await page.goto(`/soc/alerts/${al.id}`);
  const card = page.getByTestId("soc-playbook");
  await expect(card.getByRole("combobox", { name: "Playbook" })).toHaveValue(/^c:/);
  await card.getByRole("button", { name: "Zadat úkoly týmu" }).click();
  const as = page.getByRole("dialog", { name: "Zadat kroky playbooku jako úkoly" });
  await as.getByRole("button", { name: /Zadat úkoly/ }).click();
  await expect(card.getByText(/^Ú-\d+/).first()).toBeVisible();
  await page.goto("/actions");
  await expect(page.getByRole("row", { name: /E2E playbook hesla/ }).first()).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("SOC XII: pohled na hostitele – seznam, aktivita, alerty, odkaz z aktiva", async () => {
  const headers = { origin: new URL(page.url()).origin };
  const asset = await (await page.request.post("/api/assets", { data: { name: "E2E-WEB-01", assetType: "server" }, headers })).json();
  await page.request.post("/api/soc/alerts", { data: { title: "E2E podezřelý proces na serveru", severity: "high", mitreIds: ["T1059"], assetId: asset.id }, headers });
  await page.goto("/soc/hosts");
  const list = page.getByTestId("soc-hosts");
  await list.getByRole("link", { name: "E2E-WEB-01" }).click();
  await expect(page.getByRole("heading", { name: "E2E-WEB-01" })).toBeVisible();
  await expect(page.getByTestId("soc-host-activity")).toBeVisible();
  await expect(page.getByTestId("soc-host-alerts")).toContainText("E2E podezřelý proces na serveru");
  await page.goto(`/assets/${asset.id}`);
  await page.getByRole("button", { name: "Další akce" }).click();
  await page.getByRole("menuitem", { name: "Pohled SOC na hostitele" }).click();
  await expect(page.getByTestId("soc-host-alerts")).toContainText("E2E podezřelý proces na serveru");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("SOC XIII: zdroj Elastic Security se stahováním – nastavení, stažení, chyba spojení", async () => {
  await page.goto("/soc/sources");
  await page.getByRole("button", { name: "Nový zdroj" }).click();
  const dlg = page.getByRole("dialog", { name: "Nový zdroj" });
  await dlg.getByLabel("Název", { exact: true }).fill("E2E Elastic");
  await dlg.getByLabel("Formát").selectOption("elastic");
  const pf = dlg.getByTestId("soc-pull-fields");
  await pf.getByLabel("Adresa Elasticsearch").fill("http://127.0.0.1:9");
  await pf.getByLabel("API klíč", { exact: true }).fill("e2e-key");
  await dlg.getByRole("button", { name: "Založit a zobrazit token" }).click();
  await page.getByRole("dialog", { name: "Token zdroje E2E Elastic" }).getByRole("button", { name: "Token mám uložený" }).click();
  const row = page.getByRole("row", { name: /E2E Elastic/ });
  await expect(row).toContainText("stahování každých 15 min");
  await row.getByRole("button", { name: "Stáhnout" }).click();
  await expect(row).toContainText("Elasticsearch");
  await row.getByRole("button", { name: "Nastavení stahování" }).click();
  await expect(page.getByRole("dialog", { name: "Stahování ze SIEM: E2E Elastic" }).getByLabel("Index alertů")).toHaveValue(".alerts-security.alerts-default");
  await page.getByRole("dialog", { name: "Stahování ze SIEM: E2E Elastic" }).getByRole("button", { name: "Zrušit" }).click();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("SOC X: plánované hledání hrozeb – knihovna, úprava, zkušební běh", async () => {
  await page.goto("/soc/hunts");
  const card = page.getByTestId("soc-hunts");
  await expect(card.getByRole("heading", { name: "Plánované hledání hrozeb" })).toBeVisible();
  await page.getByRole("listitem").filter({ hasText: "Mazání bezpečnostních protokolů" }).getByRole("button", { name: "Přidat" }).click();
  const dlg = page.getByRole("dialog", { name: "Nové hledání" });
  await expect(dlg.getByLabel("Dotaz (Lucene / query_string)")).toHaveValue(/log_clearing/);
  await dlg.getByLabel("Práh (min. výskytů ve skupině)").fill("2");
  await dlg.getByRole("button", { name: "Uložit" }).click();
  const row = card.getByRole("row", { name: /Mazání bezpečnostních protokolů/ });
  await expect(row).toContainText("práh 2");
  await expect(page.getByRole("listitem").filter({ hasText: "Mazání bezpečnostních protokolů" }).getByRole("button", { name: "Přidáno" })).toBeDisabled();
  await row.getByRole("button", { name: "Zkusit" }).click();
  await expect(page.getByTestId("soc-hunt-result")).toContainText("Wazuh Indexer není nastaven");
  await page.getByRole("dialog", { name: /Zkušební běh/ }).getByRole("button", { name: "Zavřít" }).click();
  await row.getByRole("button", { name: "Vypnout" }).click();
  await expect(row.getByRole("button", { name: "Zapnout" })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("prioritizace zranitelností: přehled priorit, plán oprav, ruční nahrání katalogu KEV", async () => {
  await page.goto("/vulnerabilities");
  await expandBar("vuln-summary-bar");
  await expect(page.getByRole("heading", { name: "Priority oprav" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Plán oprav podle balíčků" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Priorita" })).toBeVisible();
  await page.getByRole("button", { name: "Zdroje hrozeb" }).click();
  const dlg = page.getByRole("dialog", { name: "Zdroje hrozeb" });
  await dlg.getByLabel("Stahovat automaticky jednou denně").uncheck();
  await dlg.getByRole("button", { name: "Uložit" }).click();
  await dlg.getByLabel("Nahrát soubor").setInputFiles({
    name: "known_exploited_vulnerabilities.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ catalogVersion: "2026.10.15", vulnerabilities: [{ cveID: "CVE-2021-44228", vulnerabilityName: "Log4Shell", knownRansomwareCampaignUse: "Known" }] })),
  });
  await expect(dlg.getByText("Nahráno (KEV): 1 záznamů.")).toBeVisible();
  await expect(dlg.getByText(/KEV: 1 záznamů \(verze 2026\.10\.15/)).toBeVisible();
  // lhůty oprav (ADR-050)
  await expect(dlg.getByLabel("P1 (dní)")).toHaveValue("7");
  await dlg.getByLabel("P1 (dní)").fill("5");
  await dlg.getByRole("button", { name: "Uložit" }).click();
  await expect.poll(async () => (await (await page.request.get("/api/vulnerabilities/intel")).json()).sla.p1).toBe(5);
  await dlg.getByRole("button", { name: "Zavřít" }).last().click();
  await expect(page.getByText("lhůty P1 5 d · P2 30 d · P3 90 d")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Opravit do", exact: true })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("přehodnocení rizika z podnětů: incident, návrh, potvrzení beze změny, historie", async () => {
  const headers = { origin: new URL(page.url()).origin };
  const rk = await (await page.request.post("/api/risks", { data: { name: "E2E výpadek e-shopu", impact: 2, threatLevel: 2, vulnLevel: 2 }, headers })).json();
  await page.request.post("/api/incidents", { data: { title: "E2E výpadek e-shopu – DDoS", kind: "incident", category: "dos", detectedAt: new Date().toISOString(), riskIds: [rk.id] }, headers });
  await page.goto("/risks");
  await page.getByLabel("Jen s podněty k přehodnocení").check();
  await expect(page.getByRole("row", { name: /E2E výpadek e-shopu/ })).toContainText("Podněty: 1");
  await page.getByRole("link", { name: "E2E výpadek e-shopu" }).click();
  const card = page.getByTestId("risk-reassessment");
  await expect(card.getByRole("heading", { name: "Podněty k přehodnocení" })).toBeVisible();
  await expect(card.getByRole("link", { name: "E2E výpadek e-shopu – DDoS" })).toBeVisible();
  await expect(card).toContainText("Úroveň hrozby 2 → 3");
  await card.getByLabel("Zdůvodnění rozhodnutí").fill("Útok byl odražen ochranou poskytovatele, hodnocení odpovídá.");
  await card.getByRole("button", { name: "Potvrdit hodnocení beze změny" }).click();
  await expect(card).toContainText("žádné nové podněty");
  await card.getByRole("button", { name: /Historie/ }).click();
  await expect(card).toContainText("Potvrzeno beze změny");
  await expect(card).toContainText("Útok byl odražen ochranou poskytovatele");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("graf vazeb aktiv: vrstvy, detail uzlu, technická závislost, dopad výpadku", async () => {
  const headers = { origin: new URL(page.url()).origin };
  const mk = async (data: Record<string, unknown>) => (await page.request.post("/api/assets", { data, headers })).json();
  const svc = await mk({ name: "E2E Mzdová služba", assetType: "business_service", assetClass: "primary" });
  const app = await mk({ name: "E2E Mzdový systém", assetType: "application" });
  const srv = await mk({ name: "E2E Hypervisor", assetType: "server" });
  await page.request.post("/api/assets/links", { data: { primaryId: svc.id, supportingId: app.id }, headers });
  await page.goto("/assets/graph");
  const graph = page.getByTestId("asset-graph");
  await expect(graph.getByText("Primární aktiva (služby, informace)")).toBeVisible();
  await page.getByLabel("Zobrazit i aktiva bez vazeb").check();
  await graph.getByRole("button", { name: "E2E Mzdový systém" }).click();
  const panel = page.getByTestId("asset-graph-node");
  await expect(panel).toContainText("E2E Mzdová služba");
  await panel.getByLabel("Druh závislosti").selectOption("runs_on");
  await choose(panel.getByLabel("Cílové aktivum"), "E2E Hypervisor");
  await panel.getByRole("button", { name: "Přidat závislost" }).click();
  await expect(panel.getByRole("button", { name: "E2E Hypervisor", exact: true })).toBeVisible();
  // dopad výpadku hypervizoru: aplikace i služba
  await panel.getByRole("button", { name: "E2E Hypervisor", exact: true }).click();
  await expect(page.getByTestId("asset-graph-impact")).toContainText("Výpadek zasáhne 2 uzlů");
  await page.getByLabel("Analýza dopadu výpadku").check();
  await expect(graph.getByRole("button", { name: "E2E Mzdová služba" })).toBeVisible();
  await page.goto(`/assets/${srv.id}`);
  await expect(page.getByTestId("asset-dependencies")).toContainText("E2E Mzdový systém");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("shoda konfigurace (Wazuh SCA): stránka, chyba bez Wazuhu, nový automatický test", async () => {
  await page.goto("/controls");
  await page.getByRole("link", { name: "Shoda konfigurace" }).click();
  await expect(page.getByRole("heading", { name: "Shoda konfigurace" })).toBeVisible();
  await page.getByRole("button", { name: "Načíst z Wazuhu" }).click();
  await expect(page.getByText("Wazuh API není nastaveno")).toBeVisible();
  await page.getByTestId("sca-automations").getByRole("button", { name: "Nový automatický test" }).click();
  await expect(page.getByRole("dialog", { name: "Nový automatický test" }).getByLabel("Účinné od skóre (%)")).toHaveValue("80");
  await page.getByRole("dialog", { name: "Nový automatický test" }).getByRole("button", { name: "Zrušit" }).click();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("analýza odolnosti: stránka, nálezy, redundance ve formuláři aktiva, překryv v grafu", async () => {
  await page.goto("/assets");
  await page.getByRole("link", { name: "Analýza odolnosti" }).click();
  await expect(page.getByRole("heading", { name: "Analýza odolnosti" })).toBeVisible();
  await expect(page.getByTestId("resilience-findings")).toBeVisible();
  await page.goto("/assets/new");
  await expect(page.getByLabel("Redundantní (cluster, HA, záložní linka)")).not.toBeChecked();
  await page.goto("/assets/graph");
  await page.getByLabel("Obarvit podle").selectOption("resilience");
  await expect(page.getByTestId("asset-graph").getByText("bez nálezu")).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("cvičení: ze šablony, zahájení, vstup scénáře, rozhodnutí, vyhodnocení, záznam", async () => {
  await page.goto("/continuity/exercises");
  await page.getByRole("button", { name: "Nové cvičení" }).click();
  const dlg = page.getByRole("dialog", { name: "Nové cvičení" });
  await dlg.getByLabel("Šablona scénáře").selectOption("ransomware");
  await dlg.getByRole("button", { name: "Založit" }).click();
  await expect(page.getByRole("heading", { name: /CV-\d+ Ransomware na souborovém serveru/ })).toBeVisible();
  await expect(page.getByTestId("exercise-prep").getByLabel("Vstup 1")).toHaveValue(/Helpdesk/);
  await page.getByRole("button", { name: "Zahájit cvičení" }).click();
  const inj = page.getByTestId("exercise-injects");
  await inj.getByRole("button", { name: "Vložit" }).first().click();
  const log = page.getByTestId("exercise-log");
  await expect(log).toContainText("Vstup scénáře");
  await log.getByLabel("Text záznamu").fill("Izolace segmentu, aktivace týmu.");
  await log.getByRole("button", { name: "Zapsat" }).click();
  await expect(log).toContainText("Izolace segmentu, aktivace týmu.");
  await page.getByRole("button", { name: "Ukončit a vyhodnotit" }).click();
  const ev = page.getByRole("dialog", { name: "Vyhodnocení cvičení" });
  await ev.getByLabel("Zjištění").fill("Obnova trvala déle.");
  await ev.getByRole("button", { name: "Ukončit a vyhodnotit" }).click();
  await expect(page.getByTestId("exercise-result")).toContainText("Obnova trvala déle.");
  const rec = await page.request.get(await page.getByRole("link", { name: /Záznam pro audit/ }).getAttribute("href") ?? "");
  expect(await rec.text()).toContain("Izolace segmentu, aktivace týmu.");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("hlášení incidentu NÚKIB: předvyplnění, chybějící údaje, zaznamenání podání s textem", async () => {
  const headers = { origin: new URL(page.url()).origin };
  const inc = await (await page.request.post("/api/incidents", { data: { title: "E2E hlášení – únik dat", kind: "incident", category: "data_leak", detectedAt: new Date(Date.now() - 3600_000).toISOString(), description: "Neoprávněný přístup k databázi klientů." }, headers })).json();
  await page.goto(`/incidents/${inc.id}`);
  await page.getByRole("button", { name: "Připravit hlášení" }).click();
  const dlg = page.getByRole("dialog", { name: "Hlášení incidentu" });
  await dlg.getByLabel("Druh hlášení").selectOption("initial");
  await expect(dlg).toContainText("Neoprávněný přístup k databázi klientů.");
  await expect(dlg.getByTestId("report-missing")).toContainText("Kontaktní osoba");
  await dlg.getByRole("button", { name: "Zaznamenat podání" }).click();
  const rec = page.getByRole("dialog", { name: "Zaznamenat podané hlášení" });
  await expect(rec.getByRole("textbox").last()).toHaveValue(/Neoprávněný přístup k databázi klientů/);
  await rec.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByText("Podaná hlášení")).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("DORA registr informací: poskytovatel IKT, údaje smlouvy, kontrola úplnosti, balíček xBRL-CSV", async () => {
  const headers = { origin: new URL(page.url()).origin };
  const sup = await (await page.request.post("/api/suppliers", { data: { name: "E2E Cloud DORA s.r.o.", ico: "27074358" }, headers })).json();
  await page.request.post(`/api/suppliers/${sup.id}/contracts`, { data: { title: "E2E SaaS", number: "E2E-DORA-1", validFrom: "2025-01-01" }, headers });
  // příznak poskytovatele IKT na kartě dodavatele
  await page.goto(`/suppliers/${sup.id}?tab=regulation`);
  const card = page.getByTestId("dora-provider-card");
  await card.getByRole("button", { name: "Označit jako poskytovatele IKT" }).click();
  const pd = page.getByRole("dialog", { name: "Poskytovatel služeb IKT (DORA)" });
  await pd.getByLabel("Poskytovatel služeb IKT (registr DORA)").check();
  await pd.getByLabel("Země sídla (ISO)").fill("CZ");
  await pd.getByRole("button", { name: "Uložit" }).click();
  await expect(card).toContainText("Zařazen do registru informací");
  await page.goto("/suppliers");
  await page.getByRole("link", { name: "Registr informací DORA" }).click();
  await expect(page.getByRole("heading", { name: "Registr informací DORA" })).toBeVisible();
  await expect(page.getByTestId("dora-findings")).toContainText("Smlouva bez druhu služby IKT");
  await page.getByRole("tab", { name: "Smlouvy" }).click();
  const row = page.getByTestId("dora-contracts").getByRole("row", { name: /E2E-DORA-1/ });
  await row.getByRole("button", { name: "Údaje smlouvy pro registr DORA" }).click();
  const dlg = page.getByRole("dialog", { name: "Údaje smlouvy pro registr DORA" });
  await dlg.getByLabel("S19 Cloud: SaaS").check();
  await dlg.getByRole("button", { name: "Uložit" }).click();
  await expect(row).toContainText("S19");
  // balíček xBRL-CSV: kontrola před exportem (neúplný registr → chyby, stažení nedostupné)
  await page.getByRole("button", { name: "Balíček pro ČNB (xBRL-CSV)" }).click();
  const pkg = page.getByRole("dialog", { name: "Balíček xBRL-CSV pro podání (ČNB SDAT)" });
  await pkg.getByLabel("Referenční datum").fill("2026-12-31");
  const check = pkg.getByTestId("dora-package-check");
  await expect(check).toContainText("_DORA010100_DORA_2026-12-31_");
  await expect(check).toContainText("brání vydání balíčku");
  await expect(check).toContainText("Povinný údaj chybí");
  await expect(pkg.getByRole("button", { name: "Stáhnout balíček" })).toBeDisabled();
  await pkg.getByText(/Popisy stupnic \(B_99\.01\)/).click();
  await expect(pkg.getByLabel("Citlivost dat: nízká")).toBeVisible();
  await pkg.getByRole("button", { name: "Zrušit" }).click();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("certifikáty a TLS: přidání koncového bodu, kontrola, detail, pravidla", async () => {
  await page.goto("/assets");
  await page.getByTestId("subnav").getByRole("link", { name: "Certifikáty a TLS" }).click();
  await expect(page.getByRole("heading", { name: "Certifikáty a TLS" })).toBeVisible();
  await page.getByRole("button", { name: "Přidat koncový bod" }).click();
  const dlg = page.getByRole("dialog", { name: "Přidat koncový bod" });
  await dlg.getByLabel(/Hostitel/).fill("127.0.0.1");
  await dlg.getByLabel("Port").fill("1");
  await dlg.getByRole("button", { name: "Přidat a zkontrolovat" }).click();
  const tbl = page.getByTestId("tls-endpoints");
  await expect(tbl).toContainText("Nedostupné / chyba spojení");
  await tbl.getByRole("button", { name: "127.0.0.1:1" }).click();
  await expect(page.getByTestId("tls-detail")).toContainText("Chyba");
  await expect(page.getByText("Pravidla kontroly")).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("portál externího auditora: požadavek, přidělení, nahrání, odeslání a převzetí auditorem", async ({ browser }) => {
  const headers = { origin: new URL(page.url()).origin };
  const roles = await (await page.request.get("/api/admin/roles")).json();
  const extRole = roles.find((r: any) => r.key === "external_auditor").id;
  await page.request.post("/api/admin/users", { data: { email: "e2e.auditor@cpa.test", displayName: "E2E Auditor", password: "E2E-Auditor-Heslo-1!", roleIds: [extRole] }, headers });
  const aud = await (await page.request.post("/api/audits", { data: { title: "E2E SOC 2 audit" }, headers })).json();
  await page.goto(`/audits/${aud.id}`);
  const panel = page.getByTestId("pbc-panel");
  await panel.getByRole("button", { name: "Nový požadavek" }).click();
  const add = page.getByRole("dialog", { name: "Nový požadavek" });
  await add.getByLabel("Název požadavku").fill("Seznam administrátorů");
  await add.getByLabel("Odkaz na kritérium").fill("CC6.3");
  await add.getByRole("button", { name: "Založit" }).click();
  await expect(panel).toContainText("PBC-001");
  await panel.getByRole("button", { name: "Externí auditoři" }).click();
  const au = page.getByRole("dialog", { name: "Externí auditoři" });
  await choose(au.getByLabel("Vyberte auditora…"), "E2E Auditor (e2e.auditor@cpa.test)");
  await au.locator("button:has(svg.lucide-plus)").click();
  await au.getByRole("button", { name: "Uložit" }).click();
  await expect(panel).toContainText("E2E Auditor");
  await panel.getByRole("button", { name: /PBC-001/ }).click();
  const req = page.getByRole("dialog", { name: /PBC-001/ });
  await req.getByLabel("Nahrát soubor").setInputFiles({ name: "admini.csv", mimeType: "text/csv", buffer: Buffer.from("admin;Administrátor") });
  await expect(req.getByTestId("pbc-request")).toContainText("admini.csv");
  await req.getByRole("button", { name: "Odeslat auditorovi" }).click();
  await expect(req.getByTestId("pbc-request")).toContainText("Odesláno auditorovi");
  await req.getByRole("button", { name: "Zavřít" }).click();
  // auditor v samostatné relaci
  const ctx = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const ap = await ctx.newPage();
  const oh = { origin: new URL(page.url()).origin };
  await ctx.request.post("/api/auth/login", { data: { email: "e2e.auditor@cpa.test", password: "E2E-Auditor-Heslo-1!" }, headers: oh });
  await ctx.request.post("/api/auth/password", { data: { currentPassword: "E2E-Auditor-Heslo-1!", newPassword: "E2E-Auditor-Nove-2!" }, headers: oh });
  await ctx.request.post("/api/auth/login", { data: { email: "e2e.auditor@cpa.test", password: "E2E-Auditor-Nove-2!" }, headers: oh });
  await ap.goto("/");
  await expect(ap.getByRole("heading", { name: "Portál auditora" })).toBeVisible();
  const ext = ap.getByTestId("pbc-panel");
  await ext.getByRole("button", { name: /PBC-001/ }).click();
  const er = ap.getByRole("dialog", { name: /PBC-001/ });
  await expect(er).toContainText("admini.csv");
  await er.getByRole("button", { name: "Převzít podklady" }).click();
  await expect(er.getByTestId("pbc-request")).toContainText("Převzato auditorem");
  await ctx.close();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("síťové segmenty: segment, sken, neevidované zařízení, schválení", async () => {
  const headers = { origin: new URL(page.url()).origin };
  await page.request.put("/api/admin/connectors/network-scan", { data: { enabled: true, allowedCidrs: ["127.0.0.1/32"] }, headers });
  // skutečný sken potřebuje nmap – obraz Playwrightu v CI ho nemá (sken s náhradou ověřují integrační testy)
  const info = await (await page.request.get("/api/discovery/segments")).json();
  test.skip(!info.scan?.nmap, "nmap není nainstalován");
  await page.goto("/discovery");
  const segs = page.getByTestId("net-segments");
  await segs.getByRole("button", { name: "Nový segment" }).click();
  const dlg = page.getByRole("dialog", { name: "Nový segment" });
  await dlg.getByLabel("Název segmentu").fill("E2E localhost");
  await dlg.getByLabel(/Rozsahy/).fill("127.0.0.1/32");
  await dlg.getByRole("combobox", { name: "Plán", exact: true }).selectOption("manual");
  await dlg.getByRole("button", { name: "Uložit" }).click();
  await expect(segs).toContainText("E2E localhost");
  await segs.getByRole("row", { name: /E2E localhost/ }).getByRole("button", { name: "Spustit sken" }).click();
  await expect(segs.getByRole("row", { name: /E2E localhost/ })).toContainText("Neevidované 1", { timeout: 30_000 });
  const devs = page.getByTestId("net-observations");
  await expect(devs).toContainText("127.0.0.1");
  await devs.getByRole("row", { name: /127\.0\.0\.1/ }).getByRole("button", { name: "Schválit" }).click();
  const ap = page.getByRole("dialog", { name: "Schválit zařízení mimo evidenci" });
  await ap.getByLabel("Proč je zařízení povolené").fill("Server CONTIX");
  await ap.getByRole("button", { name: "Potvrdit" }).click();
  await expect(devs).toContainText("Žádná neevidovaná zařízení.");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("třídění seznamů: pohled incidentů, seskupení fronty SOC, detail CVE", async () => {
  await page.goto("/incidents");
  const f = page.getByTestId("incident-filters");
  await f.getByRole("combobox", { name: "Seskupit" }).selectOption("category");
  await f.getByRole("button", { name: "Uložit pohled" }).click();
  const dlg = page.getByRole("dialog", { name: "Uložit pohled" });
  await dlg.getByLabel("Název pohledu").fill("E2E podle kategorie");
  await dlg.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(f.getByRole("combobox", { name: "Uložené pohledy" })).toContainText("E2E podle kategorie");
  await page.goto("/soc");
  const sf = page.getByTestId("soc-filters");
  await sf.getByRole("combobox", { name: "Seskupit" }).selectOption("source");
  await moreFilters();
  await expect(sf.getByRole("combobox", { name: "Zdroj" })).toBeVisible();
  await page.goto("/vulnerabilities/cve/CVE-2021-44228");
  await expect(page.getByTestId("vuln-overview")).toContainText("KEV");
  await expect(page.getByTestId("vuln-advice")).toBeVisible();
  await expect(page.getByTestId("breadcrumbs")).toContainText("CVE-2021-44228"); // poslední položka = název stránky (v1.84)
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Cortex a MISP: nastavení integrací", async () => {
  await page.goto("/soc/sources");
  // drobečková navigace (kde se nacházím) a zpět
  await expect(page.getByTestId("breadcrumbs")).toContainText("Přehled");
  await expect(page.getByTestId("breadcrumbs")).toContainText("SOC");
  const card = page.getByTestId("soc-integrations");
  await expect(card).toContainText("Cortex a MISP");
  await card.getByRole("button", { name: "Nastavit integrace" }).click();
  const dlg = page.getByRole("dialog", { name: "Nastavit integrace" });
  await dlg.getByLabel("Interní domény").fill("firma.cz\nfirma.local");
  await dlg.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(dlg).toBeHidden();
  await card.getByRole("button", { name: "Nastavit integrace" }).click();
  await expect(page.getByRole("dialog", { name: "Nastavit integrace" }).getByLabel("Interní domény")).toHaveValue("firma.cz\nfirma.local");
  await page.getByRole("dialog", { name: "Nastavit integrace" }).getByRole("button", { name: "Zrušit" }).click();
  expect(errors, errors.join("\n")).toEqual([]);
});


test("sledované rámce v okně kořenové společnosti: CIS v8.1 s implementační skupinou", async () => {
  await page.goto("/admin/companies");
  await page.locator("tbody tr").first().getByRole("button").first().click();
  const dlg = page.getByRole("dialog");
  const fw = dlg.getByTestId("framework-scope");
  await expect(fw).toContainText("Vždy podle režimu");
  await fw.getByLabel("Vybrat další rámce ručně").check();
  await fw.getByRole("checkbox", { name: "CIS v8.1", exact: true }).check();
  await fw.getByTestId("cis-ig").getByRole("combobox").selectOption("2");
  await dlg.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(dlg).toBeHidden();
  await page.locator("tbody tr").first().getByRole("button").first().click();
  await expect(page.getByRole("dialog").getByTestId("cis-ig").getByRole("combobox")).toHaveValue("2");
  await page.getByRole("dialog").getByTestId("framework-scope").getByLabel("Vybrat další rámce ručně").uncheck();
  await page.getByRole("dialog").getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("přihlášení: připojení AD, zkouška přihlášení, poskytovatel SSO", async () => {
  await page.goto("/admin/login");
  const card = page.getByTestId("ad-login");
  await card.getByRole("button", { name: "Připojit AD" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Adresa řadiče domény").fill("ldaps://127.0.0.1:1");
  await dlg.getByLabel("Base DN").fill("DC=example,DC=test");
  await dlg.getByLabel("Účet pro čtení").fill("svc-contix@example.test");
  await dlg.getByLabel("Heslo účtu pro čtení").fill("e2e-heslo");
  await dlg.getByRole("checkbox", { name: /Povolit přihlášení účty tohoto AD/ }).uncheck();
  await dlg.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(dlg).toBeHidden();
  await expect(card).toContainText("ldaps://127.0.0.1:1");
  await card.locator("div.flex-wrap", { hasText: "ldaps://127.0.0.1:1" }).getByRole("button", { name: "Vyzkoušet" }).click();
  const tdlg = page.getByRole("dialog");
  await tdlg.getByLabel("Uživatelské jméno").fill("jan.novak");
  await tdlg.getByLabel("Heslo").fill("x");
  await tdlg.getByRole("button", { name: "Vyzkoušet" }).click();
  await expect(tdlg.getByTestId("ad-test-result")).toContainText("není dostupný");
  await tdlg.getByRole("button", { name: "Zavřít", exact: true }).last().click();
  await expect(tdlg).toBeHidden();
  const sso = page.getByTestId("sso-providers");
  await sso.getByRole("button", { name: "Přidat poskytovatele" }).click();
  const sdlg = page.getByRole("dialog");
  await sdlg.getByLabel("ID tenanta (Directory ID)").fill("contoso.onmicrosoft.com");
  await sdlg.getByLabel("ID klienta (Application ID)").fill("00000000-0000-0000-0000-000000000001");
  await sdlg.getByLabel("Tajný klíč klienta").fill("e2e-secret");
  await sdlg.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(sdlg).toBeHidden();
  await expect(sso).toContainText("/api/auth/oidc/sso-");
  await expect(page.getByTestId("breadcrumbs")).toContainText("Přihlášení");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("knihovna rámců: import CSV, SoA vlastního rámce, smazání", async () => {
  await page.goto("/controls/library");
  const lib = page.getByTestId("framework-library");
  await expect(lib).toContainText("Česko (CZ)");
  await expect(lib).toContainText("Evropská unie (EU)");
  await page.getByRole("button", { name: "Importovat rámec" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Soubor").setInputFiles({
    name: "sk.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("ID;Oddíl;Text\n§ 20 ods. 1;§ 20;Prevádzkovateľ prijme bezpečnostné opatrenia.\n§ 24;§ 24;Prevádzkovateľ hlási incident.\n"),
  });
  await dlg.getByLabel("Klíč").fill("sk-e2e");
  await dlg.getByLabel("Zkratka").fill("SK E2E");
  await dlg.getByLabel("Země").fill("SK");
  await dlg.getByLabel("Název", { exact: true }).fill("Zákon o kybernetickej bezpečnosti (e2e)");
  await dlg.getByRole("button", { name: "Načíst náhled" }).click();
  await expect(dlg.getByTestId("fw-preview")).toContainText("2 požadavků");
  await dlg.getByRole("button", { name: "Importovat", exact: true }).click();
  await expect(dlg).toBeHidden();
  const row = page.getByTestId("fw-x-sk-e2e");
  await expect(row).toContainText("SK E2E");
  await expect(lib).toContainText("Slovensko (SK)");
  await row.getByRole("button", { name: "Shoda (SoA)" }).click();
  await expect(page.getByText("Prevádzkovateľ hlási incident.")).toBeVisible();
  await page.goto("/controls/library");
  await page.getByTestId("fw-x-sk-e2e").getByRole("button", { name: /Smazat rámec/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Smazat", exact: true }).click();
  await expect(page.getByTestId("fw-x-sk-e2e")).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("regulatorní profil: dceřiná společnost mimo Česko s hlavním rámcem ISO 27001", async () => {
  await page.goto("/admin/companies");
  await page.getByRole("button", { name: "Společnost", exact: true }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Název", { exact: true }).fill("E2E Tochter GmbH");
  const prof = dlg.getByTestId("profile-picker");
  await prof.locator("select").first().selectOption("generic");
  await expect(prof.getByLabel("Režim podle zákona č. 264/2025 Sb.")).toHaveCount(0);
  await prof.locator("select").nth(1).selectOption("iso27001");
  await expect(prof).toContainText("Hlavní rámec: ISO 27001");
  // finanční subjekt podle DORA (ADR-084) – nezávisle na balíčku země
  await prof.getByLabel("Finanční subjekt podle DORA (nařízení EU 2022/2554)").check();
  await expect(prof).toContainText("DORA platí přímo ve všech státech EU");
  await dlg.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(dlg).toBeHidden();
  await expect(page.locator("tr", { hasText: "E2E Tochter GmbH" })).toContainText("ISO 27001");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("rizikový scénář s více hrozbami a zranitelnostmi", async () => {
  await page.goto("/risks/new");
  await page.getByLabel("Název rizika").fill("Únik dat z CRM");
  const more = page.getByTestId("more-threats");
  await chooseFirst(more.getByRole("combobox"));
  await chooseFirst(more.getByRole("combobox"));
  await expect(more.getByRole("button", { name: "Odebrat ze scénáře" })).toHaveCount(2);
  await chooseFirst(page.getByTestId("more-weaknesses").getByRole("combobox"));
  await page.getByRole("button", { name: "Založit riziko" }).click();
  await expect(page).toHaveURL(/\/risks\/[0-9a-f-]{36}$/);
  await page.getByTestId("detail-edit").click(); // detail se otevře jako přehled (v1.84)
  await expect(page.getByTestId("more-threats").getByRole("button", { name: "Odebrat ze scénáře" })).toHaveCount(2);
  await page.goto("/risks");
  await expect(page.locator("tr", { hasText: "Únik dat z CRM" })).toContainText("+2");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("výběr rámce: sledované rámce nahoře", async () => {
  await page.goto("/controls/soa");
  // ve skupině s více společnostmi se SoA vede za jednu společnost – zvolíme první (kořen)
  const pick = page.getByRole("button", { name: "Moje organizace", exact: true });
  await expect(page.getByRole("heading", { name: "Prohlášení o aplikovatelnosti", level: 1 })).toBeVisible();
  if (await pick.count()) await pick.click();
  const sel = page.locator("select").filter({ has: page.locator('optgroup[label="Sledované rámce"]') }).first();
  await expect(sel).toBeVisible();
  await expect(sel.locator('optgroup[label="Další rámce"] option').first()).toBeAttached();
  // v1.160: NIST CSF 2.0 – oficiální anglické znění s kategoriemi a příklady implementace
  await page.goto("/controls/soa?framework=csf2");
  if (await pick.count()) await pick.click();
  await expect(page.getByText("The organizational mission is understood and informs cybersecurity risk management").first()).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/soa-csf2.png` });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("informační servis NÚKIB: nahrání RSS a posouzení varování", async () => {
  await page.goto("/infoservice");
  await expect(page.getByRole("heading", { name: "Informační servis NÚKIB", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Zdroje", exact: true }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Soubor", { exact: true }).setInputFiles({
    name: "rss.xml",
    mimeType: "application/xml",
    buffer: Buffer.from(
      `<rss version="2.0"><channel><item><title>Varování NÚKIB E2E</title><link>https://nukib.gov.cz/x</link><guid>e2e-1</guid><pubDate>Wed, 21 Oct 2026 10:00:00 +0000</pubDate></item><item><title>NÚKIB upozorňuje na zranitelnost E2E</title><guid>e2e-2</guid></item></channel></rss>`,
    ),
  });
  await dlg.getByRole("button", { name: "Nahrát" }).click();
  await expect(dlg).toContainText("Načteno 2 položek.");
  await dlg.getByRole("button", { name: "Zrušit", exact: true }).click();
  const list = page.getByTestId("info-items");
  await expect(list).toContainText("Varování NÚKIB E2E");
  await list.locator("li", { hasText: "Varování NÚKIB E2E" }).getByRole("button", { name: "Posoudit" }).click();
  await page.getByRole("dialog").getByLabel("Závěr posouzení").fill("Netýká se nás.");
  await page.getByRole("dialog").getByRole("button", { name: "Uložit posouzení" }).click();
  await expect(list.locator("li", { hasText: "Varování NÚKIB E2E" })).toContainText("posouzeno");
  // ruční doplnění měsíce z přehledu NÚKIB
  await page.getByRole("button", { name: "Doplnit měsíc" }).click();
  const md = page.getByRole("dialog");
  await md.getByRole("combobox", { name: "Rok", exact: true }).selectOption("2026");
  await md.getByRole("combobox", { name: "Měsíc", exact: true }).selectOption("09");
  await md.getByLabel("Průnik", { exact: true }).fill("4");
  await md.getByLabel("Významný incident", { exact: true }).fill("1");
  await md.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(md).toBeHidden();
  await expect(page.getByTestId("info-stats")).toContainText("2026-09 ✎");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("AI Act: nový AI systém, screening, schválení a povinnosti", async () => {
  await page.goto("/aiact");
  await expect(page.getByRole("heading", { name: "Umělá inteligence (AI Act)", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Nový AI systém" }).click();
  await page.getByLabel("Název", { exact: true }).fill("Chatbot E2E");
  await page.getByLabel("Účel použití").fill("Odpovědi občanům");
  const sc = page.getByTestId("aiact-screening");
  await sc.getByLabel("Přímo komunikuje s lidmi (chatbot, hlasový asistent)").check();
  await expect(sc).toContainText("Omezené riziko (transparentnost)");
  await page.getByRole("button", { name: "Založit", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Chatbot E2E", level: 1 })).toBeVisible();
  await page.getByTestId("aiact-decision").getByRole("button", { name: "Schválit použití" }).click();
  await expect(page.getByTestId("aiact-decision")).toContainText("Schválil");
  await expect(page.getByTestId("aiact-obligations")).toContainText("čl. 4");
  await page.goto("/aiact");
  await expect(page.getByTestId("aiact-summary")).toBeVisible();
  await expect(page.getByRole("link", { name: "Chatbot E2E" })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("SOC 2: nová zakázka, kritéria, pracovní papír a mapování TSC", async () => {
  await page.goto("/soc2");
  await expect(page.getByRole("heading", { name: "Zprávy SOC 2", level: 1 })).toBeVisible();
  await page.getByRole("tab", { name: "Mapování TSC ↔ 409 / ISO" }).click();
  await expect(page.getByTestId("soc2-mapping")).toContainText("A.5.16");
  await page.getByRole("button", { name: "Nová zakázka SOC 2" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Název zakázky").fill("SOC 2 E2E");
  await dlg.getByLabel("Posuzovaný systém / služba").fill("Cloud E2E");
  await dlg.getByLabel("Období od").fill("2026-01-01");
  await dlg.getByLabel("Období do").fill("2026-06-30");
  await dlg.getByRole("button", { name: "Založit", exact: true }).click();
  await expect(page.getByRole("heading", { name: "SOC 2 E2E", level: 1 })).toBeVisible();
  const crit = page.getByTestId("soc2-criteria");
  await crit.getByText("CC6.2", { exact: true }).click();
  await page.getByRole("combobox", { name: "Závěr" }).last().selectOption("na");
  await page.getByRole("button", { name: "Uložit závěr" }).click();
  await expect(crit.locator("tr", { hasText: "CC6.2" }).first()).toContainText("Nerelevantní");
  await page.getByRole("tab", { name: /Zpráva/ }).click();
  await expect(page.getByTestId("soc2-readiness")).toContainText("Chybí datum zprávy");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("CRA: nový produkt, kategorie, požadavek a hlášení se lhůtami", async () => {
  await page.goto("/cra");
  await expect(page.getByRole("heading", { name: "Kybernetická odolnost produktů (CRA)", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Nový produkt" }).click();
  await page.getByLabel("Název", { exact: true }).fill("Brána E2E");
  await page.getByRole("combobox", { name: "Kategorie" }).selectOption("important_1");
  await page.getByRole("button", { name: "Založit", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Brána E2E", level: 1 })).toBeVisible();
  await expect(page.getByTestId("cra-gaps")).toContainText("Chybí SBOM");
  const req = page.getByTestId("cra-requirements");
  await req.locator("tr", { hasText: "Bezpečná výchozí konfigurace" }).getByRole("combobox").selectOption("done");
  await expect(req.locator("tr", { hasText: "Bezpečná výchozí konfigurace" }).getByRole("combobox")).toHaveValue("done");
  await page.getByRole("button", { name: "Nové hlášení" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Název", { exact: true }).fill("Zneužívaná zranitelnost E2E");
  await dlg.getByRole("button", { name: "Uložit", exact: true }).click();
  await expect(dlg).toBeHidden();
  await expect(page.getByTestId("cra-reports")).toContainText("Zneužívaná zranitelnost E2E");
  await page.getByTestId("cra-reports").getByText("Zneužívaná zranitelnost E2E").click();
  await expect(page.getByTestId("cra-report-text")).toContainText("Brána E2E");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("cra-findings")).toBeVisible();
  // dokumenty výrobce (v1.30): koncept prohlášení, údaje pro dokumenty
  await expect(page.getByRole("heading", { name: "Dokumenty výrobce" })).toBeVisible();
  await page.getByRole("button", { name: "Údaje pro dokumenty" }).click();
  await page.getByRole("dialog").getByLabel("Adresa výrobce").fill("Testovací 1, Praha");
  await page.getByRole("dialog").getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  const docHref = await page.getByRole("link", { name: "Zobrazit / PDF" }).first().getAttribute("href");
  const doc = await page.request.get(docHref!);
  expect(await doc.text()).toContain("Testovací 1, Praha");
  await page.goto("/cra");
  await page.getByRole("tab", { name: "Databáze OSV" }).click();
  await expect(page.getByTestId("cra-osv")).toContainText("Databáze je prázdná.");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("CRA distributor: doklady výrobce, oznámení CSAF a CPE (v1.16)", async () => {
  const H = { origin: new URL(page.url()).origin };
  const p = await (await page.request.post("/api/cra", { data: { name: "Kamera E2E", version: "2.4", role: "distributor", manufacturerName: "Acme", category: "default" }, headers: H })).json();
  await page.goto(`/cra/${p.id}`);
  const sup = page.getByTestId("cra-supply");
  await expect(sup).toContainText("Doklady výrobce (9 k ověření)");
  const ce = page.getByTestId("supply-ce_marking");
  await ce.getByRole("combobox").selectOption("ok");
  await ce.getByLabel(/Poznámka/).fill("Štítek na krabici");
  await ce.getByRole("button", { name: "Uložit" }).click();
  await expect(sup).toContainText("Doklady výrobce (8 k ověření)");
  await expect(page.getByTestId("supply-ce_marking")).toContainText("ověřeno");
  await page.getByTestId("supply-eu_doc").getByLabel(/Přiložit soubor/).setInputFiles({ name: "prohlaseni.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 e2e") });
  await expect(page.getByTestId("supply-eu_doc")).toContainText("prohlaseni.pdf");
  await expect(page.getByTestId("cra-findings")).toContainText("Produkt nemá SBOM, CPE ani oznámení výrobce");
  // oznámení výrobce CSAF
  await page.goto("/cra?tab=advisories");
  const csaf = {
    document: { csaf_version: "2.0", title: "Cam X auth bypass", publisher: { name: "Acme PSIRT", namespace: "https://acme.example" }, tracking: { id: "ACME-E2E-1", version: "1", current_release_date: "2026-10-20T00:00:00Z" } },
    product_tree: { branches: [{ category: "vendor", name: "Acme", branches: [{ category: "product_name", name: "Kamera E2E", branches: [{ category: "product_version_range", name: "vers:generic/<2.5", product: { product_id: "P1", name: "Acme Kamera E2E < 2.5" } }] }] }] },
    vulnerabilities: [{ cve: "CVE-2026-7777", title: "Auth bypass", product_status: { known_affected: ["P1"] }, remediations: [{ category: "vendor_fix", details: "Aktualizujte firmware na 2.5", product_ids: ["P1"] }] }],
  };
  await page.getByTestId("cra-advisories").getByLabel("Nahrát oznámení CSAF").setInputFiles({ name: "acme.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(csaf)) });
  await expect(page.getByTestId("cra-advisories")).toContainText("1 shoda s produkty");
  await expect(page.getByTestId("cra-advisories").getByRole("link", { name: "Kamera E2E" })).toBeVisible();
  await expect(page.getByTestId("cra-nvd")).toContainText("Povolit dohledání v NVD");
  // webhook z Harboru (v1.113): token se ukáže jednou
  await page.getByTestId("cra-harbor-wh-new").click();
  await expect(page.getByTestId("cra-harbor-wh-token")).toContainText("/api/public/harbor/webhook");
  await expect(page.getByTestId("cra-harbor-webhook")).toContainText("zapnutý");
  await page.getByTestId("cra-advisories").getByRole("link", { name: "Kamera E2E" }).click();
  const fnd = page.getByTestId("cra-findings");
  await expect(fnd).toContainText("CVE-2026-7777");
  await expect(fnd).toContainText("Oznámení výrobce");
  await expect(fnd.getByLabel("Opatření")).toHaveValue(/Aktualizujte firmware na 2.5/);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("rizikové scénáře z dat: deklarace schopnosti, vyhodnocení, přijetí návrhu jako rizika (v1.17)", async () => {
  const H = { origin: new URL(page.url()).origin };
  const prim = await (await page.request.post("/api/assets", { data: { name: "E2E portál objednávek", assetType: "business_service", confidentiality: 3, integrity: 3, availability: 4 }, headers: H })).json();
  const srv = await (await page.request.post("/api/assets", { data: { name: "E2E web server", assetType: "server" }, headers: H })).json();
  await page.request.post("/api/assets/links", { data: { primaryId: prim.id, supportingId: srv.id }, headers: H });
  await page.goto("/risks");
  await page.getByRole("link", { name: "Scénáře z dat" }).click();
  await expect(page.getByRole("heading", { name: "Rizikové scénáře z dat", level: 1 })).toBeVisible();
  await page.getByRole("tab", { name: "Profil schopností" }).click();
  const mfa = page.getByTestId("cap-mfa");
  await expect(mfa).toContainText("Neznámá");
  await mfa.getByRole("button", { name: "Doplnit deklaraci" }).click();
  await mfa.getByLabel("Stav").selectOption("weak");
  await mfa.getByLabel("Produkt / řešení").fill("Entra ID");
  await mfa.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByTestId("cap-mfa")).toContainText("Deklarováno");
  await page.getByRole("tab", { name: /Návrhy/ }).click();
  await page.getByRole("button", { name: "Vyhodnotit data" }).click();
  await expect(page.getByText(/Vyhodnoceno:/)).toBeVisible();
  const card = page.getByTestId("rsc-proposal").filter({ hasText: "Phishing a krádež přihlašovacích údajů" }).filter({ hasText: "E2E portál objednávek" });
  await expect(card).toContainText("Vícefaktorové ověření (MFA): Slabá");
  await card.getByRole("button", { name: "Přijmout jako riziko" }).click();
  const dlg = page.getByRole("dialog", { name: "Přijmout návrh jako riziko" });
  await expect(dlg.getByLabel("Název rizika")).toHaveValue("Phishing a krádež přihlašovacích údajů: E2E portál objednávek");
  await dlg.getByRole("button", { name: "Založit riziko" }).click();
  await expect(page.getByRole("heading", { name: "Phishing a krádež přihlašovacích údajů: E2E portál objednávek", level: 1 })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("pokrytí katalogu hrozeb: zdůvodněná nerelevantní hrozba u primárního aktiva (v1.18)", async () => {
  await page.goto("/risks/scenarios?tab=coverage");
  await expect(page.getByTestId("rsc-cov-summary")).toContainText("Posouzeno");
  await page.getByRole("button", { name: /E2E portál objednávek/ }).click();
  const row = page.getByTestId("rsc-cov-row").first();
  await expect(row).toContainText("Neposouzeno");
  await row.getByRole("button", { name: "Nerelevantní…" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Zdůvodnění").fill("Portál nezpracovává tuto kategorii dat (E2E).");
  await dlg.getByRole("button", { name: "Uložit" }).click();
  await expect(dlg).toBeHidden();
  await page.getByLabel("Filtr stavu").selectOption("not_relevant");
  await expect(page.getByTestId("rsc-cov-row").filter({ hasText: "Portál nezpracovává tuto kategorii dat (E2E)." })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("ochota riskovat a KRI, detekce ATT&CK (v1.22–v1.24)", async () => {
  await page.goto("/risks");
  await page.getByRole("link", { name: "Ochota riskovat a KRI" }).click();
  await expect(page.getByRole("heading", { name: "Ochota riskovat a KRI", level: 1 })).toBeVisible();
  const card = page.getByTestId("rap-appetite");
  await card.getByRole("button", { name: "Upravit" }).click();
  await card.getByLabel("Nejvyšší přijatelná úroveň").first().selectOption("medium");
  await card.getByRole("button", { name: "Uložit" }).click();
  await card.getByRole("button", { name: "Schválit" }).click();
  await expect(card).toContainText("Schváleno:");
  await expect(page.getByTestId("rap-kri-row").first()).toBeVisible();
  await page.goto("/risks/scenarios?tab=detection");
  await expect(page.getByTestId("rsc-det-row").first()).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("plán oprav: podíl prioritních, cílová verze, naplánovat opravu jako úkol, přehled (v1.100)", async () => {
  const headers = { origin: new URL(page.url()).origin };
  await page.request.post("/api/assets", { data: { name: "E2E-FIX-01", assetType: "server", criticality: "critical", ipAddresses: ["10.100.0.1"] }, headers });
  const vuln = (id: string) => ({ VulnerabilityID: id, PkgName: "e2e-openssl", InstalledVersion: "3.0.1", FixedVersion: "3.0.9", Severity: "CRITICAL", Title: `E2E ${id}` });
  const trivy = { ArtifactName: "E2E-FIX-01", Results: [{ Target: "E2E-FIX-01 (debian 12)", Class: "os-pkgs", Vulnerabilities: [vuln("CVE-2026-10001"), vuln("CVE-2026-10002")] }] };
  await page.goto("/vulnerabilities");
  await expandBar("vuln-summary-bar");
  await page.getByRole("button", { name: "Importovat sken" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.locator("input[type=file]").setInputFiles({ name: "trivy.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(trivy)) });
  await dlg.getByRole("button", { name: "Náhled" }).click();
  await dlg.getByRole("button", { name: /Importovat 2 nález/ }).click();
  await expect(dlg).toBeHidden();
  await page.goto("/vulnerabilities");
  await expandBar("vuln-summary-bar");
  await expect(page.getByTestId("vp-plan-coverage")).toContainText("prioritních");
  const row = page.locator("tr", { hasText: "cíl: verze 3.0.9" }).filter({ hasText: "e2e-openssl" });
  await expect(row).toBeVisible();
  await row.getByTestId("vp-plan-btn").click();
  await expect(row.getByTestId("vp-plan-task")).toBeVisible();
  await row.getByTestId("vp-plan-task").click();
  await expect(page.getByText("Aktualizovat balíček e2e-openssl").first()).toBeVisible();
  await page.goto("/");
  await expect(page.getByTestId("dash-tech")).toContainText("prioritních k opravě");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("import skenu zranitelností: náhled, import, triáž falešně pozitivní", async () => {
  const headers = { origin: new URL(page.url()).origin };
  await page.request.post("/api/assets", { data: { name: "E2E-SCAN-01", assetType: "server", ipAddresses: ["10.88.0.1"] }, headers });
  await page.goto("/vulnerabilities");
  await expandBar("vuln-summary-bar");
  await page.getByRole("button", { name: "Importovat sken" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.locator("input[type=file]").setInputFiles({ name: "sken.csv", mimeType: "text/csv", buffer: Buffer.from("host;ip;id;title;severity;port\nscan01;10.88.0.1;SSH-1;Slabé šifry SSH E2E;medium;22/tcp\n;10.88.9.9;X-1;Neznámý;low;80\n") });
  await dlg.getByRole("button", { name: "Náhled" }).click();
  await expect(dlg).toContainText("E2E-SCAN-01");
  await expect(dlg).toContainText("nenalezeno");
  await dlg.getByRole("button", { name: /Importovat 1 nález/ }).click();
  await expect(dlg).toBeHidden();
  const detail = page.locator("#vuln-scan-detail");
  await expect(detail).toContainText("Slabé šifry SSH E2E");
  await expect(detail).toContainText("10.88.9.9");
  await detail.getByLabel("Vybrat csv:SSH-1").check();
  await detail.getByRole("button", { name: "Falešně pozitivní" }).click();
  const tri = page.getByRole("dialog");
  await tri.getByLabel("Zdůvodnění").fill("Port 22 jen z interní sítě");
  await tri.getByRole("button", { name: "Falešně pozitivní" }).click();
  await expect(tri).toBeHidden();
  await expect(detail.getByText("Slabé šifry SSH E2E")).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("průběžné monitorování: nový monitor, běh, historie", async () => {
  const headers = { origin: new URL(page.url()).origin };
  await page.request.post("/api/controls", { data: { name: "E2E Aktualizace systémů", status: "implemented" }, headers });
  await page.request.post("/api/controls", { data: { name: "E2E Řízení přístupu serverů", status: "implemented", requirementIds: ["cz409:13/2/b"] }, headers });
  await page.goto("/controls");
  await page.getByRole("main").getByRole("link", { name: "Průběžné monitorování", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Průběžné monitorování", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Nový monitor" }).click();
  const dlg = page.getByRole("dialog");
  await choose(dlg.getByRole("combobox", { name: "Opatření" }), "E2E Aktualizace systémů");
  await dlg.getByLabel("Co se kontroluje").selectOption("eol_assets");
  await dlg.getByRole("button", { name: "Uložit" }).click();
  await expect(dlg).toBeHidden();
  const row = page.getByTestId("monitors").locator("tr", { hasText: "E2E Aktualizace systémů" });
  await row.getByRole("button", { name: "Spustit teď" }).click();
  await expect(row).toContainText("Splněno");
  await row.getByRole("button", { name: "Historie běhů" }).click();
  await expect(page.getByRole("dialog")).toContainText("aktivních systémů bez podpory výrobce");
  await page.keyboard.press("Escape");
  // v1.87 (ADR-182): hardening – kontroly podle požadavků opatření označené ★
  await page.getByRole("button", { name: "Nový monitor" }).click();
  const dlg2 = page.getByRole("dialog");
  await choose(dlg2.getByRole("combobox", { name: "Opatření" }), "E2E Řízení přístupu serverů");
  await dlg2.getByLabel("Co se kontroluje").selectOption("hardening_check");
  await expect(dlg2.getByTestId("mon-checks")).toContainText("Přihlášení roota přes SSH je zakázané ★");
  await dlg2.getByRole("button", { name: "Uložit" }).click();
  await expect(dlg2).toBeHidden();
  const row2 = page.getByTestId("monitors").locator("tr", { hasText: "E2E Řízení přístupu serverů" });
  await row2.getByRole("button", { name: "Spustit teď" }).click();
  await expect(row2).toContainText("Chyba");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("zpráva o ujištění dodavatele: nová zpráva, CUEC, mezery", async () => {
  const headers = { origin: new URL(page.url()).origin };
  const sup = await (await page.request.post("/api/suppliers", { data: { name: "E2E Cloud s.r.o.", significant: true }, headers })).json();
  await page.goto(`/suppliers/${sup.id}?tab=contracts`);
  const card = page.getByTestId("supplier-reports");
  await card.getByRole("button", { name: "Nová zpráva" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Název").fill("SOC 2 Type II E2E");
  await dlg.getByLabel("Období do").fill("2026-06-30");
  await dlg.getByRole("button", { name: "Založit" }).click();
  await expect(page.getByRole("heading", { name: "SOC 2 Type II E2E", level: 1 })).toBeVisible();
  await expect(page.getByTestId("report-gaps")).toContainText("Zpráva není přiložena");
  const cuec = page.getByTestId("report-items-cuec");
  await cuec.getByRole("button", { name: "Přidat" }).click();
  await cuec.getByPlaceholder("Text položky ze zprávy").fill("Zákazník pravidelně přezkoumává účty.");
  await cuec.getByRole("button", { name: "Založit" }).click();
  await expect(cuec).toContainText("Zákazník pravidelně přezkoumává účty.");
  await expect(page.getByTestId("report-gaps")).toContainText("bez vlastního opatření");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("dotazník zákazníka a Trust Center: import, ruční odpověď, veřejná stránka", async () => {
  await page.goto("/trust");
  await expect(page.getByRole("heading", { name: "Dotazníky zákazníků a Trust Center", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Nahrát dotazník" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Zákazník").fill("E2E Zákazník");
  await dlg.locator("input[type=file]").setInputFiles({ name: "q.csv", mimeType: "text/csv", buffer: Buffer.from("ID;Question;Answer\nQ1;Do you perform regular backups?;\nQ2;Is MFA enforced for administrators?;\n") });
  await dlg.getByRole("button", { name: "Náhled" }).click();
  await expect(dlg).toContainText("Nalezeno 2 otázek");
  await dlg.getByRole("button", { name: /Importovat 2 otázek/ }).click();
  await expect(page.getByRole("heading", { name: "E2E Zákazník", level: 1 })).toBeVisible();
  const items = page.getByTestId("qa-items");
  const first = items.locator("li").first();
  await first.getByRole("combobox", { name: "Odpověď" }).selectOption("yes");
  await expect(first).toContainText("Návrh");
  await first.getByRole("button", { name: "Schválit", exact: true }).click();
  await expect(first).toContainText("Schváleno");
  // Trust Center
  await page.goto("/trust/center");
  const tc = page.getByTestId("trust-center");
  await tc.getByLabel("Název stránky").fill("E2E Trust");
  await tc.getByLabel("Adresa stránky").fill("e2e-trust");
  await tc.getByText("Stránka je zveřejněná").click();
  await tc.getByRole("button", { name: "Uložit" }).click();
  await expect(tc.getByRole("link", { name: /\/t\/e2e-trust/ })).toBeVisible();
  await page.goto("/t/e2e-trust?lang=cs");
  await expect(page.getByRole("heading", { name: "E2E Trust", level: 1 })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("vazby záznamů: klikací čip, Kde je záznam použit, vazby produktu CRA", async () => {
  const origin = { origin: new URL(page.url()).origin };
  const asset = await (await page.request.post("/api/assets", { data: { name: "E2E-VAZBY-SRV", assetType: "server" }, headers: origin })).json();
  const ctl = await (await page.request.post("/api/controls", { data: { name: "E2E opatření vazeb", status: "implemented", effectiveness: "effective", assetIds: [asset.id] }, headers: origin })).json();
  const inc = await (await page.request.post("/api/incidents", { data: { title: "E2E incident vazeb", kind: "incident", category: "dos", detectedAt: new Date().toISOString() }, headers: origin })).json();
  await page.request.patch(`/api/incidents/${inc.id}`, { data: { assetIds: [asset.id], controlIds: [ctl.id] }, headers: origin });
  // detail incidentu: navázané opatření je odkaz
  await page.goto(`/incidents/${inc.id}`);
  await page.getByRole("main").getByRole("link", { name: "E2E opatření vazeb" }).first().click();
  await expect(page.getByRole("heading", { name: /E2E opatření vazeb/, level: 1 })).toBeVisible();
  await page.getByRole("tab", { name: "Vazby" }).click();
  await expect(page.getByTestId("linked-records")).toContainText("E2E incident vazeb");
  // detail aktiva: zpětné vazby (incident, opatření) – záložka v adrese
  await page.goto(`/assets/${asset.id}?tab=governance`);
  const lr = page.getByTestId("linked-records");
  await expect(lr).toContainText("Incidenty");
  // opatření a dodavatelé aktiva jsou v kartě Vazby aktiva (v1.151), kde jde vazbu i upravit
  await expect(page.getByTestId("asset-grc")).toContainText("E2E opatření vazeb");
  await expect(lr).not.toContainText("E2E opatření vazeb");
  // produkt CRA: vazba na aktivum → objeví se u aktiva
  const p = await (await page.request.post("/api/cra", { data: { name: "E2E produkt vazeb", role: "manufacturer", category: "default" }, headers: origin })).json();
  await page.goto(`/cra/${p.id}`);
  const card = page.getByTestId("cra-links");
  await card.getByPlaceholder(/Hledat aktivum/).fill("E2E-VAZBY");
  await page.getByRole("option", { name: /E2E-VAZBY-SRV/ }).click();
  await card.getByRole("button", { name: "Uložit" }).click();
  await expect(card.getByRole("link", { name: "E2E-VAZBY-SRV" })).toBeVisible();
  await page.goto(`/assets/${asset.id}?tab=governance`);
  await expect(page.getByTestId("linked-records")).toContainText("E2E produkt vazeb");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("ovládání: Ctrl+K, filtry v adrese, potvrzovací dialog, neuložené změny, mobilní menu", async () => {
  // rychlé hledání: záznam podle názvu i stránka z menu
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Hledat…/ })).toBeVisible();
  await page.keyboard.press("Control+k");
  const pal = page.getByRole("dialog", { name: "Rychlé hledání" });
  await pal.getByRole("combobox").fill("E2E-VAZBY");
  await expect(pal.getByRole("option", { name: /E2E-VAZBY-SRV/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: /E2E-VAZBY-SRV/, level: 1 })).toBeVisible();
  await page.keyboard.press("Control+k");
  await pal.getByRole("combobox").fill("dodavat");
  await pal.getByRole("option", { name: "Dodavatelé" }).click();
  await expect(page).toHaveURL(/\/suppliers$/);
  // naposledy otevřené
  await page.keyboard.press("Control+k");
  await expect(pal.getByRole("option", { name: /E2E-VAZBY-SRV/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pal).toBeHidden();
  // filtr rizik v adrese přežije návrat z detailu
  await page.goto("/risks");
  await page.getByPlaceholder(/Hledat/).first().fill("Ransomware");
  await expect(page).toHaveURL(/q=Ransomware/);
  await page.getByRole("link", { name: /Ransomware/ }).first().click();
  await page.goBack();
  await expect(page.getByPlaceholder(/Hledat/).first()).toHaveValue("Ransomware");
  // řazení v adrese (v1.09)
  await page.getByRole("columnheader", { name: /Úroveň/ }).getByRole("button").click();
  await expect(page).toHaveURL(/sort=level%3Adesc|sort=level:desc/);
  // potvrzovací dialog: Esc akci zruší
  await page.removeLocatorHandler(page.getByRole("alertdialog"));
  const sup = await (await page.request.post("/api/suppliers", { data: { name: "E2E smazat dialog" }, headers: { origin: new URL(page.url()).origin } })).json();
  await page.goto(`/suppliers/${sup.id}`);
  await page.getByRole("button", { name: "Smazat" }).first().click();
  const dlg = page.getByRole("alertdialog");
  await expect(dlg).toContainText("Potvrzení");
  await page.keyboard.press("Escape");
  await expect(dlg).toBeHidden();
  await expect(page.getByRole("heading", { name: "E2E smazat dialog", level: 1 })).toBeVisible();
  // neuložené změny: odchod se potvrdí, „Zrušit“ ponechá stránku
  await page.getByTestId("detail-edit").click();
  await page.getByLabel("Název").first().fill("E2E smazat dialog – upraveno");
  await page.getByRole("navigation").getByRole("link", { name: "Rizika" }).first().click();
  await expect(dlg).toContainText("Neuložené změny");
  await dlg.getByRole("button", { name: "Zrušit" }).click();
  await expect(page).toHaveURL(new RegExp(`/suppliers/${sup.id}`));
  await page.getByRole("navigation").getByRole("link", { name: "Rizika" }).first().click();
  await dlg.getByRole("button", { name: "Odejít bez uložení" }).click();
  await expect(page).toHaveURL(/\/risks$/);
  await page.addLocatorHandler(page.getByRole("alertdialog"), async (d) => {
    await d.getByRole("button").last().click();
  });
  // mobilní menu
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("navigation").getByRole("link", { name: "Aktiva" }).first().click();
  await expect(page).toHaveURL(/\/assets$/);
  await expect(page.getByRole("navigation").getByRole("link", { name: "Aktiva" }).first()).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("znalostní báze: nový článek, náhled, zveřejnění, hledání Ctrl+K", async () => {
  await page.goto("/knowledge");
  await expect(page.getByRole("heading", { name: "Znalostní báze", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Nový článek" }).click();
  await page.getByLabel("Název", { exact: true }).fill("E2E runbook phishing");
  await page.getByLabel("Štítky").fill("SOC, phishing");
  await page.getByLabel("Stav").selectOption("published");
  await page.getByLabel("Obsah").fill("## Postup\nOvěřte odesílatele a **zablokujte** doménu.");
  await expect(page.getByText("zablokujte", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Založit" }).click();
  await expect(page.getByRole("heading", { name: "E2E runbook phishing", level: 1 })).toBeVisible();
  await expect(page.getByText("Zveřejněno")).toBeVisible();
  await page.goto("/knowledge?q=runbook");
  await expect(page.getByRole("link", { name: /E2E runbook phishing/ })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("štítek rámce v záhlaví modulů podle profilu společnosti", async () => {
  for (const path of ["/risks", "/incidents", "/controls"]) {
    await page.goto(path);
    const badge = page.getByTestId("framework-badge");
    if (await badge.count()) await expect(badge.first()).toContainText(/Rámec:|DORA/);
  }
  expect(errors, errors.join("\n")).toEqual([]);
});

test("jazyk ovládání: přepnutí do angličtiny v profilu a zpět", async () => {
  await page.goto("/profile");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "My profile" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Regulations/ })).toBeVisible();
  await page.goto("/legislation");
  await expect(page.getByRole("heading", { name: "Legislation" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add regulation" })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await page.goto("/profile");
  await page.getByRole("button", { name: /Výchozí jazyk organizace|Organization default/ }).click();
  await expect(page.getByRole("heading", { name: "Můj profil" })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("motivy v barvách roku 2027 (v1.149)", async () => {
  await page.goto("/profile");
  const html = page.locator("html");
  for (const [name, key] of [["Aqua 2027", "aqua"], ["Šalvěj", "sage"], ["Galerie", "gallery"], ["Webster", "webster"]] as const) {
    await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
    await expect(html).toHaveAttribute("data-theme", key);
  }
  // Aqua Splash je přesně na kroku brand-300
  await page.getByRole("button", { name: /^Aqua 2027/ }).click();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--color-brand-300").trim().toLowerCase())).toBe("#85ced1");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "aqua");
  // v1.149.1: vlastní boční panel motivu (antracit RAL 7016)
  await expect(page.locator(".app-sidebar").first()).toHaveCSS("background-color", "rgb(56, 62, 66)");
  // zpět na výchozí motiv (další testy počítají s ním)
  await page.getByRole("button", { name: /^Noc/ }).click();
  await expect(html).toHaveAttribute("data-theme", "night");
  expect(errors, errors.join("\n")).toEqual([]);
});

// náhledy vzhledu (v1.08) – jen na vyžádání: E2E_SHOTS=adresář
test("mapy a půdorysy: nahrání, umístění aktiva, semafor (v1.25)", async () => {
  await page.goto("/assets");
  const headers = { origin: new URL(page.url()).origin };
  const asset = await (await page.request.post("/api/assets", { data: { name: "E2E switch patro", assetType: "network_device" }, headers })).json();
  await page.goto("/assets/maps");
  await expect(page.getByRole("heading", { name: "Mapy a půdorysy", level: 1 })).toBeVisible();
  // mapy jsou záložka Aktiv (v1.196) – v menu je zvýrazněná položka Aktiva
  await expect(page.locator("nav a.nav-active")).toHaveText(["Aktiva"]);
  await expect(page.getByTestId("subnav").locator('[aria-current="page"]')).toContainText("Mapy a půdorysy");
  await page.getByRole("button", { name: "Nahrát mapu" }).click();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.locator('input[type="file"]').setInputFiles({ name: "patro.png", mimeType: "image/png", buffer: png });
  await page.getByLabel("Název", { exact: true }).fill("E2E 1. NP");
  await page.getByLabel("Budova").fill("E2E budova");
  await page.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByRole("heading", { name: "E2E 1. NP" })).toBeVisible();
  await page.getByRole("button", { name: "Umísťovat aktiva" }).click();
  await page.getByPlaceholder(/Hledat/).first().fill("E2E switch");
  await page.getByRole("option", { name: /E2E switch patro/ }).first().click();
  await page.getByTestId("map-viewport").locator("img").click({ position: { x: 40, y: 10 } });
  await expect(page.getByTestId("marker-unknown")).toHaveCount(1);
  await page.getByRole("button", { name: "Hotovo" }).click();
  await page.getByTestId("marker-unknown").click();
  await expect(page.getByRole("link", { name: "E2E switch patro" })).toBeVisible();
  await page.goto(`/assets/${asset.id}?tab=governance`);
  await expect(page.getByText("Na mapě")).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("bezpečnostní zóny: výchozí sada, rozsah IP, mapa a zóna v detailu aktiva (v1.97)", async () => {
  await page.goto("/assets");
  const headers = { origin: new URL(page.url()).origin };
  const asset = await (await page.request.post("/api/assets", { data: { name: "E2E zónový server", assetType: "server", ipAddresses: ["10.197.3.10"] }, headers })).json();
  await page.getByTestId("subnav").getByRole("link", { name: "Bezpečnostní zóny" }).click();
  await expect(page.getByRole("heading", { name: "Bezpečnostní zóny", level: 1 })).toBeVisible();
  await page.getByTestId("zn-defaults").click();
  await expect(page.getByTestId("zn-band-server")).toBeVisible();
  await expect(page.getByTestId("zn-list")).toContainText("Servery");
  await page.getByTestId("zn-list").locator("div", { hasText: "Servery" }).getByRole("button", { name: "Upravit zónu" }).first().click();
  await page.getByTestId("zn-cidrs").fill("10.197.3.0/24");
  await page.getByTestId("zn-save").click();
  await page.getByTestId("zn-assign").click();
  await expect(page.getByTestId("zn-chip").filter({ hasText: "E2E zónový server" })).toBeVisible();
  await page.goto(`/assets/${asset.id}`);
  await expect(page.getByTestId("asset-zone")).toBeVisible();
  await expect(page.getByTestId("asset-zone").locator("option").first()).toHaveText("Podle IP: Servery");
  await page.getByTestId("asset-zone").selectOption({ label: "DMZ" });
  await expect(page.getByTestId("asset-zone-mode")).toHaveText("ručně");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("lokality: budova, serverovna s fyzickou bezpečností, umístění serveru, filtr mapy zón (v1.104)", async () => {
  await page.goto("/assets");
  const headers = { origin: new URL(page.url()).origin };
  const srv = await (await page.request.post("/api/assets", { data: { name: "E2E-LOK-SRV", assetType: "server", criticality: "high" }, headers })).json();
  await page.getByTestId("subnav").getByRole("link", { name: "Lokality" }).click();
  await expect(page.getByRole("heading", { name: "Lokality", level: 1 })).toBeVisible();
  await page.getByTestId("loc-new").click();
  await page.getByTestId("loc-name").fill("E2E Budova Zlín");
  await page.getByTestId("loc-kind").selectOption("building");
  // adresa a poloha (v1.114)
  await page.getByTestId("loc-street").fill("Třída Tomáše Bati 5");
  await page.getByTestId("loc-zip").fill("760 01");
  await page.getByTestId("loc-city").fill("Zlín");
  await expect(page.getByTestId("loc-pick-map")).toBeVisible();
  await page.getByTestId("loc-lat").fill("49.2265");
  await page.getByTestId("loc-lng").fill("17.6670");
  await page.getByTestId("loc-save").click();
  await expect(page.getByTestId("loc-tree")).toContainText("E2E Budova Zlín");
  await expect(page.getByTestId("loc-address")).toContainText("Třída Tomáše Bati 5, 760 01 Zlín");
  await expect(page.getByTestId("loc-detail-map")).toBeVisible();
  await page.getByTestId("loc-map-toggle").click();
  await expect(page.getByTestId("loc-overview-map")).toBeVisible();
  await page.getByTestId("loc-add-child").click();
  await page.getByTestId("loc-name").fill("E2E Serverovna");
  await page.getByTestId("loc-kind").selectOption("server_room");
  await page.getByTestId("loc-ctl-access_control").selectOption("yes");
  await page.getByTestId("loc-ctl-ups").selectOption("partial");
  // revize UPS (v1.111) – poslední před dvěma lety → po termínu
  await page.getByTestId("loc-rev-last-ups").fill("2024-01-15");
  await page.getByTestId("loc-save").click();
  await expect(page.getByTestId("loc-rev-ups")).toContainText("revize po termínu");
  await expect(page.getByTestId("loc-detail")).toContainText("E2E Budova Zlín");
  await expect(page.getByTestId("loc-physical")).toContainText("Částečně");
  await page.getByTestId("loc-place").click();
  await page.getByRole("dialog").getByPlaceholder(/Hledat aktivum/).fill("E2E-LOK");
  await page.getByRole("option", { name: /E2E-LOK-SRV/ }).click();
  await page.getByTestId("loc-place-save").click();
  await expect(page.getByTestId("loc-assets")).toContainText("E2E-LOK-SRV");
  // rack v serverovně a umístění techniky do racku (v1.115)
  const rack = await (await page.request.post("/api/assets", { data: { name: "E2E-RACK-A", assetType: "rack" }, headers })).json();
  await (await page.request.post("/api/assets", { data: { name: "E2E-LOK-SW", assetType: "network_device" }, headers })).json();
  const srId = (await (await page.request.get("/api/premises", { headers })).json()).nodes.find((n: any) => n.name === "E2E Serverovna").id;
  await page.request.post(`/api/premises/${srId}/assets`, { data: { assetIds: [rack.id] }, headers });
  await page.reload();
  await expect(page.getByTestId("loc-tree-rack")).toContainText("E2E-RACK-A");
  await page.getByTestId("loc-tree-rack").click();
  await page.getByTestId("loc-rack-E2E-RACK-A").getByTestId("loc-rack-place").click();
  await page.getByRole("dialog").getByPlaceholder(/Hledat aktivum/).fill("E2E-LOK-SW");
  await page.getByRole("option", { name: /E2E-LOK-SW/ }).click();
  await page.getByTestId("loc-place-save").click();
  await expect(page.getByTestId("loc-rack-E2E-RACK-A")).toContainText("E2E-LOK-SW");
  await page.goto(`/assets/${srv.id}`);
  await expect(page.getByTestId("asset-location")).toHaveText(/E2E Budova Zlín › E2E Serverovna/);
  // zóna v serverovně a filtr mapy podle budovy
  await page.goto("/assets/zones");
  await page.getByTestId("zn-list").locator("div", { hasText: "Servery" }).getByRole("button", { name: "Upravit zónu" }).first().click();
  await page.getByTestId("zn-location-select").selectOption({ label: "\u00a0\u00a0E2E Serverovna" });
  await page.getByTestId("zn-save").click();
  await expect(page.getByTestId("zn-list")).toContainText("E2E Budova Zlín › E2E Serverovna");
  await page.getByTestId("zn-location").selectOption({ label: "E2E Budova Zlín" });
  await expect(page.getByTestId("zn-list")).toContainText("Servery");
  await expect(page.getByTestId("zn-list")).not.toContainText("DMZ");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("objekt ve formuláři aktiva: druh lokality, nadřazená lokalita, bez IP adres; server do lokality (v1.107.2)", async () => {
  await page.goto("/assets/new");
  await page.getByLabel("Název *").fill("E2E Budova Brno");
  await page.getByLabel("Typ aktiva").selectOption("facility");
  await expect(page.getByTestId("asset-facility-card")).toBeVisible();
  await expect(page.getByLabel("IP adresy")).toHaveCount(0);
  await page.getByTestId("asset-facility-kind").selectOption("building");
  await page.getByRole("button", { name: "Uložit" }).click();
  await expect(page).toHaveURL(/\/assets\/[0-9a-f-]{36}$/);
  const bld = page.url().split("/").pop()!;
  // detail budovy: karta Umístění místo technických údajů (v1.108)
  await expect(page.getByTestId("asset-place-card")).toBeVisible();
  await expect(page.getByTestId("asset-tech-card")).toHaveCount(0);
  await page.goto("/assets/new");
  await page.getByLabel("Název *").fill("E2E Serverovna Brno");
  await page.getByLabel("Typ aktiva").selectOption("facility");
  await page.getByTestId("asset-facility-kind").selectOption("server_room");
  await page.getByTestId("asset-facility-parent").selectOption({ label: "E2E Budova Brno" });
  await page.getByRole("button", { name: "Uložit" }).click();
  await expect(page).toHaveURL(/\/assets\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("asset-location")).toHaveText(/E2E Budova Brno/);
  await page.goto("/assets/new");
  await page.getByLabel("Název *").fill("E2E-BRNO-SRV");
  await page.getByLabel("Typ aktiva").selectOption("server");
  await page.getByTestId("asset-place").selectOption({ label: "\u00a0\u00a0E2E Serverovna Brno" });
  await page.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByTestId("asset-location")).toHaveText(/E2E Budova Brno › E2E Serverovna Brno/);
  expect(bld).toMatch(/^[0-9a-f-]{36}$/);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("certifikáty osob: externí pracovník dodavatele se souborem, filtr platnosti (v1.105)", async () => {
  await page.goto("/awareness/certs");
  await expect(page.getByTestId("pc-card")).toBeVisible();
  await page.getByTestId("pc-new").click();
  await page.getByTestId("pc-mode-external").click();
  await page.getByTestId("pc-holder-name").fill("E2E Jan Technik");
  await page.getByTestId("pc-name").fill("E2E Fortinet NSE4");
  await page.getByTestId("pc-valid").fill("2026-01-31");
  await page.getByTestId("pc-file").setInputFiles({ name: "nse4.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 e2e") });
  await page.getByTestId("pc-save").click();
  await expect(page.getByTestId("pc-table")).toContainText("E2E Jan Technik");
  await expect(page.getByTestId("pc-table")).toContainText("Externí osoba");
  await page.getByTestId("pc-filter-expired").click();
  await expect(page.getByTestId("pc-table")).toContainText("E2E Fortinet NSE4");
  await page.getByTestId("pc-filter-valid").click();
  await expect(page.getByTestId("pc-card")).not.toContainText("E2E Fortinet NSE4");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("kvalifikace pracovníků dodavatele: požadavek splněný certifikátem z dotazníku (v1.112)", async () => {
  await page.goto("/suppliers");
  await page.getByText("E2E Cloud s.r.o.", { exact: true }).first().click();
  await page.getByRole("tab", { name: "Smlouvy a dotazníky" }).click();
  const box = page.getByTestId("pc-qualification");
  await expect(box).toContainText("Žádný požadavek");
  await page.getByTestId("pc-req-edit").click();
  await page.getByTestId("pc-req-add").click();
  await page.getByTestId("pc-req-name-0").fill("CCNA");
  await page.getByTestId("pc-req-save").click();
  await expect(box).toContainText("Splněno (1/1)");
  await expect(box).toContainText("Jan Technik");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("historické zranitelnosti: náhled kritérií a pravidlo utlumení (v1.106)", async () => {
  await page.goto("/vulnerabilities");
  await expandBar("vuln-summary-bar");
  const card = page.getByTestId("vsup-card");
  await expect(card).toBeVisible();
  await page.getByTestId("vsup-offline").fill("45");
  await expect(page.getByTestId("vsup-preview")).toContainText("otevřených zranitelností");
  await page.getByTestId("vsup-reason").fill("Vypnuté virtuály – data z neaktivních agentů");
  await page.getByTestId("vsup-rule-name").fill("E2E vypnuté virtuály");
  await page.getByTestId("vsup-rule-save").click();
  await expect(page.getByTestId("vsup-rules")).toContainText("E2E vypnuté virtuály");
  await expect(page.getByTestId("vsup-rules")).toContainText("aktivum nehlášeno > 45 dní");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("CRA: nastavení Harboru a obraz produktu (v1.107)", async () => {
  await page.goto("/cra");
  const headers = { origin: new URL(page.url()).origin };
  const p = await (await page.request.post("/api/cra", { data: { name: "E2E Harbor aplikace", harborRef: "shop/e2e-web:1.0" }, headers })).json();
  await page.goto(`/cra/${p.id}`);
  await expect(page.getByTestId("cra-harbor-ref")).toHaveValue("shop/e2e-web:1.0");
  await expect(page.getByTestId("cra-harbor-state")).toContainText("shop/e2e-web:1.0");
  await expect(page.getByTestId("cra-harbor-state")).toContainText("zatím nenačteno");
  await expect(page.getByTestId("cra-harbor-sync")).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("CRA: CONTIX hlídá vlastní komponenty (v1.133)", async () => {
  await page.goto("/cra?tab=osv");
  const card = page.getByTestId("cra-self-monitor");
  await expect(card).toContainText("CONTIX hlídá vlastní komponenty");
  await card.getByRole("button", { name: "Obnovit SBOM" }).click();
  await expect(card.getByRole("link", { name: "Otevřít produkt CONTIX" })).toBeVisible();
  await card.getByRole("link", { name: "Otevřít produkt CONTIX" }).click();
  await expect(page.getByRole("heading", { name: /^CONTIX/, level: 1 })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("CRA: zdroj SBOM z adresy (v1.130)", async () => {
  await page.goto("/cra");
  const headers = { origin: new URL(page.url()).origin };
  const p = await (await page.request.post("/api/cra", { data: { name: "E2E Wombat" }, headers })).json();
  await page.goto(`/cra/${p.id}`);
  await page.getByTestId("cra-sbom-source-add").click();
  await page.getByPlaceholder("https://wombat.example/api/system/sbom").fill("https://wombat.example/api/system/sbom");
  await page.getByPlaceholder("Bearer token").fill("wsb_e2e-token");
  await page.getByTestId("cra-sbom-source-save").click();
  const stav = page.getByTestId("cra-sbom-source-state");
  await expect(stav).toContainText("Zatím nestaženo");
  await expect(stav).toContainText("automaticky denně");
  await expect(page.getByTestId("cra-sbom-source")).toContainText("https://wombat.example/api/system/sbom");
  await expect(page.getByTestId("cra-sbom-source-sync")).toBeVisible();
  // token se do stránky nevrací
  await expect(page.getByTestId("cra-sbom-source")).not.toContainText("wsb_e2e-token");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("tento týden a kalendář lhůt s exportem .ics (v1.98)", async () => {
  await page.goto("/");
  await expect(page.getByTestId("week-card")).toBeVisible();
  await expect(page.getByTestId("week-card")).toContainText("Co mám udělat tento týden");
  await page.getByTestId("nav-calendar").click();
  await expect(page.getByRole("heading", { name: "Kalendář lhůt", level: 1 })).toBeVisible();
  // test obnovy zálohy je vždy v kalendáři správce (zákonná lhůta)
  await expect(page.getByTestId("cal-item").filter({ hasText: "Test obnovy zálohy" })).toBeVisible();
  await page.getByTestId("cal-legal").uncheck();
  await expect(page.getByTestId("cal-legal")).not.toBeChecked();
  const href = await page.getByTestId("cal-ics").getAttribute("href");
  expect(href).toContain("/api/calendar/contix-lhuty.ics");
  const r = await page.request.get(href!);
  expect(r.status()).toBe(200);
  expect(await r.text()).toContain("BEGIN:VCALENDAR");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("přehled: technická bezpečnost včetně testů, monitoringu a zón, provozu (v1.99)", async () => {
  await page.goto("/");
  const tech = page.getByTestId("dash-tech");
  await expect(tech).toBeVisible();
  // vyplněné oblasti jsou v sekci, prázdné (bez testů) v „Zatím nevyplněné oblasti“ – karta musí být na přehledu tak či tak
  await expect(tech.getByRole("link", { name: /^Certifikáty a TLS/ })).toBeVisible();
  await expect(tech.getByRole("link", { name: /^Provoz a zálohy/ })).toBeVisible();
  for (const title of [/^Bezpečnostní testy/, /^Monitoring a zóny/]) await expect(page.locator("main").getByRole("link", { name: title }).last()).toBeVisible();
  await page.screenshot({ path: "/tmp/dash-tech.png", fullPage: true });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("zóny: návrh rozsahů, řízený přechod; odběr kalendáře adresou (v1.101)", async () => {
  const headers = { origin: new URL(page.url()).origin };
  const mk = async (name: string, ip: string, assetType: string) => (await (await page.request.post("/api/assets", { data: { name, assetType, ipAddresses: [ip] }, headers })).json()) as { id: string };
  const pc = await mk("E2E-Z101-PC", "10.201.2.15", "workstation");
  const fw = await mk("E2E-Z101-FW", "10.201.9.1", "security_device");
  expect((await page.request.post("/api/assets/dependencies", { data: { fromId: pc.id, toId: fw.id }, headers })).status()).toBeLessThan(300);
  await page.goto("/assets/zones");
  await page.getByTestId("zn-suggest").click();
  const sg = page.getByRole("dialog");
  await expect(sg.getByTestId("zn-sg-item").filter({ hasText: "10.201.2.0/24" })).toBeVisible();
  await sg.getByTestId("zn-sg-item").filter({ hasText: "10.201.2.0/24" }).getByTestId("zn-sg-zone").selectOption({ label: "Uživatelé ★" });
  await sg.getByTestId("zn-sg-item").filter({ hasText: "10.201.9.0/24" }).getByTestId("zn-sg-zone").selectOption({ label: "Správa ★" });
  await sg.getByTestId("zn-sg-apply").click();
  await expect(sg).toBeHidden();
  const flow = page.getByTestId("zn-flow").filter({ hasText: "E2E-Z101-PC" });
  await expect(flow).toBeVisible();
  await flow.getByTestId("zn-flow-set").click();
  await page.getByTestId("zn-flow-via").selectOption({ label: "E2E-Z101-FW" });
  await page.getByTestId("zn-flow-note").fill("pravidlo 42");
  await page.getByTestId("zn-flow-save").click();
  await expect(flow.getByTestId("zn-flow-control")).toContainText("přes E2E-Z101-FW");
  // odběr kalendáře
  await page.goto("/calendar");
  await page.getByTestId("cal-feed-open").click();
  await page.getByTestId("cal-feed-create").click();
  const url = (await page.getByTestId("cal-feed-url").locator("code").textContent())!;
  expect(url).toContain("/api/public/calendar/cal_");
  await expect(page.getByTestId("cal-feed-item")).toHaveCount(1);
  const ctx = await page.context().browser()!.newContext();
  const r = await ctx.request.get(new URL(url).pathname.replace(/^/, new URL(page.url()).origin));
  expect(r.status()).toBe(200);
  expect(await r.text()).toContain("BEGIN:VCALENDAR");
  await ctx.close();
  page.once("dialog", (d) => void d.accept());
  await page.getByTestId("cal-feed-item").getByRole("button", { name: "Zrušit" }).click();
  await expect(page.getByTestId("cal-feed-item")).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("žádosti o přístup: import osob, žádost, vyřízení (v1.26)", async () => {
  await page.goto("/access");
  await expect(page.getByRole("heading", { name: "Žádosti o přístup", level: 1 })).toBeVisible();
  const headers = { origin: new URL(page.url()).origin };
  await page.request.post("/api/access/resources", { data: { name: "E2E VPN", kind: "ad_group", approvalManager: false, approvalOwner: false, adGroup: "CN=VPN,OU=Groups,DC=e2e,DC=test" }, headers });
  await page.getByRole("tab", { name: "Osoby" }).click();
  await page.getByRole("button", { name: "Import z personalistiky" }).click();
  const csv = "Osobní číslo;Příjmení;Jméno;E-mail;Útvar;Nadřízený\n900;Šéfová;Eva;sefova@e2e.test;IT;\n901;Technik;Tomáš;technik@e2e.test;IT;900\n";
  await page.locator('input[type="file"]').setInputFiles({ name: "perm.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByText("Nové: 2")).toBeVisible();
  await page.getByRole("button", { name: "Importovat (2)" }).click();
  await expect(page.getByRole("cell", { name: /Tomáš Technik/ })).toBeVisible();
  await page.getByRole("button", { name: "Nová žádost" }).click();
  const dlg = page.getByRole("dialog");
  await choose(dlg.getByLabel("Osoba"), "Tomáš Technik (IT)");
  await choose(dlg.getByLabel("Oprávnění"), "E2E VPN · Skupina AD");
  await dlg.getByLabel("Zdůvodnění").fill("Práce na dálku");
  await dlg.getByRole("button", { name: "Odeslat žádost" }).click();
  await expect(page.getByRole("dialog").getByText("Schváleno – k vyřízení")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Přístup nastaven" }).click();
  await expect(page.getByRole("dialog").getByText("Vyřízeno")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Přidělená oprávnění" }).click();
  await expect(page.getByRole("cell", { name: "E2E VPN" })).toBeVisible();
  // recertifikace (v1.27): správce rozhoduje tam, kde vlastník chybí
  await page.getByRole("tab", { name: "Recertifikace" }).click();
  await page.getByRole("button", { name: "Nová recertifikace" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Zahájit" }).click();
  await expect(page.getByRole("dialog").getByText("Tomáš Technik")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Ponechat" }).click();
  await expect(page.getByRole("dialog").getByText("1/1")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // soulad s AD (v1.28)
  await page.getByRole("tab", { name: "Soulad s AD" }).click();
  await expect(page.getByRole("heading", { name: "E2E VPN" })).toBeVisible();
  // skupiny z AD (v1.33): okno výběru skupin podle OU
  await page.getByRole("tab", { name: "Katalog oprávnění" }).click();
  await page.getByRole("button", { name: "Načíst skupiny z AD" }).click();
  await expect(page.getByRole("dialog")).toContainText(/Ze zdroje AD zatím nejsou načtené žádné skupiny|Založit oprávnění/);
  await page.keyboard.press("Escape");
  // IDM (v1.34): role, matice, detail osoby, průvodce nástupu, přehled
  await page.getByRole("tab", { name: "Role", exact: true }).click();
  await page.getByRole("button", { name: "Nová role" }).click();
  let rd = page.getByRole("dialog");
  await rd.getByLabel("Název", { exact: true }).fill("E2E Technik");
  await rd.getByLabel("Útvar").fill("IT");
  await expect(rd.getByText(/Odpovídá 2 osoby/)).toBeVisible();
  await rd.getByText("E2E VPN").click();
  await rd.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByText("chybí 1 přidělení – doplnit")).toBeVisible();
  await page.getByRole("tab", { name: "Matice" }).click();
  await expect(page.getByText("2 osob × 1 oprávnění")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/idm-matrix.png`, fullPage: true });
  await page.getByRole("button", { name: "Tomáš Technik" }).click();
  rd = page.getByRole("dialog");
  await expect(rd.getByText("Přidělená oprávnění")).toBeVisible();
  await expect(rd.getByRole("cell", { name: "E2E VPN" })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/idm-person.png`, fullPage: true });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Nástup / přesun / odchod" }).first().click();
  rd = page.getByRole("dialog");
  await choose(rd.getByLabel("Osoba"), "Eva Šéfová (IT)");
  await rd.getByRole("button", { name: "Zobrazit návrh" }).click();
  await expect(rd.getByText("z role E2E Technik")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/idm-jml.png` });
  await rd.getByRole("button", { name: "Založit žádosti (1)" }).click();
  // po založení žádostí se otevře detail osoby – počkat na něj, teprve pak zavřít
  await expect(page.getByRole("dialog", { name: "Eva Šéfová" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Eva Šéfová" }).getByText("Business role")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("tab", { name: "Přehled" }).click();
  await expect(page.getByRole("heading", { name: "Tok žádostí" })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/idm-overview.png`, fullPage: true });
  // nastavení v AD (v1.29): výchozí režim vypnuto, náhled změn
  await page.getByRole("tab", { name: "Nastavení v AD" }).click();
  await expect(page.getByRole("heading", { name: "Náhled změn" })).toBeVisible();
  await expect(page.getByLabel("Režim")).toHaveValue("off");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("projekty: založení ze šablony, dokument odkazem, fáze (v1.31)", async () => {
  await page.goto("/projects");
  await expect(page.getByRole("heading", { name: "Projekty", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Nový projekt" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Název", { exact: true }).fill("E2E zavedení MFA");
  await dlg.getByLabel("Šablona (fáze a dokumenty)").selectOption("security");
  await dlg.getByRole("button", { name: "Založit" }).click();
  await expect(page.getByRole("heading", { name: "E2E zavedení MFA", level: 1 })).toBeVisible();
  // přehled (v1.35): stav z dat, tým
  await expect(page.getByText("Stav projektu")).toBeVisible();
  await expect(page.getByText("Tým projektu")).toBeVisible();
  await page.getByRole("tab", { name: "Fáze a brány" }).click();
  await expect(page.getByRole("list", { name: "Fáze projektu" })).toContainText("Analýza");
  await page.getByRole("button", { name: "Odkaz na dokument" }).first().click();
  await page.getByPlaceholder("https://…").fill("https://sharepoint.e2e.test/zadani");
  await page.getByRole("button", { name: "Předložit" }).click();
  await expect(page.getByText("Ke schválení").first()).toBeVisible();
  // harmonogram a rozpočet (v1.32)
  await page.getByLabel("Začátek fáze").first().fill("2026-11-01");
  await page.getByLabel("Termín fáze").first().fill("2026-11-30");
  await page.getByLabel("Termín fáze").first().blur();
  await page.getByRole("tab", { name: "Harmonogram" }).click();
  await expect(page.getByTestId("timeline")).toContainText("Analýza");
  // milník (v1.35)
  await page.getByRole("button", { name: "Nový milník" }).click();
  let pd = page.getByRole("dialog");
  await pd.getByLabel("Název").fill("Spuštění MFA");
  await pd.getByLabel("Termín").fill("2026-12-15");
  await pd.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByText("Spuštění MFA")).toBeVisible();
  // úkoly na tabuli (v1.35)
  await page.getByRole("tab", { name: /^Úkoly/ }).click();
  await page.getByRole("button", { name: "Nový úkol" }).click();
  pd = page.getByRole("dialog");
  await pd.getByLabel("Název").fill("Vybrat tokeny");
  await pd.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByTestId("col-todo")).toContainText("Vybrat tokeny");
  await page.getByTestId("col-todo").getByText("Vybrat tokeny").hover();
  await page.getByTestId("col-todo").getByRole("button", { name: "→ Probíhá" }).click();
  await expect(page.getByTestId("col-doing")).toContainText("Vybrat tokeny");
  // riziko projektu a hlášení stavu (v1.35)
  await page.getByRole("tab", { name: /^Rizika a problémy/ }).click();
  await page.getByRole("button", { name: "Nové riziko / problém" }).click();
  pd = page.getByRole("dialog");
  await pd.getByLabel("Název").fill("Uživatelé odmítnou MFA");
  await pd.getByLabel("Dopad").selectOption("high");
  await pd.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByRole("cell", { name: /Uživatelé odmítnou MFA/ })).toBeVisible();
  await page.getByRole("tab", { name: "Hlášení a výstupy" }).click();
  await page.getByRole("button", { name: "Nahlásit stav" }).click();
  pd = page.getByRole("dialog");
  await pd.getByLabel("Shrnutí pro vedení").fill("Pilot běží, riziko přijetí uživateli.");
  await pd.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByText("Pilot běží, riziko přijetí uživateli.")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/project-status.png`, fullPage: true });
  await page.getByRole("tab", { name: "Rozpočet" }).click();
  await page.getByRole("button", { name: "Přidat náklad" }).click();
  await page.getByLabel("Popis", { exact: true }).last().fill("Licence MFA");
  await page.getByLabel("Částka (Kč)").fill("25000");
  await page.getByRole("button", { name: "Přidat", exact: true }).last().click();
  await expect(page.getByText("Licence MFA")).toBeVisible();
  await page.getByRole("tab", { name: "Přehled" }).click();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/project-detail.png`, fullPage: true });
  // portfolio (v1.35)
  await page.goto("/projects");
  await expect(page.getByRole("link", { name: /E2E zavedení MFA/ })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/project-portfolio.png`, fullPage: true });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("modelování hrozeb: útočná cesta, aktéři pro odvětví, threat model STRIDE (v1.40)", async () => {
  const H = { origin: new URL(page.url()).origin };
  const post = async (url: string, data: unknown) => (await page.request.post(url, { data, headers: H })).json();
  const crown = await post("/api/assets", { name: "E2E Platební data", assetType: "information_asset", confidentiality: 4, integrity: 4, availability: 3, criticality: "critical" });
  const portal = await post("/api/assets", { name: "E2E Platební brána", assetType: "application", internetFacing: true });
  const pdb = await post("/api/assets", { name: "E2E Platební DB", assetType: "database" });
  await post("/api/assets/links", { primaryId: crown.id, supportingId: pdb.id });
  await post("/api/assets/dependencies", { fromId: portal.id, toId: pdb.id, kind: "uses" });
  await page.goto("/risks/modeling");
  await expect(page.getByRole("heading", { name: "Modelování hrozeb", level: 1 })).toBeVisible();
  // postup a připravenost dat (v1.41)
  await expect(page.getByTestId("tm-process").getByText("Jak postupovat")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/tm-process.png` });
  await page.getByTestId("tm-step-data").click();
  await expect(page.getByTestId("tm-readiness").getByText("Síťové segmenty", { exact: true })).toBeVisible();
  await expect(page.getByTestId("tm-guide")).toBeVisible();
  await page.getByRole("button", { name: "Skrýt nápovědu" }).click();
  await expect(page.getByRole("button", { name: "Jak na to?" })).toBeVisible();
  await page.getByRole("button", { name: "Jak na to?" }).click();
  const card = page.getByTestId("tm-path").filter({ hasText: "E2E Platební data" }).first();
  await expect(card).toBeVisible();
  await expect(card.getByText("E2E Platební brána").first()).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/tm-paths.png`, fullPage: true });
  // aktéři pro odvětví
  await page.getByRole("tab", { name: "Hrozby pro odvětví" }).click();
  await page.getByLabel("Odvětví společnosti").selectOption("energy");
  await expect(page.getByText("Profil hrozeb uložen")).toBeVisible();
  await expect(page.getByTestId("actor-sandworm").getByText("cílí na vaše odvětví")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/tm-landscape.png`, fullPage: true });
  // threat model z aktiva
  await page.getByRole("tab", { name: "Threat modely" }).click();
  await page.getByRole("button", { name: "Nový threat model" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Název", { exact: true }).fill("E2E Platební brána");
  await d.getByPlaceholder(/Hledat aktivum/).fill("E2E Platební br");
  await page.getByRole("option", { name: /E2E Platební brána/ }).click();
  await d.getByRole("button", { name: "Vytvořit" }).click();
  await expect(page.getByRole("heading", { name: "E2E Platební brána", level: 1 })).toBeVisible();
  await expect(page.getByTestId("tm-diagram").getByText("Uživatelé z internetu").first()).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/tm-elements.png`, fullPage: true });
  await page.getByRole("button", { name: /Hrozby/ }).first().click();
  const th = page.getByTestId("threat-f1:I");
  await th.getByLabel(/Rozhodnutí/).selectOption("mitigate");
  await page.getByRole("button", { name: "Uložit rozhodnutí" }).click();
  await expect(page.getByText("Uloženo")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/tm-threats.png`, fullPage: true });
  await page.getByRole("button", { name: /Výstupy/ }).click();
  await expect(page.getByText(/Šifrovat tok/)).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("cesta k souladu a panel Jak postupovat v modulech (v1.42)", async () => {
  await page.goto("/compliance-path");
  await expect(page.getByRole("heading", { name: "Cesta k souladu", level: 1 })).toBeVisible();
  const risks = page.getByTestId("path-risks");
  await expect(risks).toBeVisible();
  await expect(page.getByTestId("path-suppliers")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/compliance-path.png`, fullPage: true });
  await risks.getByRole("link", { name: "Řízení rizik" }).click();
  const g = page.getByTestId("guide-risks");
  await expect(g.getByText("Jak postupovat")).toBeVisible();
  // v1.147: výchozí stav sbalený (jen průběh a další krok), dokud není hotový žádný krok rozbalený
  await expect(g.getByRole("link", { name: /Další krok/ }).or(g.getByText("Vše hotovo"))).toBeVisible();
  const toggle = g.getByRole("button", { name: /Jak postupovat/ });
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await expect(g.getByTestId("guide-step-owners")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/guide-risks.png` });
  // rozbalení i sbalení si pamatuje prohlížeč
  await page.reload();
  await expect(page.getByTestId("guide-risks").getByTestId("guide-step-owners")).toBeVisible();
  await page.getByTestId("guide-risks").getByRole("button", { name: /Jak postupovat/ }).click();
  await expect(page.getByTestId("guide-risks").getByTestId("guide-step-owners")).toBeHidden();
  await page.reload();
  await expect(page.getByTestId("guide-risks").getByTestId("guide-step-owners")).toBeHidden();
  await page.goto("/suppliers");
  await expect(page.getByTestId("guide-suppliers").getByText("Jak postupovat")).toBeVisible();
  for (const [url, id] of [["/assets", "assets"], ["/vulnerabilities", "vulnerabilities"], ["/policies", "policies"], ["/awareness", "awareness"], ["/identity", "identity"], ["/isms/changes", "changes"], ["/soc2", "soc2"], ["/trust", "trust"]]) {
    await page.goto(url);
    await expect(page.getByTestId(`guide-${id}`).getByText("Jak postupovat")).toBeVisible();
  }
  // garant postupu (v1.44)
  await page.goto("/soc");
  const og = page.getByTestId("guide-soc").getByTestId("guide-owner");
  await expect(og.getByText("Bez garanta")).toBeVisible();
  await og.getByRole("button", { name: "Určit garanta" }).click();
  await expect(og.getByRole("combobox", { name: "Garant postupu" })).toBeVisible();
  await page.goto("/access");
  await expect(page.getByTestId("guide-access").getByText("Jak postupovat")).toBeVisible();
  await page.goto("/compliance-path");
  await expect(page.getByTestId("path-assets")).toBeVisible();
  await expect(page.getByTestId("onboarding")).toBeVisible();
  // startovací balíček v nabídce Další (v1.46.1)
  await page.getByRole("button", { name: "Další akce" }).click();
  await page.getByRole("menuitem", { name: "Startovací balíček" }).click();
  await expect(page.getByRole("dialog").getByTestId("starter")).toBeVisible();
  await page.keyboard.press("Escape");
  // export / import nastavení průvodců (v1.47)
  await page.getByRole("button", { name: "Další akce" }).click();
  await expect(page.getByRole("menuitem", { name: "Exportovat nastavení průvodců" })).toHaveAttribute("href", /config\/export/);
  await page.getByRole("menuitem", { name: "Importovat nastavení průvodců" }).click();
  await page.getByLabel("Soubor s nastavením").setInputFiles({ name: "cfg.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ format: "contix-guides", version: 1, owners: [{ guide: "risks", position: "Neexistující místo", unit: null }], threatProfile: null })) });
  await expect(page.getByTestId("import-result").getByText("místo nenalezeno")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/guide-import.png` });
  await page.keyboard.press("Escape");
  // příprava na audit (v1.45)
  await page.getByRole("link", { name: "Příprava na audit" }).click();
  await expect(page.getByRole("heading", { name: "Příprava na audit", level: 1 })).toBeVisible();
  await expect(page.getByTestId("audit-sections").locator("[data-testid^=audit-]").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Balíček pro auditora" })).toHaveAttribute("href", /format=zip/);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/audit-readiness.png`, fullPage: true });
  // přehled skupiny do Excelu, CONTIX jako produkt (v1.48)
  await page.goto("/group");
  await expect(page.getByRole("link", { name: "Stáhnout do Excelu" })).toHaveAttribute("href", /group\.xlsx/);
  await page.goto("/admin/ops");
  await expect(page.getByTestId("ops-cra").getByRole("link", { name: /Stáhnout SBOM/ })).toHaveAttribute("href", "/api/ops/sbom");
  await expect(page.getByText("Test obnovy", { exact: true }).first()).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/ops-cra.png`, fullPage: true });
  // víc Wazuhů (v1.49): přidání připojení s přiřazením skupiny agentů, sbalený řádek, smazání
  await page.goto("/admin/connectors");
  const wc = page.getByTestId("wazuh-connections");
  await wc.getByRole("button", { name: "Přidat Wazuh" }).click();
  await wc.getByLabel("Název").fill("Wazuh E2E");
  await wc.getByLabel("URL Wazuh Server API").fill("https://wazuh-e2e.example.test:55000");
  await wc.getByLabel("Uživatel API").first().fill("contix-ro");
  await wc.getByLabel("Heslo", { exact: true }).first().fill("e2e-heslo");
  await wc.getByRole("button", { name: "Přidat pravidlo" }).click();
  await wc.getByLabel("Skupina agentů").fill("e2e-skupina");
  await wc.getByRole("button", { name: "Uložit" }).click();
  const row = page.getByTestId("wazuh-conn-Wazuh E2E");
  await expect(row).toBeVisible();
  await expect(row.getByText(/1 pravidlo přiřazení/)).toBeVisible();
  if (process.env.E2E_SHOTS) await wc.screenshot({ path: `${process.env.E2E_SHOTS}/wazuh-connections.png` });
  await row.getByRole("button", { name: "Upravit" }).click();
  await wc.getByRole("button", { name: "Smazat připojení" }).click();
  await expect(page.getByTestId("wazuh-conn-Wazuh E2E")).toHaveCount(0);
  // NetBox a JIRA (v1.53): formuláře připojení
  await expect(page.getByTestId("netbox").getByRole("button", { name: "Přidat NetBox" })).toBeVisible();
  await page.getByTestId("jira").getByRole("button", { name: "Přidat JIRA" }).click();
  await expect(page.getByTestId("jira-new").getByLabel("Klíč projektu")).toBeVisible();
  // Action1 (v1.155): uložení připojení (region, credentials), secret se nevrací, synchronizace v Discovery
  await page.getByTestId("action1").getByRole("button", { name: "Přidat Action1" }).click();
  const a1 = page.getByTestId("action1-new");
  await expect(a1.getByLabel("Region účtu Action1")).toHaveValue("eu");
  await a1.getByLabel("Client ID").fill("e2e-client-id");
  await a1.getByLabel("Client Secret").fill("e2e-secret");
  await a1.getByRole("button", { name: "Uložit" }).click();
  const a1Saved = page.getByTestId("action1-Action1");
  await expect(a1Saved).toBeVisible();
  await expect(a1Saved.getByLabel("Client ID")).toHaveValue("e2e-client-id");
  await expect(a1Saved.getByLabel("Client Secret")).toHaveValue("");
  if (process.env.E2E_SHOTS) await page.getByTestId("action1").screenshot({ path: `${process.env.E2E_SHOTS}/action1-connector.png` });
  await page.goto("/discovery");
  await expect(page.getByTestId("action1-sync")).toContainText("Action1");
  await page.goBack();
  await page.getByTestId("action1-Action1").getByRole("button").last().click();
  await expect(page.getByTestId("action1-Action1")).toHaveCount(0);
  // sběrač ze serverů (v1.51): připojení, token, hlášení serveru, inventář u aktiva
  const col = page.getByTestId("collectors");
  await col.getByLabel("Název").fill("Linux E2E");
  await col.getByRole("button", { name: "Vytvořit připojení" }).click();
  const tok = (await page.getByTestId("collector-token").locator("code").first().textContent())!.trim();
  expect(tok).toMatch(/^ctxh_/);
  // instalátor (v1.54): jeden soubor s tokenem
  await col.getByTestId("collector-installer-Linux E2E").click();
  const inst = page.getByTestId("collector-installer");
  await inst.getByLabel("IP adresa CONTIXu (volitelné)").fill("192.0.2.247");
  const dl = page.waitForEvent("download");
  await inst.getByRole("button", { name: "Stáhnout install-contix-collect.sh" }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe("install-contix-collect.sh");
  const instText = await import("node:fs/promises").then(async (f) => f.readFile((await file.path())!, "utf8"));
  expect(instText).toContain(`CONTIX_TOKEN=${tok}`);
  expect(instText).toContain("HOSTS_IP='192.0.2.247'");
  if (process.env.E2E_SHOTS) await inst.screenshot({ path: `${process.env.E2E_SHOTS}/collector-installer.png` });
  const sent = await page.request.post("/api/public/hosts/inventory", {
    headers: { authorization: `Bearer ${tok}` },
    data: { collectedAt: new Date().toISOString(), host: { hostname: "e2e-linux-01", machineId: "e2e0000000000000000000000000beef", os: "Debian 12" }, users: [{ name: "root", uid: 0 }], sshKeys: [{ user: "root", type: "ssh-rsa", bits: 2048, fingerprint: "SHA256:e2e", comment: "" }], firewall: { tool: "iptables", rulesHash: "a", savedHash: null, defaultInput: "accept", ruleCount: 1 } },
  });
  expect(sent.status()).toBe(200);
  const sentBody = await sent.json();
  await page.goto(`/assets/${sentBody.assetId}`);
  await expect(page.getByTestId("host-inventory").getByText("Výchozí politika příchozího provozu je ACCEPT")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.getByTestId("host-inventory").screenshot({ path: `${process.env.E2E_SHOTS}/host-inventory.png` });
  await page.goto("/assets/hardening");
  await expect(page.getByTestId("host-list").getByRole("link", { name: "e2e-linux-01" })).toBeVisible();
  // detail serveru s rozklikem (v1.55)
  await page.getByTestId("host-list").getByRole("link", { name: "e2e-linux-01" }).click();
  const hd = page.getByTestId("host-detail");
  await hd.getByTestId("host-finding-fw_default_accept").locator("summary").click();
  await expect(hd.getByTestId("host-finding-fw_default_accept").getByText("Náprava:")).toBeVisible();
  await hd.getByRole("tab", { name: "Účty a klíče" }).click();
  await hd.getByTestId("host-user-root").locator("summary").click();
  await expect(hd.getByText("SHA256:e2e")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/host-detail.png`, fullPage: true });
  // balíčky oprav hardeningu (v1.238): nesplněná kontrola → balíček → úkol garantovi
  const hardInv = await page.request.post("/api/public/hosts/inventory", {
    headers: { authorization: `Bearer ${tok}` },
    data: { collectorVersion: "agent/0.6.0", collectedAt: new Date().toISOString(), host: { hostname: "e2e-linux-01", machineId: "e2e0000000000000000000000000beef", os: "Debian 12" }, users: [{ name: "root", uid: 0 }], sshKeys: [], hardening: { "sshd.permitrootlogin": "yes", "sshd.permitemptypasswords": "no" } },
  });
  expect(hardInv.status()).toBe(200);
  await page.goto("/assets/hardening?tab=bundles");
  await expect(page.getByTestId("hfb")).toBeVisible();
  const hfbRow = page.getByTestId("hfb-row").filter({ hasText: "Přihlášení roota přes SSH je zakázané" }).first();
  await hfbRow.getByRole("button").first().click();
  await expect(hfbRow.getByTestId("hfb-detail").getByRole("link", { name: "e2e-linux-01" })).toBeVisible();
  await hfbRow.getByTestId("hfb-create").click();
  await expect(hfbRow.getByTestId("hfb-result")).toContainText("Vytvořeno úkolů: 1");
  await expect(hfbRow.getByTestId("hfb-tasks")).toBeVisible();
  // v1.245: připravený postup opravy (pevná šablona, ke stažení)
  await hfbRow.getByTestId("hfx-open").click();
  await expect(page.getByTestId("hfx-text")).toContainText("PermitRootLogin no");
  await page.getByRole("button", { name: "Ansible", exact: true }).click();
  await expect(page.getByTestId("hfx-text")).toContainText("ansible.builtin.copy");
  await page.keyboard.press("Escape");
  // změna v ISMS z balíčku a výjimka s kompenzací (v1.240)
  await hfbRow.getByTestId("hfb-change-create").click();
  await expect(hfbRow.getByTestId("hfb-change")).toContainText("Změna v ISMS:");
  await hfbRow.getByTestId("hfb-exc-open").click();
  const excBox = hfbRow.getByTestId("hfb-exc");
  await excBox.getByText("e2e-linux-01", { exact: true }).click();
  await excBox.getByLabel("Důvod").fill("Správa serveru vyžaduje dočasně přímé přihlášení roota.");
  await excBox.getByRole("button", { name: /Přístup k SSH jen ze správcovské sítě/ }).click();
  await expect(excBox.getByLabel("Kompenzační opatření")).toHaveValue(/Přístup k SSH jen ze správcovské sítě/);
  await excBox.getByTestId("hfb-exc-save").click();
  await expect(page.getByTestId("hfb-row").filter({ hasText: "Přihlášení roota přes SSH je zakázané" })).toHaveCount(0);
  // bezpečnostní testy (v1.56): sonda v Konektorech, rozsah, schválení, import výstupu nmap, nález
  await page.goto("/admin/connectors");
  await page.getByTestId("probes-admin").getByLabel("Název").fill("Kali E2E");
  await page.getByTestId("probes-admin").getByRole("button", { name: "Vytvořit sondu" }).click();
  await expect(page.getByTestId("probe-Kali E2E")).toBeVisible();
  await page.goto("/security-tests?tab=scopes");
  await page.getByRole("button", { name: "Nový rozsah" }).click();
  const dlgSc = page.getByRole("dialog");
  await dlgSc.getByRole("textbox", { name: "Název", exact: true }).fill("E2E síť");
  await dlgSc.getByPlaceholder(/^192\.0\.2\.0\/24/).fill("10.77.0.0/24");
  await dlgSc.getByLabel("Podklad:").fill("Objednávka E2E");
  await dlgSc.getByRole("button", { name: "Uložit" }).click();
  await page.getByTestId("st-scope-E2E síť").getByTestId("st-scope-approve").click();
  await expect(page.getByTestId("st-scope-E2E síť").getByText("schválen")).toBeVisible();
  await page.goto("/security-tests?tab=runs");
  await page.getByRole("button", { name: "Importovat výstup nástroje" }).click();
  const form = page.getByTestId("st-run-form");
  await form.getByLabel("Soubor s výstupem").setInputFiles({ name: "nmap.xml", mimeType: "text/xml", buffer: Buffer.from('<nmaprun><host><address addr="10.77.0.9" addrtype="ipv4"/><ports><port protocol="tcp" portid="23"><state state="open"/><service name="telnet"/></port></ports></host></nmaprun>') });
  await form.getByRole("button", { name: "Importovat" }).click();
  await page.getByTestId("st-runs").getByRole("link", { name: "Otevřené porty (TCP top 1000)" }).first().click();
  await expect(page.getByTestId("st-run").getByText("Telnet dostupný ze sítě")).toBeVisible();
  await page.getByTestId("st-finding-port.telnet").first().locator("summary").click();
  await expect(page.getByTestId("st-finding-port.telnet").first().getByText(/hesla v otevřené podobě/)).toBeVisible();
  // úkol na odstranění nálezu (v1.60) – bez aktiva nemá odpovědnou funkci
  await page.getByTestId("st-finding-port.telnet").first().getByTestId("st-create-task").click();
  await expect(page.getByTestId("st-finding-port.telnet").first().getByTestId("st-finding-task")).toContainText("bez odpovědné osoby");
  // přijetí rizika (v1.64) → Výjimky a přijatá rizika
  const tf = page.getByTestId("st-finding-port.telnet").first();
  await tf.getByTestId("st-accept").click();
  await tf.getByTestId("st-accept-form").getByRole("textbox", { name: "Zdůvodnění přijetí rizika" }).fill("Jen testovací síť E2E");
  await tf.getByTestId("st-accept-confirm").click();
  await expect(tf.getByTestId("st-accepted")).toBeVisible();
  await page.goto("/exceptions");
  await expect(page.getByText("Jen testovací síť E2E")).toBeVisible();
  // jednotný přehled nálezů (v1.65): přijatý test + nález serveru ze sběrače se změnou stavu
  await page.goto("/findings?status=all");
  await expect(page.getByTestId("fnd-tiles")).toBeVisible();
  await expect(page.getByRole("link", { name: "Telnet dostupný ze sítě" }).first()).toBeVisible();
  const hcol = await (await page.request.post("/api/admin/connections/collector", { data: { name: "Sběrač E2E", companyId: null } })).json();
  const hostInv = { collectorVersion: "1.0", collectedAt: new Date().toISOString(), host: { hostname: "e2e-srv-165", machineId: "e2e165e2e165e2e165e2e165e2e165ab", os: "Debian 12", ips: ["10.77.1.5"] }, users: [{ name: "toor", uid: 0, shell: "/bin/bash", home: "/home/toor", sudo: false, locked: false }], sshKeys: [], containers: [], images: [], services: [], listening: [], firewall: { tool: "nftables", rulesHash: "c".repeat(64), savedHash: "c".repeat(64), defaultInput: "drop", ruleCount: 2 } };
  expect((await page.request.post("/api/public/hosts/inventory", { headers: { authorization: `Bearer ${hcol.token}` }, data: hostInv })).status()).toBe(200);
  await page.goto("/findings?source=host");
  const hostRow = page.getByTestId("fnd-row").filter({ hasText: "e2e-srv-165" });
  await expect(hostRow).toHaveCount(1);
  await hostRow.getByTestId("fnd-host-action").click();
  await page.getByRole("textbox", { name: "Zdůvodnění" }).fill("Servisní účet E2E");
  await page.getByTestId("fnd-host-save").click();
  await expect(hostRow).toHaveCount(0);
  // kvalita dat (v1.70): kontroly a rozbalení položek
  await page.goto("/quality");
  await expect(page.getByTestId("qa-score")).toBeVisible();
  const qaFirst = page.locator("[data-testid^='qa-']").filter({ has: page.locator("button[aria-expanded]") }).first();
  await qaFirst.locator("button[aria-expanded]").click();
  await expect(qaFirst.locator("li").first()).toBeVisible();
  // náprava nálezů a filtr odpovědnosti (v1.69)
  await page.goto("/findings?status=all");
  await expect(page.getByTestId("fnd-remediation")).toContainText("Náprava nálezů");
  // eskalace po termínu ve sloupci nápravy (v1.71)
  await expect(page.getByTestId("fnd-remediation").getByRole("columnheader", { name: "Eskalováno" })).toBeVisible();
  await page.getByTestId("fnd-who").selectOption("mine");
  await expect(page).toHaveURL(/who=mine/);
  await page.goto("/findings?source=host&status=accepted");
  await expect(page.getByTestId("fnd-row").filter({ hasText: "e2e-srv-165" })).toContainText("Přijaté riziko");
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/findings.png`, fullPage: true });
  await page.goto("/security-tests?tab=runs");
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/security-test-run.png`, fullPage: true });
  // sada testů (v1.56.1): předvolba, víc testů najednou, navazující testy
  await page.goto("/security-tests?tab=runs");
  await page.getByRole("button", { name: "Spustit test sondou" }).click();
  const bf = page.getByTestId("st-batch-form");
  await bf.getByRole("button", { name: "Linux server" }).click();
  await bf.getByPlaceholder(/^192\.0\.2\.242/).fill("10.77.0.9");
  if (process.env.E2E_SHOTS) await bf.screenshot({ path: `${process.env.E2E_SHOTS}/security-test-batch-form.png` });
  await bf.getByTestId("st-batch-submit").click();
  await page.getByTestId("st-batches").getByRole("link").first().click();
  await expect(page.getByTestId("st-batch").getByText("čeká na sondu")).toHaveCount(4);
  // vzhled výstupů (v1.59): logo a zápatí společnosti
  // pomalá odpověď serveru (jako na pomalém runneru): pozdě načtená data nesmí smazat právě vybrané logo
  const slowBranding = async (route: import("@playwright/test").Route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  };
  await page.route("**/api/branding/**", slowBranding);
  const brandingLoaded = page.waitForResponse((r) => r.url().includes("/api/branding/") && r.request().method() === "GET");
  await page.goto("/admin/companies");
  const brand = page.getByTestId("branding-card");
  await brand.getByLabel("Nahrát logo (PNG, JPEG)").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") });
  // logo se čte asynchronně – nejdřív musí být v náhledu, pak uložit (na pomalém runneru jinak uloží bez loga)
  await expect(brand.getByTestId("branding-preview").locator("img")).toBeVisible();
  await brandingLoaded;
  await expect(brand.getByTestId("branding-preview").locator("img")).toBeVisible();
  await page.unroute("**/api/branding/**", slowBranding);
  await brand.getByLabel("Text zápatí").fill("Interní E2E");
  await expect(brand.getByTestId("branding-save")).toBeEnabled();
  await brand.getByTestId("branding-save").click();
  await expect(brand.getByText("Uloženo – projeví se v nových výstupech.")).toBeVisible();
  await expect(brand.getByTestId("branding-preview").locator("img")).toBeVisible();
  if (process.env.E2E_SHOTS) await brand.screenshot({ path: `${process.env.E2E_SHOTS}/branding.png` });
  // určení regulace (v1.61): ruční velikost, služba z přílohy vyhl. 408, výsledek bez zápisu do profilu
  const rg = page.getByTestId("regulation-card");
  await rg.getByTestId("rg-new").click();
  await rg.getByLabel("Velikost ručně").selectOption("large");
  await rg.getByRole("button", { name: "Všechny služby přílohy vyhl. 408/2025" }).click();
  await rg.getByText("16. Digitální infrastruktura a služby").click();
  await rg.getByText("Poskytování řízené služby (mimo řízenou bezpečnostní službu)", { exact: false }).first().click();
  await expect(rg.getByTestId("rg-result")).toContainText("Vyšší povinnosti");
  await rg.getByText("Zapsat výsledný režim do regulatorního profilu společnosti").click();
  await rg.getByTestId("rg-save").click();
  await expect(rg.getByTestId("rg-summary")).toContainText("16.13");
  // ohlášení NÚKIB (v1.63): karta pod určením regulace
  await expect(page.getByTestId("registration-card").getByTestId("rg-reg-status")).toBeVisible();
  // v1.138.1: rozhodnutí o registraci → lhůta 30 dnů pro hlášení údajů (§ 11 odst. 1), záznam podání
  const regc = page.getByTestId("registration-card");
  await regc.getByTestId("rg-dec-date").fill(new Date().toISOString().slice(0, 10));
  await regc.getByTestId("rg-dec-save").click();
  await expect(regc.getByTestId("rg-dr-due")).toContainText("nahlaste NÚKIB nejpozději do");
  await regc.getByTestId("rg-dr-mark").click();
  await regc.getByTestId("rg-dr-save").click();
  await expect(regc.getByTestId("rg-dr-done")).toContainText("Nahlášeno");
  // pravidelné testy (v1.63): plán sady
  await page.goto("/security-tests?tab=schedules");
  await page.getByTestId("st-sch-new").click();
  const sf = page.getByTestId("st-batch-form");
  await sf.getByPlaceholder(/^192\.0\.2\.242/).fill("10.77.0.9");
  await sf.getByLabel("Název sady (volitelné)").fill("E2E týdenní");
  await sf.getByTestId("st-batch-submit").click();
  await expect(page.getByTestId("st-sch-E2E týdenní")).toBeVisible();
  // Přehled (v1.57): sekce oblastí a karta bezpečnostních testů
  await page.goto("/");
  await expect(page.getByTestId("dash-tech").getByText("Bezpečnostní testy")).toBeVisible();
  await expect(page.getByTestId("dash-gov")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.getByTestId("dash-tech").screenshot({ path: `${process.env.E2E_SHOTS}/dashboard-tech.png` });
  // štítky a umístění dat (v1.52)
  const rk = (await (await page.request.get("/api/risks?limit=1")).json()).items[0];
  await page.goto(`/risks/${rk.id}`);
  const tb = page.getByTestId("tag-bar");
  await tb.getByRole("button", { name: "+ Přidat štítek" }).click();
  await tb.getByLabel("Nový štítek").fill("E2E internet");
  await tb.getByRole("button", { name: "Přidat štítek" }).click();
  await expect(tb.getByText("E2E internet")).toBeVisible();
  await page.goto("/tags");
  await page.getByTestId("tag-catalog").getByText("E2E internet").click();
  await expect(page.getByTestId("tag-objects").getByRole("link")).toHaveCount(1);
  await page.goto("/suppliers/locations");
  await page.getByRole("button", { name: "Přidat umístění" }).click();
  const dlgLoc = page.getByRole("dialog");
  await dlgLoc.getByLabel("Služba / umístění").fill("E2E SaaS USA");
  await dlgLoc.getByPlaceholder("DE").fill("US");
  await dlgLoc.getByText("Osobní údaje", { exact: true }).click();
  await dlgLoc.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByTestId("loc-E2E SaaS USA").getByText(/bez záruk/)).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/data-locations.png`, fullPage: true });
  // barva horní lišty (v1.45)
  await page.goto("/profile");
  await page.getByTestId("topbar-picker").getByRole("radio", { name: "Grafitová" }).click();
  await expect(page.getByTestId("topbar")).toHaveAttribute("data-topbar", "slate");
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/topbar-slate.png` });
  await page.getByTestId("topbar-picker").getByRole("radio", { name: "Bílá (výchozí)" }).click();
  await expect(page.getByTestId("topbar")).toHaveAttribute("data-topbar", "default");
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/compliance-path-2.png`, fullPage: true });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("TscopiX: připojení, servisní token a přijatá evidence (v1.153)", async () => {
  const H = { origin: new URL(page.url()).origin };
  const mk = async (u: string, data: object) => (await page.request.post(u, { data, headers: H })).json();
  const asset = await mk("/api/assets", { name: "E2E TSX server", assetType: "server", ipAddresses: ["10.66.6.10"] });
  const scope = await mk("/api/security-tests/scopes", { name: "E2E TscopiX", targets: ["10.66.6.0/24"], validFrom: "2026-01-01", validTo: "2099-12-31", authorization: "Pověření E2E", engagementCode: "ENG-E2E-1", authorizationRef: "LOA-E2E-1" });
  await page.request.post(`/api/security-tests/scopes/${scope.id}/approve`, { headers: H });
  await page.goto("/security-tests?tab=tscopix");
  await page.getByRole("button", { name: "Nové připojení" }).click();
  const dlg = page.getByRole("dialog", { name: "Nové připojení" });
  await dlg.getByLabel("Název", { exact: true }).fill("E2E TscopiX");
  await dlg.getByRole("button", { name: "Uložit" }).click();
  const tok = page.getByTestId("tsx-token");
  await expect(tok).toContainText("ctxt_");
  const token = ((await tok.locator("code").textContent()) ?? "").trim();
  await page.getByRole("dialog", { name: "Servisní token pro TscopiX" }).getByRole("button", { name: "Hotovo", exact: true }).click();
  await expect(page.getByTestId("tsx-connections")).toContainText("E2E TscopiX");
  const body = {
    schemaVersion: "1.0",
    engagement: { id: "ENG-E2E-1", authorizationRef: "LOA-E2E-1" },
    run: { id: "RUN-E2E-1", startedAt: new Date().toISOString(), finishedAt: new Date().toISOString() },
    findings: [{ id: "F1", tool: "nmap", target: "10.66.6.10", title: "E2E otevřený telnet", severity: "medium", observedAt: new Date().toISOString() }],
    summary: { total: 1, bySeverity: { medium: 1 } },
  };
  const r = await page.request.post("/api/v1/evidence:submit", { data: body, headers: { authorization: `Bearer ${token}`, "idempotency-key": "tscopix-RUN-E2E-1" } });
  expect(r.status()).toBe(202);
  expect(await r.json()).toMatchObject({ accepted: 1, mapped: 1, unmapped: 0 });
  await page.reload();
  await expect(page.getByTestId("tsx-runs")).toContainText("RUN-E2E-1");
  await expect(page.getByTestId("tsx-submissions")).toContainText("tscopix-RUN-E2E-1");
  // nález je u aktiva i v nálezech testů
  await page.goto(`/security-tests?tab=findings`);
  await expect(page.getByText("E2E otevřený telnet").first()).toBeVisible();
  // v1.154: nález na účtu AD (subjekt) – uloží se k aktivu cíle, účet bez zdroje AD zůstane bez vazby
  const at = new Date().toISOString();
  const r2 = await page.request.post("/api/v1/evidence:submit", {
    data: { ...body, schemaVersion: "1.1", run: { id: "RUN-E2E-AD", startedAt: at, finishedAt: at }, findings: [{ id: "A1", tool: "adcheck", target: "10.66.6.10", title: "E2E účet bez hesla", severity: "high", ref: "AD-PASSWD_NOTREQD", subject: { kind: "ad-account", id: "e2e-jdoe" }, observedAt: at }] },
    headers: { authorization: `Bearer ${token}`, "idempotency-key": "tscopix-RUN-E2E-AD" },
  });
  expect(r2.status()).toBe(202);
  expect(await r2.json()).toMatchObject({ mapped: 1, problems: [{ findingId: "A1", reason: "unknown-account" }] });
  await page.reload();
  await expect(page.getByTestId("st-finding-subject").filter({ hasText: "e2e-jdoe" })).toBeVisible();
  await page.getByText("E2E účet bez hesla").first().click();
  await expect(page.getByTestId("st-finding-account")).toContainText("účet není v modulu Identity");
  // v1.156: pull – sonda bez adresy control API: heartbeat, úloha z CONTIXu, schválení kroku v UI, rozhodnutí pro sondu
  const sonda = { authorization: `Bearer ${token}` };
  expect((await page.request.post("/api/v1/sondy/heartbeat", { data: { sondaId: "E2E-SONDA", version: "tscopix e2e", status: "idle", vektory: ["VEC-PERIMETR-EXT"] }, headers: sonda })).status()).toBe(200);
  const conn = ((await (await page.request.get("/api/security-tests/tscopix/connections")).json()) as any[]).find((c) => c.name === "E2E TscopiX");
  const job = await (await page.request.post("/api/security-tests/tscopix/runs", { data: { connectionId: conn.id, scopeId: scope.id, vektorId: "VEC-PERIMETR-EXT", targets: ["10.66.6.10"] }, headers: H })).json();
  const picked = await (await page.request.get("/api/v1/sondy/jobs/next?wait=0", { headers: sonda })).json();
  expect(picked).toMatchObject({ jobId: job.externalId, engagementId: "ENG-E2E-1", authorizationRef: "LOA-E2E-1" });
  await page.request.post(`/api/v1/sondy/jobs/${job.externalId}/status`, { data: { state: "awaiting-approval", steps: 1, pendingStep: { id: "e2e-step", description: "E2E invazivní krok" } }, headers: sonda });
  await page.goto("/security-tests?tab=tscopix");
  await expect(page.getByTestId("tsx-sonda-state")).toContainText("sonda online");
  const approval = page.getByTestId("tsx-approval");
  await expect(approval).toContainText("E2E invazivní krok");
  if (process.env.E2E_SHOTS) await page.getByTestId("tscopix").screenshot({ path: `${process.env.E2E_SHOTS}/tscopix-pull.png` });
  await approval.getByRole("button", { name: "Schválit" }).click();
  await expect(approval).toContainText("Schválil");
  const decision = await page.request.get(`/api/v1/sondy/jobs/${job.externalId}/approvals/e2e-step?wait=0`, { headers: sonda });
  expect(decision.status()).toBe(200);
  expect(await decision.json()).toMatchObject({ approve: true });
  // v1.157: katalog vektorů – nový vektor s invazivním krokem v UI, sonda ho stáhne s příznakem invasive
  const catalog = page.getByTestId("tsx-catalog");
  await expect(catalog.getByTestId("tsx-vektor-VEC-AD-HYGIENA")).toBeVisible();
  await catalog.getByRole("button", { name: "Nový vektor" }).click();
  const vf = page.getByTestId("tsx-vektor-form");
  await vf.getByLabel("ID vektoru").fill("VEC-E2E-WEB");
  await vf.getByLabel("Název", { exact: true }).fill("E2E web");
  await vf.getByTestId("tsx-step-0").getByLabel("Nástroj").selectOption("nuclei");
  await vf.getByTestId("tsx-step-0").getByLabel("Tagy šablon").fill("cve");
  await vf.getByTestId("tsx-step-0").getByText("Invazivní krok").click();
  await page.getByRole("dialog").getByRole("button", { name: "Uložit" }).click();
  await expect(catalog.getByTestId("tsx-vektor-VEC-E2E-WEB")).toContainText("obsahuje invazivní krok");
  if (process.env.E2E_SHOTS) await catalog.screenshot({ path: `${process.env.E2E_SHOTS}/tscopix-catalog.png` });
  const cat = await (await page.request.get("/api/v1/sondy/vektory", { headers: sonda })).json();
  expect(cat.vektory.find((v: any) => v.id === "VEC-E2E-WEB")).toEqual({ id: "VEC-E2E-WEB", name: "E2E web", version: "1.0", steps: [{ tool: "nuclei", params: { tags: "cve" }, invasive: true }] });
  expect(asset.id).toBeTruthy();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("aktivum: odpovědný útvar a štítky z katalogu, filtry seznamu (v1.74)", async () => {
  const headers = { origin: new URL(page.url()).origin };
  await page.request.post("/api/org/units", { data: { name: "E2E útvar aktiv" }, headers });
  await page.goto("/assets/new");
  await page.getByLabel("Název *").fill("E2E server útvaru");
  await page.getByLabel("Typ aktiva").selectOption("server");
  await choose(page.getByRole("combobox", { name: "Odpovědný útvar" }), "E2E útvar aktiv");
  const tags = page.getByRole("combobox", { name: "Štítky" });
  await tags.click();
  await tags.fill("E2E štítek 174");
  await expect(page.getByRole("option", { name: /Nový štítek/ })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/asset-tags-combo.png` });
  await tags.press("Enter");
  await expect(page.getByText("E2E štítek 174")).toBeVisible();
  await page.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByRole("heading", { name: "E2E server útvaru", level: 1 })).toBeVisible();
  await expect(page.getByTestId("tag-bar")).toContainText("E2E štítek 174");
  await page.getByRole("link", { name: "E2E útvar aktiv" }).first().click();
  await expect(page).toHaveURL(/\/assets\?.*unit=/);
  await expect(page.getByRole("row", { name: /E2E server útvaru/ })).toBeVisible();
  await page.getByTestId("asset-tags").getByRole("button", { name: /E2E štítek 174/ }).first().click();
  await expect(page).toHaveURL(/tag=/);
  await expect(page.getByRole("row", { name: /E2E server útvaru/ })).toBeVisible();
  // výběr útvaru s vyhledáváním ukáže cestu ve struktuře
  await page.getByRole("combobox", { name: "Odpovědný útvar" }).click();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/unit-combo.png` });
  await page.keyboard.press("Escape");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("hromadné úpravy aktiv v seznamu (v1.75)", async () => {
  const headers = { origin: new URL(page.url()).origin };
  for (const n of ["E2E hromadně A", "E2E hromadně B"]) await page.request.post("/api/assets", { data: { name: n, assetType: "server", criticality: "low" }, headers });
  await page.goto("/assets?q=E2E%20hromadn%C4%9B");
  await expect(page.getByRole("row", { name: /E2E hromadně B/ })).toBeVisible();
  await page.getByRole("checkbox", { name: "Vybrat vše na stránce" }).check();
  const bar = page.getByTestId("bulk-bar");
  await expect(bar).toContainText("Vybrány 2 záznamy");
  await bar.getByRole("combobox", { name: "Co změnit" }).selectOption({ label: "Kritičnost" });
  await bar.getByRole("combobox", { name: "Nová hodnota" }).selectOption({ label: "Vysoká" });
  await bar.getByTestId("bulk-apply").click();
  await expect(page.getByTestId("bulk-bar")).toHaveCount(0);
  await expect(page.getByRole("row", { name: /E2E hromadně A/ })).toContainText("Vysoká");
  await expect(page.getByRole("row", { name: /E2E hromadně B/ })).toContainText("Vysoká");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("hromadné úpravy dodavatelů v seznamu (v1.79)", async () => {
  const headers = { origin: new URL(page.url()).origin };
  for (const n of ["E2E dodavatel hromadně A", "E2E dodavatel hromadně B"]) await page.request.post("/api/suppliers", { data: { name: n }, headers });
  await page.goto("/suppliers?q=E2E%20dodavatel%20hromadn%C4%9B");
  await expect(page.getByRole("row", { name: /E2E dodavatel hromadně B/ })).toBeVisible();
  await page.getByRole("checkbox", { name: "Vybrat vše na stránce" }).check();
  const bar = page.getByTestId("bulk-bar");
  await bar.getByRole("combobox", { name: "Co změnit" }).selectOption({ label: "Významný dodavatel" });
  await bar.getByRole("combobox", { name: "Nová hodnota" }).selectOption({ label: "ano" });
  await bar.getByTestId("bulk-apply").click();
  await expect(page.getByTestId("bulk-bar")).toHaveCount(0);
  await expect(page.getByRole("row", { name: /E2E dodavatel hromadně A/ })).toContainText("Významný");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("ukázková data z Administrace: založit a odstranit (v1.81)", async () => {
  await page.goto("/admin/companies");
  const card = page.getByTestId("demo-card");
  await expect(card).toContainText("Ukázková data");
  await card.getByTestId("demo-create").click();
  await expect(card).toContainText("Ukázka je založena", { timeout: 30_000 });
  // potvrzení odsouhlasí obsluha dialogu (addLocatorHandler výše)
  await card.getByTestId("demo-remove").click();
  await expect(card.getByTestId("demo-create")).toBeVisible({ timeout: 30_000 });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("agent CONTIX: server bez aktiva, založení aktiva, balíčky a plánované úlohy (ADR-177)", async () => {
  const { generateKeyPairSync, sign, createHash } = await import("node:crypto");
  // kanonický JSON (RFC 8785) pro jednoduché hodnoty – stejné řazení klíčů jako agentProtocol.canonicalJson
  const canon = (v: unknown): string => (Array.isArray(v) ? `[${v.map(canon).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon((v as Record<string, unknown>)[k])}`).join(",")}}` : JSON.stringify(v));
  const rawPub = (k: import("node:crypto").KeyObject) => k.export({ format: "der", type: "spki" }).subarray(12).toString("base64");
  const conc = generateKeyPairSync("ed25519");
  const made = await (await page.request.post("/api/admin/connections/concentrator", { data: { name: "Koncentrátor E2E", zone: "e2e", companyId: null, autoApprove: true } })).json();
  const reg = await (await page.request.post("/api/public/agent/v1/register", { data: { code: made.code, publicKey: rawPub(conc.publicKey), hostname: "ctx-konc-e2e", version: "0.2.1" } })).json();
  const signed = async (path: string, body: unknown) => {
    const text = JSON.stringify(body);
    const date = new Date().toISOString();
    const full = `/api/public/agent/v1${path}`;
    const sig = sign(null, Buffer.from(`CONTIX-CONCENTRATOR-V1\nPOST\n${full}\n${date}\n${createHash("sha256").update(text).digest("hex")}`), conc.privateKey).toString("base64");
    const r = await page.request.post(full, { headers: { "content-type": "application/json", "x-contix-concentrator": reg.concentratorId, "x-contix-date": date, "x-contix-signature": sig }, data: text });
    expect(r.status()).toBe(200);
    return r.json();
  };
  const key = generateKeyPairSync("ed25519");
  const hostId = "e2ea9e17e2ea9e17e2ea9e17e2ea9e17";
  const agent = await signed("/agents", { hostId, hostname: "e2e-agent-01", os: "Ubuntu 24.04", version: "0.2.1", publicKey: rawPub(key.publicKey) });
  expect(agent.status).toBe("approved");
  const m = { v: 1, agent: agent.agentId, seq: 1, ts: new Date().toISOString(), kind: "snapshot", payload: { host: { hostname: "e2e-agent-01", hostId, os: "Ubuntu 24.04", kernel: "6.8", ips: ["10.77.9.9"] }, modules: { packages: { "openssl:amd64": { name: "openssl", version: "3.0.13", arch: "amd64" } }, accounts: Object.fromEntries(["root", "radek", "deploy", "backup", "daemon", "bin", "sys", "nobody", ...Array.from({ length: 14 }, (_, i) => `user${i}`)].map((n, i) => [n, { name: n, uid: n === "root" ? 0 : 1000 + i, home: `/home/${n}`, shell: ["daemon", "bin", "sys", "nobody"].includes(n) ? "/usr/sbin/nologin" : "/bin/bash", login: !["daemon", "bin", "sys", "nobody"].includes(n), admin: n === "radek" || n === "root" }])), ssh_keys: Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`k${i}`, { user: i ? "radek" : "root", file: "authorized_keys", type: "ssh-ed25519", fingerprint: `SHA256:e2e${i}`, comment: i % 2 ? "" : `pc${i}` }])), services: { "bad.service": { name: "bad.service", active: "failed", sub: "failed", enabled: "enabled" } }, scheduled: { "timer:apt-daily.timer": { source: "systemd timer", schedule: "daily", program: "apt-daily.service", state: "active" } }, firewall: { firewall: { tool: "nftables", rulesHash: "d".repeat(64), ruleCount: 4, inputPolicy: "drop" } }, containers: { portainer: { name: "portainer", id: "4f0c1b2a3d4e", image: "portainer/portainer-ce:2.21", state: "running", health: "healthy", user: "", privileged: false, readOnlyRootfs: false, noNewPrivileges: false, networkMode: "bridge", ports: ["0.0.0.0:9443->9443/tcp"], mounts: [{ type: "bind", source: "/var/run/docker.sock", destination: "/var/run/docker.sock", rw: true }, { type: "volume", source: "portainer_data", destination: "/data", rw: true }], healthcheck: true, project: "mgmt", service: "portainer" } }, images: { abc: { id: "abcdef012345", tags: ["portainer/portainer-ce:2.21"], size: 300000000 } }, engine: { engine: { name: "docker", version: "27.3.1", socket: "/run/docker.sock", socketMode: "0660", socketGroup: "docker", groupMembers: ["radek"], icc: false, liveRestore: true, noNewPrivileges: false, tcpHosts: [] } }, system: { system: { packageManager: "apt", rebootRequired: false, updatesPending: 2, securityUpdates: 1, autoUpdates: true, updates: [{ name: "libssl3", version: "3.0.13-1", security: true }] } }, sshd: { sshd: { permitrootlogin: "no", passwordauthentication: "no", ciphers: "chacha20-poly1305@openssh.com,aes128-cbc", maxauthtries: "6" } }, hardening: { "sysctl.kernel.randomize_va_space": { v: "2" }, "sysctl.net.ipv4.tcp_syncookies": { v: "1" }, "mount./tmp": { v: "-" }, "mount./dev/shm": { v: "nodev,nosuid,rw" }, "perm./etc/shadow": { v: "0640 0:42" }, "accounts.emptyPassword": { v: "" }, "sudo.nopasswd": { v: "deploy" }, "module.usb_storage": { v: "allowed" } } } } };
  await signed("/batches", { messages: [{ ...m, sig: sign(null, Buffer.from(canon(m)), key.privateKey).toString("base64") }] });
  // zpracování běží na pozadí – odkaz u agenta se objeví, jakmile je inventář hotový
  await expect(async () => {
    await page.goto("/admin/connectors");
    await expect(page.getByTestId("agent-host-e2e-agent-01")).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.getByTestId("agent-host-e2e-agent-01")).toContainText("Server bez aktiva");
  await page.getByTestId("agent-host-e2e-agent-01").click();
  const hd = page.getByTestId("host-detail");
  await expect(hd.getByTestId("host-no-asset")).toBeVisible();
  await hd.getByRole("tab", { name: "Systém" }).click();
  await expect(hd.getByTestId("host-packages")).toContainText("openssl");
  await expect(hd.getByTestId("host-scheduled")).toContainText("apt-daily.service");
  // hardening (v1.85): skóre, nesplněné kontroly s postupem opravy
  await hd.getByRole("tab", { name: /Hardening/ }).click();
  const hard = hd.getByTestId("host-hardening");
  await expect(hard.getByTestId("hardening-score")).toContainText("%");
  await expect(hard.getByTestId("hardening-acc.sudo_nopasswd")).toContainText("deploy");
  await hard.getByTestId("hardening-ssh.weak_ciphers").locator("summary").click();
  await expect(hard.getByTestId("hardening-ssh.weak_ciphers")).toContainText("aes128-cbc");
  await expect(hard.getByTestId("hardening-ssh.weak_ciphers")).toContainText("Náprava:");
  // metodiky (v1.193): STIG podle OS serveru (Ubuntu 24.04 → UBTU-24 od v1.208), profil zúží kontroly
  await expect(hard.getByTestId("hardening-sources-ssh.weak_ciphers")).toContainText("UBTU-24-100820");
  await hard.getByTestId("hardening-filter-pass").click();
  await expect(hard.getByTestId("hardening-kernel.aslr")).toBeVisible();
  await hard.getByTestId("hardening-profile").selectOption("anssi_minimal");
  await expect(hard.getByTestId("hardening-kernel.aslr")).toHaveCount(0);
  await hard.getByTestId("hardening-profile").selectOption("stig");
  await expect(hard.getByTestId("hardening-kernel.aslr")).toBeVisible();
  await hard.getByTestId("hardening-profile").selectOption("all");
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/host-hardening.png`, fullPage: true });
  // kontejnery: engine a nález soketu Dockeru v detailu kontejneru
  await hd.getByRole("tab", { name: /Kontejnery/ }).click();
  await expect(hd.getByTestId("host-engine")).toContainText("27.3.1");
  await hd.getByTestId("host-container-portainer").locator("summary").click();
  await expect(hd.getByTestId("host-container-portainer").getByTestId("container-issues")).toContainText("soket Dockeru");
  await expect(hd.getByTestId("host-container-portainer").getByTestId("container-mounts")).toContainText("/var/run/docker.sock");
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/host-containers.png`, fullPage: true });
  await hd.getByTestId("host-asset-create").click();
  await expect(hd.getByRole("link", { name: "Aktivum: e2e-agent-01" })).toBeVisible();
  await expect(hd.getByTestId("host-asset-actions")).toHaveCount(0);
  // stručný přehled u aktiva: dlaždice, seskupené nálezy, zkrácené seznamy s odkazem do detailu
  await hd.getByRole("link", { name: "Aktivum: e2e-agent-01" }).click();
  const inv = page.getByTestId("host-inventory");
  await expect(inv.getByTestId("host-inventory-stats")).toContainText("Účty s přihlášením");
  await expect(inv.getByText("nobody")).toHaveCount(0); // systémové účty bez přihlášení se nezobrazují
  await expect(inv.getByRole("link", { name: /a dalších \d+ v detailu serveru/ }).first()).toBeVisible();
  if (process.env.E2E_SHOTS) await inv.screenshot({ path: `${process.env.E2E_SHOTS}/host-inventory-agent.png` });
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/asset-detail-agent.png`, fullPage: true });
  // mapa propojení v Konektorech: koncentrátor s agentem → CONTIX, klik na server otevře detail
  await page.goto("/admin/connectors");
  const map = page.getByTestId("integration-map");
  await expect(map.getByTestId(`map-node-agent-${agent.agentId}`)).toBeVisible();
  await expect(map.getByTestId("map-node-contix")).toBeVisible();
  if (process.env.E2E_SHOTS) await map.screenshot({ path: `${process.env.E2E_SHOTS}/integration-map.png` });
  // v1.86: zóna jako pruh, klik na uzel otevře panel s důvody, spojeními a odkazy
  await expect(map.locator('[data-testid^="map-lane-zone-"]').first()).toBeVisible();
  await map.getByTestId(`map-node-agent-${agent.agentId}`).click();
  const panel = map.getByTestId("map-panel");
  await expect(panel).toContainText("e2e-agent-01");
  await expect(panel.getByTestId("map-panel-edges")).toContainText("mTLS :8443");
  await map.getByTestId("map-only-problems").click();
  await expect(map.getByTestId("map-only-problems")).toHaveAttribute("aria-pressed", "true");
  await map.getByTestId("map-only-problems").click();
  await map.getByTestId("map-fullscreen").click();
  await expect(page.getByRole("dialog", { name: "Mapa propojení" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Mapa propojení" })).toHaveCount(0);
  await page.getByTestId("integration-map").getByTestId("map-panel").getByTestId("map-link-host").click();
  await expect(page.getByTestId("host-detail")).toBeVisible();
  // Přehled: dlaždice Stav sběru dat → samostatná stránka mapy
  await page.goto("/");
  const flow = page.getByTestId("dash-dataflow");
  await expect(flow).toBeVisible();
  await expect(flow.getByTestId("map-coverage")).toBeVisible();
  if (process.env.E2E_SHOTS) await flow.screenshot({ path: `${process.env.E2E_SHOTS}/dash-dataflow.png` });
  await flow.getByTestId("dash-dataflow-open").click();
  await expect(page.getByTestId("integration-map-page")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/integration-map-page.png`, fullPage: true });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("mobil a přístupnost: bez vodorovného posunu stránky, ovládací prvky s názvem (v1.82)", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  const problems: string[] = [];
  for (const route of ["/", "/my", "/assets", "/risks", "/controls", "/processes", "/suppliers", "/policies", "/actions", "/organization", "/quality", "/findings", "/vulnerabilities", "/incidents", "/admin/companies"]) {
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    const r = await page.evaluate(() => {
      const out: string[] = [];
      const de = document.documentElement;
      if (de.scrollWidth > de.clientWidth + 1) out.push(`vodorovný posun ${de.scrollWidth} > ${de.clientWidth}`);
      const named = (el: Element) => {
        const e = el as HTMLInputElement;
        if (e.getAttribute("aria-label")?.trim() || e.getAttribute("aria-labelledby") || e.getAttribute("title")?.trim()) return true;
        if ((e as HTMLInputElement).labels?.length) return true;
        if (el.tagName !== "SELECT" && e.getAttribute("placeholder")?.trim()) return true;
        if (el.tagName === "BUTTON" || el.tagName === "A") return !!el.textContent?.trim();
        return false;
      };
      for (const el of Array.from(document.querySelectorAll("select, input:not([type=hidden]), textarea, button, a[href]"))) {
        const box = (el as HTMLElement).getBoundingClientRect();
        if (!box.width || !box.height) continue;
        if (!named(el)) out.push(`bez názvu: ${el.outerHTML.slice(0, 120)}`);
      }
      return out;
    });
    problems.push(...r.map((x) => `${route}: ${x}`));
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(problems, problems.join("\n")).toEqual([]);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("evidence Výboru a vzdálených přístupů (v1.116)", async () => {
  await page.goto("/isms");
  const card = page.getByTestId("register-committee_meeting");
  await card.getByRole("button", { name: "Záznam" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Název", { exact: true }).fill("E2E jednání Výboru");
  await dlg.getByLabel("Datum jednání").fill("2026-03-02");
  await dlg.getByLabel("Stav").selectOption("held");
  await dlg.getByRole("button", { name: "Úkol" }).click();
  await dlg.getByPlaceholder("Úkol").fill("E2E schválit plán");
  await dlg.getByRole("button", { name: "Uložit" }).click();
  await expect(card.getByRole("row", { name: /E2E jednání Výboru/ })).toBeVisible();
  // bod zápisu je úkol ve frontě práce (v1.129)
  await page.goto("/actions");
  await expect(page.getByText("E2E schválit plán").first()).toBeVisible();
  await page.goto("/identity/remote");
  const rc = page.getByTestId("register-remote_access");
  await rc.getByRole("button", { name: "Záznam" }).click();
  await page.getByRole("dialog").getByLabel("Název", { exact: true }).fill("E2E servis PLC");
  await page.getByRole("dialog").getByLabel("Způsob přístupu").selectOption("jump");
  await page.getByRole("dialog").getByRole("button", { name: "Uložit" }).click();
  await expect(rc.getByRole("row", { name: /E2E servis PLC/ })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("hodnocení zralosti: založení, úroveň, uložení a radar (v1.123)", async () => {
  await page.goto("/isms/maturity");
  await page.getByTestId("maturity-new").click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Název", { exact: true }).fill("E2E zralost");
  await dlg.getByLabel("Výchozí hodnoty").selectOption("empty");
  await dlg.getByTestId("maturity-create").click();
  const table = page.getByTestId("maturity-table");
  await expect(table).toContainText("E2E zralost");
  await table.getByLabel("§ 3 – Stávající").selectOption("2");
  await table.getByLabel("§ 3 – Cíl").selectOption("4");
  await expect(table).toContainText("chybí 2");
  await page.getByTestId("maturity-save").click();
  await expect(page.getByTestId("maturity-save")).toBeDisabled();
  await expect(page.getByTestId("maturity-radar").locator("svg")).toBeVisible();
  // úkol z mezery (v1.128)
  await page.getByTestId("maturity-tasks-all").click();
  await expect(table.getByTestId("maturity-task-link").first()).toContainText("Otevřeno");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("konzultant: klient s tokenem, náhled odesílaných dat (v1.124)", async () => {
  await page.goto("/admin/consultant");
  await page.getByTestId("consultant-add").click();
  await page.getByRole("dialog").getByLabel("Název klienta").fill("E2E Zákazník");
  await page.getByTestId("consultant-create").click();
  await expect(page.getByTestId("consultant-token")).toHaveValue(/^cxc_/);
  await page.getByTestId("consultant-token-done").click();
  const clients = page.getByTestId("consultant-clients");
  await expect(clients.getByRole("row", { name: /E2E Zákazník/ })).toContainText("Zatím bez souhrnu");
  await page.getByTestId("consultant-push").getByRole("button", { name: "Náhled odesílaných dat" }).click();
  await expect(page.getByTestId("consultant-preview")).toContainText('"schema": 1');
  expect(errors, errors.join("\n")).toEqual([]);
});

test("co je nového: nabídka uživatele otevře přehled novinek (v1.125)", async () => {
  await page.goto("/");
  await expect(page.getByTestId("whats-new-banner")).toHaveCount(0); // nový uživatel staré novinky nevidí
  await page.getByRole("button", { name: "Uživatelská nabídka" }).click();
  await page.getByRole("menuitem", { name: "Co je nového" }).click();
  await expect(page.getByTestId("whats-new-list")).toContainText(/Verze \d+\.\d+\.\d+/);
  await page.getByTestId("whats-new-close").click();
  await expect(page.getByTestId("whats-new-list")).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("rychlé založení útvaru z výběru a přehled útvaru (v1.76)", async () => {
  await page.goto("/assets/new");
  await page.getByLabel("Název *").fill("E2E server 176");
  await page.getByLabel("Typ aktiva").selectOption("server");
  const unit = page.getByRole("combobox", { name: "Odpovědný útvar" });
  await unit.click();
  await unit.fill("E2E útvar 176");
  await page.getByRole("option", { name: /Založit „E2E útvar 176“/ }).click();
  await expect(unit).toHaveValue("E2E útvar 176");
  await page.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByRole("heading", { name: "E2E server 176", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "E2E útvar 176" }).first()).toBeVisible();
  // přehled útvaru v Organizaci
  await page.goto("/organization");
  await page.getByRole("button", { name: /E2E útvar 176/ }).first().click();
  const ov = page.getByTestId("org-unit-overview");
  await expect(ov).toContainText("1 aktiv");
  await ov.getByRole("link", { name: /aktiv/ }).click();
  await expect(page).toHaveURL(/\/assets\?.*unit=/);
  await expect(page.getByRole("row", { name: /E2E server 176/ })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("průvodce prvním nastavením (v1.73): postup, síťový rozsah, dokončení", async () => {
  await page.goto("/setup-wizard");
  await expect(page.getByTestId("wiz-steps")).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Postup prvního nastavení" })).toBeVisible();
  await page.getByTestId("wiz-nav-ranges").click();
  const row = page.getByTestId("wiz-range-row").first();
  await row.getByRole("textbox", { name: "Název segmentu" }).fill("E2E průvodce");
  await row.getByRole("textbox", { name: "Rozsahy CIDR" }).fill("127.0.0.1/32");
  await page.getByTestId("wiz-save").click();
  await expect(page.getByTestId("wiz-step-assets")).toBeVisible();
  await page.getByTestId("wiz-nav-ranges").click();
  await expect(page.getByTestId("wiz-step-ranges")).toContainText("E2E průvodce");
  await page.getByTestId("wiz-nav-finish").click();
  await page.getByTestId("wiz-finish").click();
  await expect(page.getByTestId("dash-wizard")).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("katalog hrozeb AI (v1.163): doplnění OWASP LLM Top 10 a filtr podle zdroje", async () => {
  await page.goto("/risks/catalog");
  await page.getByTestId("risk-catalog-ai").click();
  const dlg = page.getByTestId("risk-catalog-ai-dialog");
  await expect(dlg).toContainText("OWASP Top 10 for LLM Applications 2026");
  await expect(dlg).toContainText("MITRE ATLAS");
  await page.getByTestId("risk-catalog-ai-import").click();
  await expect(page.getByTestId("risk-catalog-ai-result")).toContainText("Doplněno 10 hrozeb");
  await page.getByRole("button", { name: "Zavřít" }).last().click();
  await page.getByTestId("risk-catalog-source").selectOption("llm");
  await expect(page.locator("tbody tr")).toHaveCount(10);
  await expect(page.locator("tbody")).toContainText("LLM01:2026");
  await expect(page.locator("tbody")).toContainText("Prompt Injection");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("katalog pro systémy řízení (v1.167): doplnění BOZP a filtr", async () => {
  await page.goto("/risks/catalog");
  await page.getByTestId("risk-catalog-ms").click();
  const dlg = page.getByTestId("risk-catalog-ms-dialog");
  await expect(dlg).toContainText("BOZP (ISO 45001)");
  // jen BOZP
  for (const l of ["Kvalita (ISO 9001)", "Životní prostředí (ISO 14001)", "Hospodaření s energií (ISO 50001)"]) await dlg.getByText(l, { exact: false }).click();
  await page.getByTestId("risk-catalog-ms-import").click();
  await expect(page.getByTestId("risk-catalog-ms-result")).toContainText("Doplněno 15 položek");
  await page.getByRole("button", { name: "Zavřít" }).last().click();
  await page.getByTestId("risk-catalog-source").selectOption("ms");
  await expect(page.locator("tbody tr")).toHaveCount(10);
  await expect(page.locator("tbody")).toContainText("Úraz při obsluze stroje nebo zařízení");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("model prostředí: návrh stromu rizik ze schopností a jeho přijetí (v1.172)", async () => {
  // primární služba s podpůrným serverem; firewall a SIEM deklarované jako slabé
  const mk = async (data: Record<string, unknown>) => (await (await page.request.post("/api/assets", { data })).json()).id as string;
  const erp = await mk({ name: "E2E ERP model", assetType: "business_service", confidentiality: 3, integrity: 4, availability: 4, criticality: "high" });
  const srv = await mk({ name: "E2E erp-srv model", assetType: "server" });
  expect((await page.request.post("/api/assets/links", { data: { primaryId: erp, supportingId: srv } })).ok()).toBe(true);
  for (const key of ["network_filtering", "detection"]) expect((await page.request.put(`/api/risks/scenarios/capabilities/${key}`, { data: { status: "weak", product: "E2E" } })).ok()).toBe(true);
  await page.goto("/risks/model");
  // přepočet z dat je pod zátěží pomalý – počkat na odpověď i na nový návrh (v1.173.1)
  await Promise.all([page.waitForResponse((r) => r.url().includes("/api/risks/scenarios/generate") && r.request().method() === "POST"), page.getByTestId("risk-model-refresh").click()]);
  await expect(page.getByTestId("risk-model-apply")).toBeEnabled({ timeout: 30_000 });
  const tree = page.getByTestId("risk-model-tree");
  await expect(tree.getByTestId("risk-model-node-model:root")).toContainText("Kybernetický útok nebo selhání ICT");
  await expect(tree.getByTestId("risk-model-node-model:area:network")).toContainText("Nové riziko");
  // změřený stav (zóny z dřívějších testů) má přednost před deklarací – ověřujeme jen, že schopnost je v profilu
  await expect(page.getByTestId("risk-model-capabilities")).toContainText("Firewall a filtrování provozu mezi zónami:");
  await expect(page.getByTestId("risk-model-capabilities").locator("[data-term=capability]")).toHaveAttribute("title", /Obranná schopnost organizace/);
  // Co s tím u slabých schopností (v1.183)
  await page.goto("/risks/scenarios?tab=capabilities");
  await expect(page.locator("[data-testid^=cap-fix-]").first()).toBeVisible();
  await expect(page.locator("[data-testid^=cap-fix-]").first()).toContainText("Co s tím");
  await page.goto("/risks/model");
  await expect(page.getByTestId("risk-model-apply")).toBeEnabled({ timeout: 30_000 });
  await tree.getByTestId("risk-model-node-model:area:network").getByRole("button", { name: "proč" }).click();
  await expect(tree).toContainText("Slabé a částečné schopnosti:");
  await page.getByTestId("risk-model-apply").click();
  await expect(page.getByTestId("risk-model-result")).toContainText("Založeno rizik:");
  await expect(page.getByTestId("risk-model-result").locator("li")).toHaveCount(0); // nic se nepřeskočilo
  await expect(page.getByTestId("risk-model-counts")).toContainText("Založit 0", { timeout: 30_000 });
  // doporučené ukazatele u oblasti sítě (v1.186): přidání jedním kliknutím
  await page.getByTestId("risk-model-tree").getByTestId("risk-model-node-model:area:network").getByRole("link").first().click();
  await expect(page).toHaveURL(/\/risks\/[0-9a-f-]{36}/);
  await page.getByRole("tab", { name: "Ukazatele (KRI)" }).click();
  const sug = page.getByTestId("kri-suggestions");
  await expect(sug).toContainText("Doporučené ukazatele");
  const firstSug = sug.locator("li").first();
  const sugName = (await firstSug.locator("span.font-medium").textContent())!;
  await firstSug.getByRole("button", { name: "Přidat" }).click();
  await expect(page.getByText(sugName).first()).toBeVisible();
  await expect(sug.locator("li", { hasText: sugName })).toHaveCount(0);
  await page.goto("/risks/model");
  await expect(page.getByTestId("risk-model-sim")).toBeVisible({ timeout: 30_000 });
  // simulace „co kdyby“ (v1.176): silný firewall a detekce → nic se nezhorší, nic se neuloží
  const sim = page.getByTestId("risk-model-sim");
  await expect(page.getByTestId("risk-model-sim-run")).toBeDisabled();
  await sim.getByTestId("risk-model-sim-network_filtering").selectOption("strong");
  await sim.getByTestId("risk-model-sim-detection").selectOption("strong");
  await page.getByTestId("risk-model-sim-run").click();
  await expect(page.getByTestId("risk-model-sim-result")).toContainText("Strategické riziko");
  await expect(page.getByTestId("risk-model-sim-counts")).toContainText("zhoršeno 0");
  // předvolba a uložení simulace (v1.184)
  await page.getByTestId("risk-model-sim-preset-mfa_all").click();
  await expect(page.getByTestId("risk-model-sim-result")).toContainText("Strategické riziko");
  await page.getByTestId("risk-model-sim-name").fill("E2E MFA všude");
  await page.getByTestId("risk-model-sim-save").click();
  await expect(page.getByTestId("risk-model-sim-saved")).toContainText("E2E MFA všude");
  await page.goto("/risks/hierarchy");
  await expect(page.getByText("Kybernetický útok nebo selhání ICT ohrozí klíčové služby organizace").first()).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Moje rizika dnes: zápis ukazatele a splnění akce přímo ze stránky (v1.182)", async () => {
  const r = await (await page.request.post("/api/risks", { data: { name: "E2E dnes: výpadek tiskárny štítků" } })).json();
  const k = await (await page.request.post(`/api/risks/${r.id}/kris`, { data: { name: "E2E dnes: prostoje tiskárny", unit: "h", direction: "max", warn: 2, alert: 5 } })).json();
  await page.request.post(`/api/risks/${r.id}/actions`, { data: { title: "E2E dnes: náhradní tiskárna", dueDate: "2020-03-31" } });
  await page.goto("/risks/today");
  await page.getByTestId("risk-today-all").check();
  const kri = page.getByTestId("risk-today-kri");
  await expect(kri).toContainText("E2E dnes: prostoje tiskárny");
  await page.getByTestId(`risk-today-kri-${k.id}`).fill("1,5");
  await kri.locator("li", { hasText: "E2E dnes: prostoje tiskárny" }).getByRole("button", { name: "Zapsat" }).click();
  await expect(page.getByText("E2E dnes: prostoje tiskárny")).toHaveCount(0);
  const acts = page.getByTestId("risk-today-actions");
  await acts.locator("li", { hasText: "E2E dnes: náhradní tiskárna" }).getByRole("button", { name: "Hotovo" }).click();
  await expect(page.getByText("E2E dnes: náhradní tiskárna")).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("průvodce řízením rizik: kroky se stavem a přechod na místo kroku (v1.181)", async () => {
  await page.goto("/risks/guide");
  const steps = page.getByTestId("risk-guide-steps");
  await expect(steps.locator("li")).toHaveCount(9);
  await expect(page.getByTestId("risk-guide-progress")).toContainText("z 9 kroků");
  await expect(page.getByTestId("risk-guide-owners")).toContainText("Určit vlastníky rizik");
  // slovníček pojmů (v1.187)
  await expect(page.getByTestId("risk-glossary")).toContainText("Návrh z větve");
  await expect(page.getByTestId("risk-glossary").locator("dt")).toHaveCount(16);
  await page.getByTestId("risk-guide-capabilities").getByRole("link").click();
  await expect(page).toHaveURL(/\/risks\/scenarios\?tab=capabilities/);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("model systému řízení BOZP: strom z vzorového katalogu a zařazení rizika (v1.179)", async () => {
  // katalog BOZP doplnil test v1.167; riziko BOZP s hrozbou z katalogu
  const cat = (await (await page.request.get("/api/risks/catalog")).json()) as { id: string; code: string | null }[];
  const h06 = cat.find((x) => x.code === "OHS-H06")!;
  expect((await page.request.post("/api/risks", { data: { name: "E2E úraz při manipulaci s paletou", threatId: h06.id, systems: ["ohs"], tier: "operational" } })).ok()).toBe(true);
  await page.goto("/risks/model");
  await page.getByTestId("risk-model-sys-ohs").click();
  const tree = page.getByTestId("risk-ms-model-tree");
  await expect(tree.getByTestId("risk-model-node-ms:ohs:root")).toContainText("Pracovní úraz, nemoc z povolání");
  await expect(tree).toContainText("E2E úraz při manipulaci s paletou");
  await expect(page.getByTestId("risk-ms-model-counts")).toContainText("hrozby katalogu bez rizika:");
  await page.getByTestId("risk-ms-model-apply").click();
  await expect(page.getByTestId("risk-ms-model-result")).toContainText("Založeno rizik:");
  await expect(page.getByTestId("risk-ms-model-result").locator("li")).toHaveCount(0);
  await expect(tree.getByTestId("risk-model-node-ms:ohs:root")).toContainText("Už v hierarchii", { timeout: 30_000 });
  // jednostránková zpráva pro vedení (v1.180): tlačítka v hierarchii a obsah zprávy
  await page.goto("/risks/hierarchy");
  const rep = page.getByTestId("risk-strategic-report");
  await expect(rep.getByRole("link", { name: "Zpráva pro vedení (1 strana)" })).toHaveAttribute("href", /\/api\/risks\/strategic-report\/html/);
  await expect(rep.getByRole("link", { name: "Word" })).toBeVisible();
  // rozesílání zprávy (v1.185): nastavení příjemců a uložení
  await page.getByTestId("risk-report-schedule").click();
  await page.getByTestId("risk-report-recipients").fill("vedeni@e2e.test");
  await page.getByTestId("risk-report-save").click();
  await expect(page.getByTestId("risk-report-recipients")).toHaveValue("vedeni@e2e.test");
  await page.keyboard.press("Escape");
  const html = await (await page.request.get("/api/risks/strategic-report/html")).text();
  expect(html).toContain("Strategická rizika – přehled pro vedení");
  expect(html).toContain("Pracovní úraz, nemoc z povolání nebo porušení povinností BOZP");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("stav aktiva: panel s dlaždicemi, detail úplnosti záznamu a rizik (v1.188)", async () => {
  const a = (await (await page.request.post("/api/assets", { data: { name: "E2E stav serveru", assetType: "server", hostname: "e2e-stav-01" } })).json()) as { id: string };
  expect((await page.request.post("/api/risks", { data: { name: "E2E výpadek serveru stavu", impact: 3, threatLevel: 3, vulnLevel: 3, assetIds: [a.id] } })).ok()).toBe(true);
  await page.goto(`/assets/${a.id}`);
  const panel = page.getByTestId("asset-status-panel");
  await expect(panel.getByTestId("asset-status-risks")).toContainText("1 nad apetitem z 1");
  await expect(panel.getByTestId("asset-status-agent")).toHaveCount(0);
  await panel.getByTestId("asset-status-governance").click();
  const gov = panel.getByTestId("asset-status-detail-governance");
  await expect(gov).toContainText("V záznamu chybí:");
  await expect(gov).toContainText("technický garant");
  await expect(gov).toContainText("bezpečnostní zóna");
  await panel.getByTestId("asset-status-risks").click();
  await expect(panel.getByTestId("asset-status-detail-risks")).toContainText("E2E výpadek serveru stavu");
  await panel.getByRole("button", { name: "Rizika a procesy aktiva →" }).click();
  await expect(page).toHaveURL(/tab=governance/);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("řádek záložek v úzkém okně: bez posuvníku, aktivní záložka viditelná, vyblednutí okrajů (v1.188.1)", async () => {
  await page.setViewportSize({ width: 900, height: 800 });
  try {
    await page.goto("/assets/zones");
    const nav = page.getByTestId("subnav");
    const active = nav.locator('[aria-current="page"]');
    await expect(active).toContainText("Bezpečnostní zóny");
    expect(await nav.evaluate((el) => getComputedStyle(el).scrollbarWidth)).toBe("none");
    // záložky se do úzkého okna nevejdou: řádek se posouvá sám, ne celá stránka
    expect(await nav.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await expect(nav).toHaveAttribute("data-fade-left", "");
    const [n, a] = [await nav.boundingBox(), await active.boundingBox()];
    expect(a!.x).toBeGreaterThanOrEqual(n!.x);
    expect(a!.x + a!.width).toBeLessThanOrEqual(n!.x + n!.width + 1);
    // celý text záložky je vidět (řádek není oříznutý)
    expect(await nav.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  } finally {
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  expect(errors, errors.join("\n")).toEqual([]);
});

test("pravidla výjimek zranitelností: náhled, uložení, smazání (v1.189)", async () => {
  await page.goto("/vulnerabilities");
  await expandBar("vuln-summary-bar");
  const card = page.getByTestId("vex-card");
  await expect(card).toContainText("Pravidla výjimek");
  await card.getByTestId("vex-new").click();
  await expect(page.getByTestId("vex-preview")).toContainText("Vyplňte CVE nebo produkt");
  await page.getByTestId("vex-cve").fill("CVE-2096-990001");
  await page.getByTestId("vex-product").fill("E2E Klient");
  await page.getByTestId("vex-mode").selectOption("atLeast");
  await page.getByTestId("vex-version").fill("7.4.3");
  await expect(page.getByTestId("vex-preview")).toContainText("zasáhne 0 otevřených nálezů");
  await expect(page.getByTestId("vex-save")).toBeDisabled();
  await page.getByTestId("vex-reason").fill("Skener chybně vyhodnocuje verzi");
  await page.getByTestId("vex-save").click();
  await expect(card).toContainText("Pravidlo uloženo, označeno 0 nálezů.");
  const row = card.getByTestId("vex-rules").locator("li", { hasText: "CVE-2096-990001" });
  await expect(row).toContainText("E2E Klient 7.4.3 a novější");
  await expect(row).toContainText("Falešně pozitivní");
  await row.getByRole("button", { name: "Smazat pravidlo" }).click();
  await expect(card).toContainText("Pravidlo smazáno");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("náhledy vzhledu (světlý a tmavý režim)", async () => {
  test.skip(!process.env.E2E_SHOTS, "jen s E2E_SHOTS");
  const dir = process.env.E2E_SHOTS!;
  const risk = (await (await page.request.get("/api/risks?limit=1")).json()).items[0];
  const asset = (await (await page.request.get("/api/assets?limit=1&offset=0")).json()).items[0];
  const ctl = (await (await page.request.get("/api/controls")).json())[0];
  const pages: [string, string][] = [["dashboard", "/"], ["risks", "/risks"], ["risk", `/risks/${risk.id}`], ["asset", `/assets/${asset.id}`], ["control", `/controls/${ctl.id}`], ["knowledge", "/knowledge"], ["soc", "/soc"], ["admin", "/admin/users"], ["maps", "/assets/maps"], ["access", "/access"], ["projects", "/projects"]];
  for (const mode of ["light", "dark"]) {
    await page.evaluate((m) => localStorage.setItem("contix.mode", m), mode);
    for (const [name, url] of pages) {
      await page.goto(url);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${dir}/${mode}-${name}.png`, fullPage: false });
    }
  }
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Hledat…/ })).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog", { name: "Rychlé hledání" }).getByRole("combobox").fill("ri");
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dir}/dark-palette.png` });
  await page.keyboard.press("Escape");
  await page.evaluate(() => localStorage.setItem("contix.mode", "light"));
});

test("neexistující stránka a nápověda v horní liště (v1.195)", async () => {
  await page.goto("/admin/neexistuje");
  await expect(page.getByTestId("page-not-found")).toContainText("Stránka neexistuje");
  await page.goto("/nesmysl");
  await expect(page.getByRole("heading", { name: "Stránka neexistuje" })).toBeVisible();
  await page.getByTestId("topbar").getByRole("button", { name: "Nápověda" }).click();
  await expect(page.getByRole("dialog", { name: "Nápověda" })).toBeVisible();
  await page.keyboard.press("Escape");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("hardening zařízení jako záložka Aktiv a uspořádání menu podle role (v1.196, v1.198)", async () => {
  await page.goto("/assets");
  await expect(page.getByTestId("nav-servers")).toHaveCount(0);
  await page.getByRole("link", { name: "Hardening", exact: true }).click();
  await expect(page).toHaveURL(/\/assets\/hardening$/);
  await expect(page.getByRole("heading", { name: "Hardening zařízení", level: 1 })).toBeVisible();
  await expect(page.getByTestId("host-list")).toBeVisible();
  await page.getByTestId("host-list").getByRole("link", { name: "e2e-linux-01" }).click();
  await expect(page.getByTestId("breadcrumbs")).toContainText("Aktiva");
  await expect(page.getByTestId("breadcrumbs")).toContainText("Hardening");
  await expect(page.getByTestId("breadcrumbs")).not.toContainText("Zjišťování a import");
  // stará adresa z v1.196 přesměruje na záložku
  await page.goto("/servers");
  await expect(page).toHaveURL(/\/assets\/hardening$/);
  // menu podle role (v1.224): „Pro vaši roli“ nahoře, ostatní pod „Další“; admin si prohlédne menu jiné role
  await page.getByRole("button", { name: "Uživatelská nabídka" }).click();
  await page.getByRole("menuitem", { name: "Menu podle role" }).click();
  await page.getByTestId("nav-preset-it").click();
  await expect(page.getByTestId("nav-role")).toContainText("Nálezy");
  await expect(page.getByTestId("nav-role")).not.toContainText("Zranitelnosti");
  await expect(page.getByTestId("nav-more")).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("aside button[aria-expanded]", { hasText: "Dokumentace a předpisy" })).toBeHidden();
  await page.getByTestId("nav-more").click();
  await expect(page.locator("aside button[aria-expanded]", { hasText: "Dokumentace a předpisy" })).toBeVisible();
  await page.getByTestId("nav-more").click();
  await page.getByRole("button", { name: "Uživatelská nabídka" }).click();
  await page.getByRole("menuitem", { name: "Menu podle role" }).click();
  await page.getByTestId("nav-preset-management").click();
  await page.getByTestId("nav-role").getByRole("link", { name: "Přehled pro vedení" }).click();
  await expect(page.getByRole("heading", { name: "Přehled pro vedení", level: 1 })).toBeVisible();
  await expect(page.getByTestId("lead-plain")).toBeVisible();
  await expect(page.getByTestId("lead-compliance")).toBeVisible();
  await page.getByRole("button", { name: "Uživatelská nabídka" }).click();
  await page.getByRole("menuitem", { name: "Menu podle role" }).click();
  await page.getByTestId("nav-preset-auto").click();
  // admin = celé menu bez sekce role
  await expect(page.getByTestId("nav-role")).toHaveCount(0);
  await expect(page.getByTestId("nav-more")).toHaveCount(0);
  await expect(page.locator("aside button[aria-expanded]", { hasText: "Dokumentace a předpisy" })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("pracovní celek menu si pamatuje poslední záložku (v1.226)", async () => {
  await page.goto("/findings");
  await expect(page.locator("aside nav").getByRole("link", { name: "Nálezy", exact: true })).toHaveAttribute("href", "/findings");
  await page.getByTestId("subnav").getByRole("link", { name: "Bezpečnostní testy" }).click();
  await expect(page).toHaveURL(/\/security-tests$/);
  await expect(page.locator("aside nav").getByRole("link", { name: "Nálezy", exact: true })).toHaveAttribute("href", "/security-tests");
  await page.goto("/assets");
  await page.locator("aside nav").getByRole("link", { name: "Nálezy", exact: true }).click();
  await expect(page).toHaveURL(/\/security-tests$/);
  await page.getByTestId("subnav").getByRole("link", { name: "Nálezy", exact: true }).click();
  await expect(page).toHaveURL(/\/findings$/);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Ctrl+K najde záložku, úvodní stránka podle volby v profilu (v1.227)", async () => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Hledat…/ })).toBeVisible();
  await page.keyboard.press("Control+k");
  const pal = page.getByRole("dialog", { name: "Rychlé hledání" });
  await pal.getByRole("combobox").fill("soc 2");
  await pal.getByRole("option", { name: /^SOC 2.*Audity a certifikace/ }).click();
  await expect(page).toHaveURL(/\/soc2$/);
  // úvodní stránka: po otevření nové karty na Přehledu přesměruje, kliknutí na Přehled ne
  await page.goto("/profile");
  await page.getByTestId("home-pref").selectOption("/assets");
  // nové otevření aplikace = nová relace karty
  await page.evaluate(() => sessionStorage.removeItem("contix.homeDone"));
  await page.goto("/");
  await expect(page).toHaveURL(/\/assets$/);
  await page.locator("aside nav").getByRole("link", { name: "Přehled", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("today-card")).toBeVisible();
  await page.goto("/profile");
  await page.getByTestId("home-pref").selectOption("auto");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("administrace: úprava menu podle role (v1.228)", async () => {
  await page.goto("/admin/nav");
  await page.getByTestId("navadm-profile").selectOption("soc");
  await expect(page.getByTestId("navadm-items")).toContainText("SOC");
  await page.getByTestId("navadm-add").selectOption({ label: "Opatření a shoda" });
  await expect(page.getByTestId("navadm-items")).toContainText("neuvidí: SOC analytik L1");
  await page.getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByText("Profil menu uložen.")).toBeVisible();
  // admin si prohlédne menu SOC: „Opatření“ je v sekci role
  await page.getByRole("button", { name: "Uživatelská nabídka" }).click();
  await page.getByRole("menuitem", { name: "Menu podle role" }).click();
  await page.getByTestId("nav-preset-soc").click();
  await expect(page.getByTestId("nav-role")).toContainText("Opatření a shoda");
  await page.getByRole("button", { name: "Uživatelská nabídka" }).click();
  await page.getByRole("menuitem", { name: "Menu podle role" }).click();
  await page.getByTestId("nav-preset-auto").click();
  await page.getByRole("button", { name: "Vrátit výchozí" }).click();
  await expect(page.getByText("Profil menu vrácen na výchozí.")).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("uvítání a rekapitulace stavu na Přehledu (v1.229)", async () => {
  await page.goto("/");
  const card = page.getByTestId("briefing");
  await expect(card).toContainText(/Dobré ráno|Dobrý den|Dobrý večer/);
  await expect(page.getByTestId("briefing-summary")).toHaveText(/Hoří|pozornost|Nic nehoří/);
  // všechny dotazy Přehledu doběhnou, jinak se pořadí položek může ještě změnit
  await page.waitForLoadState("networkidle");
  const first = card.getByRole("link").first();
  if (await first.count()) {
    const href = await first.getAttribute("href");
    await first.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
  }
  expect(errors, errors.join("\n")).toEqual([]);
});

test("dosah výpadku aktiva (v1.230)", async () => {
  await page.goto("/continuity/impact");
  await expect(page.getByTestId("subnav")).toContainText("Dosah výpadku");
  const pick = page.getByTestId("impact-pick");
  const first = await pick.locator("option").nth(1).getAttribute("value");
  await pick.selectOption(first!);
  await expect(page.getByTestId("impact")).toContainText("Když vypadne");
  await expect(page.getByTestId("impact")).toContainText("Zasažená aktiva");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("cvičení z vlastních dat (v1.231)", async () => {
  await page.goto("/continuity/exercises");
  await page.getByTestId("ex-generate").click();
  const target = page.getByTestId("exg-target");
  const first = await target.locator("option").nth(1).getAttribute("value");
  await target.selectOption(first!);
  await page.getByTestId("exg-preview").click();
  await expect(page.getByTestId("exg-draft")).toContainText("Výpadek:");
  await expect(page.getByTestId("exg-draft")).toContainText("Vstupy scénáře");
  await page.getByRole("button", { name: "Zrušit" }).click();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("zkušební kontrola NÚKIB (v1.232)", async () => {
  await page.goto("/inspections");
  await page.getByTestId("insp-new").click();
  await page.getByTestId("insp-start").click();
  await expect(page).toHaveURL(/\/inspections\/[0-9a-f-]+$/);
  await expect(page.getByTestId("insp-item")).toContainText("Prokažte");
  await expect(page.getByTestId("insp-auto")).toContainText("Návrh zjištění kontrolora");
  await page.getByTestId("insp-answer").fill("Ukážeme záznam ze zálohování");
  await page.getByTestId("insp-v-partial").click();
  await expect(page.getByText("Rozhodnuto 1 z 15")).toBeVisible();
  await page.getByTestId("insp-finish").click();
  await page.getByTestId("insp-finish-confirm").click();
  await expect(page.getByText("Ukončit kontrolu")).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("stroj času (v1.233)", async () => {
  await page.goto("/history");
  await expect(page.getByTestId("tm-basis")).toBeVisible();
  await page.getByTestId("tm-date").fill(new Date().toISOString().slice(0, 10));
  await expect(page.getByRole("tab", { name: "Dokumenty" })).toBeVisible();
  await page.getByRole("tab", { name: "Dokumenty" }).click();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("měsíční prohlášení vedení – potvrzení seznámení (v1.234)", async () => {
  await page.goto("/leadership");
  const card = page.getByTestId("lead-statement");
  await expect(card).toContainText("Měsíční prohlášení vedení");
  if (await page.getByTestId("ls-ack").count()) {
    await page.getByTestId("ls-note").fill("E2E potvrzení");
    await page.getByTestId("ls-ack").click();
  }
  await expect(page.getByTestId("ls-done")).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("phishing jedním krokem a moje hlášení (v1.235)", async () => {
  await page.goto("/phishing");
  await page.getByLabel("Odesílatel").fill("podpora@e2e-sweep.example");
  await page.getByLabel("Předmět").fill("E2E sweep");
  await page.getByRole("button", { name: "Nahlásit", exact: true }).click();
  await page.getByRole("button", { name: "Otevřít alert v SOC" }).click();
  await expect(page.getByTestId("phish-sweep")).toBeVisible();
  await page.getByTestId("phish-sweep-run").click();
  await expect(page.getByTestId("phish-sweep-result")).toContainText("Prověřeno");
  await page.getByTestId("phish-feedback-send").click();
  await page.goto("/phishing");
  await expect(page.getByTestId("phish-mine")).toContainText("E2E sweep");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("otázky analytika u alertu: ATT&CK, odpověď jednou větou, uložení do poznámky (v1.242)", async () => {
  await page.goto("/soc");
  const origin = { origin: new URL(page.url()).origin };
  const al = await (await page.request.post("/api/soc/alerts", { data: { title: "E2E otázky hrubá síla", severity: "medium", mitreIds: ["T1110"] }, headers: origin })).json();
  await page.goto(`/soc/alerts/${al.id}`);
  await page.getByRole("button", { name: "Otázky k alertu" }).click();
  await expect(page.getByTestId("soc-q-attack")).toBeVisible();
  await page.getByTestId("soc-q-ask-attack").click();
  await expect(page.getByTestId("soc-q-answer")).toContainText("T1110");
  await page.getByTestId("soc-q-save-attack").click();
  await expect(page.getByText("Uloženo do poznámky.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText(/Která technika ATT&CK to je\? T1110/)).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("matice RACI rizik: šablona podle typu hrozby a úprava (v1.246)", async () => {
  await page.goto("/risks/raci");
  const m = page.getByTestId("raci-matrix");
  await expect(m).toContainText("Kybernetický útok");
  await expect(m).toContainText("Vrcholné vedení");
  const row = page.getByTestId("raci-row").filter({ hasText: "Dodavatelé" });
  await row.getByRole("button", { name: "Upravit Dodavatelé" }).click();
  await page.getByTestId("raci-edit").getByLabel("Manažer KB").selectOption("A");
  await expect(page.getByTestId("raci-edit")).toContainText("A smí mít jen jedna role.");
  await page.getByTestId("raci-edit").getByLabel("Vrcholné vedení").selectOption("I");
  await page.getByTestId("raci-edit").getByRole("button", { name: "Uložit" }).click();
  await expect(page.getByTestId("raci-row").filter({ hasText: "Dodavatelé" })).toContainText("upraveno");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("požadavek a opatření: platný dokument jako doklad, převzetí ručního posouzení do opatření (v1.244)", async () => {
  await page.goto("/controls/soa");
  const origin = { origin: new URL(page.url()).origin };
  const ctl = await (await page.request.post("/api/controls", { data: { code: "E2E-KONT", name: "E2E kontinuita", requirementIds: ["cz410:12/a"] }, headers: origin })).json();
  const put = await page.request.put("/api/controls/assessments", { data: { requirementId: "cz410:12/a", applicable: true, compliance: "compliant", implementationNote: "E2E záloha na pásku" }, headers: { ...origin, "x-contix-company": ctl.companyId } });
  expect(put.status(), await put.text()).toBe(200);
  await page.goto("/controls/soa?framework=cz410&section=%C2%A7%2012");
  const row = page.locator("tr", { hasText: "E2E záloha na pásku" });
  await expect(row.getByTestId("soa-adopt")).toBeVisible();
  await row.getByTestId("soa-adopt").click(); // potvrzení odklikne obsluha alertdialogu
  await expect(page.getByText(/Stav opatření: Zavedeno\./)).toBeVisible();
  const d = await (await page.request.get(`/api/controls/${ctl.id}`)).json();
  expect(d.implementation).toContain("E2E záloha na pásku");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("podpis úloh pro sondy: vytvoření klíče a veřejný klíč (v1.243)", async () => {
  await page.goto("/security-tests?tab=tscopix");
  await expect(page.getByTestId("tsx-signing")).toContainText("Úlohy se nepodepisují");
  await page.getByTestId("tsx-sig-rotate").click();
  await expect(page.getByTestId("tsx-sig-active")).toContainText("Podepisuje se");
  await expect(page.getByTestId("tsx-sig-public")).toHaveText(/^[A-Za-z0-9+/]{43}=$/);
  await page.getByRole("button", { name: "Vypnout podepisování" }).click(); // potvrzení odklikne obsluha alertdialogu
  await expect(page.getByTestId("tsx-signing")).toContainText("Vyřazené klíče");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("povrch útoku z certifikátů a předkontrola cílů TscopiX (v1.241)", async () => {
  // doména jen s potvrzením, že patří společnosti
  await page.goto("/discovery");
  await page.getByTestId("discovery-surface-link").click();
  await expect(page.getByTestId("asf")).toBeVisible();
  await page.getByLabel("Doména", { exact: true }).fill("e2e-povrch.example");
  await expect(page.getByTestId("asf-add-domain")).toBeDisabled();
  await page.getByText("Potvrzuji, že doména patří společnosti").click();
  await page.getByTestId("asf-add-domain").click();
  await expect(page.getByTestId("asf-domains")).toContainText("e2e-povrch.example");
  await expect(page.getByTestId("asf-refresh")).toBeEnabled();
  // „Otestovat“ jen předvyplní cíl; běh se spustí až po kontrole cílů
  await page.goto("/security-tests?tab=tscopix&runTarget=10.66.6.11");
  await expect(page.getByLabel("Cíle")).toHaveValue("10.66.6.11");
  await page.getByTestId("tsx-preflight").click();
  await expect(page.getByTestId("tsx-pre")).toContainText("10.66.6.11");
  await expect(page.getByTestId("tsx-start-run")).toBeVisible();
  await page.getByRole("button", { name: "Zrušit" }).click();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("záložky modulu se šipkami, když se nevejdou (v1.203.6)", async () => {
  const vp = page.viewportSize();
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto("/assets");
  const nav = page.getByTestId("subnav");
  await expect(page.getByTestId("subnav-right")).toBeVisible();
  await expect(page.getByTestId("subnav-left")).toBeHidden();
  await page.getByTestId("subnav-right").click();
  await expect.poll(() => nav.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  await expect(page.getByTestId("subnav-left")).toBeVisible();
  if (vp) await page.setViewportSize(vp);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("odhlášení", async () => {
  await page.getByRole("button", { name: "Uživatelská nabídka" }).click();
  await page.getByRole("menuitem", { name: "Odhlásit" }).click();
  await expect(page.locator("input[type=email]")).toBeVisible();
});

/* ============================================================
 * Čitelnost a rozvržení všech obrazovek (v1.102, ADR-196): světlý i tmavý režim – kontrast textu proti pozadí
 * (i textů v SVG a tlačítek při najetí myší), vodorovné přetečení a zúžené záhlaví. Běží jako poslední, nad daty
 * z předchozích testů. Práh kontrastu 2,5 : 1 je pojistka proti „bílé na bílé“, ne audit WCAG.
 * ============================================================ */
const READABILITY_ROUTES =
  "/ /my /calendar /actions /ask /isms /isms/maturity /compliance-path /quality /management /group /projects /organization /processes /assets /assets/duplicates /assets/graph /assets/resilience /assets/certificates /assets/maps /assets/zones /assets/locations /suppliers /suppliers/dora /tags /risks /risks/catalog /risks/plan /risks/scenarios /risks/modeling /risks/appetite /findings /exceptions /vulnerabilities /security-tests /controls /controls/sca /controls/monitoring /controls/assurance /controls/library /bia /continuity/plans /continuity/exercises /incidents /soc /phishing /audits /identity /access /policies /legislation /infoservice /awareness /docs /knowledge /gdpr /aiact /cra /soc2 /trust /discovery /profile /admin/setup /admin/users /admin/roles /admin/settings /admin/companies /admin/notifications /admin/audit /admin/connectors /admin/ops /admin/consultant".split(" ");

test("úzké okno: žádná obrazovka nepřetéká do strany (v1.188.1)", async () => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 900, height: 800 });
  const problems: string[] = [];
  // běží po testu odhlášení – přihlásit se
  await page.goto("/");
  await page.locator("input[type=password], nav a[href='/']").first().waitFor({ timeout: 15_000 });
  if (!(await page.locator("nav a[href='/']").count())) {
    await page.locator("input[type=email]").fill(ADMIN.email);
    await page.locator("input[type=password]").fill(ADMIN.password);
    await page.locator("button[type=submit]").click();
    await expect(page.locator("nav a[href='/']").first()).toBeVisible({ timeout: 15_000 });
    const skip = page.getByRole("button", { name: "Přeskočit" });
    if (await skip.isVisible().catch(() => false)) await skip.click();
  }
  try {
    for (const r of READABILITY_ROUTES) {
      await page.goto(r);
      await page.locator("main h1").first().waitFor({ timeout: 8000 }).catch(() => undefined);
      await page.waitForTimeout(300);
      const o = await page.evaluate(() => {
        const m = document.querySelector("main")!;
        return { main: m.scrollWidth - m.clientWidth, doc: document.documentElement.scrollWidth - window.innerWidth };
      });
      if (o.main > 2 || o.doc > 2) problems.push(`${r}: přetéká o ${Math.max(o.main, o.doc)} px`);
    }
  } finally {
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  expect(problems, problems.join("\n")).toEqual([]);
});

test("čitelnost a rozvržení všech obrazovek ve světlém i tmavém režimu (v1.102)", async () => {
  test.setTimeout(600_000);
  // tmavé systémové nastavení nesmí obarvit světlý režim CONTIXu (v1.98.2)
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 1280, height: 900 });
  const problems: string[] = [];
  // samostatné spuštění (-g): přihlásit se
  await page.goto("/");
  await page.locator("input[type=password], nav a[href='/']").first().waitFor({ timeout: 15_000 });
  if (!(await page.locator("nav a[href='/']").count())) {
    await page.locator("input[type=email]").fill(ADMIN.email);
    await page.locator("input[type=password]").fill(ADMIN.password);
    await page.locator("button[type=submit]").click();
    await expect(page.locator("nav a[href='/']").first()).toBeVisible({ timeout: 15_000 });
    const skip = page.getByRole("button", { name: "Přeskočit" });
    if (await skip.isVisible().catch(() => false)) await skip.click();
  }
  // světlý a tmavý režim souběžně – každý ve vlastním kontextu prohlížeče se stejným přihlášením (v1.131)
  const origin = new URL(page.url()).origin;
  const state = await page.context().storageState();
  const runMode = async (mode: "light" | "dark") => {
    const ctx = await page.context().browser()!.newContext({ baseURL: origin, storageState: state, viewport: { width: 1280, height: 900 }, colorScheme: "dark", locale: "cs-CZ", timezoneId: "Europe/Prague" });
    const p = await ctx.newPage();
    await p.goto("/");
    await p.evaluate((m) => localStorage.setItem("contix.mode", m), mode);
      for (const r of READABILITY_ROUTES) {
        await p.goto(r);
        await p.locator("main h1").first().waitFor({ timeout: 8000 }).catch(() => undefined);
        await p.waitForTimeout(350);
        const found = await p.evaluate(() => {
          const out: string[] = [];
          const cv = document.createElement("canvas");
          cv.width = cv.height = 1;
          const ctx = cv.getContext("2d", { willReadFrequently: true })!;
          const cache = new Map<string, number | null>();
          const lum = (c: string): number | null => {
            if (!c || c === "none" || c.startsWith("url(")) return null;
            if (cache.has(c)) return cache.get(c)!;
            ctx.clearRect(0, 0, 1, 1);
            ctx.fillStyle = "#000";
            ctx.fillStyle = c;
            ctx.fillRect(0, 0, 1, 1);
            const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
            const f = (x: number) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
            const v = a! >= 128 ? 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!) : null;
            cache.set(c, v);
            return v;
          };
          const bgOf = (el: Element | null): number | null => {
            for (let e = el; e; e = e.parentElement) {
              const cs = getComputedStyle(e);
              if (cs.backgroundImage && cs.backgroundImage !== "none") return null;
              const l = lum(cs.backgroundColor);
              if (l !== null) return l;
            }
            return null;
          };
          const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          const h1 = document.querySelector("main h1");
          const box = h1?.parentElement?.parentElement;
          if (box && box.getBoundingClientRect().width < 300) out.push(`zúžené záhlaví (${Math.round(box.getBoundingClientRect().width)} px)`);
          if (document.documentElement.scrollWidth > window.innerWidth + 2) out.push(`vodorovné přetečení stránky (${document.documentElement.scrollWidth} px)`);
          const seen = new Set<string>();
          const walker = document.createTreeWalker(document.querySelector("main") ?? document.body, NodeFilter.SHOW_TEXT);
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const txt = (n.textContent ?? "").trim();
            if (txt.length < 2 || seen.has(txt.slice(0, 40))) continue;
            const el = n.parentElement!;
            if (el.closest("svg,option,[disabled],[aria-hidden=true]")) continue;
            const rc = el.getBoundingClientRect();
            if (!rc.width || !rc.height) continue;
            const cs = getComputedStyle(el);
            if (cs.visibility === "hidden" || Number(cs.opacity) < 0.3) continue;
            const fg = lum(cs.color);
            const bg = bgOf(el);
            if (fg === null || bg === null) continue;
            const k = ratio(fg, bg);
            if (k < 2.5) {
              seen.add(txt.slice(0, 40));
              out.push(`kontrast ${k.toFixed(1)}: „${txt.slice(0, 40)}“ <${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 70)}">`);
            }
          }
          for (const t of Array.from(document.querySelectorAll("main svg text"))) {
            const rect = t.parentElement?.querySelector(":scope > rect");
            const f = lum(getComputedStyle(t).fill);
            // průhledná výplň (pás vrstvy, krytí < 0,5) – text ve skutečnosti leží na pozadí pod grafem
            const rcs = rect ? getComputedStyle(rect) : null;
            const fo = rcs ? Number(rcs.fillOpacity || "1") * Number(rcs.opacity || "1") : 0;
            const rf = rcs && fo >= 0.5 ? lum(rcs.fill) : bgOf(t.closest("svg"));
            if (f === null || rf === null) continue;
            const k = ratio(f, rf);
            const txt = (t.textContent ?? "").trim().slice(0, 30);
            if (k < 2.5 && txt && !seen.has("svg:" + txt)) {
              seen.add("svg:" + txt);
              out.push(`kontrast v grafu ${k.toFixed(1)}: „${txt}“`);
            }
          }
          return out.slice(0, 10);
        });
        // tlačítka při najetí myší; barvy převádí canvas (Tailwind 4 vrací oklch)
        // vybrat nejvýš 3 viditelná vyplněná tlačítka jedním dotazem (rychlost)
        const picked = await p.evaluate(() => {
          let i = 0;
          for (const el of Array.from(document.querySelectorAll("main button, main a"))) {
            const cls = String(el.className);
            const r = el.getBoundingClientRect();
            if (i >= 3 || !r.width || !r.height || r.top < 0 || r.bottom > window.innerHeight) continue;
            if (!/(^|\s)hover:bg-(brand|red|emerald|amber)-\d+/.test(cls) || !/(^|\s)bg-(brand|red|emerald|amber)-[5-7]00/.test(cls) || !(el.textContent ?? "").trim()) continue;
            el.setAttribute("data-rd-hover", String(i++));
          }
          return i;
        });
        for (let i = 0; i < picked; i++) {
          const b = p.locator(`[data-rd-hover="${i}"]`);
          await b.hover({ timeout: 2000 }).catch(() => undefined);
          await p.waitForTimeout(200);
          const k = await b.evaluate((el) => {
            const cv = document.createElement("canvas");
            cv.width = cv.height = 1;
            const ctx = cv.getContext("2d", { willReadFrequently: true })!;
            const lum = (c: string, bright = 1) => {
              ctx.clearRect(0, 0, 1, 1);
              ctx.fillStyle = c;
              ctx.fillRect(0, 0, 1, 1);
              const d = ctx.getImageData(0, 0, 1, 1).data;
              const f = (x: number) => ((x = Math.min(255, x * bright) / 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
              return 0.2126 * f(d[0]!) + 0.7152 * f(d[1]!) + 0.0722 * f(d[2]!);
            };
            const cs = getComputedStyle(el);
            const bright = Number(cs.filter.match(/brightness\(([\d.]+)\)/)?.[1] ?? 1);
            const fg = lum(cs.color);
            const bg = lum(cs.backgroundColor, bright);
            return { k: (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05), txt: (el.textContent ?? "").trim().slice(0, 30), bgc: cs.backgroundColor };
          });
          if (k.k < 2.5) found.push(`tlačítko při najetí ${k.k.toFixed(1)}: „${k.txt}“`);
          await p.mouse.move(0, 0);
        }
        if (found.length) problems.push(`${mode} ${r}\n  ${found.join("\n  ")}`);
    }
    await ctx.close();
  };
  await Promise.all([runMode("light"), runMode("dark")]);
  await page.evaluate(() => localStorage.setItem("contix.mode", "light"));
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(problems, problems.join("\n")).toEqual([]);
});
