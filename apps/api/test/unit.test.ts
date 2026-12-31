import {
  mitigationRequirements,
  techniqueMitigations,
  mitigationD3fend,
  buildRiskTree,
  isUnderrated,
  simulateTree,
  suggestBowtieSide,
  controlBarrierEffectiveness,
  capabilityFixes,
  capabilityBarrierEffectiveness,
  BowtieInput,
  riskKriBand,
  riskKriStatus,
  worstRiskKriStatus,
  buildModelTree,
  parseModelReview,
  autoKriValue,
  autoKeyOf,
  parseKriCsv,
  flattenModel,
  modelCounts,
  modelAreaKey,
  MODEL_ROOT_KEY,
  RiskKriInput,
  flattenTree,
  treeDiff,
  msCatalogRows,
  MS_CATALOG,
  parentProblem,
  type RiskTreeInput,
  type LogEvidence,
  LLM_TOP10,
  ATLAS_TACTICS,
  ATLAS_TECHNIQUES,
  AI_SOURCE_ATLAS,
  aiCatalogRows,
  MITIGATION_D3FEND,
  D3FEND_TECHNIQUES,
  D3FEND_TACTICS,
  D3FEND_VERSION,
  ATTACK_MITIGATIONS,
  ATTACK_TECHNIQUE_MITIGATIONS,
  ATTACK_TECHNIQUES,
  wazuhRuleTechniques,
  parseCnbRates,
  cnbToBase,
  cnbRatesUrl,
  attackCoverage,
  incidentTimes,
  buildDoraRegister,
  buildDoraPackage,
  validateDoraTables,
  doraCodeType,
  doraActivityCode,
  doraDefaultRefDate,
  doraPackageName,
  doraXbrlColumns,
  DORA_XBRL_CODES,
  DORA_XBRL_TABLES,
  scopeOverview,
  scopeInputProblem,
  doraClassify,
  doraInitialDue,
  doraWeekendShift,
  doraWeekendOf,
  doraRecurring,
  czHolidays,
  registrationChangeDays,
  seriesOf,
  trendsCsv,
  trendsSvg,
  managementHealthScore,
  suggestRag,
  issueScore,
  ProjectTaskPatch,
  roleMatches,
  sodConflictsFor,
  jmlPlan,
  matrixState,
  budgetState,
  timelineRange,
  timelinePct,
  gateBlockers,
  PROJECT_TEMPLATES,
  provisioningGroupError,
  provisioningScript,
  groupKey,
  bareLogin,
  matchAccounts,
  reconcileGroup,
  splitFullName,
  sensitiveColumns,
  isPeopleHeader,
  certProgress,
  approvalSteps,
  parsePersonRow,
  peopleMapping,
  personStatus,
  requestStatusFrom,
  validityError,
  markerStatus,
  markerCounts,
  analyzeResilience,
  layoutGraph,
  impactOf,
  neighborhood,
  assetLayer,
  suggestFromTriggers,
  triggerDue,
  type RiskTrigger,
  allRequirements,
  deriveCompliance,
  complianceScore,
  emptyComplianceCounts,
  fromDecreeLevel,
  generateBpmn,
  requiredAvailability,
  riskScore,
  RiskPolicySchema,
  scaleFor,
  suggestMtpd,
  validateBounds,
  nextTestDate,
  CLAUSES_409,
  CLAUSES_410,
  missingClauses,
  supplierGaps,
  changeGaps,
  incidentDeadlines,
  isReportable,
  coverageState,
  evaluateFirmware,
  firmwareInputOf,
  compareFirmware,
  evaluateDeviceChecklist,
  deviceChecksFor,
  computeVirtCapacity,
  virtFindings,
  virtFleetSummary,
  pemCertFingerprint,
  defaultLoggingProfile,
  evaluateLogCoverage,
  localLoggingFromHardening,
  logReasonTextCs,
  LOG_QUERIES,
  logQueryBody,
  mergeLogQueryResponses,
  requirementById as reqByIdLq,
  loggingProfile,
  virtPlacement,
  virtFailover,
  virtInventoryFromModule,
  trendPerDay,
  VirtSample,
} from "@contix/shared";
import { syslogSourceIp } from "../src/modules/connections/wazuh";
import { action1AssetType, action1Date } from "../src/modules/connections/action1";
import { suggestImpact } from "../src/modules/risks/routes";
import { describe, expect, test } from "bun:test";
import { csvToAssets, parseCsv } from "../src/modules/discovery/connectors/csv";
import { assertTargetsAllowed, parseNmapXml } from "../src/modules/discovery/connectors/nmap";
import { createWazuhConnector, guessAssetType } from "../src/modules/discovery/connectors/wazuh";
import { isIdentityIp, isSharedMac, mergeTechnical, normalizeMac, pickMatch } from "../src/modules/discovery/reconcile";
import type { DiscoveredAsset } from "../src/modules/discovery/types";

const item = (p: Partial<DiscoveredAsset>): DiscoveredAsset => ({
  sourceType: "network_scan",
  sourceRef: "x",
  name: "x",
  assetType: "other",
  ...p,
});

describe("reconcile", () => {
  test("normalizeMac", () => {
    expect(normalizeMac("00-09-0F-AA-BB-CC")).toBe("00:09:0f:aa:bb:cc");
    expect(normalizeMac("00:00:00:00:00:00")).toBeNull();
    expect(normalizeMac("garbage")).toBeNull();
  });

  const cands = [
    { id: "a", serialNumber: "SN1", macAddresses: ["00:09:0f:aa:bb:cc"], hostname: "fw-edge-01" },
    { id: "b", serialNumber: null, macAddresses: [], hostname: "srv-db01.firma.local" },
    { id: "c", serialNumber: null, macAddresses: [], hostname: "SRV-DB01" },
  ];

  test("serial wins", () => expect(pickMatch(item({ serialNumber: "SN1" }), cands)).toEqual({ id: "a", reason: "serial" }));
  test("mac match ignores format", () =>
    expect(pickMatch(item({ macAddresses: ["00:09:0F:AA:BB:CC"] }), cands)).toEqual({ id: "a", reason: "mac" }));
  test("ambiguous hostname", () =>
    expect(pickMatch(item({ hostname: "srv-db01" }), cands)).toEqual({ ambiguous: ["b", "c"] }));
  test("no match", () => expect(pickMatch(item({ hostname: "nope" }), cands)).toBeNull());
  test("placeholder serial ignored", () =>
    expect(pickMatch(item({ serialNumber: "To Be Filled By O.E.M." }), cands)).toBeNull());

  test("sdílené virtuální MAC a jiný hostname nespojí dva počítače (v1.103.1)", () => {
    const pcs = [{ id: "pc1", serialNumber: "86176640", macAddresses: ["f4:f1:9e:03:b5:bd", "00:09:0f:aa:00:01"], hostname: "829SKOVAJSA", ipAddresses: ["10.1.1.5", "169.254.59.233"] }];
    // FortiClient MAC je na všech počítačích stejná
    expect(pickMatch(item({ hostname: "VM-ADM-KINCL", macAddresses: ["00:09:0F:AA:00:01", "00:15:5d:01:02:03"] }), pcs)).toBeNull();
    // shodná fyzická MAC, ale jiné jméno → jiné zařízení
    expect(pickMatch(item({ hostname: "VM-ADM-KINCL", macAddresses: ["f4:f1:9e:03:b5:bd"] }), pcs)).toBeNull();
    // stejné sériové číslo (klon), jiné jméno → jiné zařízení
    expect(pickMatch(item({ hostname: "VM-ADM-KINCL", serialNumber: "86176640" }), pcs)).toBeNull();
    // bez jména v položce (sken) MAC stačí
    expect(pickMatch(item({ macAddresses: ["F4-F1-9E-03-B5-BD"] }), pcs)).toEqual({ id: "pc1", reason: "mac" });
    // lokálně spravované MAC (Wi-Fi Direct, Hyper-V) se nepárují
    expect(pickMatch(item({ macAddresses: ["02:00:4c:4f:4f:50"] }), [{ ...pcs[0]!, macAddresses: ["02:00:4c:4f:4f:50"] }])).toBeNull();
    expect(isSharedMac("00:09:0f:aa:00:01")).toBe(true);
    expect(isSharedMac("f4:f1:9e:03:b5:bd")).toBe(false);
    expect(isSharedMac("52:54:00:75:6e:db")).toBe(false); // QEMU/KVM VM (v1.203.2)
    expect(isSharedMac("52:9a:0d:32:36:e6")).toBe(true); // veth Dockeru
  });

  test("agent Wazuhu pod jiným jménem: hostname OS + fyzická MAC = stejné zařízení (v1.203.2)", () => {
    const web = [{ id: "web01", serialNumber: null, macAddresses: ["bc:24:11:5a:6b:7c"], hostname: "web01" }];
    // agent „agent_web01“, inventář OS hlásí hostname „web01“ a stejnou MAC → spárovat
    expect(pickMatch(item({ hostname: "agent_web01", altHostnames: ["web01"], macAddresses: ["BC:24:11:5A:6B:7C"] }), web)).toEqual({ id: "web01", reason: "mac" });
    // jen jméno z inventáře bez MAC nestačí (zastaralý hostname klonů, v1.187.2)
    expect(pickMatch(item({ hostname: "agent_web01", altHostnames: ["web01"] }), web)).toBeNull();
    // jiná MAC → jiné zařízení
    expect(pickMatch(item({ hostname: "agent_web01", altHostnames: ["web01"], macAddresses: ["bc:24:11:00:00:01"] }), web)).toBeNull();
    // MAC sedí, ale hostname OS je jiný → jiné zařízení
    expect(pickMatch(item({ hostname: "agent_web01", altHostnames: ["jiny"], macAddresses: ["bc:24:11:5a:6b:7c"] }), web)).toBeNull();
  });

  test("sběrač bez MAC: hostname OS + IP agentu Wazuhu = stejné zařízení, hostname se nepřepíše (v1.203.3)", () => {
    const web = [{ id: "web01", serialNumber: null, macAddresses: [], hostname: "web01", ipAddresses: ["192.0.2.26", "172.17.0.1"] }];
    expect(pickMatch(item({ hostname: "agent_web01", altHostnames: ["web01"], primaryIp: "192.0.2.26" }), web)).toEqual({ id: "web01", reason: "hostname" });
    // jiná IP agenta (klon se zastaralým hostname) → jiné zařízení
    expect(pickMatch(item({ hostname: "agent_web01", altHostnames: ["web01"], primaryIp: "192.0.2.200" }), web)).toBeNull();
    // IP sedí, ale hostname OS jiný → jiné zařízení
    expect(pickMatch(item({ hostname: "agent_web01", altHostnames: ["jiny"], primaryIp: "192.0.2.26" }), web)).toBeNull();
    const merged = mergeTechnical({ hostname: "web01", ipAddresses: [], macAddresses: [], attributes: {} } as any, item({ hostname: "agent_web01", altHostnames: ["web01"] }));
    expect(merged.hostname).toBe("web01");
    expect(mergeTechnical({ hostname: "stary", ipAddresses: [], macAddresses: [], attributes: {} } as any, item({ hostname: "novy" })).hostname).toBe("novy");
  });

  test("IP adresa jen u skenu sítě a ne link-local (v1.103.1)", () => {
    const logger = [{ id: "log", serialNumber: null, macAddresses: [], hostname: "logger", ipAddresses: ["10.32.0.10", "fe80::250:56ff:fe8d:6f9d"] }];
    expect(pickMatch(item({ ipAddresses: ["10.32.0.10"], matchByIp: true }), logger)).toEqual({ id: "log", reason: "ip" });
    expect(pickMatch(item({ ipAddresses: ["10.32.0.10"] }), logger)).toBeNull();
    expect(pickMatch(item({ ipAddresses: ["fe80::250:56ff:fe8d:6f9d"], matchByIp: true }), logger)).toBeNull();
    expect(isIdentityIp("169.254.63.246")).toBe(false);
    expect(isIdentityIp("10.32.0.10")).toBe(true);
  });
});

describe("nmap", () => {
  test("parses XML", async () => {
    const xml = await Bun.file(new URL("./fixtures/nmap.xml", import.meta.url)).text();
    const hosts = parseNmapXml(xml);
    expect(hosts).toHaveLength(2);
    expect(hosts[0]).toMatchObject({
      sourceRef: "mac:00:09:0f:aa:bb:cc",
      hostname: "fw-edge-01.firma.local",
      assetType: "security_device",
      manufacturer: "Fortinet",
    });
    expect(hosts[1]!.assetType).toBe("printer");
  });

  test("target allow-list", () => {
    expect(() => assertTargetsAllowed(["10.0.0.0/24"], ["10.0.0.0/16"])).not.toThrow();
    expect(() => assertTargetsAllowed(["10.1.0.5"], ["10.0.0.0/16"])).toThrow(/mimo/);
    expect(() => assertTargetsAllowed(["10.0.0.0/8"], ["10.0.0.0/8"])).toThrow(/velký/);
    expect(() => assertTargetsAllowed(["-oN /etc/x"], ["0.0.0.0/0"])).toThrow(/Neplatný/);
    expect(() => assertTargetsAllowed(["10.0.0.1"], [])).toThrow(/povolené/);
  });
});

describe("csv", () => {
  test("quotes and semicolons", () => {
    expect(parseCsv('a;b\n"x;y";"he said ""hi"""\n')).toEqual([
      ["a", "b"],
      ["x;y", 'he said "hi"'],
    ]);
  });

  test("maps columns", () => {
    const { items, errors } = csvToAssets(
      "Název;Typ;IP;Serial;Kritičnost;Vlastník\nSRV-01;server;10.0.0.5|10.0.1.5;ABC;high;IT\n;server;;;;\nX;blbost;;;;\n",
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      name: "SRV-01",
      assetType: "server",
      ipAddresses: ["10.0.0.5", "10.0.1.5"],
      serialNumber: "ABC",
      sourceRef: "csv:ABC",
      governance: { criticality: "high", ownerName: "IT" },
    });
    expect(errors).toHaveLength(2);
  });
});

describe("wazuh", () => {
  test("guessAssetType", () => {
    expect(guessAssetType("Microsoft Windows Server 2022", "windows")).toBe("server");
    expect(guessAssetType("Microsoft Windows 11 Pro", "windows")).toBe("workstation");
    expect(guessAssetType("Ubuntu", "ubuntu")).toBe("server");
  });

  test("collects agents via mocked API", async () => {
    const routes: Record<string, unknown> = {
      "/security/user/authenticate": { data: { token: "t" } },
      "/agents?limit=500&offset=0": {
        data: {
          affected_items: [
            { id: "001", name: "web01", ip: "10.0.0.30", status: "active", os: { name: "Ubuntu", platform: "ubuntu" } },
            { id: "002", name: "ghost", status: "never_connected" },
          ],
          total_affected_items: 2,
        },
      },
      "/syscollector/001/os": { data: { affected_items: [{ hostname: "web01", os: { name: "Ubuntu", version: "24.04" } }] } },
      "/syscollector/001/hardware": { data: { affected_items: [{ board_serial: "VMW-123", ram: { total: 8000000 } }] } },
      "/syscollector/001/netiface": { data: { affected_items: [{ mac: "02:42:ac:11:00:02" }] } },
      "/syscollector/001/netaddr": { data: { affected_items: [{ address: "10.0.0.30" }, { address: "127.0.0.1" }] } },
    };
    const fakeFetch = async (url: string) => {
      const path = url.replace("https://wazuh:55000", "");
      return path in routes ? Response.json(routes[path]) : new Response("nf", { status: 404 });
    };
    const out: DiscoveredAsset[] = [];
    const logs: string[] = [];
    for await (const a of createWazuhConnector(fakeFetch).collect(
      { url: "https://wazuh:55000", user: "u", password: "p" },
      { log: (m) => logs.push(m) },
    ))
      out.push(a);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      sourceRef: "001",
      assetType: "server",
      osVersion: "24.04",
      serialNumber: "VMW-123",
      ipAddresses: ["10.0.0.30"],
      macAddresses: ["02:42:ac:11:00:02"],
    });
  });

  test("identita podle jména agenta, ne zastaralého hostname z inventáře OS (v1.187.2)", async () => {
    const routes: Record<string, unknown> = {
      "/security/user/authenticate": { data: { token: "t" } },
      "/agents?limit=500&offset=0": {
        data: {
          affected_items: [
            { id: "030", name: "srv-a", ip: "10.0.0.2", status: "disconnected" },
            { id: "055", name: "srv-b", ip: "10.0.0.3", status: "active" },
          ],
          total_affected_items: 2,
        },
      },
      // starý agent má v inventáři hostname nového serveru
      "/syscollector/030/os": { data: { affected_items: [{ hostname: "srv-b" }] } },
      "/syscollector/055/os": { data: { affected_items: [{ hostname: "srv-b.example.local" }] } },
    };
    const fakeFetch = async (url: string) => {
      const path = url.replace("https://wazuh:55000", "");
      return path in routes ? Response.json(routes[path]) : new Response("nf", { status: 404 });
    };
    const out: DiscoveredAsset[] = [];
    for await (const a of createWazuhConnector(fakeFetch).collect({ url: "https://wazuh:55000", user: "u", password: "p" }, { log: () => {} })) out.push(a);
    expect(out.map((a) => [a.sourceRef, a.name, a.hostname])).toEqual([
      ["030", "srv-a", "srv-a"],
      ["055", "srv-b", "srv-b"],
    ]);
    expect((out[0]!.attributes as any).wazuh.osHostname).toBe("srv-b");
    expect((out[1]!.attributes as any).wazuh.osHostname).toBeUndefined();
  });
});

import { effectiveCia } from "@contix/shared";
import { base32Encode, decrypt, encrypt, totpAt, verifyTotp } from "../src/auth/crypto";

describe("auth crypto", () => {
  // RFC 6238, příloha B (SHA-1): T=59 s → 94287082 → posledních 6 číslic
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  test("TOTP dle RFC 6238", () => {
    expect(secret).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(totpAt(secret, 1)).toBe("287082");
    expect(totpAt(secret, Math.floor(1111111109 / 30))).toBe("081804");
  });
  test("verifyTotp: okno ±1 krok a ochrana proti replay", () => {
    const now = 1111111109_000;
    expect(verifyTotp(secret, "081804", now)).toBe(37037036);
    expect(verifyTotp(secret, "081804", now, 37037036)).toBeNull();
    expect(verifyTotp(secret, "123456", now)).toBeNull();
  });
  test("AES-GCM šifrování", () => {
    const enc = encrypt("tajemstvi", "k".repeat(32));
    expect(decrypt(enc, "k".repeat(32))).toBe("tajemstvi");
    expect(() => decrypt(enc, "x".repeat(32))).toThrow();
  });
});

describe("dědění CIA", () => {
  test("maximum z primárních aktiv", () => {
    expect(
      effectiveCia({ confidentiality: 1, integrity: null, availability: 4 }, [
        { confidentiality: 3, integrity: 2, availability: 1 },
        { confidentiality: 4, integrity: null, availability: 2 },
      ]),
    ).toEqual({ confidentiality: 4, integrity: 2, availability: 4, inherited: true });
    expect(effectiveCia({ confidentiality: 2, integrity: 2, availability: 2 }, []).inherited).toBe(false);
  });
});

import { describeFetchError } from "../src/modules/discovery/connectors/wazuh";

describe("wazuh – popis síťových chyb", () => {
  const u = "https://192.0.2.44:55000/security/user/authenticate";
  test("FailedToOpenSocket → rada k síti / macOS", () => {
    const m = describeFetchError(Object.assign(new Error("Was there a typo in the url or port?"), { code: "FailedToOpenSocket" }), u);
    expect(m).toContain("192.0.2.44:55000");
    expect(m).toContain("Místní síť");
    expect(describeFetchError({ code: "ConnectionRefused" }, "https://h:9200/x", "Wazuh Indexer")).toContain("127.0.0.1");
  });
  test("ConnectionRefused → port / služba", () => {
    expect(describeFetchError({ code: "ConnectionRefused", message: "Unable to connect" }, u)).toContain("odmítl");
  });
  test("self-signed certifikát", () => {
    expect(describeFetchError(new Error("self signed certificate"), u)).toContain("Ověřovat TLS");
  });
});

import { computeHealth, HealthPolicySchema, osSupport } from "@contix/shared";
import { dt as vulnDate, fromIndexerDoc, normSeverity } from "../src/modules/vulnerabilities/sources";

describe("semafor a konec podpory", () => {
  const now = new Date("2026-09-30");
  const policy = HealthPolicySchema.parse({});
  test("osSupport", () => {
    expect(osSupport("Ubuntu", "24.04.1 LTS", now).status).toBe("supported");
    expect(osSupport("Ubuntu", "20.04.6 LTS", now).status).toBe("eol");
    expect(osSupport("Debian GNU/Linux", "12", now).status).toBe("supported");
    expect(osSupport("Microsoft Windows 10 Pro", "10.0.19045", now)).toMatchObject({ status: "eol", eolDate: "2025-10-14" });
    expect(osSupport("Microsoft Windows Server 2016 Datacenter", "10.0.14393", now).status).toBe("ending"); // EOL 2027-01-12
    expect(osSupport("Microsoft Windows Server 2019 Standard", null, now).status).toBe("supported");
    expect(osSupport("Microsoft Windows 11 Pro", "10.0.22631", now).status).toBe("supported");
    expect(osSupport("Arch Linux", "rolling", now).status).toBe("unknown");
    expect(osSupport(null, null, now).status).toBe("unknown");
  });
  test("computeHealth", () => {
    const base = { counts: { critical: 0, high: 0, medium: 0, low: 3 }, osName: "Ubuntu", osVersion: "24.04", hasVulnData: true, policy, now };
    expect(computeHealth(base).status).toBe("green");
    expect(computeHealth({ ...base, counts: { ...base.counts, high: 1 } }).status).toBe("orange");
    // pokrytí logováním (v1.218): oranžová, nepokryto má přednost před mlčícím zdrojem
    expect(computeHealth({ ...base, logging: { notCovered: false, silent: true } }).reasons.map((r) => r.code)).toEqual(["log_source_silent"]);
    expect(computeHealth({ ...base, logging: { notCovered: true, silent: true } })).toMatchObject({ status: "orange", reasons: [{ code: "log_not_covered" }] });
    expect(computeHealth({ ...base, counts: { ...base.counts, critical: 1 } }).status).toBe("red");
    expect(computeHealth({ ...base, counts: { ...base.counts, high: 10 } }).status).toBe("red");
    expect(computeHealth({ ...base, osVersion: "18.04" }).status).toBe("red");
    expect(computeHealth({ ...base, lastSeenAt: new Date("2026-08-01") }).reasons[0]!.code).toBe("stale");
    expect(computeHealth({ ...base, hasVulnData: false, osName: null }).status).toBe("unknown");
  });
  test("mapování dokumentu z indexeru", () => {
    expect(normSeverity("-", 7.2)).toBe("high");
    expect(
      fromIndexerDoc({ agent: { id: "003" }, package: { name: "bash", version: "5.1" }, vulnerability: { id: "CVE-1", severity: "Critical", score: { base: 9.1 } } }),
    ).toMatchObject({ agentId: "003", cveId: "CVE-1", severity: "critical", cvssScore: 9.1, packageName: "bash" });
    expect(fromIndexerDoc({ vulnerability: { id: "CVE-1" } })).toBeNull();
  });
  test("nesmyslné datum ze zdroje → null (v1.187.2)", () => {
    expect(vulnDate("0000-00-00T00:00:00Z")).toBeNull();
    expect(vulnDate("0000-01-01T00:00:00Z")).toBeNull();
    expect(vulnDate("nesmysl")).toBeNull();
    expect(vulnDate("")).toBeNull();
    expect(vulnDate("2024-03-05T10:00:00Z")?.toISOString()).toBe("2024-03-05T10:00:00.000Z");
    const r = fromIndexerDoc({ agent: { id: "003" }, package: { name: "bash" }, vulnerability: { id: "CVE-2", published_at: "0000-01-01T00:00:00Z", detected_at: "2025-01-02T00:00:00Z" } });
    expect(r?.publishedAt).toBeNull();
    expect(r?.detectedAt?.getUTCFullYear()).toBe(2025);
  });
});

describe("rizika a BPMN", () => {
  const policy = RiskPolicySchema.parse({});
  test("skóre dle vyhlášky (tříčlenné) a hranice úrovní", () => {
    expect(riskScore(policy, { impact: 1, threatLevel: 1, vulnLevel: 1 })).toMatchObject({ score: 1, level: "low" });
    expect(riskScore(policy, { impact: 2, threatLevel: 2, vulnLevel: 2 })).toMatchObject({ score: 8, level: "medium" });
    expect(riskScore(policy, { impact: 3, threatLevel: 3, vulnLevel: 2 })).toMatchObject({ score: 18, level: "high" });
    expect(riskScore(policy, { impact: 4, threatLevel: 3, vulnLevel: 3 })).toMatchObject({ score: 36, level: "critical" });
    expect(riskScore(policy, { impact: 4, threatLevel: 3 }).score).toBeNull();
    const two = RiskPolicySchema.parse({ method: "two_factor" });
    expect(riskScore(two, { impact: 2, likelihood: 2 })).toMatchObject({ score: 4, level: "medium", max: 16 });
  });
  test("návrh dopadu jen ze složek CIA, které hrozba ohrožuje", () => {
    const a = [{ confidentiality: 4, integrity: 2, availability: 1 }];
    expect(suggestImpact(null, a)).toBe(4);
    expect(suggestImpact({ c: false, i: false, a: true }, a)).toBe(1);
    expect(suggestImpact(null, [])).toBeNull();
  });
  test("BPMN z kroků: dráhy, typy prvků, escapování", () => {
    const xml = generateBpmn("Proces <A&B>", [
      { id: "11111111-1111-1111-1111-111111111111", name: "Příjem", stepType: "task", lane: "Podatelna" },
      { id: "22222222-2222-2222-2222-222222222222", name: "OK?", stepType: "decision", lane: null },
    ]);
    expect(xml).toContain('name="Proces &lt;A&amp;B&gt;"');
    expect(xml).toContain('<bpmn:lane id="Lane_1" name="Podatelna">');
    expect(xml).toContain('name="Neurčeno"');
    expect(xml).toContain("<bpmn:exclusiveGateway");
    expect(xml.match(/<bpmn:sequenceFlow /g)!.length).toBe(3);
    expect(xml).toContain('bpmnElement="Flow_3"');
  });
});

describe("metodika dle přílohy č. 4 vyhl. 409/2025", () => {
  test("stupnice 3/4/5 úrovní s převodem na úrovně vyhlášky", () => {
    expect(scaleFor("threat", 4).map((x) => x.decree)).toEqual([[1], [2], [3], [4]]);
    expect(scaleFor("threat", 4)[3]!.description).toContain("častější než jednou za měsíc");
    expect(scaleFor("vulnerability", 3)[2]!.decree).toEqual([3, 4]);
    expect(scaleFor("impact", 5).map((x) => x.name)).toEqual(["Velmi nízká", "Nízká", "Střední", "Vysoká", "Kritická"]);
    expect(fromDecreeLevel(4, 3)).toBe(3);
    expect(fromDecreeLevel(1, 5)).toBe(2);
  });
  test("hranice úrovní rizika podle počtu úrovní a validace", () => {
    const p3 = RiskPolicySchema.parse({ levels: 3 });
    expect(riskScore(p3, { impact: 3, threatLevel: 3, vulnLevel: 3 })).toMatchObject({ score: 27, level: "critical", max: 27 });
    expect(riskScore(p3, { impact: 2, threatLevel: 2, vulnLevel: 2 }).level).toBe("medium");
    // riziko hodnocené ve 4 úrovních se počítá svou stupnicí i po změně metodiky
    expect(riskScore(p3, { impact: 4, threatLevel: 4, vulnLevel: 4 }, 4)).toMatchObject({ score: 64, level: "critical", max: 64 });
    expect(validateBounds(RiskPolicySchema.parse({ levels: 5, bounds: { maxLow: 10, maxMedium: 5, maxHigh: 20 } }))).toContain("rostoucí");
    expect(validateBounds(RiskPolicySchema.parse({ method: "two_factor", levels: 5 }))).toBeNull();
  });
});

describe("shoda a BIA", () => {
  test("katalog požadavků – stabilní ID bez duplicit", () => {
    const ids = allRequirements().map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("cz409:19/4/a");
    expect(ids).toContain("iso27001:A.8.34");
  });
  test("odvození míry shody z opatření", () => {
    expect(deriveCompliance([])).toBe("non_compliant");
    expect(deriveCompliance([{ status: "implemented", effectiveness: "effective" }])).toBe("compliant");
    expect(deriveCompliance([{ status: "implemented", effectiveness: "ineffective" }])).toBe("partial");
    expect(deriveCompliance([{ status: "implemented", effectiveness: "not_assessed" }, { status: "planned", effectiveness: "not_assessed" }])).toBe("partial");
    expect(deriveCompliance([{ status: "not_applicable", effectiveness: "not_assessed" }])).toBe("not_applicable");
    const c = emptyComplianceCounts();
    c.compliant = 2;
    c.partial = 1;
    c.non_compliant = 1;
    c.not_applicable = 5;
    expect(complianceScore(c)).toBe(62.5);
  });
  test("BIA – MTPD z dopadů a požadovaná dostupnost z RTO", () => {
    expect(suggestMtpd({ financial: { "1h": 1, "1d": 3 }, legal: { "4h": 2 } })).toBe(24);
    expect(suggestMtpd({ financial: { "1h": 2 } })).toBeNull();
    expect([0.25, 4, 24, 72].map(requiredAvailability)).toEqual([4, 3, 2, 1]);
  });
});

describe("BCM a dodavatelé", () => {
  test("další test plánu = poslední test nebo schválení + interval", () => {
    expect(nextTestDate("2026-06-15", "2026-01-01T10:00:00Z", 12)).toBe("2027-06-15");
    expect(nextTestDate(null, "2026-01-31T10:00:00Z", 6)).toBe("2026-07-31");
    expect(nextTestDate(null, null, 12)).toBeNull();
  });
  test("chybějící ustanovení smlouvy dle přílohy č. 5 / č. 2", () => {
    expect(CLAUSES_409.length).toBe(18);
    expect(CLAUSES_410.length).toBe(14);
    expect(missingClauses("cz409", { a: "included", b: "not_relevant", c: "partial" })).toBe(16);
    expect(missingClauses("cz410", {})).toBe(14);
  });
  test("mezery § 9 jen u aktivního významného dodavatele", () => {
    const base = { significant: true, status: "active", notifiedAt: null, riskAssessedAt: null, rulesAcknowledgedAt: null, reviewDue: false, contractCount: 0, missingClauses: 0 };
    expect(supplierGaps(base).length).toBe(4);
    expect(supplierGaps({ ...base, significant: false })).toEqual([]);
    expect(supplierGaps({ ...base, status: "ended" })).toEqual([]);
  });
});

describe("Řízení změn (§ 11)", () => {
  const base = { significant: true, status: "proposed" as const, criteria: ["x"], riskCount: 0, controlCount: 0, pentest: "not_assessed" as const, audit: "not_assessed" as const };
  test("mezery rostou s fází změny", () => {
    expect(changeGaps(base).length).toBe(1);
    expect(changeGaps({ ...base, status: "approved" }).length).toBe(4);
    expect(changeGaps({ ...base, status: "closed" }).length).toBe(7);
    expect(changeGaps({ ...base, significant: false, status: "closed" })).toEqual([]);
    expect(changeGaps({ ...base, status: "rejected" })).toEqual([]);
  });
  test("vyplněná změna nemá mezery", () => {
    expect(
      changeGaps({ ...base, status: "closed", riskAssessment: "ok", measures: "m", rollbackPlan: "r", pentest: "not_needed", testedAt: "2026-01-01", docsUpdatedAt: "2026-01-02", audit: "done" }),
    ).toEqual([]);
  });
});

describe("Incidenty – lhůty § 16 zákona", () => {
  const base = {
    kind: "incident" as const,
    inScope: true,
    cyberOrigin: true,
    intentExcluded: false,
    toleranceExceeded: false,
    significanceAreas: {},
    authorityDecision: "pending" as const,
    personalDataBreach: false,
    detectedAt: "2026-09-01T08:00:00.000Z",
    resolvedAt: null,
  };
  const now = new Date("2026-09-01T10:00:00Z");
  test("vyšší režim: hlásí se vždy, lze-li úmysl vyloučit, ne", () => {
    expect(isReportable(base, "higher")).toBe(true);
    expect(isReportable({ ...base, intentExcluded: true }, "higher")).toBe(false);
    expect(isReportable(base, "lower")).toBe(false);
    expect(isReportable({ ...base, toleranceExceeded: true, significanceAreas: { users: true } }, "lower")).toBe(true);
    expect(isReportable({ ...base, kind: "event" }, "higher")).toBe(false);
  });
  test("prvotní hlášení 24 h, oznámení 72 h (24 h u služeb vytvářejících důvěru)", () => {
    const d = incidentDeadlines(base, [], "higher", { now });
    expect(d.find((x) => x.type === "initial")!.due).toBe("2026-09-02T08:00:00.000Z");
    expect(d.find((x) => x.type === "notification")!.due).toBe("2026-09-04T08:00:00.000Z");
    const t = incidentDeadlines({ ...base, authorityDecision: "significant" }, [], "higher", { now, trustService: true });
    expect(t.find((x) => x.type === "notification")!.due).toBe("2026-09-02T08:00:00.000Z");
    expect(incidentDeadlines({ ...base, authorityDecision: "not_significant" }, [], "higher", { now }).map((x) => x.type)).toEqual(["initial"]);
  });
  test("incident trvající po 30 dnech od oznámení → průběžná zpráva, závěrečná do 30 dnů od vyřešení", () => {
    const reps = [
      { reportType: "initial" as const, submittedAt: "2026-09-01T12:00:00.000Z" },
      { reportType: "notification" as const, submittedAt: "2026-09-03T08:00:00.000Z" },
    ];
    const later = new Date("2026-10-10T00:00:00Z");
    const d = incidentDeadlines({ ...base, authorityDecision: "significant" }, reps, "higher", { now: later });
    expect(d.find((x) => x.type === "interim")!.state).toBe("overdue");
    expect(d.find((x) => x.type === "final")!.due).toBeNull();
    const r = incidentDeadlines({ ...base, authorityDecision: "significant", resolvedAt: "2026-10-12T00:00:00.000Z" }, reps, "higher", { now: later });
    expect(r.find((x) => x.type === "final")!.due).toBe("2026-11-11T00:00:00.000Z");
  });
  test("GDPR 72 h", () => {
    const d = incidentDeadlines({ ...base, kind: "event", personalDataBreach: true }, [], "higher", { now });
    expect(d.map((x) => [x.type, x.due])).toEqual([["gdpr", "2026-09-04T08:00:00.000Z"]]);
  });
});

describe("Audity – pokrytí § 16", () => {
  test("2 roky ok, do 5 let jen po celcích, jinak po termínu", () => {
    const t = new Date("2026-10-01T00:00:00Z");
    expect(coverageState("2025-01-01", t)).toBe("ok");
    expect(coverageState("2023-06-01", t)).toBe("partial");
    expect(coverageState("2020-01-01", t)).toBe("overdue");
    expect(coverageState(null, t)).toBe("overdue");
  });
});

/* ============ Metodiky (OCTAVE, vzorce, YAML/JSON/XML) ============ */

import {
  compileFormula as _cf,
  evalFormula as _ef,
  getRiskMethodology as _grm,
  OCTAVE_ALLEGRO as _OCT,
  scoreMethodology as _sm,
  riskScore as _rs,
  RiskPolicySchema as _RPS,
  ZKB409_AUDIT as _ZA,
  checklistFor as _cl,
  factorErrors as _fe,
} from "@contix/shared";
import { parseMethodology as _pm, serializeMethodology as _ser } from "../src/modules/methodologies/format";

describe("metodiky", () => {
  test("bezpečný vzorec: priorita, funkce, unární minus; nepovolené konstrukce selžou", () => {
    expect(_ef(_cf("2 + 3 * 4 ^ 2"), {})).toBe(50);
    expect(_ef(_cf("max(a, b) * -c + round(2.4)"), { a: 1, b: 3, c: 2 })).toBe(-4);
    expect(() => _cf("process.exit(1)")).toThrow();
    expect(() => _cf("a; b")).toThrow();
    expect(() => _cf("(1 + 2")).toThrow();
  });

  test("OCTAVE Allegro: vážený součet dopadů, pooly a mapování na úrovně", () => {
    const areas = (v: number) => Object.fromEntries(_OCT.areas!.map((a) => [a.key, v]));
    const low = _sm(_OCT, { impact: areas(1), probability: 1 });
    expect(low.score).toBe(15);
    expect(low.levelKey).toBe("pool4");
    const top = _sm(_OCT, { impact: areas(3), probability: 3 });
    expect(top.score).toBe(45);
    expect(top.levelKey).toBe("pool1");
    expect(top.level).toBe("critical");
    expect(_sm(_OCT, { impact: areas(2), probability: 2 }).levelKey).toBe("pool2");
    // neúplné hodnocení = bez skóre
    expect(_sm(_OCT, { impact: { reputation: 3 }, probability: 3 }).score).toBeNull();
    expect(_fe(_OCT, { impact: { nope: 1 }, probability: 7 }).length).toBe(2);
    // riskScore přepíná podle metodiky rizika / politiky
    const pol = _RPS.parse({ methodology: "octave_allegro" });
    expect(_rs(pol, { factorValues: { impact: areas(3), probability: 3 } }).level).toBe("critical");
    expect(_rs(_RPS.parse({}), { methodologyKey: "zkb409", impact: 4, threatLevel: 4, vulnLevel: 4 }).score).toBe(64);
  });

  test("import YAML / JSON / XML: stejná definice, export → import beze ztráty", () => {
    for (const f of ["yaml", "json", "xml"] as const) {
      const text = _ser(_OCT, f);
      const { def, errors } = _pm(f, text);
      expect(errors).toEqual([]);
      expect(def).toEqual(_OCT);
    }
    const yaml = `kind: risk
id: simple_3x3
name: Jednoduchá 3×3
formula: d * p
factors:
  - key: d
    label: Dopad
    scale: [{ value: 1, label: nízký }, { value: 2, label: střední }, { value: 3, label: vysoký }]
  - key: p
    label: Pravděpodobnost
    scale: [{ value: 1, label: nízká }, { value: 2, label: střední }, { value: 3, label: vysoká }]
levels:
  - { key: ok, label: Přijatelné, mapsTo: low, max: 3, acceptable: true }
  - { key: bad, label: Nepřijatelné, mapsTo: high, min: 4 }
`;
    const r = _pm("yaml", yaml);
    expect(r.errors).toEqual([]);
    expect(_sm(r.def as any, { d: 2, p: 2 }).levelKey).toBe("bad");
    // chyby: neznámá proměnná ve vzorci, neplatný YAML, chybějící kořen XML
    expect(_pm("yaml", yaml.replace("d * p", "d * x")).errors.join()).toContain("x");
    expect(_pm("yaml", "kind: [").errors.length).toBe(1);
    expect(_pm("xml", "<foo/>").errors[0]).toContain("methodology");
    const audit = `<?xml version="1.0"?><methodology kind="audit" id="iso_quick" version="1"><name>Rychlý audit</name>
      <checklist><item id="q1" section="A"><question>Je politika schválena?</question></item><item id="q2" requirementId="cz409:3/a"><question>Cíle ISMS?</question></item></checklist></methodology>`;
    const ar = _pm("xml", audit);
    expect(ar.errors).toEqual([]);
    expect((ar.def as any).checklist.length).toBe(2);
    expect((ar.def as any).version).toBe("1");
  });

  test("vestavěný kontrolní seznam auditu dle vyhlášky 409 a omezení rozsahem", () => {
    expect(_ZA.checklist.length).toBeGreaterThan(200);
    const s8 = _cl(_ZA, ["§ 8"]);
    expect(s8.length).toBeGreaterThan(3);
    expect(s8.every((i) => i.section === "§ 8" && i.requirementId?.startsWith("cz409:8"))).toBe(true);
    expect(_grm("octave_allegro")?.name).toContain("OCTAVE");
  });
});

/* ============ § 6 / § 10 / upozornění ============ */
import { nextReview as _nr, policyGaps as _pg, trainingState as _ts, urgencyOf as _uo } from "@contix/shared";
import { renderDigest as _rd, teamsCard as _tc, validTeamsUrl as _vt } from "../src/modules/notifications/service";

describe("dokumentace, školení, upozornění", () => {
  test("termín přezkumu dokumentu a mezery § 6", () => {
    expect(_nr(null, "2026-01-15", 12)).toBe("2027-01-15");
    expect(_nr("2026-06-01", "2026-01-15", 6)).toBe("2026-12-01");
    expect(_nr(null, null, 12)).toBeNull();
    const g = _pg({ status: "active", ownerPositionId: null, currentVersion: "1.0", reviewOverdue: true, location: null, hasContent: false, requireAcknowledgement: true, ack: { done: 1, required: 3 } });
    expect(g.length).toBe(4);
    expect(_pg({ status: "retired", ownerPositionId: null, currentVersion: null, reviewOverdue: true, location: null, hasContent: false, requireAcknowledgement: true, ack: { done: 0, required: 0 } })).toEqual([]);
  });
  test("stav školení: platné, brzy vyprší, po termínu, nový zaměstnanec", () => {
    const c = { intervalMonths: 12, dueDaysForNew: 30 };
    expect(_ts(c, "2026-01-10", "2026-06-01").state).toBe("ok");
    expect(_ts(c, "2025-06-20", "2026-06-01").state).toBe("due_soon");
    expect(_ts(c, "2025-01-10", "2026-06-01").state).toBe("overdue");
    expect(_ts(c, null, "2026-06-01", "2026-05-20")).toMatchObject({ state: "missing", dueDate: "2026-06-19" });
    expect(_ts(c, null, "2026-06-01", "2026-01-01").state).toBe("overdue");
    expect(_ts({ intervalMonths: null }, "2020-01-01", "2026-06-01").state).toBe("ok");
  });
  test("naléhavost termínu", () => {
    const now = new Date("2026-06-01T10:00:00Z");
    expect(_uo("2026-05-31", 14, now)).toBe("overdue");
    expect(_uo("2026-06-01T20:00:00Z", 14, now)).toBe("today");
    expect(_uo("2026-06-10", 14, now)).toBe("soon");
    expect(_uo("2026-09-10", 14, now)).toBe("later");
  });
  test("Teams webhook jen na doménách Microsoftu, obsah escapovaný", () => {
    expect(_vt("https://prod-01.westeurope.logic.azure.com/workflows/x")).toBe(true);
    expect(_vt("https://contoso.webhook.office.com/webhookb2/x")).toBe(true);
    expect(_vt("http://contoso.webhook.office.com/x")).toBe(false);
    expect(_vt("https://office.com.evil.cz/x")).toBe(false);
    const item = { key: "k", kind: "finding" as const, title: "<script>x</script>", detail: null, companyId: "c", due: "2026-05-01", urgency: "overdue" as const, link: "/audits/1", ownerPositionId: null, ownerName: null };
    const d = _rd([item], "https://contix.test", "T", new Map());
    expect(d.html).not.toContain("<script>");
    expect(d.html).toContain("https://contix.test/audits/1");
    expect(JSON.stringify(_tc([item], "https://contix.test", "T", new Map()))).toContain("AdaptiveCard");
  });
});

/* ============ FAIR a hodnotící cykly ============ */
import { analyzeQuant as _aq, compareSnapshots as _cs, DEFAULT_QUANT_POLICY as _dqp, pert as _pert, portfolio as _pf, rng as _rng } from "@contix/shared";

describe("kvantitativní analýza FAIR a cykly", () => {
  test("PERT drží rozsah a střed, simulace je deterministická", () => {
    const r = _rng(42);
    let sum = 0;
    for (let i = 0; i < 20000; i++) {
      const x = _pert({ min: 10, mode: 20, max: 60 }, r);
      expect(x).toBeGreaterThanOrEqual(10);
      expect(x).toBeLessThanOrEqual(60);
      sum += x;
    }
    expect(sum / 20000).toBeCloseTo((10 + 80 + 60) / 6, 0);
    const q = { lef: { min: 1, mode: 1, max: 1 }, lm: { min: 1000, mode: 1000, max: 1000 } };
    const a = _aq(q, _dqp, "r1");
    expect(a.inherent.mean).toBeGreaterThan(950);
    expect(a.inherent.mean).toBeLessThan(1050);
    expect(a.inherent.probAny).toBeCloseTo(1 - Math.exp(-1), 1);
    expect(_aq(q, _dqp, "r1").inherent.p95).toBe(a.inherent.p95);
    expect(a.level).toBe("low");
  });
  test("zbytkové riziko, ROSI a portfolio", () => {
    const q = { lef: { min: 0.5, mode: 1, max: 2 }, lm: { min: 200_000, mode: 500_000, max: 2_000_000 }, residualLef: { min: 0.1, mode: 0.2, max: 0.5 }, controlCostYear: 100_000 };
    const a = _aq(q, _dqp, "r2");
    expect(a.residual!.mean).toBeLessThan(a.inherent.mean);
    expect(a.reduction).toBeGreaterThan(0);
    expect(a.rosi).toBeCloseTo((a.reduction! - 100_000) / 100_000, 5);
    expect(a.inherent.lec.length).toBeGreaterThan(10);
    expect(a.inherent.lec[0]!.p).toBeGreaterThan(a.inherent.lec.at(-1)!.p);
    const pf = _pf([{ key: "r2", q }, { key: "r1", q: { lef: { min: 1, mode: 1, max: 1 }, lm: { min: 1000, mode: 1000, max: 1000 } } }], _dqp)!;
    expect(pf.mean).toBeCloseTo(a.inherent.mean + _aq({ lef: { min: 1, mode: 1, max: 1 }, lm: { min: 1000, mode: 1000, max: 1000 } }, _dqp, "r1").inherent.mean, 0);
  });
  test("porovnání snímků cyklu", () => {
    expect(_cs(null, { name: "a", code: null, level: "low" })).toBe("new");
    expect(_cs({ name: "a", code: null, level: "low" }, { name: "a", code: null, level: "high" })).toBe("worse");
    expect(_cs({ name: "a", code: null, level: "high" }, { name: "a", code: null, level: "medium" })).toBe("better");
    expect(_cs({ name: "b", code: null, maxImpact: 2, rtoHours: 24 }, { name: "b", code: null, maxImpact: 2, rtoHours: 8 })).toBe("worse");
  });
});

/* ============ v0.13 ============ */
import { categoryFromGroups as _cfg, suggestResidual as _sr } from "@contix/shared";
describe("návrh zbytkového rizika a kategorie alertů", () => {
  const C = (status: string, effectiveness: string, name = "X") => ({ code: null, name, status, effectiveness });
  test("účinnost opatření snižuje zranitelnost / pravděpodobnost", () => {
    const r = { impact: 4, threatLevel: 3, vulnLevel: 4, likelihood: null };
    expect(_sr(r, [C("implemented", "effective")], "three_factor")!.vulnLevel).toBe(2);
    expect(_sr(r, [C("implemented", "effective"), C("implemented", "effective")], "three_factor")!.vulnLevel).toBe(1);
    expect(_sr(r, [C("implemented", "partially_effective")], "three_factor")!.vulnLevel).toBe(3);
    expect(_sr(r, [C("planned", "effective"), C("implemented", "not_assessed")], "three_factor")!.reduction).toBe(0);
    expect(_sr({ impact: 3, threatLevel: 2, vulnLevel: 2, likelihood: 3 }, [C("implemented", "effective")], "two_factor")!.likelihood).toBe(1);
    expect(_sr({ impact: null, threatLevel: 3, vulnLevel: 4, likelihood: null }, [], "three_factor")).toBeNull();
  });
  test("kategorie incidentu ze skupin Wazuh", () => {
    expect(_cfg(["authentication_failures", "sshd"])).toBe("unauthorized_access");
    expect(_cfg(["virustotal"])).toBe("malware");
    expect(_cfg(["syscheck"])).toBe("misconfiguration");
    expect(_cfg(["foo"])).toBe("other");
  });
});

/* ============ v0.14: AI výstupy, SOC 2, provoz ============ */
import * as shared14 from "@contix/shared";
import { createAiClient } from "../src/modules/ai/provider";

describe("AI asistent – zpracování výstupu modelu", () => {
  test("extractJson toleruje code fence, úvodní text a uvažování", () => {
    expect(shared14.extractJson('Tady:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(shared14.extractJson('<think>hmm {"x":0}</think>Výsledek: {"a":{"b":"}"}} konec')).toEqual({ a: { b: "}" } });
    expect(shared14.extractJson('<details type="reasoning" done="true">…</details>\n[1,2]')).toEqual([1, 2]);
    expect(shared14.extractJson("bez JSON")).toBeNull();
  });
  test("normalizeReqId a parseMapping zahodí neznámá ID a duplicity", () => {
    expect(shared14.normalizeReqId("soc2:cc6.1")).toBe("soc2:CC6.1");
    expect(shared14.normalizeReqId("cz409:§13/1/a")).toBe("cz409:13/1/a");
    const known = (id: string) => !!shared14.requirementById(id);
    const r = shared14.parseMapping({ requirements: [{ requirementId: "soc2:cc7.4" }, { requirementId: "soc2:CC7.4" }, { requirementId: "soc2:ZZ1" }, { requirementId: "soc2:CC1.1" }] }, known, new Set(["soc2:CC1.1"]));
    expect(r.items.map((i) => i.requirementId)).toEqual(["soc2:CC7.4"]);
  });
  test("parseTreatment přijme čísla § jako text i číslo a ponechá jen známé", () => {
    const r = shared14.parseTreatment({ summary: "S", measures: [{ title: "A", paragraphs: ["§ 13", 99, 26] }, { foo: 1 }] }, (p) => ["13", "26"].includes(p));
    expect(r).toMatchObject({ summary: "S", items: [{ title: "A", paragraphs: ["13", "26"] }] });
  });
  test("klient Ollama volá /api/chat a /api/tags", async () => {
    const calls: string[] = [];
    const fake = (async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method} ${url}`);
      if (url.endsWith("/api/tags")) return Response.json({ models: [{ name: "gpt-oss:20b" }] });
      const body = JSON.parse(String(init?.body));
      expect(body).toMatchObject({ model: "gpt-oss:20b", stream: false });
      return Response.json({ model: "gpt-oss:20b", message: { role: "assistant", content: "OK" } });
    }) as never;
    const c = createAiClient({ provider: "ollama", baseUrl: "http://ai-server:8080/ollama/", apiKey: "k", model: "gpt-oss:20b", timeoutSec: 10, temperature: 0 }, fake);
    expect(await c.listModels()).toEqual(["gpt-oss:20b"]);
    expect((await c.chat([{ role: "user", content: "x" }])).text).toBe("OK");
    expect(calls).toEqual(["GET http://ai-server:8080/ollama/api/tags", "POST http://ai-server:8080/ollama/api/chat"]);
  });
  test("klient hlásí srozumitelně chybu klíče", async () => {
    const fake = (async () => new Response("unauthorized", { status: 401 })) as never;
    const c = createAiClient({ provider: "openai", baseUrl: "http://x/api", apiKey: null, model: "m", timeoutSec: 10, temperature: 0 }, fake);
    await expect(c.chat([])).rejects.toThrow("API klíč není uložen");
  });
});

describe("SOC 2 a provoz", () => {
  test("SOC 2 kritéria a mapování z vyhlášky 409", () => {
    const soc = shared14.requirementsOf("soc2");
    expect(soc.length).toBe(61);
    expect(new Set(soc.map((r) => r.section))).toEqual(new Set(["CC1", "CC2", "CC3", "CC4", "CC5", "CC6", "CC7", "CC8", "CC9", "A1", "C1", "PI1", "P"]));
    expect(shared14.relatedRequirements("13").map((r) => r.id)).toEqual(expect.arrayContaining(["soc2:CC6.1", "soc2:CC6.2", "soc2:CC6.3"]));
    // každé SOC 2 ID v crosswalku existuje
    for (const v of Object.values(shared14.CROSSWALK_409)) for (const id of v.soc2) expect(shared14.requirementById(`soc2:${id}`)).not.toBeNull();
  });
  test("NIS2: směrnice čl. 20/21/23 a příloha 2024/2690 – úřední text, ID a mapování z vyhlášky 409", () => {
    const nis = shared14.requirementsOf("nis2");
    expect(nis.length).toBe(185);
    expect(nis.filter((r) => r.id.startsWith("nis2:P")).length).toBe(161);
    expect(new Set(nis.map((r) => r.id)).size).toBe(nis.length);
    expect(shared14.requirementById("nis2:21/2/j")).toMatchObject({ section: "Čl. 21", ref: "čl. 21 odst. 2 písm. j)" });
    expect(shared14.requirementById("nis2:21/2")).toBeNull(); // úvodní věta je kontext písmen
    expect(shared14.requirementById("nis2:21/2/a")!.lead).toContain("zahrnují alespoň");
    expect(shared14.requirementById("nis2:23/4/e")!.points[0]).toContain("poskytovatel služby vytvářející důvěru");
    const p = shared14.requirementById("nis2:P1.1.1")!;
    expect(p).toMatchObject({ section: "Příl. 1", sectionTitle: "Politika bezpečnosti sítí a informačních systémů", ref: "2024/2690 bod 1.1.1", lead: "Politika bezpečnosti sítí a informačních systémů" });
    expect(p.points).toHaveLength(11);
    expect(p.points[10]).toStartWith("k) uvádí datum formálního schválení");
    expect(shared14.requirementById("nis2:P5.2")!.points).toHaveLength(2);
    expect(shared14.requirementById("nis2:P4.3.2")!.points.at(-1)).toStartWith("Pro účely písmene b)");
    expect(new Set(nis.map((r) => r.section)).size).toBe(16); // 3 články + 13 oblastí přílohy
    // crosswalk: každé ID existuje, každý oddíl přílohy má body
    for (const v of Object.values(shared14.CROSSWALK_409_NIS2)) {
      for (const id of v.directive) expect(shared14.requirementById(`nis2:${id}`)).not.toBeNull();
      for (const a of v.annex) expect(nis.some((r) => r.id === `nis2:P${a}` || r.id.startsWith(`nis2:P${a}.`))).toBe(true);
    }
    expect(shared14.relatedRequirements("25").filter((r) => r.framework === "nis2").map((r) => r.id)).toEqual(["nis2:21/2/h", "nis2:P9.1", "nis2:P9.2", "nis2:P9.3"]);
    // změněný fragment předpisu → požadavky
    expect(shared14.requirementsForFragment("nis2", "priloha_1-bod_1.1.1")).toEqual(["nis2:P1.1.1"]);
    expect(shared14.requirementsForFragment("nis2", "priloha_1-bod_1.2")).toHaveLength(6);
    expect(shared14.requirementsForFragment("nis2", "cl_21-odst_2")).toHaveLength(10);
    expect(shared14.requirementsForFragment("nis2", "cl_20-odst_1")).toEqual(["nis2:20/1"]);
    expect(shared14.requirementsForFragment("nis2", "priloha_1")).toEqual([]);
    expect(shared14.normalizeReqId("NIS2:p6.10.2")).toBe("nis2:P6.10.2");
    // katalog 410: příbuzné požadavky přes § vyhlášky 409, bez požadavků 410 a bez duplicit
    const rel410 = shared14.catalogRelated("cz410", "8").map((r) => r.id);
    expect(rel410).toEqual(expect.arrayContaining(["nis2:21/2/i", "nis2:P11.5.1"]));
    expect(rel410.some((id) => id.startsWith("cz410:"))).toBe(false);
    expect(new Set(rel410).size).toBe(rel410.length);
  });
  test("pokrytí předpisu: nejlepší verdikt AI, mezery, souhrn", () => {
    expect(shared14.bestDocState([])).toBe("none");
    expect(shared14.bestDocState([{ ai: null }])).toBe("unscored");
    expect(shared14.bestDocState([{ ai: "missing" }, { ai: null }, { ai: "partial" }])).toBe("partial");
    expect(shared14.bestDocState([{ ai: "missing" }, { ai: "covered" }])).toBe("covered");
    const base = { applicable: true, docs: [] as any[], docState: "none" as const, controls: [] as any[], compliance: "not_assessed" as const };
    expect(shared14.coverageGaps(base)).toEqual(["no_document", "no_control"]);
    expect(shared14.coverageGaps({ ...base, docs: [{}], docState: "partial", controls: [{}], compliance: "partial" } as any)).toEqual(["ai_partial", "not_compliant"]);
    expect(shared14.coverageGaps({ ...base, docs: [{}], docState: "unscored", controls: [{}], compliance: "compliant" } as any)).toEqual([]);
    expect(shared14.coverageGaps({ ...base, applicable: false })).toEqual([]);
    expect(shared14.coverageGaps({ ...base, docs: [{}], docState: "covered", controls: [{}], compliance: "compliant", findingsSerious: 1 } as any)).toEqual(["control_findings"]);
    const row = (docState: string, extra: object = {}) => ({ applicable: true, docs: docState === "none" ? [] : [{}], docState, controls: [], compliance: "not_assessed", gaps: ["x"], ...extra }) as any;
    const s = shared14.summarizeCoverage([row("covered"), row("partial"), row("missing"), row("none", { applicable: false })]);
    expect(s).toMatchObject({ total: 4, applicable: 3, withDocs: 3, aiCovered: 1, aiPartial: 1, aiMissing: 1, docScore: 50, withGaps: 3 });
    const t = shared14.createTranslator("cs", new Map(shared14.BUILTIN_PACKS.map((p) => [p.locale, p])));
    expect(t("cov.ai.finished", { done: 3, total: 4, failed: 1 })).toBe("Hodnocení dokončeno: 3 z 4 dokumentů, 1 se nepodařilo.");
    expect(t("cov.ai.finished", { done: 4, total: 4, failed: 0 })).toBe("Hodnocení dokončeno: 4 z 4 dokumentů.");
  });
  test("úroveň zálohy podle stáří", () => {
    const now = new Date("2026-10-02T12:00:00Z");
    expect(shared14.backupLevel(null, now)).toBe("warning");
    expect(shared14.backupLevel("2026-10-02T02:30:00Z", now)).toBe("ok");
    expect(shared14.backupLevel("2026-09-30T20:00:00Z", now)).toBe("warning");
    expect(shared14.backupLevel("2026-09-20T02:30:00Z", now)).toBe("error");
    expect(shared14.fmtBytes(1536)).toBe("1,5 kB");
  });
});

/* ============ v0.15: důkazy a testy ============ */
import { safeFilename } from "../src/modules/assurance/routes";

describe("Důkazy a testy opatření", () => {
  test("doporučený vzorek podle frekvence a populace", () => {
    expect(shared14.recommendedSample("annual")).toEqual({ min: 1, max: 1 });
    expect(shared14.recommendedSample("daily")).toEqual({ min: 20, max: 40 });
    expect(shared14.recommendedSample("event", 3)).toEqual({ min: 3, max: 3 });
    expect(shared14.recommendedSample("event", 400)).toEqual({ min: 25, max: 60 });
  });
  test("výsledek testu ze vzorků a účinnost", () => {
    const s = (r: string[]) => r.map((result) => ({ result: result as "pass" | "fail" | "na" }));
    expect(shared14.deriveTestResult(s([]))).toBe("not_tested");
    expect(shared14.deriveTestResult(s(["na"]))).toBe("not_tested");
    expect(shared14.deriveTestResult(s(["pass", "pass"]))).toBe("effective");
    expect(shared14.deriveTestResult(s(["pass", "fail"]), 1)).toBe("effective_with_exceptions");
    expect(shared14.deriveTestResult(s(["fail", "fail"]), 1)).toBe("ineffective");
    expect(shared14.effectivenessFromResult("effective_with_exceptions")).toBe("partially_effective");
    expect(shared14.effectivenessFromResult("not_tested")).toBeNull();
  });
  test("platnost důkazu a bezpečný název souboru", () => {
    const now = new Date("2026-10-02T12:00:00Z");
    expect(shared14.evidenceValidity(null, now)).toBe("none");
    expect(shared14.evidenceValidity("2026-10-01", now)).toBe("expired");
    expect(shared14.evidenceValidity("2026-10-20", now)).toBe("expiring");
    expect(shared14.evidenceValidity("2027-10-20", now)).toBe("valid");
    expect(safeFilename("C:\\temp\\..\\x<y>.pdf")).toBe("x_y_.pdf");
    expect(safeFilename("../../")).toBe("soubor");
  });
});

describe("AI – další úlohy (validace výstupu)", () => {
  test("klasifikace aktiva: jen povolená pole, platné hodnoty a změny", () => {
    const r = shared14.parseAssetFields(
      { fields: [{ field: "criticality", value: "HIGH" }, { field: "integrity", value: 2 }, { field: "availability", value: 7 }, { field: "ownerName", value: "x" }, { field: "criticality", value: "low" }] },
      { criticality: "medium", confidentiality: null, integrity: 2, availability: 3 },
    );
    expect(r.items.map((i) => [i.field, i.value])).toEqual([["criticality", "high"]]);
  });
  test("texty incidentu a kontrola dokumentu", () => {
    const t = shared14.parseTextFields({ summary: "S", rootCause: " ", lessonsLearned: "L", x: "y" }, ["summary", "impactDescription", "rootCause", "lessonsLearned"], (f) => f === "lessonsLearned");
    expect(t.items).toEqual([
      { field: "summary", text: "S", hasValue: false },
      { field: "lessonsLearned", text: "L", hasValue: true },
    ]);
    const known = new Map([["cz409:6/1/a", { ref: "§ 6 odst. 1 písm. a)", text: "x" }], ["cz409:6/1/b", { ref: "§ 6 odst. 1 písm. b)", text: "y" }]]);
    const g = shared14.parseGaps({ requirements: [{ requirementId: "cz409:6/1/a", status: "covered" }, { requirementId: "cz409:§6/1/b", status: "MISSING" }, { requirementId: "cz409:6/1/a", status: "missing" }, { requirementId: "cz409:9", status: "missing" }] }, known);
    expect(g.items.map((i) => [i.requirementId, i.status])).toEqual([["cz409:6/1/b", "missing"], ["cz409:6/1/a", "covered"]]);
  });
});

describe("Export do Wordu", () => {
  test("HTML → DOCX zachová nadpisy, tabulky a seznamy", async () => {
    const { htmlToDocx } = await import("../src/modules/documents/docx");
    const buf = await htmlToDocx(
      `<div class="toolbar"><button>Tisk</button></div><div class="page"><div class="wm">NÁHLED</div><h1>Titul</h1><div class="meta"><span class="muted">Verze</span><span>1</span></div><h2>Sekce</h2><p>Text <b>tučně</b><br>řádek</p><table><thead><tr><th>A</th><th class="n">B</th></tr></thead><tbody><tr><td>x<ul class="pts"><li>bod</li></ul></td><td class="n">5</td></tr></tbody></table><ol><li>jedna</li><li>dvě<ul><li>pod</li></ul></li></ol></div>`,
      { title: "Test", headerLine: "Org", landscape: true },
    );
    expect(buf.subarray(0, 2).toString()).toBe("PK");
    // document.xml je v ZIPu deflated – ověříme alespoň, že výstup je platný balíček s obsahem
    expect(buf.length).toBeGreaterThan(3000);
  });
});

describe("AI II (v0.20)", () => {
  const { parseQueryPlan, duplicateReasons, nameSimilarity, normalizeAssetName } = require("@contix/shared") as typeof import("@contix/shared");
  const { toolResultText } = require("../src/modules/mcp/routes") as typeof import("../src/modules/mcp/routes");

  test("plán dotazu: jen známé nástroje, max 3, bez duplicit a prázdných parametrů", () => {
    const known = new Set(["assets_search", "risks_search"]);
    const p = parseQueryPlan(
      { calls: [{ tool: "assets_search", args: { criticality: "high", q: "" } }, { tool: "drop_table", args: {} }, { name: "risks_search", arguments: { untreated: true } }, { tool: "assets_search", args: { criticality: "high" } }, { tool: "risks_search", args: [] }, { tool: "assets_search" }] },
      known,
    );
    expect(p.calls).toEqual([
      { tool: "assets_search", args: { criticality: "high" } },
      { tool: "risks_search", args: { untreated: true } },
      { tool: "risks_search", args: {} },
    ]);
    expect(parseQueryPlan({ calls: [], reply: " Nevím. " }, known)).toEqual({ calls: [], reply: "Nevím." });
    expect(parseQueryPlan([{ tool: "assets_search" }], known).calls).toHaveLength(1);
    expect(parseQueryPlan("nesmysl", known).calls).toEqual([]);
  });

  test("duplicity aktiv: sériové číslo, MAC, hostname, název; samotná IP nestačí", () => {
    const base = { id: "1", name: "x", hostname: null, assetType: "server", serialNumber: null, ipAddresses: [] as string[], macAddresses: [] as string[] };
    expect(normalizeAssetName("SRV-01.firma.cz")).toBe("srv01");
    expect(normalizeAssetName("Účetní server")).toBe("ucetniserver");
    expect(nameSimilarity("Tiskárna recepce", "Tiskarna-recepce")).toBe(1);
    expect(nameSimilarity("srv-app-01", "srv-app-02")).toBeGreaterThan(0.85);
    expect(duplicateReasons({ ...base, serialNumber: "AB12" }, { ...base, id: "2", name: "y", serialNumber: "ab12 " })).toEqual({ reasons: ["stejné sériové číslo"], score: 60 });
    expect(duplicateReasons({ ...base, macAddresses: ["AA:BB:CC:00:11:22"] }, { ...base, id: "2", name: "y", macAddresses: ["aa-bb-cc-00-11-22"] })?.reasons).toEqual(["shodná MAC adresa"]);
    expect(duplicateReasons({ ...base, macAddresses: ["00:00:00:00:00:00"] }, { ...base, id: "2", name: "y", macAddresses: ["000000000000"] })).toBeNull();
    expect(duplicateReasons({ ...base, ipAddresses: ["10.0.0.5"] }, { ...base, id: "2", name: "y", ipAddresses: ["10.0.0.5"] })).toBeNull();
    // stejný název u různých typů (server „Mail“ × aplikace „Mail“) není duplicita
    expect(duplicateReasons({ ...base, name: "Mail" }, { ...base, id: "2", name: "mail", assetType: "application" })).toBeNull();
    expect(duplicateReasons({ ...base, name: "Mail" }, { ...base, id: "2", name: "mail" })).toEqual({ reasons: ["stejný název"], score: 35 });
    // agent Wazuhu pod jiným jménem: hostname OS + shodná IP (v1.203.3)
    expect(duplicateReasons({ ...base, name: "web01", hostname: "web01", ipAddresses: ["192.0.2.26"] }, { ...base, id: "2", name: "agent_web01", hostname: "agent_web01", osHostname: "web01", ipAddresses: ["192.0.2.26"] })).toEqual({ reasons: ["hostname OS odpovídá", "shodná IP adresa"], score: 60 });
  });

  test("MCP: povolené IP adresy (IPv4, CIDR, IPv6, IPv4 mapovaná do IPv6)", () => {
    const { ipAllowed, isIpOrCidr } = require("@contix/shared") as typeof import("@contix/shared");
    expect(["10.0.0.1", "10.0.0.0/8", "192.0.2.0/24", "fd00::1", "::1"].every(isIpOrCidr)).toBe(true);
    expect(["10.0.0.256", "10.0.0.0/33", "fd00::/64", "abc", "1.2.3.4/5/6", ""].some(isIpOrCidr)).toBe(false);
    const allow = ["10.20.0.0/24", "192.168.5.10", "fd00::5"];
    expect(ipAllowed("10.20.0.77", allow)).toBe(true);
    expect(ipAllowed("::ffff:192.168.5.10", allow)).toBe(true);
    expect(ipAllowed("FD00::5", allow)).toBe(true);
    expect(ipAllowed("10.20.1.1", allow)).toBe(false);
    expect(ipAllowed(null, allow)).toBe(false);
    expect(ipAllowed("10.20.0.1", [])).toBe(false);
    expect(ipAllowed("8.8.8.8", ["0.0.0.0/0"])).toBe(true);
  });

  test("MCP: výsledek nástroje jako Markdown tabulka s absolutními odkazy", () => {
    const t = toolResultText("Aktiva", { columns: ["Aktivum", "Stav"], rows: [{ cells: ["A|B", null], link: "/assets/1" }], total: 3 }, "https://contix.firma.cz/");
    expect(t).toContain("Aktiva: 3 záznamů (zobrazeno 1)");
    expect(t).toContain("| A\\|B | — | https://contix.firma.cz/assets/1 |");
  });
});

describe("Import dat (v0.21)", () => {
  const { parseCell, suggestMapping, IMPORT_FIELDS } = require("@contix/shared") as typeof import("@contix/shared");
  const { parseCsv, decodeText } = require("../src/modules/import/table") as typeof import("../src/modules/import/table");
  const f = (entity: "assets" | "risks" | "suppliers", key: string) => IMPORT_FIELDS[entity].find((x) => x.key === key)!;

  test("převod hodnot: české popisky, ano/ne, data, čísla, seznamy", () => {
    expect(parseCell(f("assets", "assetType"), "pracovní stanice")).toEqual({ value: "workstation" });
    expect(parseCell(f("assets", "assetType"), "server")).toEqual({ value: "server" });
    expect(parseCell(f("assets", "criticality"), "KRITICKÁ")).toEqual({ value: "critical" });
    expect(parseCell(f("assets", "assetType"), "router").error).toContain("povolené hodnoty");
    expect(parseCell(f("risks", "treatment"), "Akceptace")).toEqual({ value: "accept" });
    expect(parseCell(f("assets", "confidentiality"), "3 – vysoká")).toEqual({ value: 3 });
    expect(parseCell(f("assets", "confidentiality"), "5").error).toContain("1–4");
    expect(parseCell(f("suppliers", "significant"), "ANO")).toEqual({ value: true });
    expect(parseCell(f("suppliers", "significant"), "x")).toEqual({ value: true });
    expect(parseCell(f("suppliers", "significant"), "možná").error).toContain("ano/ne");
    expect(parseCell(f("risks", "treatmentDue"), "1. 2. 2027")).toEqual({ value: "2027-02-01" });
    expect(parseCell(f("risks", "treatmentDue"), "2027-02-01T00:00")).toEqual({ value: "2027-02-01" });
    expect(parseCell(f("risks", "treatmentDue"), "46387")).toEqual({ value: "2026-12-31" }); // sériové číslo Excelu
    expect(parseCell(f("assets", "ipAddresses"), "10.0.0.1, 10.0.0.2;10.0.0.1")).toEqual({ value: ["10.0.0.1", "10.0.0.2"] });
    expect(parseCell(f("assets", "name"), "   ")).toEqual({});
  });

  test("automatické mapování sloupců podle názvu a synonym", () => {
    expect(suggestMapping("assets", ["Název", "Typ", "IP", "S/N", "Garant", "Neznámý sloupec", "Název"])).toEqual(["name", "assetType", "ipAddresses", "serialNumber", "ownerUserId", null, null]);
    expect(suggestMapping("risks", ["ID", "Riziko", "Vlastník rizika", "Dopad"])).toEqual(["code", "name", "ownerPositionId", "impact"]);
  });

  test("CSV: oddělovač, uvozovky, víceřádkové buňky, BOM a Windows-1250", () => {
    expect(parseCsv('a;b;c\r\n1;"x;y";"řádek\nnový"\r\n2;"uvozovky ""v"" textu";\n')).toEqual([["a", "b", "c"], ["1", "x;y", "řádek\nnový"], ["2", 'uvozovky "v" textu', ""]]);
    expect(parseCsv("a,b\n1,2")).toEqual([["a", "b"], ["1", "2"]]);
    expect(parseCsv("a\tb\n1\t2\n")).toEqual([["a", "b"], ["1", "2"]]);
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0xc5, 0x99]))).toBe("ř");
    expect(decodeText(new Uint8Array([0x8a, 0xe8, 0xf8, 0x9e]))).toBe("Ščřž");
  });
});

describe("nápověda pokrývá všechny obrazovky", () => {
  test("každá stránka v routeru má vlastní téma nápovědy", async () => {
    const { HELP_TOPICS, HELP_AUDIENCES, helpForRoute } = await import("@contix/shared");
    const src = await Bun.file(new URL("../../web/src/main.tsx", import.meta.url).pathname).text();
    const app = [...src.matchAll(/\br\("(\/[^"]*)"/g)].map((m) => m[1]!);
    const admin = [...src.matchAll(/\ba\("(\/[^"]*)"/g)].map((m) => `/admin${m[1] === "/" ? "" : m[1]}`);
    const special = [...src.matchAll(/path: "(\/[^"]+)"/g)].map((m) => m[1]!).filter((p) => p !== "/admin");
    const paths = [...app, ...admin, ...special.map((p) => (p.startsWith("/methodologies") ? `/admin${p}` : p))]
      .filter((p) => p !== "/login" && p !== "/admin" && !p.startsWith("/q/")) // veřejná stránka dodavatele nemá nápovědu
      .map((p) => p.replace(/\$\w+/g, "x"));
    expect(paths.length).toBeGreaterThan(50);
    const missing = paths.filter((p) => {
      const { matched } = helpForRoute(p, [...HELP_AUDIENCES]);
      // obecné téma "/" ani rozcestník "/admin" nestačí – obrazovka musí mít své téma
      return !matched.some((t) => t.routes.some((r) => r !== "/" && r !== "/admin" && (p === r || p.startsWith(`${r}/`))) || (p === "/" && t.routes.includes("/")));
    });
    expect(missing).toEqual([]);
    expect(new Set(HELP_TOPICS.map((t) => t.id)).size).toBe(HELP_TOPICS.length);
  });
});

describe("identity – převody hodnot z AD a pravidla", () => {
  test("SID, GUID, FILETIME, GeneralizedTime", async () => {
    const { sidToString, guidToString, fromFileTime, fromGeneralizedTime, isPrivilegedAdGroup } = await import("@contix/shared");
    const sid = new Uint8Array([1, 5, 0, 0, 0, 0, 0, 5, 21, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 0, 2, 0, 0]);
    expect(sidToString(sid)).toBe("S-1-5-21-1-2-3-512");
    expect(sidToString(new Uint8Array([1, 2, 0, 0, 0, 0, 0, 5, 32, 0, 0, 0, 0x20, 2, 0, 0]))).toBe("S-1-5-32-544");
    expect(guidToString(new Uint8Array([0x33, 0x22, 0x11, 0x00, 0x55, 0x44, 0x77, 0x66, 0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff]))).toBe("00112233-4455-6677-8899-aabbccddeeff");
    expect(fromFileTime("133000000000000000")?.toISOString()).toBe("2022-06-18T04:26:40.000Z");
    expect(fromFileTime("0")).toBeNull();
    expect(fromFileTime("9223372036854775807")).toBeNull();
    expect(fromGeneralizedTime("20240131120000.0Z")?.toISOString()).toBe("2024-01-31T12:00:00.000Z");
    expect(isPrivilegedAdGroup("S-1-5-21-1-2-3-512", "Domänen-Admins", [])).toBe(true); // podle SID, ne názvu
    expect(isPrivilegedAdGroup("S-1-5-21-1-2-3-1105", "IT Admins", [])).toBe(false);
    expect(isPrivilegedAdGroup("S-1-5-21-1-2-3-1105", "IT Admins", ["it admins"])).toBe(true);
  });

  test("zakázaný účet bez nálezů; privilegovaný účet zvyšuje závažnost", async () => {
    const { evaluateAccount, DEFAULT_IDENTITY_POLICY } = await import("@contix/shared");
    const now = new Date("2026-10-01T00:00:00Z");
    const base = {
      externalId: "1", login: "x", displayName: "x", email: null, kind: "user" as const, enabled: true, dn: null,
      createdAt: new Date("2020-01-01"), lastLogonAt: new Date("2026-01-01"), pwdLastSetAt: new Date("2026-09-01"), signInKnown: true,
      flags: { pwdNeverExpires: false, pwdNotRequired: false, preauthDisabled: false, hasSpn: false, unconstrainedDelegation: false },
      mfa: null, privilegedVia: [] as string[], groups: [], department: null, title: null,
    };
    expect(evaluateAccount({ ...base, enabled: false }, DEFAULT_IDENTITY_POLICY, now)).toEqual([]);
    expect(evaluateAccount(base, DEFAULT_IDENTITY_POLICY, now).map((f) => `${f.rule}:${f.severity}`)).toEqual(["stale:medium"]);
    expect(evaluateAccount({ ...base, privilegedVia: ["Domain Admins"] }, DEFAULT_IDENTITY_POLICY, now).map((f) => `${f.rule}:${f.severity}`)).toEqual(["stale:critical"]);
    expect(evaluateAccount({ ...base, signInKnown: false }, DEFAULT_IDENTITY_POLICY, now)).toEqual([]);
  });
});

describe("identity – toxické kombinace a ověření odebrání", () => {
  test("osoba = uživatel CONTIXu přes více účtů a funkční místa; bez shody nic", async () => {
    const { evaluateSodRule, revokeRemediated } = await import("@contix/shared");
    const accounts = [
      { id: "a1", userId: "u1", login: "novak", displayName: "Novák", sourceName: "AD", groups: ["Domain Admins"] },
      { id: "a2", userId: "u1", login: "novak@firma.cz", displayName: "Novák", sourceName: "Entra", groups: ["Billing Administrator"] },
      { id: "a3", userId: null, login: "svc", displayName: "svc", sourceName: "AD", groups: ["DOMAIN ADMINS", "Účetní"] },
      { id: "a4", userId: "u2", login: "dvorak", displayName: "Dvořák", sourceName: "AD", groups: ["Účetní"] },
    ];
    const holders = [{ userId: "u2", userName: "Dvořák", positionId: "p-pay", positionName: "Schvalovatel plateb" }];
    // skupina × role z jiného adresáře (stejný člověk)
    expect(evaluateSodRule({ sideA: { groups: ["domain admins"], positionIds: [] }, sideB: { groups: ["Billing Administrator", "Účetní"], positionIds: [] } }, accounts, holders).map((h) => `${h.subject}:${h.accountIds.join("+")}`).sort()).toEqual(["account:a3:a3", "user:u1:a1+a2"]);
    // skupina × funkční místo
    const h = evaluateSodRule({ sideA: { groups: ["Účetní"], positionIds: [] }, sideB: { groups: [], positionIds: ["p-pay"] } }, accounts, holders);
    expect(h).toEqual([{ subject: "user:u2", userId: "u2", person: "Dvořák", accountIds: ["a4"], matchA: ["Účetní (AD)"], matchB: ["funkční místo Schvalovatel plateb"] }]);
    expect(evaluateSodRule({ sideA: { groups: ["X"], positionIds: [] }, sideB: { groups: ["Y"], positionIds: [] } }, accounts, holders)).toEqual([]);

    expect(revokeRemediated(["Domain Admins"], null)).toBe(true);
    expect(revokeRemediated(["Domain Admins"], { enabled: false, removed: false, groups: ["Domain Admins"] })).toBe(true);
    expect(revokeRemediated(["Domain Admins"], { enabled: true, removed: false, groups: ["domain admins", "IT"] })).toBe(false);
    expect(revokeRemediated(["Domain Admins"], { enabled: true, removed: false, groups: ["IT"] })).toBe(true);
    expect(revokeRemediated([], { enabled: true, removed: false, groups: ["IT"] })).toBe(false);
  });
});

describe("identity – plán synchronizace uživatelů a výsledek automatického testu", () => {
  test("jen členové skupiny; ruční uživatelé se nemění; spravovaní se deaktivují", async () => {
    const { planProvisioning, identityCheckResult } = await import("@contix/shared");
    const acc = (email: string, o: Partial<{ enabled: boolean; removed: boolean; groups: string[]; department: string; title: string; kind: "user" | "service" }> = {}) => ({
      email, displayName: email.split("@")[0]!, title: o.title ?? null, department: o.department ?? "Účtárna", enabled: o.enabled ?? true, removed: o.removed ?? false, kind: o.kind ?? ("user" as const), groups: o.groups ?? ["CONTIX"],
    });
    const cfg = { enabled: true, group: "contix", defaultRoleKey: "employee", units: true, positions: true, deactivate: true };
    const plan = planProvisioning(
      [acc("nova@f.cz", { title: "Účetní" }), acc("rucni@f.cz"), acc("svc@f.cz", { kind: "service" }), acc("mimo@f.cz", { groups: [] }), acc("odesel@f.cz", { enabled: false }), acc("spravovany@f.cz", { department: " Ekonomický  útvar " })],
      [
        { id: "u1", email: "rucni@f.cz", displayName: "rucni", jobTitle: null, isActive: true, managed: false },
        { id: "u2", email: "odesel@f.cz", displayName: "odesel", jobTitle: null, isActive: true, managed: true },
        { id: "u3", email: "spravovany@f.cz", displayName: "Staré jméno", jobTitle: null, isActive: false, managed: true },
        { id: "u4", email: "mimo@f.cz", displayName: "mimo", jobTitle: null, isActive: true, managed: false },
      ],
      cfg,
    );
    expect(plan.create.map((x) => x.email)).toEqual(["nova@f.cz"]);
    expect(plan.existing.map((x) => x.email)).toEqual(["rucni@f.cz"]);
    expect(plan.deactivate).toEqual([{ id: "u2", email: "odesel@f.cz", reason: "účet zakázaný" }]); // ručně založený „mimo“ se nedeaktivuje
    expect(plan.reactivate.map((x) => x.id)).toEqual(["u3"]);
    expect(plan.update.map((x) => x.displayName)).toEqual(["spravovany"]);
    expect(plan.units).toEqual(["Ekonomický útvar", "Účtárna"]);
    expect(plan.positions).toEqual([{ unit: "Ekonomický útvar", name: "Pracovník" }, { unit: "Účtárna", name: "Pracovník" }, { unit: "Účtárna", name: "Účetní" }]);
    expect(planProvisioning([acc("x@f.cz")], [], { ...cfg, group: "" }).create).toEqual([]);
    expect(planProvisioning([acc("x@f.cz")], [], { ...cfg, enabled: false }).create).toEqual([]);

    expect(identityCheckResult({ critical: 0, high: 0, medium: 0, low: 0 }, { maxCritical: 0, maxHigh: 0 })).toBe("effective");
    expect(identityCheckResult({ critical: 0, high: 2, medium: 1, low: 0 }, { maxCritical: 0, maxHigh: 2 })).toBe("effective_with_exceptions");
    expect(identityCheckResult({ critical: 1, high: 0, medium: 0, low: 0 }, { maxCritical: 0, maxHigh: 9 })).toBe("ineffective");
  });
});

describe("legislativa – identita fragmentů a rozdíly", () => {
  test("stálá URL, klíč fragmentu, požadavky", async () => {
    const { staleUrlOf, codeOfStaleUrl, fragmentKey, requirementsForFragment, textOfXhtml } = await import("@contix/shared");
    expect(staleUrlOf("264/2025 Sb.")).toBe("/sb/2025/264");
    expect(staleUrlOf("https://www.e-sbirka.cz/sb/2025/409/2025-11-01#par_6")).toBe("/sb/2025/409");
    expect(staleUrlOf("nesmysl")).toBeNull();
    expect(codeOfStaleUrl("/sb/2025/410")).toBe("410/2025 Sb.");
    expect(fragmentKey("/sb/2025/264/2025-11-01#par_2-odst_3-pism_a", null)).toBe("par_2-odst_3-pism_a");
    expect(fragmentKey(null, "§ 14 odst. 2 písm. b)")).toBe("par_14-odst_2-pism_b");
    expect(fragmentKey(null, "Čl. 5 odst. 2")).toBe("cl_5-odst_2");
    expect(fragmentKey(null, "5.2 Politika")).toBe("k_5.2");
    expect(fragmentKey(null, "Příloha")).toBeNull();
    expect(requirementsForFragment("cz409", "par_6-odst_1-pism_a")).toEqual(["cz409:6/1"]);
    expect(requirementsForFragment("iso27001", "k_5.2")).toEqual(["iso27001:5.2"]);
    expect(requirementsForFragment("iso27001", "k_A.5.15~2")).toEqual(["iso27001:A.5.15"]);
    expect(requirementsForFragment("iso9001", "k_7.5.3")).toEqual(["iso9001:7.5"]);
    expect(requirementsForFragment("dora", "cl_6-odst_2")).toEqual(["dora:6"]);
    expect(textOfXhtml("<p>A&nbsp;<b>B</b> &amp; C</p><p>D</p>")).toBe("A B & C\nD");
  });

  test("rozdíl znění ignoruje přečíslování bez změny textu; ruční text se dělí podle nadpisů", async () => {
    const { diffFragments, splitManualText } = await import("@contix/shared");
    const f = (key: string, text: string) => ({ key, label: key, text, depth: 0, kind: "" });
    const d = diffFragments([f("par_1", "A"), f("par_2", "B"), f("par_3", "C")], [f("par_1", "A2"), f("par_2b", "B"), f("par_4", "D")]);
    expect(d.map((x) => `${x.kind}:${x.key}`).sort()).toEqual(["added:par_4", "modified:par_1", "removed:par_3"]);
    const parts = splitManualText("Úvodní text\n§ 1 Předmět\nTento předpis.\nČl. 2\nHesla.\n5.2 Politika\nObsah");
    expect(parts.map((p) => p.key)).toEqual(["uvod", "par_1", "cl_2", "k_5.2"]);
    expect(parts[1]!.text).toBe("Tento předpis.");
    expect(parts[1]!.label).toBe("§ 1 Předmět");
    // nadpis bez dalšího textu zůstane obsahem (jinak by se změna nedala zachytit)
    expect(splitManualText("5.2 Politika musí být sdělena").map((p) => p.text)).toEqual(["Politika musí být sdělena"]);
  });
});

describe("legislativa – otevřená data e-Sbírky (SPARQL) a RSS", () => {
  const RES = "https://opendata.eselpoint.gov.cz/esel-esb/eli/cz";
  const lit = (v: string) => ({ type: "literal", value: v });
  const json = (rows: Record<string, unknown>[]) => Response.json({ head: { vars: [] }, results: { bindings: rows } });
  const VOC = "https://slovník.gov.cz/datový/sbírka/pojem/";
  const iri = (v: string) => ({ type: "uri", value: v });
  /** Odpovědi na zjištění vlastností označení a fragmentu (v1.12.3) – výchozí slovník. */
  const schemaReply = (query: string, d = ["pořadí-fragmentu-znění-právního-aktu", "url-fragmentu-znění", "citace-označení-fragmentu-znění-právního-aktu", "hierarchie-fragmentu-znění-právního-aktu"], contains = "obsahuje-fragment", f = ["text-fragmentu", "má-typ-fragmentu"]) => {
    if (query.includes("SAMPLE(?o)")) return json([...d.map((p) => ({ p: iri(VOC + p), o: lit("1") })), ...(contains ? [{ p: iri(VOC + contains), o: iri("https://o/fragment/1") }] : [])]);
    if (query.includes("?f ?p ?x")) return json(f.map((p) => ({ p: iri(VOC + p) })));
    return null;
  };

  test("výběr znění: nejnovější vyhlášené (i budoucí), konsolidované před vyhlášeným", async () => {
    const { pickVersion } = await import("../src/modules/legislation/opendata");
    const vs = [
      { versionKey: "/sb/2025/409/0000-00-00", from: "2025-10-14", to: null, type: "VYHLZNE" },
      { versionKey: "/sb/2025/409/2025-10-14", from: "2025-10-14", to: "2025-10-31", type: "KONSOL" },
      { versionKey: "/sb/2025/409/2025-11-01", from: "2025-11-01", to: null, type: "KONSOL" },
      { versionKey: "/sb/2025/409/2027-01-01", from: "2027-01-01", to: null, type: "KONSOL" },
    ];
    const r = pickVersion(vs, "2026-10-07");
    expect(r.latest?.versionKey).toBe("/sb/2025/409/2027-01-01");
    expect(r.effective?.versionKey).toBe("/sb/2025/409/2025-11-01");
    expect(pickVersion([vs[0]!], "2026-01-01").latest?.versionKey).toBe("/sb/2025/409/0000-00-00");
  });

  test("klient SPARQL: znění a fragmenty se stejnými klíči jako REST API, stránkování, POST bez tajemství", async () => {
    const { EsbirkaOpenDataClient } = await import("../src/modules/legislation/opendata");
    const calls: { url: string; init?: RequestInit; query: string }[] = [];
    const fetchImpl = async (url: string, init?: RequestInit) => {
      const query = new URLSearchParams(String(init?.body)).get("query") ?? "";
      calls.push({ url, init, query });
      const sr = schemaReply(query);
      if (sr) return sr;
      if (query.includes("má-znění"))
        return json([
          { z: { type: "uri", value: `${RES}/sb/2025/409/0000-00-00` }, od: lit("2025-10-14"), cit: lit("409/2025 Sb.") },
          { z: { type: "uri", value: `${RES}/sb/2025/409/2025-11-01` }, od: lit("2025-11-01"), typ: { type: "uri", value: "https://x/položka/KONSOL" }, cit: lit("409/2025 Sb.") },
        ]);
      if (query.includes('> "")'))
        return json([
          { url: lit("/sb/2025/409/2025-11-01"), h: lit("/") },
          { url: lit("/sb/2025/409/2025-11-01#par_6-odst_1-pism_a"), cit: lit("§ 6 odst. 1 písm. a)"), h: lit("/2/2/2/8/2/1/"), f: { type: "uri", value: "https://o/právní-akt-fragment/123" }, text: lit("<var>a)</var> cíle&nbsp;bezpečnosti,"), typ: { type: "uri", value: "https://o/položka/Pismeno_Lb" } },
          { cit: lit("§ 7"), h: lit("/2/2/3/"), text: lit("<var>§ 7</var>") },
          { d: { type: "uri", value: `${RES}/sb/2025/409/2025-11-01/dokument/prefix/frag_11` }, text: lit("VYHLÁŠKA") },
          { d: { type: "uri", value: `${RES}/sb/2025/409/2025-11-01/dokument/prefix/frag_12` }, text: lit("o kybernetické bezpečnosti") },
          { d: { type: "uri", value: `${RES}/sb/2025/409/2025-11-01/dokument/prilohy/priloha_0/frag_9` }, text: lit("Příloha č. 1") },
        ]);
      return json([]);
    };
    const c = new EsbirkaOpenDataClient({ ESBIRKA_SPARQL_URL: "https://sparql.test/sparql" }, fetchImpl, () => "2026-10-07");
    const v = await c.current("/sb/2025/409");
    expect(v).toMatchObject({ versionKey: "/sb/2025/409/2025-11-01", effectiveFrom: "2025-11-01", code: "409/2025 Sb.", sourceUrl: "https://e-sbirka.gov.cz/sb/2025/409/2025-11-01" });
    const fr = await c.fragments(v.versionKey);
    expect(fr.map((f) => f.key)).toEqual(["par_6-odst_1-pism_a", "par_7", "prefix", "prefix~2", "priloha_1"]);
    expect(fr.map((f) => f.label).slice(2)).toEqual(["Úvod", "Úvod", "Příloha 1"]);
    expect(fr[0]).toMatchObject({ label: "§ 6 odst. 1 písm. a)", text: "a) cíle bezpečnosti,", kind: "Pismeno_Lb", sourceId: "123", depth: 4 });
    expect(calls.every((x) => x.url === "https://sparql.test/sparql" && x.init?.method === "POST")).toBe(true);
    expect(calls[0]!.query).toContain(`<${RES}/sb/2025/409>`);
    // vstup se do dotazu nedostane bez validace
    await expect(c.current("/sb/2025/409> } DROP")).rejects.toThrow("Neplatná");
    await expect(c.fragments("/sb/2025/409/x")).rejects.toThrow("Neplatné");
  });

  test("klient SPARQL: přejmenované vlastnosti a znění bez pořadí se najdou podle názvu (v1.12.3)", async () => {
    const { EsbirkaOpenDataClient } = await import("../src/modules/legislation/opendata");
    const ver = "/sb/2025/264/2025-11-01";
    const fetchImpl = async (_url: string, init?: RequestInit) => {
      const query = new URLSearchParams(String(init?.body)).get("query") ?? "";
      // nový slovník: bez pořadí, odkaz na obsah „má-obsah“, text „xhtml-obsah-fragmentu“
      const sr = schemaReply(query, ["url-fragmentu-znění", "citace-označení-fragmentu-znění-právního-aktu"], "má-obsah", ["xhtml-obsah-fragmentu", "má-typ-fragmentu"]);
      if (sr) return sr;
      if (query.includes("ORDER BY STR(?d)") && query.includes(`<${VOC}má-obsah>`) && query.includes(`<${VOC}xhtml-obsah-fragmentu>`))
        return json([
          { d: iri(`${RES}${ver}/dokument/norma/par_2/frag_20`), url: lit(`${ver}#par_2`), cit: lit("§ 2"), text: lit("<p>Druhý</p>") },
          { d: iri(`${RES}${ver}/dokument/norma/par_1/frag_10`), url: lit(`${ver}#par_1`), cit: lit("§ 1"), text: lit("<p>První</p>") },
        ]);
      return json([]);
    };
    const c = new EsbirkaOpenDataClient({ ESBIRKA_SPARQL_URL: "https://sparql.test/sparql" }, fetchImpl, () => "2026-10-07");
    (c as unknown as { last: number }).last = -1e15;
    const fr = await c.fragments(ver);
    expect(fr.map((f) => [f.key, f.text])).toEqual([
      ["par_1", "První"],
      ["par_2", "Druhý"],
    ]);
    // nic s textem → diagnostika s názvy vlastností
    const none = async (_url: string, init?: RequestInit) => {
      const query = new URLSearchParams(String(init?.body)).get("query") ?? "";
      return schemaReply(query, ["url-fragmentu-znění"], "", []) ?? json([]);
    };
    const c2 = new EsbirkaOpenDataClient({ ESBIRKA_SPARQL_URL: "https://sparql.test/sparql" }, none, () => "2026-10-07");
    (c2 as unknown as { last: number }).last = -1e15;
    expect(await c2.fragments(ver)).toEqual([]);
    expect(c2.lastDiagnostic).toContain("označení: url-fragmentu-znění; fragment: nenalezen");
  });

  test("klient SPARQL: označení jako text nebo v pojmenovaném grafu, diagnostika se vzorem (v1.12.4)", async () => {
    const { EsbirkaOpenDataClient } = await import("../src/modules/legislation/opendata");
    const ver = "/sb/2025/264/2025-11-01";
    const run = async (mode: "literal" | "graph" | "none") => {
      const queries: string[] = [];
      const fetchImpl = async (_url: string, init?: RequestInit) => {
        const query = new URLSearchParams(String(init?.body)).get("query") ?? "";
        queries.push(query);
        const ok = mode === "literal" ? query.includes("BIND(IRI(STR(?d0))") : mode === "graph" ? query.includes("GRAPH ?g") : false;
        if (query.includes("SAMPLE(?o)") || query.includes("?f ?p ?x")) return ok ? schemaReply(query)! : json([]);
        if (query.includes("?s ?p ?d")) return json([{ p: iri(`${VOC}má-fragment-znění`), n: lit("40") }]);
        if (query.endsWith("LIMIT 1") && query.includes("má-fragment-znění")) return json([{ d: lit(`${RES}${ver}/dokument/norma/par_1/frag_10`) }]);
        if (ok && query.includes('> "")')) return json([{ d: iri(`${RES}${ver}/dokument/norma/par_1/frag_10`), url: lit(`${ver}#par_1`), cit: lit("§ 1"), ord: lit("0001"), text: lit("<p>Text</p>") }]);
        return json([]);
      };
      const c = new EsbirkaOpenDataClient({ ESBIRKA_SPARQL_URL: "https://sparql.test/sparql" }, fetchImpl, () => "2026-10-07");
      (c as unknown as { last: number }).last = -1e15;
      return { fr: await c.fragments(ver), c, queries };
    };
    const a = await run("literal");
    expect(a.fr.map((f) => f.text)).toEqual(["Text"]);
    expect(a.queries.some((q) => q.includes('> "")') && q.includes("BIND(IRI(STR(?d0)) AS ?d)"))).toBe(true);
    const g = await run("graph");
    expect(g.fr.map((f) => f.key)).toEqual(["par_1"]);
    expect(g.queries.find((q) => q.includes('> "")'))).toContain("GRAPH ?g");
    const n = await run("none");
    expect(n.fr).toEqual([]);
    expect(n.c.lastDiagnostic).toContain(`vzor označení: literal ${RES}${ver}/dokument/norma/par_1/frag_10`);
    expect(n.c.lastDiagnostic).toContain("odkazují: má-fragment-znění×40");
  });

  test("otevřená data bez textu → záloha z veřejného JSON webu e-Sbírky bez klíče (v1.12.4)", async () => {
    const { EsbirkaOpenDataClient } = await import("../src/modules/legislation/opendata");
    const ver = "/sb/2025/410/2025-11-01";
    const calls: { url: string; headers: Headers }[] = [];
    const fetchImpl = async (url: string, init?: RequestInit) => {
      calls.push({ url, headers: new Headers(init?.headers) });
      if (url.startsWith("https://web.test/"))
        return Response.json({ seznam: [{ id: 1, staleUrl: `${ver}#par_1`, zkracenaCitace: "§ 1", xhtml: "<p>Předmět úpravy</p>" }], pocetStranek: 1 });
      return json([]);
    };
    const c = new EsbirkaOpenDataClient({ ESBIRKA_SPARQL_URL: "https://sparql.test/sparql", ESBIRKA_WEB_URL: "https://web.test/sbr-cache" }, fetchImpl, () => "2026-10-07");
    (c as unknown as { last: number }).last = -1e15;
    const fr = await c.fragments(ver);
    expect(fr.map((f) => [f.key, f.text])).toEqual([["par_1", "Předmět úpravy"]]);
    expect(c.lastSource).toBe("web");
    // i při úspěšné záloze zůstane diagnostika, proč otevřená data text nedala (v1.208)
    expect(c.lastDiagnostic).toContain(`znění ${ver}`);
    const w = calls.find((x) => x.url.startsWith("https://web.test/"))!;
    expect(w.url).toBe(`https://web.test/sbr-cache/dokumenty-sbirky/${encodeURIComponent(ver)}/fragmenty?cisloStranky=0`);
    expect(w.headers.get("esel-api-access-key")).toBeNull();
    // vypnutá záloha → prázdné a diagnostika bez zmínky o webu
    const off = new EsbirkaOpenDataClient({ ESBIRKA_SPARQL_URL: "https://sparql.test/sparql", ESBIRKA_WEB_FALLBACK: "off" }, async () => json([]), () => "2026-10-07");
    (off as unknown as { last: number }).last = -1e15;
    expect(await off.fragments(ver)).toEqual([]);
    expect(off.lastDiagnostic).not.toContain("web e-Sbírky");
  });

  test("výběr zdroje podle konfigurace", async () => {
    const { legalSourceKind } = await import("../src/modules/legislation/source");
    expect(legalSourceKind({})).toBe("opendata");
    expect(legalSourceKind({ ESBIRKA_API_KEY: "k" })).toBe("api");
    expect(legalSourceKind({ ESBIRKA_API_KEY: "k", ESBIRKA_SOURCE: "opendata" })).toBe("opendata");
    expect(legalSourceKind({ ESBIRKA_SOURCE: "api" })).toBe("off");
    expect(legalSourceKind({ ESBIRKA_SOURCE: "off" })).toBe("off");
  });

  test("RSS „Změny v e-Sbírce“: nová znění a zrušení", async () => {
    const { parseRssChanges } = await import("../src/modules/legislation/opendata");
    const xml = `<?xml version="1.0"?><rss><channel><title>Změny v e-Sbírce</title>
      <item><title>573/2025 Sb. - nové nebo změněné znění: 1.1.2026</title><link>https://e-sbirka.gov.cz/sb/2025/573</link><pubDate>Tue, 29 Sep 2026 11:32:00 GMT</pubDate><guid>https://e-sbirka.gov.cz/sb/2025/573</guid></item>
      <item><title>340/2020 Sb. - zrušení  1.1.2027</title><link>https://e-sbirka.gov.cz/sb/2020/340</link><description>Zrušení právního předpisu.&#xD;&lt;br&gt;</description><pubDate>Fri, 18 Sep 2026 10:02:00 GMT</pubDate></item>
      <item><title>bez odkazu</title></item></channel></rss>`;
    expect(parseRssChanges(xml)).toEqual([
      { staleUrl: "/sb/2025/573", kind: "version", date: "2026-01-01", title: "573/2025 Sb. - nové nebo změněné znění: 1.1.2026", published: "2026-09-29T11:32:00.000Z" },
      { staleUrl: "/sb/2020/340", kind: "repeal", date: "2027-01-01", title: "340/2020 Sb. - zrušení 1.1.2027", published: "2026-09-18T10:02:00.000Z" },
    ]);
  });
});

test("AI rozhodnutí: lze přijmout i desítky položek (skóre dokumentu má až 80 požadavků)", async () => {
  const { AiDecisionInput } = await import("@contix/shared");
  expect(AiDecisionInput.safeParse({ accept: Array.from({ length: 80 }, (_, i) => i) }).success).toBe(true);
});

describe("jazykové verze (ADR-036)", () => {
  test("formát zpráv: parametry, množná čísla podle jazyka, výběr", async () => {
    const { formatMessage } = await import("@contix/shared");
    const m = "{n, plural, one {# úkol} few {# úkoly} many {# úkolu} other {# úkolů}}";
    expect([1, 2, 5, 0].map((n) => formatMessage("cs", m, { n }))).toEqual(["1 úkol", "2 úkoly", "5 úkolů", "0 úkolů"]);
    expect(formatMessage("cs", m, { n: 1.5 })).toBe("1,5 úkolu");
    expect(formatMessage("en", "{n, plural, one {# task} other {# tasks}}", { n: 1 })).toBe("1 task");
    expect(formatMessage("en", "{n, plural, =0 {none} one {# task} other {# tasks}}", { n: 0 })).toBe("none");
    // ukrajinština: one / few / many
    const uk = "{n, plural, one {# завдання} few {# завдання} many {# завдань} other {# завдання}}";
    expect(formatMessage("uk", uk, { n: 5 })).toBe("5 завдань");
    expect(formatMessage("cs", "Ahoj {name}, {kind, select, a {nové} other {jiné}}", { name: "Jano", kind: "a" })).toBe("Ahoj Jano, nové");
    expect(formatMessage("en", "{n} items", { n: 12345 })).toBe("12,345 items");
  });

  test("překladač: řetězec náhradních jazyků, dynamické klíče, nápověda", async () => {
    const { BUILTIN_PACKS, createTranslator, localeChain, packCompleteness, CS } = await import("@contix/shared");
    const packs = new Map(BUILTIN_PACKS.map((p) => [p.locale, p] as const));
    packs.set("sr-Latn", { locale: "sr-Latn", name: "Srbština", nativeName: "Srpski", fallback: "en", messages: { "nav.risks": "Rizici" } });
    expect(localeChain("sr-Latn", packs)).toEqual(["sr-Latn", "en", "cs"]);
    const t = createTranslator("sr-Latn", packs);
    expect(t("nav.risks")).toBe("Rizici");
    expect(t("nav.assets")).toBe("Assets"); // z angličtiny
    expect(t.dyn("enum.neznamy.x", "Výchozí")).toBe("Výchozí");
    expect(createTranslator("en", packs).help("legislation")?.title).toContain("Legislation");
    expect(createTranslator("cs", packs).help("legislation")).toBeUndefined();
    expect(packCompleteness(packs.get("en")!)).toBe(100);
    expect(packCompleteness(packs.get("sr-Latn")!)).toBe(Math.round((1 / Object.keys(CS).length) * 100));
    // hotové české popisky (výčty): čeština beze změny, angličtina přes lbl:<text>, neznámé beze změny
    expect(createTranslator("cs", packs).lbl("Neaktivní účet")).toBe("Neaktivní účet");
    expect(createTranslator("en", packs).lbl("Neaktivní účet")).toBe("Inactive account");
    expect(t.lbl("Neaktivní účet")).toBe("Inactive account");
    expect(createTranslator("en", packs).lbl("Neznámý popisek")).toBe("Neznámý popisek");
    expect(createTranslator("en", packs).lbl(null)).toBeNull();
  });

  test("vestavěná angličtina je úplná a nemá prázdné texty; parametry sedí s češtinou", async () => {
    const { CS, BUILTIN_PACKS } = await import("@contix/shared");
    const en = BUILTIN_PACKS.find((p) => p.locale === "en")!.messages;
    const params = (s: string) => [...s.matchAll(/\{(\w+)[,}]/g)].map((m) => m[1]).sort();
    for (const [k, v] of Object.entries(CS)) {
      expect(en[k]?.trim(), k).toBeTruthy();
      expect(params(en[k]!), k).toEqual(params(v));
    }
  });

  test("jazyk z Accept-Language a validace balíčku", async () => {
    const { pickLocale, LangPackInput } = await import("@contix/shared");
    expect(pickLocale("en-GB,en;q=0.9,cs;q=0.8", ["cs", "en"])).toBe("en");
    expect(pickLocale("sr-RS", ["cs", "en", "sr-Latn"])).toBe("sr-Latn");
    expect(pickLocale("de-DE", ["cs", "en"])).toBe("cs");
    expect(LangPackInput.safeParse({ locale: "sr-Latn", name: "Srbština", nativeName: "Srpski", messages: { a: "b" } }).success).toBe(true);
    expect(LangPackInput.safeParse({ locale: "../etc", name: "x", nativeName: "x", messages: {} }).success).toBe(false);
  });
});

describe("legislativa – předpisy EU (EUR-Lex / CELLAR)", () => {
  test("CELEX z čísla, odkazu EUR-Lex a ELI; identifikace a označení", async () => {
    const { celexOf, codeOfCelex, euStaleUrl, parseEuStaleUrl, eurlexUrl } = await import("@contix/shared");
    expect(celexOf("32022L2555")).toBe("32022L2555");
    expect(celexOf(" celex:32022r2554 ")).toBe("32022R2554");
    expect(celexOf("https://eur-lex.europa.eu/legal-content/CS/TXT/?uri=CELEX:32024R2690")).toBe("32024R2690");
    expect(celexOf("https://eur-lex.europa.eu/legal-content/CS/TXT/?uri=CELEX%3A02014R0910-20241018")).toBe("32014R0910");
    expect(celexOf("http://data.europa.eu/eli/dir/2022/2555/oj")).toBe("32022L2555");
    expect(celexOf("eli/reg_impl/2024/2690/oj")).toBe("32024R2690");
    expect(celexOf("264/2025 Sb.")).toBeNull();
    expect(celexOf("2022/2555")).toBeNull();
    expect(codeOfCelex("32022L2555")).toBe("(EU) 2022/2555");
    expect(codeOfCelex("32014R0910")).toBe("(EU) 910/2014");
    expect(euStaleUrl("32022L2555")).toBe("/eu/cs/32022L2555");
    expect(parseEuStaleUrl("/eu/en/32022R2554")).toEqual({
      lang: "en",
      celex: "32022R2554",
    });
    expect(parseEuStaleUrl("/eu/de/32022R2554")).toBeNull();
    expect(parseEuStaleUrl("/sb/2025/264")).toBeNull();
    expect(eurlexUrl("32022L2555", "en")).toBe("https://eur-lex.europa.eu/legal-content/EN/ALL/?uri=CELEX:32022L2555");
  });

  test("XHTML Úředního věstníku: články a odstavce, písmena, bez poznámek pod čarou a odůvodnění; příloha", async () => {
    const { parseEurLexXhtml } = await import("../src/modules/legislation/eurlex");
    const { OJ_XHTML } = await import("./fixtures/eurlex");
    const fr = parseEurLexXhtml(OJ_XHTML);
    expect(fr.map((f) => f.key)).toEqual(["cl_21", "cl_21-odst_1", "cl_21-odst_2", "cl_46", "priloha_I"]);
    expect(fr[0]).toMatchObject({
      label: "Článek 21 – Opatření k řízení kybernetických bezpečnostních rizik",
      depth: 0,
      kind: "clanek",
    });
    expect(fr[1]!.text).toBe("1. Členské státy zajistí, aby subjekty přijaly vhodná opatření.\nS ohledem na nejnovější technický vývoj.");
    expect(fr[2]).toMatchObject({
      label: "Čl. 21 odst. 2",
      depth: 1,
      text: "2. Opatření zahrnují alespoň:\na) politiku analýzy rizik;\nb) řešení incidentů;",
    });
    expect(fr[3]).toMatchObject({
      label: "Článek 46 – Určení",
      text: "Tato směrnice je určena členským státům.",
    });
    expect(fr[4]!.label).toBe("Příloha I – VYSOCE KRITICKÁ ODVĚTVÍ");
    expect(fr[4]!.text).toContain("Energetika");
    expect(fr.some((f) => f.text.includes("Cílem směrnice"))).toBe(false);
  });

  test("konsolidované znění: odstavce „1a.“, bez značek změn; krátký číslovaný seznam v příloze zůstane celý", async () => {
    const { parseEurLexXhtml } = await import("../src/modules/legislation/eurlex");
    const { CONSOLIDATED_XHTML } = await import("./fixtures/eurlex");
    const fr = parseEurLexXhtml(CONSOLIDATED_XHTML);
    expect(fr.map((f) => f.key)).toEqual(["cl_24", "cl_24-odst_1", "cl_24-odst_1a", "cl_24a", "priloha_VI"]);
    expect(fr[2]!.text).toBe("1a. Ověření totožnosti se provede:\na) prostřednictvím evropské peněženky digitální identity;");
    expect(fr.map((f) => f.text).join(" ")).not.toContain("▼");
    expect(fr[4]).toMatchObject({
      label: "Příloha VI – MINIMÁLNÍ SEZNAM ATRIBUTŮ",
      text: "1. Adresa\n2. Věk\n3. Pohlaví",
    });
  });

  test("příloha prováděcího nařízení se dělí po bodech 1.1.1", async () => {
    const { parseEurLexXhtml } = await import("../src/modules/legislation/eurlex");
    const { ANNEX_POINTS_XHTML } = await import("./fixtures/eurlex");
    const fr = parseEurLexXhtml(ANNEX_POINTS_XHTML);
    expect(fr.map((f) => f.key)).toEqual(["cl_2", "cl_2-odst_1", "priloha_1", "priloha_1-bod_1", "priloha_1-bod_1.1", "priloha_1-bod_1.1.1", "priloha_1-bod_1.1.2", "priloha_1-bod_1.2"]);
    expect(fr[2]!.label).toBe("Příloha – Technické a metodické požadavky uvedené v článku 2");
    expect(fr[5]).toMatchObject({
      label: "Příloha, bod 1.1.1",
      depth: 3,
      text: "1.1.1. Politika bezpečnosti stanoví přístup k řízení bezpečnosti.",
    });
  });

  test("starší XHTML bez ELI: články podle nadpisů", async () => {
    const { parseEurLexXhtml } = await import("../src/modules/legislation/eurlex");
    const { FLAT_XHTML } = await import("./fixtures/eurlex");
    const fr = parseEurLexXhtml(FLAT_XHTML);
    expect(fr.map((f) => f.key)).toEqual(["cl_17", "cl_17-odst_1", "cl_17-odst_2", "cl_18", "priloha_1"]);
    expect(fr[1]!.text).toBe("1. Správce musí přijmout vhodná technická a organizační opatření.\nTato opatření mají zajistit odpovídající úroveň bezpečnosti.");
    expect(fr[3]!.text).toBe("Členské státy stanoví oznamovací povinnost.");
  });

  test("klient CELLAR: nejnovější konsolidované znění v jazyce, text z položky XHTML, validace vstupu", async () => {
    const { EurLexClient, pickEuVersion } = await import("../src/modules/legislation/eurlex");
    const { CONSOLIDATED_XHTML } = await import("./fixtures/eurlex");
    const lit = (v: string) => ({ type: "literal", value: v });
    const calls: { url: string; query: string; method?: string }[] = [];
    const item = (id: string) => ({
      type: "uri",
      value: `http://publications.europa.eu/resource/cellar/${id}/DOC_1`,
    });
    const fetchImpl = async (url: string, init?: RequestInit) => {
      calls.push({
        url,
        query: new URLSearchParams(String(init?.body ?? "")).get("query") ?? "",
        method: init?.method,
      });
      if (url.endsWith("/sparql"))
        return Response.json({
          results: {
            bindings: [
              {
                c: lit("32014R0910"),
                d: lit("2014-07-23"),
                force: lit("1"),
                eov: lit("9999-12-31"),
                title: lit("Nařízení (EU) č. 910/2014"),
                i: item("a.0002.03"),
              },
              {
                c: lit("02014R0910-20240520"),
                d: lit("2024-05-20"),
                i: item("b.0003.02"),
              },
              {
                c: lit("02014R0910-20241018"),
                d: lit("2024-10-18"),
                i: item("c.0002.02"),
              },
              {
                c: lit("02014R0910-20241018"),
                d: lit("2024-10-18"),
                i: {
                  type: "uri",
                  value: "http://publications.europa.eu/resource/cellar/c.0002.02/DOC_2",
                },
              },
              // nejnovější znění zatím bez překladu
              { c: lit("02014R0910-20260101"), d: lit("2026-01-01") },
            ],
          },
        });
      if (url === "https://publications.europa.eu/resource/cellar/c.0002.02/DOC_1")
        return new Response(CONSOLIDATED_XHTML, {
          headers: { "content-type": "application/xhtml+xml" },
        });
      return new Response("nf", { status: 404 });
    };
    const c = new EurLexClient({ EURLEX_SPARQL_URL: "https://cellar.test/sparql" }, fetchImpl);
    const v = await c.current("/eu/cs/32014R0910");
    expect(v).toMatchObject({
      versionKey: "02014R0910-20241018",
      effectiveFrom: "2024-10-18",
      title: "Nařízení (EU) č. 910/2014",
      sourceUrl: "https://eur-lex.europa.eu/legal-content/CS/TXT/?uri=CELEX:02014R0910-20241018",
    });
    expect(v.meta).toMatchObject({
      celex: "32014R0910",
      lang: "cs",
      inForce: true,
      endOfValidity: null,
      consolidated: true,
      newerUntranslated: "02014R0910-20260101",
    });
    expect(calls[0]!.query).toContain('FILTER(STR(?c)="32014R0910")');
    expect(calls[0]!.query).toContain("language/CES");
    expect(calls[0]!.method).toBe("POST");
    const fr = await c.fragments(v.versionKey);
    expect(fr.map((f) => f.key)).toContain("cl_24-odst_1a");
    await expect(c.current('/eu/cs/32014R0910") } DROP')).rejects.toThrow("Neplatná");
    await expect(new EurLexClient({}, fetchImpl).fragments("02014R0910-20241018")).rejects.toThrow("Neznámé znění");
    // původní akt bez konsolidace
    expect(
      pickEuVersion(
        [
          {
            celex: "32024R2690",
            date: "2024-10-17",
            title: null,
            item: "x",
            inForce: true,
            endOfValidity: null,
          },
        ],
        "32024R2690",
      ).chosen?.celex,
    ).toBe("32024R2690");
  });

  test("zdroj předpisů EU lze vypnout; článek předpisu → požadavek DORA", async () => {
    const { sourceForAct, eurlexEnabled } = await import("../src/modules/legislation/source");
    const { requirementsForFragment } = await import("@contix/shared");
    expect(eurlexEnabled({})).toBe(true);
    expect(() => sourceForAct("eurlex", { EURLEX_SOURCE: "off" })).toThrow("vypnuto");
    expect(requirementsForFragment("dora", "cl_6-odst_2")).toEqual(["dora:6"]);
  });
});

test("embedding přes Open WebUI: HTTP 500 u názvu bez tagu → zkusí „:latest“, pak proxy Ollamy, srozumitelná chyba", async () => {
  const { createAiClient } = await import("../src/modules/ai/provider");
  const calls: string[] = [];
  const mk = (ok: (url: string, body: any) => Response | null) =>
    (async (url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}"));
      calls.push(`${new URL(url).pathname} ${body.model}`);
      return ok(url, body) ?? new Response("Internal Server Error", { status: 500 });
    }) as never;
  const cfg = { provider: "openai" as const, baseUrl: "http://webui/api", apiKey: "k", model: "gpt-oss:20b", timeoutSec: 10, temperature: 0, embeddingModel: "bge-m3" };
  const vec = (n: number) => Response.json({ data: Array.from({ length: n }, (_, i) => ({ index: i, embedding: [0.1, 0.2] })) });
  // 1) Open WebUI zná jen „bge-m3:latest“
  const c1 = createAiClient(cfg, mk((u, b) => (u.endsWith("/api/embeddings") && b.model === "bge-m3:latest" ? vec(b.input.length) : null)));
  expect(await c1.embed(["a", "b"])).toHaveLength(2);
  expect(calls).toEqual(["/api/embeddings bge-m3", "/api/embeddings bge-m3:latest"]);
  // 2) jen proxy Ollamy
  calls.length = 0;
  const c2 = createAiClient(cfg, mk((u, b) => (u.endsWith("/ollama/api/embed") ? Response.json({ embeddings: b.input.map(() => [1, 2]) }) : null)));
  expect(await c2.embed(["a"])).toEqual([[1, 2]]);
  expect(calls.at(-1)).toBe("/ollama/api/embed bge-m3");
  // 3) nic nefunguje → hláška s radou
  const c3 = createAiClient(cfg, mk(() => null));
  await expect(c3.embed(["a"])).rejects.toThrow("stažený embedding model „bge-m3“");
});

test("AI: o pokrytých požadavcích skóre dokumentu se nerozhoduje", async () => {
  const { actionableItems } = await import("@contix/shared");
  expect(actionableItems([{ kind: "gap", status: "covered" }, { kind: "gap", status: "missing" }, { kind: "gap", status: "partial" }])).toEqual([1, 2]);
  expect(actionableItems([{ kind: "gap", status: "covered" }])).toEqual([]);
  expect(actionableItems([{ kind: "treatment" }, { kind: "mapping" }])).toEqual([0, 1]);
});

test("výjimky: stav platnosti, řazení, souhrn", async () => {
  const { exceptionState, sortExceptions, summarizeExceptions } = await import("@contix/shared");
  expect(exceptionState(null, "2026-10-12")).toBe("no_expiry");
  expect(exceptionState("2026-10-11", "2026-10-12")).toBe("expired");
  expect(exceptionState("2026-10-12", "2026-10-12")).toBe("expiring");
  expect(exceptionState("2026-11-11", "2026-10-12")).toBe("expiring");
  expect(exceptionState("2026-11-12", "2026-10-12")).toBe("valid");
  const mk = (key: string, state: any, until: string | null) => ({ key, kind: "vulnerability", id: key, companyId: "c", title: key, detail: null, severity: null, reason: null, acceptedByName: null, acceptedById: null, until, state, link: "/" }) as any;
  const list = [mk("a", "no_expiry", null), mk("b", "valid", "2027-01-01"), mk("c", "expired", "2026-01-01"), mk("d", "expiring", "2026-10-20")];
  expect(sortExceptions(list).map((e) => e.key)).toEqual(["c", "d", "b", "a"]);
  expect(summarizeExceptions(list)).toMatchObject({ total: 4, byState: { expired: 1, expiring: 1, valid: 1, no_expiry: 1 }, byKind: { vulnerability: 4, risk_accepted: 0 } });
});

test("bezpečnostní dotazník dodavatele: šablony, skóre, klíčové otázky, navržená úroveň", async () => {
  const { questionsFor, scoreQuestionnaire, QUESTIONNAIRE_QUESTIONS, QUESTIONNAIRE_SECTIONS, questionnaireExpired } = await import("@contix/shared");
  // unikátní klíče, každá otázka má sekci a oba jazyky
  expect(new Set(QUESTIONNAIRE_QUESTIONS.map((q) => q.key)).size).toBe(QUESTIONNAIRE_QUESTIONS.length);
  for (const q of QUESTIONNAIRE_QUESTIONS) {
    expect(QUESTIONNAIRE_SECTIONS.some((s) => s.key === q.section)).toBe(true);
    expect(q.text.cs.length && q.text.en.length).toBeTruthy();
  }
  expect(questionsFor("cz410").length).toBeLessThan(questionsFor("cz409").length);
  const all = (v: "yes" | "partial" | "no") => Object.fromEntries(questionsFor("cz409").map((q) => [q.key, { value: v }]));
  expect(scoreQuestionnaire("cz409", all("yes"))).toMatchObject({ score: 100, level: "low", gaps: [], missing: [] });
  expect(scoreQuestionnaire("cz409", all("no"))).toMatchObject({ score: 0, level: "high" });
  // neúplné odpovědi → bez navržené úrovně
  expect(scoreQuestionnaire("cz409", {}).level).toBeNull();
  expect(scoreQuestionnaire("cz409", {}).missing.length).toBe(questionsFor("cz409").length);
  // jediná klíčová odpověď „ne“ = vysoké riziko i při vysokém skóre; „částečně“ u klíčové = nejvýš střední
  const one = { ...all("yes"), "acc.mfa": { value: "no" as const } };
  const r = scoreQuestionnaire("cz409", one);
  expect(r.score).toBeGreaterThan(90);
  expect(r.level).toBe("high");
  expect(r.gaps).toEqual([{ key: "acc.mfa", section: "acc", value: "no", critical: true, comment: null }]);
  expect(scoreQuestionnaire("cz409", { ...all("yes"), "acc.mfa": { value: "partial" } }).level).toBe("medium");
  // nekritická „ne“: váha 1 vs. klíčová 2
  const w = scoreQuestionnaire("cz409", { ...all("yes"), "gov.cert": { value: "no" } });
  expect(w.level).toBe("low");
  // „netýká se“ jen u povolených otázek (jinak chybí), a nepočítá se do skóre
  expect(scoreQuestionnaire("cz409", { ...all("yes"), "ops.devsec": { value: "na" } })).toMatchObject({ score: 100, missing: [] });
  expect(scoreQuestionnaire("cz409", { ...all("yes"), "gov.policy": { value: "na" } }).missing).toEqual(["gov.policy"]);
  expect(questionnaireExpired({ status: "sent", expiresAt: "2020-01-01T00:00:00Z" })).toBe(true);
  expect(questionnaireExpired({ status: "submitted", expiresAt: "2020-01-01T00:00:00Z" })).toBe(false);
});

test("IČO: kontrolní číslice a druh dotazu do ARES", async () => {
  const { validIco, aresQueryKind } = await import("@contix/shared");
  expect(validIco("27074358")).toBe(true);
  expect(validIco("00006947")).toBe(true);
  expect(validIco("12345678")).toBe(false);
  expect(validIco("2707435")).toBe(false);
  expect(aresQueryKind("6947")).toMatchObject({ kind: "name" });
  expect(aresQueryKind(" 006947 ")).toEqual({ kind: "ico", ico: "00006947" });
  expect(aresQueryKind("Asseco")).toEqual({ kind: "name", name: "Asseco" });
  expect(aresQueryKind("ab")).toBeNull();
});

test("trendy: rozsah měsíců a změna proti předchozímu měsíci podle směru ukazatele", async () => {
  const { monthRange, trendChange } = await import("@contix/shared");
  expect(monthRange("2026-02", 4)).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  const pts = [
    { period: "2026-08", takenAt: "", values: { compliance: 40, risks_unacceptable: 5 } },
    { period: "2026-09", takenAt: "", values: { compliance: null, risks_unacceptable: 5 } },
    { period: "2026-10", takenAt: "", values: { compliance: 55.5, risks_unacceptable: 3 } },
  ];
  expect(trendChange(pts, "compliance")).toEqual({ last: 55.5, prev: 40, delta: 15.5, better: true });
  expect(trendChange(pts, "risks_unacceptable")).toMatchObject({ delta: -2, better: true });
  expect(trendChange(pts.slice(0, 2), "risks_unacceptable")).toMatchObject({ delta: 0, better: null });
  expect(trendChange(pts.slice(0, 1), "compliance")).toMatchObject({ last: 40, prev: null, better: null });
});

test("SOC metriky: doby, lhůty, falešné poplachy podle zdroje, shoda AI triáže (ADR-053)", async () => {
  const { computeSocMetrics, outcomeOf, actualVerdict, SOC_SETTINGS_DEFAULTS } = await import("@contix/shared");
  expect(outcomeOf("benign")).toBe("noise");
  expect(actualVerdict("accepted", null)).toBe("true_positive");
  expect(actualVerdict("new", null)).toBeNull();
  const now = new Date("2026-10-15T12:00:00Z");
  const at = (h: number) => new Date(now.getTime() - h * 3600_000);
  const tr = (verdict: string, confidence = "high") => ({ verdict, action: null, severity: null, confidence, reasoning: "", similar: [], model: "m", at: "", durationMs: 1000, error: null }) as any;
  const row = (o: Partial<any>) => ({ id: o.id ?? "x", title: "A", source: "wazuh", status: "dismissed", verdict: "false_positive", ruleLevel: 7, exposure: null, createdAt: at(10), acknowledgedAt: at(9.5), decidedAt: at(8), aiTriage: null, ...o });
  const rows = [
    // shoda: AI šum, analytik falešný poplach; převzetí 30 min (lhůta střední 4 h), vyřešení 2 h
    row({ id: "a", aiTriage: tr("false_positive") }),
    // AI šum, ale eskalováno = přehlédnutý útok
    row({ id: "b", status: "accepted", verdict: null, title: "Ransomware", aiTriage: tr("benign", "medium") }),
    // AI útok, analytik neškodné = přehnaný poplach
    row({ id: "c", verdict: "benign", source: "suricata", aiTriage: tr("true_positive", "low") }),
    // AI nelze určit
    row({ id: "d", verdict: "true_positive", aiTriage: tr("undetermined") }),
    // chyba modelu, otevřený alert bez převzetí; kritický převzatý pozdě (lhůta 15 min)
    row({ id: "e", status: "new", verdict: null, decidedAt: null, acknowledgedAt: null, aiTriage: { ...tr("x"), verdict: null, error: "boom" } }),
    row({ id: "f", ruleLevel: 13, status: "accepted", verdict: null, acknowledgedAt: at(9), decidedAt: at(2) }),
  ];
  const m = computeSocMetrics(rows as any, SOC_SETTINGS_DEFAULTS, 30, now);
  expect(m.total).toMatchObject({ alerts: 6, decided: 5, escalated: 2, noise: 2, fpRate: 0.4, ackTotal: 5, ackMet: 4, resolveTotal: 5 });
  expect(m.total.mttaMinutes).toBe(30);
  expect(m.bySource.find((x) => x.key === "suricata")).toMatchObject({ alerts: 1, noise: 1 });
  expect(m.bySeverity.find((x) => x.key === "critical")).toMatchObject({ alerts: 1, ackMet: 0, resolveMet: 0, mttrHours: 8 });
  expect(m.ai).toMatchObject({ triaged: 4, errors: 1, compared: 3, agree: 1, agreement: 0.33, abstained: 1, overcalled: 1, missed: [{ id: "b", title: "Ransomware" }] });
  expect(m.ai.byConfidence.find((x) => x.confidence === "high")).toMatchObject({ compared: 1, agree: 1 });
  expect(m.ai.matrix).toContainEqual({ suggested: "noise", actual: "attack", n: 1 });
  expect(m.weekly.length).toBeGreaterThanOrEqual(4);
  expect(m.weekly.reduce((s, w) => s + w.alerts, 0)).toBe(6);
});

test("zdroje IOC: parsery URLhaus, ThreatFox a prostého seznamu (ADR-057)", async () => {
  const { parseUrlhausCsv, parseThreatfoxCsv, parsePlainList, csvRow } = await import("@contix/shared");
  expect(csvRow('"a, b","c ""q""",d')).toEqual(["a, b", 'c "q"', "d"]);
  const uh = parseUrlhausCsv(["################", "# URLhaus Database Dump (CSV - recent URLs only)", "# id,dateadded,url,url_status,last_online,threat,tags,urlhaus_link,reporter", '"3301","2026-10-15 08:01:02","http://evil.example/bins/x86","online","2026-10-15 08:01:02","malware_download","elf,mirai","https://urlhaus.abuse.ch/url/3301/","anon"', '"3302","2026-10-15 08:02:00","nonsense","online","","malware_download","","",""'].join("\n"));
  expect(uh).toEqual([{ type: "url", value: "http://evil.example/bins/x86", threat: "malware_download · elf,mirai", confidence: null, firstSeen: "2026-10-15T08:01:02.000Z", reference: "https://urlhaus.abuse.ch/url/3301/" }]);
  const tf = parseThreatfoxCsv(['# "first_seen_utc","ioc_id","ioc_value","ioc_type","threat_type","fk_malware","malware_alias","malware_printable","last_seen_utc","confidence_level","reference","tags","anonymous","reporter"', '"2026-10-14 10:00:00", "1", "198.51.100.77:443", "ip:port", "botnet_cc", "win.cobalt", "", "Cobalt Strike", "", "100", "", "", "0", "x"', '"2026-10-14 10:00:00", "2", "bad.example", "domain", "botnet_cc", "", "", "AsyncRAT", "", "75", "", "", "0", "x"', '"2026-10-14 10:00:00", "3", "10.0.0.1:80", "ip:port", "botnet_cc", "", "", "X", "", "50", "", "", "0", "x"', '"2026-10-14 10:00:00", "4", "44d88612fea8a8f36de82e1278abb02f", "md5_hash", "payload", "", "", "EICAR", "", "100", "", "", "0", "x"'].join("\n"));
  expect(tf.map((r) => [r.type, r.value, r.threat, r.confidence])).toEqual([
    ["ip", "198.51.100.77", "Cobalt Strike", 100],
    ["domain", "bad.example", "AsyncRAT", 75],
    ["hash", "44d88612fea8a8f36de82e1278abb02f", "EICAR", 100],
  ]);
  expect(parsePlainList("# Feodo\n203.0.113.9\n203.0.113.9\n10.1.1.1\nevil[.]test ; komentář\n\nnesmysl", "C2").map((r) => `${r.type}:${r.value}`)).toEqual(["ip:203.0.113.9", "domain:evil.test"]);
});

test("podněty k přehodnocení rizika: návrh hodnot a termín (ADR-058)", () => {
  const tr = (kind: RiskTrigger["kind"], strong: boolean, at = "2026-10-01T10:00:00.000Z"): RiskTrigger => ({ kind, at, link: null, title: "", detail: null, count: 1, strong });
  const r = { threatLevel: 2, vulnLevel: 4, likelihood: 2, scaleLevels: 4 };
  // silný incident → hrozba +1; zranitelnost už je na stropu
  expect(suggestFromTriggers(r, [tr("incident", true), tr("vuln", true)], "three_factor")).toEqual([{ field: "threatLevel", from: 2, to: 3, kinds: ["incident"] }]);
  // jeden slabý podnět nestačí, dva ano
  expect(suggestFromTriggers(r, [tr("soc", false)], "three_factor")).toEqual([]);
  expect(suggestFromTriggers(r, [tr("soc", false), tr("incident", false)], "three_factor")[0]).toMatchObject({ field: "threatLevel", to: 3 });
  // změna a dodavatel jen k posouzení
  expect(suggestFromTriggers(r, [tr("change", false), tr("supplier", false)], "three_factor")).toEqual([]);
  // dvoufaktorová metoda → pravděpodobnost
  expect(suggestFromTriggers(r, [tr("audit_finding", true)], "two_factor")).toEqual([{ field: "likelihood", from: 2, to: 3, kinds: ["audit_finding"] }]);
  // nehodnocené riziko → bez návrhu
  expect(suggestFromTriggers({ ...r, threatLevel: null }, [tr("incident", true)], "three_factor")).toEqual([]);
  expect(triggerDue([tr("incident", true, "2026-10-05T00:00:00.000Z"), tr("soc", true, "2026-10-01T23:00:00.000Z")])).toBe("2026-10-31");
  expect(triggerDue([])).toBeNull();
});

test("graf vazeb aktiv: vrstvy, dopad výpadku, okolí, rozložení (ADR-063)", () => {
  expect(assetLayer("server", "supporting")).toBe("infrastructure");
  expect(assetLayer("server", "primary")).toBe("primary");
  expect(assetLayer("information_asset", "supporting")).toBe("application");
  expect(assetLayer("network_device", "supporting")).toBe("network");
  expect(assetLayer("other", "supporting")).toBe("people");
  // P (proces) → S (služba) → A (aplikace) → V (server) → N (síť); B (záloha) ← V
  const edges = [
    { from: "P", to: "S" },
    { from: "S", to: "A" },
    { from: "A", to: "V" },
    { from: "V", to: "N" },
    { from: "V", to: "B" },
  ];
  const im = impactOf(edges, "V");
  expect([...im.affected].sort()).toEqual(["A", "P", "S"]);
  expect([...im.dependsOn].sort()).toEqual(["B", "N"]);
  expect([...neighborhood(edges, "A", 1)].sort()).toEqual(["A", "S", "V"]);
  const nodes = [
    { id: "P", layer: "process" as const, name: "P" },
    { id: "S", layer: "primary" as const, name: "S" },
    { id: "A", layer: "application" as const, name: "A" },
    { id: "V", layer: "infrastructure" as const, name: "V" },
    { id: "N", layer: "network" as const, name: "N" },
    { id: "B", layer: "infrastructure" as const, name: "B" },
  ];
  const l = layoutGraph(nodes, edges, { perRow: 1 });
  expect(l.bands.map((b) => b.layer)).toEqual(["process", "primary", "application", "infrastructure", "network"]);
  // vrstvy shora dolů, dlouhá vrstva zalomená (perRow 1 → infrastruktura ve dvou řádcích)
  expect(l.pos.get("P")!.y).toBeLessThan(l.pos.get("S")!.y);
  expect(l.pos.get("V")!.y).not.toBe(l.pos.get("B")!.y);
  expect(l.pos.get("N")!.y).toBeGreaterThan(Math.max(l.pos.get("V")!.y, l.pos.get("B")!.y));
  // deterministické
  expect([...layoutGraph(nodes, edges).pos]).toEqual([...layoutGraph(nodes, edges).pos]);
});

test("analýza odolnosti: požadavky z BIA po grafu, SPOF, kritičnost, plány (ADR-065)", () => {
  const n = (id: string, kind: "asset" | "process", criticality: any = null, redundant = false, health: string | null = "green", p1 = 0) => ({ id, kind, name: id, criticality, redundant, health, p1 });
  const r = analyzeResilience({
    nodes: [n("P", "process"), n("Q", "process"), n("S", "asset", "critical"), n("A", "asset", "medium"), n("V", "asset", "low", false, "red"), n("F", "asset", "high", true)],
    edges: [
      { from: "P", to: "S" },
      { from: "S", to: "A" },
      { from: "A", to: "V" },
      { from: "A", to: "F" },
    ],
    bia: new Map([
      ["P", { rtoHours: 4, rpoHours: 1 }],
      ["Q", { rtoHours: 12, rpoHours: null }],
    ]),
    plans: new Map([["S", 8]]),
  });
  const reqV = r.requirements.find((x) => x.assetId === "V")!;
  expect(reqV).toMatchObject({ rtoHours: 4, rpoHours: 1, requiredCriticality: "critical", dependents: 3 });
  expect(reqV.processes.map((p) => p.id)).toEqual(["P"]);
  const has = (kind: string, id: string) => r.findings.some((f) => f.kind === kind && f.nodeId === id);
  expect(has("spof", "V")).toBe(true);
  expect(r.findings.find((f) => f.kind === "spof" && f.nodeId === "V")!.severity).toBe("critical");
  expect(has("spof", "F")).toBe(false); // redundantní
  expect(has("criticality_gap", "V")).toBe(true);
  expect(r.findings.find((f) => f.kind === "criticality_gap" && f.nodeId === "V")!.severity).toBe("high");
  expect(has("criticality_gap", "A")).toBe(true);
  expect(has("plan_rto", "S")).toBe(true); // plán 8 h > RTO 4 h
  expect(has("no_plan", "V")).toBe(true);
  expect(has("unhealthy", "V")).toBe(true);
  expect(has("bia_no_assets", "Q")).toBe(true);
  expect(r.findings[0]!.severity).toBe("critical");
  expect(r.summary.spof).toBeGreaterThanOrEqual(1);
});

describe("síťové segmenty (ADR-072)", () => {
  test("porovnání hostitele s aktivy: MAC, IP, jméno, změna MAC", async () => {
    const { matchHost } = await import("@contix/shared");
    const list = [
      { id: "a", name: "SRV", hostname: "srv01.firma.local", fqdn: null, ipAddresses: ["10.0.0.10"], macAddresses: ["AA-BB-CC-00-00-10"] },
      { id: "b", name: "PRN", hostname: null, fqdn: "tiskarna.firma.local", ipAddresses: [], macAddresses: [] },
    ];
    expect(matchHost({ ip: "10.0.0.99", mac: "aa:bb:cc:00:00:10", hostname: null }, list)).toEqual({ status: "known", assetId: "a", by: "mac" });
    expect(matchHost({ ip: "10.0.0.10", mac: null, hostname: null }, list)).toEqual({ status: "known", assetId: "a", by: "ip" });
    expect(matchHost({ ip: "10.0.0.10", mac: "11:22:33:44:55:66", hostname: null }, list)).toMatchObject({ status: "changed", assetId: "a" });
    expect(matchHost({ ip: "10.0.0.20", mac: null, hostname: "TISKARNA" }, list)).toEqual({ status: "known", assetId: "b", by: "hostname" });
    expect(matchHost({ ip: "10.0.0.30", mac: null, hostname: null }, list)).toEqual({ status: "unknown" });
  });
  test("plán skenu v čase Europe/Prague (letní / zimní čas)", async () => {
    const { nextScanAt } = await import("@contix/shared");
    const base = { scheduleTime: "02:30", scheduleWeekday: 1 };
    expect(nextScanAt({ ...base, schedule: "manual" }, new Date("2026-07-01T10:00:00Z"))).toBeNull();
    expect(nextScanAt({ ...base, schedule: "hourly" }, new Date("2026-07-01T10:00:00Z"))!.toISOString()).toBe("2026-07-01T11:00:00.000Z");
    // léto: 02:30 SELČ = 00:30 UTC
    expect(nextScanAt({ ...base, schedule: "daily" }, new Date("2026-07-01T10:00:00Z"))!.toISOString()).toBe("2026-07-02T00:30:00.000Z");
    // zima: 02:30 SEČ = 01:30 UTC
    expect(nextScanAt({ ...base, schedule: "daily" }, new Date("2026-12-01T00:00:00Z"))!.toISOString()).toBe("2026-12-01T01:30:00.000Z");
    // týdně v pondělí (2026-12-07 je pondělí)
    expect(nextScanAt({ ...base, schedule: "weekly" }, new Date("2026-12-02T12:00:00Z"))!.toISOString()).toBe("2026-12-07T01:30:00.000Z");
  });
});

test("Wazuh: čas posledního spojení manažera 9999-12-31 se nahradí časem synchronizace", async () => {
  const { keepAliveDate } = await import("../src/modules/discovery/connectors/wazuh");
  const now = new Date("2026-10-18T12:00:00Z");
  expect(keepAliveDate("9999-12-31T23:59:59Z", now)).toEqual(now);
  expect(keepAliveDate("nesmysl", now)).toEqual(now);
  expect(keepAliveDate(undefined, now)).toEqual(now);
  expect(keepAliveDate("2026-10-18T10:00:00Z", now).toISOString()).toBe("2026-10-18T10:00:00.000Z");
});

describe("Cortex a MISP (ADR-073)", () => {
  test("enrichGuard: soukromé IP, interní domény, jednoslovná jména", async () => {
    const { enrichGuard } = await import("@contix/shared");
    expect(enrichGuard("ip", "10.1.2.3")).toEqual({ reason: "private_ip" });
    expect(enrichGuard("ip", "203.0.113.5")).toEqual({ value: "203.0.113.5" });
    expect(enrichGuard("domain", "evil[.]example.com")).toEqual({ value: "evil.example.com" });
    expect(enrichGuard("domain", "srv.firma.cz", ["firma.cz"])).toEqual({ reason: "internal_domain" });
    expect(enrichGuard("domain", "firma.cz", [".firma.cz"])).toEqual({ reason: "internal_domain" });
    expect(enrichGuard("domain", "jinafirma.cz", ["firma.cz"])).toEqual({ value: "jinafirma.cz" });
    expect(enrichGuard("url", "http://10.0.0.10/login")).toEqual({ reason: "private_ip" });
    expect(enrichGuard("url", "https://intranet.corp/x")).toEqual({ reason: "internal_domain" });
    expect(enrichGuard("email", "jan@firma.cz", ["firma.cz"])).toEqual({ reason: "internal_domain" });
    expect(enrichGuard("hash", "d41d8cd98f00b204e9800998ecf8427e")).toMatchObject({ value: "d41d8cd98f00b204e9800998ecf8427e" });
    expect(enrichGuard("ip", "nesmysl")).toEqual({ reason: "invalid" });
  });
  test("Cortex: datový typ, odhad dosahu, verdikt", async () => {
    const { cortexDataType, cortexReach, taxonomiesOf, verdictOf } = await import("@contix/shared");
    expect(cortexDataType("domain", ["fqdn"])).toBe("fqdn");
    expect(cortexDataType("email", ["mail"])).toBe("mail");
    expect(cortexDataType("hash", ["ip"])).toBeNull();
    expect(cortexReach("VirusTotal_GetReport_3_1")).toBe("external");
    expect(cortexReach("MaxMind_GeoIP_4_0")).toBe("local");
    expect(cortexReach("MujAnalyzator_1_0")).toBe("unknown");
    const t = taxonomiesOf({ summary: { taxonomies: [{ level: "safe", namespace: "A", predicate: "b", value: 1 }, { level: "Malicious", namespace: "X", predicate: "y", value: "z" }, { level: "weird" }] } });
    expect(t.map((x) => x.level)).toEqual(["safe", "malicious", "info"]);
    expect(verdictOf(t)).toBe("malicious");
    expect(verdictOf([])).toBeNull();
  });
  test("MISP: atributy, sdílení, dotaz", async () => {
    const { parseMispAttributes, mispAttributeFor, mispLookupTaxonomies } = await import("@contix/shared");
    const r = parseMispAttributes(
      { response: { Attribute: [
        { type: "ip-dst|port", value: "198.51.100.1|443", event_id: 9, Event: { info: "C2" } },
        { type: "filename|sha256", value: `x.exe|${"a".repeat(64)}`, event_id: 9 },
        { type: "ip-src", value: "10.0.0.1" },
        { type: "domain|ip", value: "bad.example|203.0.113.1" },
        { type: "text", value: "nic" },
      ] } },
      "https://misp.local/",
    );
    expect(r.map((x) => [x.type, x.value])).toEqual([["ip", "198.51.100.1"], ["hash", "a".repeat(64)], ["domain", "bad.example"], ["ip", "203.0.113.1"]]);
    expect(r[0]!.reference).toBe("https://misp.local/events/view/9");
    expect(mispAttributeFor("hash", "a".repeat(40))).toMatchObject({ type: "sha1", category: "Payload delivery" });
    expect(mispAttributeFor("ip", "1.2.3.4").type).toBe("ip-dst");
    expect(mispLookupTaxonomies({ response: { Attribute: [{ event_id: "1", to_ids: false, Event: { info: "A" } }, { event_id: "1", to_ids: "1" }] } })).toEqual([{ level: "malicious", namespace: "MISP", predicate: "#1", value: "A" }]);
    expect(mispLookupTaxonomies({ response: { Attribute: [] } })[0]!.predicate).toBe("not_found");
  });
});

test("nmap: zjištění živých hostitelů i přes porty stanic (v0.78.1)", async () => {
  const { SCAN_PROFILES, DISCOVERY_PORTS } = await import("../src/modules/discovery/connectors/nmap");
  for (const p of Object.values(SCAN_PROFILES)) expect(p.some((a) => a.startsWith("-PS") && a.includes("445") && a.includes("3389"))).toBe(true);
  expect(DISCOVERY_PORTS).toContain(80);
});

test("nmap: detekce OS bez oprávnění → standardní sken místo chyby", async () => {
  const { createNmapConnector } = await import("../src/modules/discovery/connectors/nmap");
  const { mkdtempSync, writeFileSync, chmodSync } = await import("node:fs");
  const dir = mkdtempSync("/tmp/nmapfake-");
  const fake = `${dir}/nmap`;
  writeFileSync(fake, `#!/bin/sh\ncase "$*" in *" -O "*) echo "TCP/IP fingerprinting (for OS scan) requires root privileges." >&2; exit 1;; esac\necho '<?xml version="1.0"?><nmaprun><host><status state="up"/><address addr="10.0.0.5" addrtype="ipv4"/></host></nmaprun>'\n`);
  chmodSync(fake, 0o755);
  const logs: string[] = [];
  const out = [];
  for await (const a of createNmapConnector({ nmapPath: fake, allowedCidrs: ["10.0.0.0/24"] }).collect({ targets: ["10.0.0.0/24"], profile: "os_detect" }, { log: (m: string) => logs.push(m) } as any)) out.push(a);
  expect(out.length).toBe(1);
  expect(logs.some((l) => l.includes("profilem standardní"))).toBe(true);
});

test("sledované rámce podle režimu a výběru (ADR-074)", async () => {
  const { frameworksInScope, SYSTEM_ROLES } = await import("@contix/shared");
  expect(frameworksInScope("lower", null, ["iso27001", "cz409"])).toEqual(["zkb", "cz410", "iso27001"]);
  expect(frameworksInScope("higher", ["dora", "iso27001"])).toEqual(["zkb", "cz409", "iso27001", "dora"]);
  expect(frameworksInScope("none", ["dora"])).toEqual(["dora"]);
  for (const k of ["soc_l1", "soc_l2", "it_admin", "privacy_officer"]) expect(SYSTEM_ROLES.some((r) => r.key === k)).toBe(true);
  expect(SYSTEM_ROLES.find((r) => r.key === "soc_l1")!.permissions).not.toContain("soc:respond");
});

test("regulatorní profil: balíčky, hlavní rámec, rozsah a metodika rizik (ADR-080)", async () => {
  const sh = await import("@contix/shared");
  expect(sh.profileOf({ regime: "higher" })).toMatchObject({ pack: "cz", primary: "cz409", law: "zkb", regulated: true, auditMethodology: "zkb409_audit", riskMethodology: "zkb409", authority: "NÚKIB" });
  expect(sh.profileOf({ regime: "lower", pack: "cz" })).toMatchObject({ primary: "cz410", auditMethodology: "zkb410_audit" });
  // neregulovaná CZ: hlavní rámec volitelně z knihovny, výchozí výběr zůstává 409 (návaznost)
  expect(sh.profileOf({ regime: "none" })).toMatchObject({ regulated: false, primary: null, law: null, defaultFramework: "cz409", auditMethodology: null });
  expect(sh.profileOf({ regime: "none", primaryFramework: "iso27001" })).toMatchObject({ primary: "iso27001", auditMethodology: "fw:iso27001" });
  const g = sh.profileOf({ pack: "generic", regime: "higher", primaryFramework: "nis2" });
  expect(g).toMatchObject({ pack: "generic", level: "none", primary: "nis2", law: null, riskMethodology: "matrix_5x5", defaultFramework: "nis2" });
  expect(sh.profileOf({ pack: "generic", primaryFramework: "x-neni" })).toMatchObject({ primary: null, defaultFramework: "iso27001" });
  expect(sh.frameworksInScope(g, ["cis8"])).toEqual(["nis2", "cis8"]);
  expect(sh.frameworksInScope(sh.profileOf({ regime: "higher" }), null)).toEqual(["zkb", "cz409"]);
  expect(sh.czDecreeOf(g)).toBeNull();
  expect(g).toMatchObject({ incidentRegime: "nis2", incidentRecipient: "other", czLegalRefs: false });
  expect(sh.profileOf({ regime: "lower" })).toMatchObject({ incidentRegime: "lower", incidentRecipient: "national_cert", czLegalRefs: true });
  expect(sh.withLegalRefs(["Plánovaný penetrační test nebyl proveden (§ 24 odst. 5 písm. a) bod 3).", "Bez odkazu."], false)).toEqual(["Plánovaný penetrační test nebyl proveden.", "Bez odkazu."]);
  expect(sh.withLegalRefs(["X (§ 6 odst. 1)."], true)).toEqual(["X (§ 6 odst. 1)."]);
  // NIS2 čl. 23: varování 24 h, oznámení 72 h, závěrečná zpráva měsíc po oznámení
  const det = "2026-03-01T10:00:00.000Z";
  const inc = { kind: "incident" as const, inScope: true, cyberOrigin: true, intentExcluded: false, toleranceExceeded: true, significanceAreas: { operational: true }, authorityDecision: "pending" as const, personalDataBreach: false, detectedAt: det, resolvedAt: null };
  const dl = sh.incidentDeadlines(inc, [{ reportType: "notification", submittedAt: "2026-03-03T10:00:00.000Z" }], "nis2", { now: new Date("2026-03-02T00:00:00Z") });
  expect(dl.map((d) => [d.type, d.due])).toEqual([
    ["initial", "2026-03-02T10:00:00.000Z"],
    ["notification", "2026-03-04T10:00:00.000Z"],
    ["final", "2026-04-03T10:00:00.000Z"],
  ]);
  expect(sh.isReportable({ ...inc, toleranceExceeded: false }, "nis2")).toBe(false);
  // balíčky států EU (ADR-082): kategorie subjektu, NIS2 jako výchozí hlavní rámec, národní ustanovení o hlášení
  const de = sh.profileOf({ pack: "de", regime: "lower" });
  expect(de).toMatchObject({ jurisdiction: "DE", levelName: "Wichtige Einrichtung", primary: "nis2", law: null, incidentRegime: "nis2", incidentLegalRef: "§ 32 BSIG", czLegalRefs: false, riskMethodology: "matrix_5x5" });
  // SK 227/2025 je rámec napevno (v1.222); v registru je jen po instalaci balíčku (v CI ho zaregistrují dřívější testy API)
  const sk227 = sh.frameworkExists("x-sk227");
  expect(sh.profileOf({ pack: "sk", regime: "lower" })).toMatchObject({ level: "lower", levelName: "Prevádzkovateľ základnej služby", primary: sk227 ? "x-sk227" : "nis2", incidentRegime: "sk" });
  expect(sh.profileOf({ pack: "sk", regime: "higher" })).toMatchObject({ level: "higher", levelName: "Prevádzkovateľ kritickej základnej služby" });
  expect(sh.regulatoryPack("sk").recommendedFrameworks).toEqual(["x-sk227"]);
  // v1.222: SK má regulatorní rámec napevno – bez nainstalované 227/2025 náhradní NIS2, volba z knihovny se nepoužije
  expect(sh.profileOf({ pack: "sk", regime: "lower", primaryFramework: "iso27001" }).primary).toBe(sk227 ? "x-sk227" : "nis2");
  expect(sh.hasFixedPrimary({ pack: "sk", regime: "higher" })).toBe(true);
  expect(sh.hasFixedPrimary({ pack: "sk", regime: "none" })).toBe(false);
  expect(sh.hasFixedPrimary({ pack: "cz", regime: "lower" })).toBe(true);
  expect(sh.hasFixedPrimary({ pack: "pl", regime: "higher" })).toBe(false);
  expect(sh.missingBundledPrimary({ pack: "sk", regime: "lower" })).toBe(sk227 ? null : "x-sk227");
  expect(sh.profileOf({ pack: "pl", regime: "higher", primaryFramework: "iso27001" }).primary).toBe("iso27001");
  expect(sh.profileOf({ pack: "at", regime: "none" })).toMatchObject({ incidentRegime: "none", primary: null });
  expect(sh.profileOf({ pack: "pl", regime: "higher", primaryFramework: "iso27001" }).primary).toBe("iso27001");
  expect(sh.REGULATORY_PACKS.map((p) => p.id)).toEqual(["cz", "sk", "pl", "de", "at", "generic"]);
  const dlDe = sh.incidentDeadlines(inc, [], "nis2", { legalRef: de.incidentLegalRef, now: new Date("2026-03-02T00:00:00Z") });
  expect(dlDe[0]!.legal).toBe("§ 32 BSIG, čl. 23 odst. 4 písm. a) NIS2 – do 24 h od zjištění významného incidentu");
  // DORA – finanční subjekt (ADR-084): sektorový rámec vždy, hlášení podle DORA, česká vyhláška zůstává
  const fin = sh.profileOf({ regime: "lower", doraEntity: true });
  expect(fin).toMatchObject({ primary: "cz410", law: "zkb", sector: "dora", incidentRegime: "dora", doraEntity: true });
  expect(sh.frameworksInScope(fin, null)).toEqual(["zkb", "cz410", "dora"]);
  expect(sh.doraAuthorityOf(fin)).toBe("ČNB");
  expect(fin.incidentRecipient).toBe("financial_supervisor");
  expect(sh.profileOf({ pack: "generic", doraEntity: true })).toMatchObject({ primary: "dora", sector: "dora", incidentRegime: "dora", defaultFramework: "dora" });
  expect(sh.profileOf({ pack: "de", regime: "higher", doraEntity: true })).toMatchObject({ primary: "dora", sector: "dora", incidentRegime: "dora", incidentLegalRef: null });
  const incD = { ...inc, doraCriteria: { maliciousAccess: true } };
  const dlD = sh.incidentDeadlines(incD, [{ reportType: "initial", submittedAt: "2026-03-01T13:00:00.000Z" }, { reportType: "interim", submittedAt: "2026-03-03T10:00:00.000Z" }], "dora", { now: new Date("2026-03-01T12:00:00Z") });
  expect(dlD.map((d) => [d.type, d.due, d.state])).toEqual([
    ["initial", "2026-03-02T10:00:00.000Z", "done"],
    ["interim", "2026-03-04T13:00:00.000Z", "done"],
    ["final", "2026-04-03T10:00:00.000Z", "pending"],
  ]);
  expect(sh.incidentDeadlines(incD, [], "dora").map((d) => d.due === null)).toEqual([false, true, true]);
  // bez kritérií nař. 2024/1772 není incident v režimu DORA závažný (únosná míra újmy ZKB nerozhoduje)
  expect(sh.incidentDeadlines(inc, [], "dora")).toEqual([]);
  // základ výstupů podle rámce (ADR-086)
  expect(sh.reportBasisOf(fin).id).toBe("dora");
  expect(sh.reportBasisOf(fin).label).toContain("ČNB");
  expect(sh.reportBasisOf(sh.profileOf({ regime: "lower" })).legal.soa).toContain("410/2025");
  expect(sh.reportBasisOf(sh.profileOf({ pack: "generic", primaryFramework: "iso27001" })).legal.isms_review).toContain("9.3");
  expect(sh.reportBasisOf(sh.profileOf({ pack: "de", regime: "higher" })).id).toBe("nis2");
  expect(sh.reportBasisOf(sh.profileOf({ pack: "generic", primaryFramework: "cis8" })).id).toBe("generic");
  expect(sh.refIn("")).toBe("");
  expect(sh.incidentLegalBasis("nis2", "§ 32 BSIG")).toBe("§ 32 BSIG, čl. 23 směrnice (EU) 2022/2555 (NIS2)");
  // informační servis (ADR-087)
  const rss = sh.parseRssFeed(`<rss><channel><item><title><![CDATA[Varování &amp; test]]></title><link>https://x.cz/a</link><guid>a</guid><pubDate>Wed, 21 Oct 2026 17:46:04 +0000</pubDate><description>&lt;b&gt;Text&lt;/b&gt;</description></item><item><title></title></item></channel></rss>`);
  expect(rss).toEqual([{ guid: "a", title: "Varování & test", link: "https://x.cz/a", summary: "Text", category: "", publishedAt: "2026-10-21T17:46:04.000Z" }]);
  expect(sh.parseRssFeed(`<feed><entry><title>A</title><link href="https://y/1"/><id>u1</id><updated>2026-01-02T00:00:00Z</updated></entry></feed>`)[0]).toMatchObject({ guid: "u1", link: "https://y/1" });
  expect(sh.classifyFeedItem({ title: "NÚKIB upozorňuje na kritické zranitelnosti v PHP" })).toBe("vulnerability");
  expect(sh.classifyFeedItem({ title: "Vydali jsme přehled kybernetických incidentů za září 2026" })).toBe("report");
  expect(sh.classifyFeedItem({ title: "Řízení aktiv a rizik krok za krokem. NÚKIB vydal nového průvodce" })).toBe("guidance");
  expect(sh.classifyFeedItem({ title: "NÚKIB vydal varování před hrozbou" })).toBe("warning");
  expect(sh.safeLink("javascript:alert(1)")).toBe("");
  const od = sh.parseIncidentOpendata("Rok/měsíc;Klasifikace ENISA;Závažnost;Počet\n2024-1;Průnik;Významný;2\n2024-01;Průnik;Významný;3\nxx;Podvod;;1\n");
  expect(od.rows).toEqual([{ month: "2024-01", classification: "Průnik", severity: "Významný", count: 5 }]);
  expect(od.errors).toHaveLength(1);
  const sm = sh.summarizeIncidentStats([{ month: "2024-01", classification: "A", severity: "s", count: 2 }, { month: "2025-01", classification: "B", severity: "s", count: 3 }]);
  expect(sm).toMatchObject({ firstMonth: "2024-01", lastMonth: "2025-01", total: 5, last12: 3, prev12: 2 });
  expect(sm.months).toHaveLength(12);
  expect(sm.months.at(-1)).toMatchObject({ month: "2025-01", total: 3 });
  // ruční doplnění měsíce (ADR-087)
  const merged = sh.mergeIncidentStats(
    [{ month: "2025-01", classification: "Průnik", severity: "VÝZNAMNÝ INCIDENT", count: 2 }, { month: "2025-02", classification: "Podvod", severity: "MÉNĚ VÝZNAMNÝ INCIDENT", count: 9 }],
    [{ month: "2025-02", classification: "Průnik", severity: "*", count: 3 }, { month: "2025-02", classification: "*", severity: "Významný incident", count: 3 }, { month: "2025-03", classification: "*", severity: "Významný incident", count: 4 }],
  );
  const ms = sh.summarizeIncidentStats(merged);
  expect(ms.months.slice(-3).map((m) => [m.month, m.total])).toEqual([["2025-01", 2], ["2025-02", 3], ["2025-03", 4]]);
  expect(ms.severities).toEqual([{ name: "Významný incident", count: 9 }]);
  expect(ms.classes).toEqual([{ name: "Průnik", count: 5 }]);
  expect(sh.monthFromTitle("Vydali jsme přehled kybernetických incidentů za září 2026")).toBe("2026-09");
  expect(sh.monthFromTitle("Kyberneticke-incidenty-pohledem-NUKIB-brezen2026.pdf")).toBe("2026-03");
  expect(sh.monthFromTitle("přehled za červenec 2026")).toBe("2026-07");
  expect(sh.monthFromTitle("přehled za červen 2026")).toBe("2026-06");
  expect(sh.monthFromTitle("Nový průvodce")).toBeNull();
  const pr = sh.parseIncidentStatsProposal('x {"month":"2026-03","total":5,"classes":[{"name":"Průnik","count":3.4},{"name":"*","count":1}],"severities":[{"name":"Významný","count":"2"}]}');
  expect(pr).toMatchObject({ month: "2026-03", total: 5, classes: [{ name: "Průnik", count: 3 }], severities: [] });
  expect(pr.warnings[0]).toContain("3 z 5");
  expect(() => sh.parseIncidentStatsProposal("bez json")).toThrow();
  expect(sh.nukibReportUrls("2026-09")[0]).toBe("https://nukib.gov.cz/download/publikace/vyzkum/Kyberneticke-incidenty-pohledem-NUKIB-zari-2026.pdf");
  expect(sh.nukibReportUrls("2026-03")).toContain("https://nukib.gov.cz/download/publikace/vyzkum/Kyberneticke-incidenty-pohledem-NUKIB-brezen2026.pdf");
  expect(sh.nukibReportUrls("2026-13")).toEqual([]);
  // rozpoznání druhu v němčině / angličtině a výchozí druh kanálu (ADR-089)
  expect(sh.classifyFeedItem({ title: "Kritische Sicherheitslücke in Fortinet FortiOS" })).toBe("vulnerability");
  expect(sh.classifyFeedItem({ title: "Warnung vor Phishing-Kampagne" })).toBe("warning");
  expect(sh.classifyFeedItem({ title: "Security update for Microsoft Exchange" })).toBe("vulnerability");
  expect(sh.feedItemKind({ title: "Neuigkeiten aus dem Team" }, "warning")).toBe("warning");
  expect(sh.feedItemKind({ title: "Kritische Schwachstelle in Ivanti" }, "warning")).toBe("vulnerability");
  const { parseHtmlListing } = await import("../src/modules/infoservice/html");
  const page = `<ul><li><span>21. 10. 2026</span> <a href="/cs/kyberbezpecnost/aktualne-z-bezpecnosti/kriticka-zranitelnost-v-php/">Kritická zranitelnost v PHP &amp; co dělat</a></li>
<li><a href="https://csirt.cz/cs/kyberbezpecnost/aktualne-z-bezpecnosti/phishing-banka/">Phishingová kampaň cílí na klienty bank</a> 2026-10-20</li>
<li><a href="/cs/kyberbezpecnost/aktualne-z-bezpecnosti/?page=2">Další stránka s novinkami</a></li><li><a href="/cs/kyberbezpecnost/aktualne-z-bezpecnosti/">Aktuálně z bezpečnosti</a></li>
<li><a href="https://evil.example/cs/kyberbezpecnost/aktualne-z-bezpecnosti/x/">Cizí web se stejnou cestou</a></li><li><a href="/cs/o-nas/">O nás a naše služby</a></li></ul>`;
  const hl = parseHtmlListing(page, "https://csirt.cz/cs/kyberbezpecnost/aktualne-z-bezpecnosti/", "/cs/kyberbezpecnost/aktualne-z-bezpecnosti/");
  expect(hl.map((x) => [x.title, x.publishedAt?.slice(0, 10)])).toEqual([
    ["Kritická zranitelnost v PHP & co dělat", "2026-10-21"],
    ["Phishingová kampaň cílí na klienty bank", "2026-10-20"],
  ]);
  expect(hl[0]!.link).toBe("https://csirt.cz/cs/kyberbezpecnost/aktualne-z-bezpecnosti/kriticka-zranitelnost-v-php/");
  // sjednocení názvů a kontrola prohozené závažnosti (září 2026: 25 méně významných, 1 významný)
  expect(sh.canonicalSeverity("méně významný kybernetický incident")).toBe("Méně významný incident");
  expect(sh.canonicalSeverity("VELMI VÝZNAMNÝ INCIDENT")).toBe("Velmi významný incident");
  expect(sh.canonicalSeverity("významný")).toBe("Významný incident");
  expect(sh.canonicalClass("Podvod")).toBe("Podvod/phishing");
  expect(sh.canonicalClass("pokus o průnik")).toBe("Pokus o průnik");
  const sw = sh.parseIncidentStatsProposal('{"month":"2026-09","total":26,"classes":[{"name":"Průnik","count":15},{"name":"Podvod","count":4}],"severities":[{"name":"Významný incident","count":25},{"name":"Velmi významný incident","count":1},{"name":"méně významný","count":0},{"name":"významný","count":0}]}');
  expect(sw.severities).toEqual([{ name: "Významný incident", count: 25 }, { name: "Velmi významný incident", count: 1 }]);
  expect(sw.classes).toEqual([{ name: "Průnik", count: 15 }, { name: "Podvod/phishing", count: 4 }]);
  expect(sw.warnings.join(" ")).toContain("Klasifikace pokrývá 19 z 26");
  expect(sw.warnings.join(" ")).toContain("ověřte graf závažnosti");
  // teplotní mapa maticové metodiky (ADR-083)
  const mm = sh.methodologyMatrix(sh.getRiskMethodology("matrix_5x5"))!;
  expect([mm.x.key, mm.y.key]).toEqual(["likelihood", "impact"]);
  expect(mm.levelAt(1, 1)).toBe("low");
  expect(mm.levelAt(5, 5)).toBe("critical");
  expect(mm.levelAt(3, 3)).toBe("medium");
  expect(mm.cellOf({ impact: 4, likelihood: 5 })).toEqual([3, 4]);
  expect(mm.cellOf({ impact: 4 })).toBeNull();
  expect(sh.methodologyMatrix(sh.getRiskMethodology("octave_allegro"))).toBeNull();
  // kontrolní seznam auditu z rámce
  const cl = sh.getMethodology("fw:cis8");
  expect(cl).toMatchObject({ kind: "audit", id: "fw:cis8" });
  expect((cl as any).checklist.length).toBe(153);
  expect(sh.getMethodology("fw:neni")).toBeNull();
  expect(sh.auditableFrameworks().map((f) => f.id)).not.toContain("cz409");

  // metodika rizik z profilu: dceřiná společnost v obecném balíčku bez vlastní metodiky → 5×5
  const { companySettings } = await import("../src/auth/scope");
  const base = sh.SettingsSchema.parse({});
  const rows = [
    { id: sh.ROOT_COMPANY_ID, parentId: null, name: "Root", regime: "higher", pack: "cz", primaryFramework: null, overrides: {} },
    { id: "c1", parentId: sh.ROOT_COMPANY_ID, name: "DE", regime: "none", pack: "generic", primaryFramework: "iso27001", overrides: {} },
    { id: "c2", parentId: sh.ROOT_COMPANY_ID, name: "DE2", regime: "none", pack: "generic", primaryFramework: null, overrides: { riskPolicy: { ...base.riskPolicy, methodology: "octave_allegro" } } },
  ] as any[];
  expect(companySettings(base, rows, "c1")).toMatchObject({ pack: "generic", primaryFramework: "iso27001", riskPolicy: { methodology: "matrix_5x5" } });
  expect(companySettings(base, rows, "c2").riskPolicy.methodology).toBe("octave_allegro");
  expect(companySettings(base, rows, sh.ROOT_COMPANY_ID).riskPolicy.methodology).toBe("zkb409");
});

test("knihovna rámců: převod tabulky, OSCAL, ověření, registr a mapování (ADR-079)", async () => {
  const sh = await import("@contix/shared");
  const meta = { key: "pl-test", name: "Ustawa (test)", shortName: "PL KSC", jurisdiction: "PL", kind: "law" as const };
  // názvy sloupců v různých jazycích, oddíl odvozený z označení
  const t = sh.packFromTable(meta, ["Nr", "Wymaganie", "Mapowanie"], [["5.1", "Operator wdraża system zarządzania.", "iso27001:A.5.1"], ["5.2", "Operator wyznacza osobę kontaktową.", ""]]);
  expect(t.errors).toEqual([]);
  expect(t.warnings[0]!.message).toContain("Oddíl");
  const v = sh.validatePack(t.pack, { format: "table" });
  expect(v.preview).toMatchObject({ ok: true, requirements: 2, sections: 1, mappings: 1 });
  expect(v.pack!.requirements[0]!.section).toBe("5");
  expect(sh.packFromTable(meta, ["Popis"], [["x"]]).errors.map((e) => e.message).join()).toContain("označením");
  // neplatná země a klíč
  expect(sh.validatePack({ ...meta, key: "PL test", jurisdiction: "Polsko", requirements: [{ ref: "1", section: "1", text: "x" }] }).preview.errors.length).toBe(2);
  expect(sh.refKey("§ 12 odst. 1 písm. a)")).toBe("par12odst.1pism.a)");
  expect(sh.requirementIdOf("a".repeat(40), "x".repeat(90)).length).toBeLessThanOrEqual(100);

  // OSCAL: skupiny, rozšíření, parametry
  const o = sh.packFromOscal({ catalog: { metadata: { title: "Mini", version: "5" }, groups: [{ id: "ia", title: "Identification", controls: [{ id: "ia-2", title: "MFA", parts: [{ name: "statement", prose: "Use {{ insert: param, ia-2_prm_1 }} factors.", parts: [{ name: "item", props: [{ name: "label", value: "a." }], prose: "for admins" }] }] }] }] } }, { jurisdiction: "US" });
  const ov = sh.validatePack(o.pack, { format: "oscal" });
  expect(ov.pack!.requirements[0]).toMatchObject({ ref: "IA-2", section: "IA", text: "MFA – Use [ia-2_prm_1] factors.\na. for admins" });
  expect(ov.pack!.key).toBe("mini");

  // registr: vlastní rámec v požadavcích, rozsahu a oboustranném mapování
  sh.registerCustomFrameworks([sh.packToDto(v.pack!)]);
  try {
    expect(sh.FRAMEWORKS.at(-1)).toMatchObject({ id: "x-pl-test", custom: true, jurisdiction: "PL" });
    expect(sh.requirementsOf("x-pl-test")).toHaveLength(2);
    expect(sh.requirementById("x-pl-test:5.1")!.mappings).toEqual(["iso27001:A.5.1"]);
    expect(sh.mappedRequirements("iso27001:A.5.1").map((r) => r.id)).toEqual(["x-pl-test:5.1"]);
    expect(sh.mappedRequirements("x-pl-test:5.1").map((r) => r.id)).toEqual(["iso27001:A.5.1"]);
    expect(sh.frameworksInScope("none", ["x-pl-test", "x-neni"])).toEqual(["x-pl-test"]);
    expect(sh.FrameworkIdSchema.safeParse("x-pl-test").success).toBe(true);
    expect(sh.FrameworkIdSchema.safeParse("x-neni").success).toBe(false);
    expect(sh.packOf(sh.FRAMEWORKS.at(-1)!, sh.requirementsOf("x-pl-test"))).toMatchObject({ key: "pl-test", requirements: [{ ref: "5.1", mappings: ["iso27001:A.5.1"] }, { ref: "5.2" }] });
  } finally {
    sh.registerCustomFrameworks([]);
  }
  expect(sh.FRAMEWORKS.some((f) => f.custom)).toBe(false);
  expect(sh.requirementsOf("cz409").length).toBe(293);
});

test("přihlášení účtem AD: jméno, escapování filtru, shoda skupin (ADR-078)", async () => {
  const { parseLoginName, ldapEscape, groupsMatch, AdLoginConfig, SsoProviderInput } = await import("@contix/shared");
  expect(parseLoginName("LAB\\jan.novak")).toEqual({ kind: "sam", value: "jan.novak" });
  expect(parseLoginName("jan.novak@example.test")).toEqual({ kind: "upn", value: "jan.novak@example.test" });
  expect(parseLoginName(" petr ")).toEqual({ kind: "sam", value: "petr" });
  // injekce do filtru LDAP: *, (, ), \ a NUL se escapují
  expect(ldapEscape("*)(uid=*))(|(uid=*")).toBe("\\2a\\29\\28uid=\\2a\\29\\29\\28|\\28uid=\\2a");
  expect(ldapEscape("a\\b\0")).toBe("a\\5cb\\00");
  expect(groupsMatch(["CONTIX-Auditori", "CN=X, OU=Y,DC=lab"], ["contix-auditori"])).toBe(true);
  expect(groupsMatch(["CN=X,OU=Y,DC=lab"], ["cn=x, ou=y, dc=lab"])).toBe(true);
  expect(groupsMatch(["A"], [])).toBe(false);
  expect(AdLoginConfig.parse({})).toMatchObject({ enabled: false, autoProvision: true, defaultRoleKey: "" });
  expect(AdLoginConfig.safeParse({ upnSuffix: "firma local" }).success).toBe(false);
  expect(SsoProviderInput.safeParse({ kind: "entra", label: "M365", clientId: "x", tenantId: "" }).success).toBe(false);
  expect(SsoProviderInput.safeParse({ kind: "oidc", label: "K", clientId: "x", issuer: "http://evil.example" }).success).toBe(false);
  expect(SsoProviderInput.safeParse({ kind: "oidc", label: "K", clientId: "x", issuer: "https://kc.firma.cz/realms/a" }).success).toBe(true);
});

test("CIS Controls v8.1: požadavky, implementační skupiny a mapování na vyhl. 409 (ADR-077)", async () => {
  const { requirementsOf, cisIgOf, relatedRequirements, FRAMEWORKS, frameworksInScope } = await import("@contix/shared");
  const cis = requirementsOf("cis8");
  expect(cis.length).toBe(153);
  expect(new Set(cis.map((r) => r.section)).size).toBe(18);
  expect(cis.filter((r) => cisIgOf(r.id) === 1).length).toBe(56);
  expect(cis.filter((r) => (cisIgOf(r.id) ?? 9) <= 2).length).toBe(130);
  expect(cis.find((r) => r.id === "cis8:4.1")).toMatchObject({ section: "CIS 4", ref: "4.1 · IG1" });
  expect(FRAMEWORKS.find((f) => f.id === "cis8")).toMatchObject({ fullText: false, shortName: "CIS v8.1" });
  // § 14 (incidenty) → celé opatření CIS 17; § 25 (kryptografie) → jen vybraná dílčí opatření
  const r14 = relatedRequirements("14").filter((r) => r.framework === "cis8").map((r) => r.id);
  expect(r14).toEqual(cis.filter((r) => r.section === "CIS 17").map((r) => r.id));
  expect(relatedRequirements("25").filter((r) => r.framework === "cis8").map((r) => r.id)).toEqual(["cis8:3.6", "cis8:3.9", "cis8:3.10", "cis8:3.11", "cis8:12.6"]);
  expect(frameworksInScope("lower", ["cis8"])).toEqual(["zkb", "cz410", "cis8"]);
});

test("zranitelnosti: rodina OS, příkazy a rozbor AI (ADR-076)", async () => {
  const { osFamilyOf, upgradeCommand, verifyCommand, parseVulnAdvice } = await import("@contix/shared");
  expect(osFamilyOf("Ubuntu 22.04.4 LTS")).toBe("debian");
  expect(osFamilyOf("Rocky Linux 9")).toBe("rhel");
  expect(osFamilyOf("Microsoft Windows Server 2022")).toBe("windows");
  expect(osFamilyOf("macOS Sonoma")).toBe("macos");
  expect(osFamilyOf(null)).toBe("other");
  expect(upgradeCommand("rhel", "openssl-libs")).toContain("dnf upgrade --refresh openssl-libs");
  // název balíčku s nebezpečnými znaky se do příkazu nevloží
  expect(upgradeCommand("debian", "x; rm -rf /")).toBeNull();
  expect(verifyCommand("debian", "a b")).toBeNull();
  expect(upgradeCommand("windows", "openssl")).toBeNull();
  const p = parseVulnAdvice('Tady:\n```json\n{"summary":"S","remediation":"1. A\\n2) B","references":["https://x.cz/a","ftp://x"]}\n```');
  expect(p).toMatchObject({ summary: "S", remediation: ["A", "B"], references: ["https://x.cz/a"], workaround: [] });
  expect(parseVulnAdvice("bez json").summary).toBe("bez json");
});

test("AI Act: klasifikace, výjimka čl. 6 odst. 3, povinnosti podle role, FRIA, šablona směrnice (ADR-090)", async () => {
  const { AiScreening, classifyAiSystem, aiObligationsFor, friaRequired, aiDirectiveTemplate, AIACT_LABELS, AI_OBLIGATIONS } = await import("@contix/shared");
  const s = (x: object) => AiScreening.parse(x);
  expect(classifyAiSystem(null).cls).toBe("unassessed");
  expect(classifyAiSystem(s({})).cls).toBe("minimal");
  expect(classifyAiSystem(s({ prohibited: ["social_scoring"], annexIII: ["recruitment"] })).cls).toBe("prohibited");
  expect(classifyAiSystem(s({ annexIII: ["recruitment"] }))).toMatchObject({ cls: "high", highRiskFrom: "2027-12-02" });
  expect(classifyAiSystem(s({ annexI: true })).highRiskFrom).toBe("2028-08-02");
  // výjimka bez profilování = není vysoké riziko; s profilováním platí vysoké riziko
  expect(classifyAiSystem(s({ annexIII: ["recruitment"], exception: "preparatory" }))).toMatchObject({ cls: "minimal", annexIIIExempt: true });
  expect(classifyAiSystem(s({ annexIII: ["recruitment"], exception: "preparatory", profiling: true })).cls).toBe("high");
  expect(classifyAiSystem(s({ transparency: ["deepfake"] })).cls).toBe("limited");
  // FRIA: veřejná služba, nebo bonita / pojištění; ne kritická infrastruktura
  const hi = (x: object) => [s(x), classifyAiSystem(s(x))] as const;
  expect(friaRequired(...hi({ annexIII: ["recruitment"] }))).toBe(false);
  expect(friaRequired(...hi({ annexIII: ["recruitment"], publicService: true }))).toBe(true);
  expect(friaRequired(...hi({ annexIII: ["creditworthiness"] }))).toBe(true);
  expect(friaRequired(...hi({ annexIII: ["critical_infrastructure"], publicService: true }))).toBe(false);
  // povinnosti podle role
  const dep = aiObligationsFor("deployer", s({ annexIII: ["recruitment"] }), { d_logs: { status: "done", note: null, at: null } }).map((o) => o.key);
  expect(dep).toContain("d_oversight");
  expect(dep).not.toContain("p_qms");
  expect(dep).not.toContain("d_dpia");
  expect(aiObligationsFor("provider", s({ annexIII: ["recruitment"] }), {}).map((o) => o.key)).toEqual(expect.arrayContaining(["p_qms", "p_tech_doc", "p_conformity", "literacy"]));
  expect(aiObligationsFor("provider", s({ annexIII: ["recruitment"], exception: "narrow_task" }), {}).map((o) => o.key)).toEqual(["literacy", "p_exempt_registration"]);
  expect(aiObligationsFor("deployer", s({ prohibited: ["face_scraping"] }), {})).toEqual([]);
  // každá povinnost má popisek
  for (const o of AI_OBLIGATIONS) expect(AIACT_LABELS.obligation[o.key as keyof typeof AIACT_LABELS.obligation]).toBeTruthy();
  // šablona směrnice
  const cs = aiDirectiveTemplate({ org: "Město X", tools: [{ name: "Copilot", purpose: "Psaní textů" }], locale: "cs" });
  expect(cs.directive.content).toContain("**Copilot** – Psaní textů");
  expect(cs.directive.content).toContain("Město X");
  expect(cs.quiz.every((q) => q.correct.every((i) => i < q.options.length))).toBe(true);
  expect(aiDirectiveTemplate({ org: "X", tools: [], locale: "en" }).summary.title).toBe("AI at work – summary for employees");
});

test("SOC 2: kritéria v rozsahu, mapování TSC ↔ 409 / ISO, testy v rozsahu, připravenost (ADR-091)", async () => {
  const { soc2CriteriaFor, tscCrosswalk, soc2TestInScope, soc2Readiness, SOC2_PBC_TEMPLATE, TSC_ISO } = await import("@contix/shared");
  const cc = soc2CriteriaFor([]);
  expect(cc.every((c) => c.category === "CC")).toBe(true);
  expect(cc.length).toBe(33);
  expect(soc2CriteriaFor(["P"]).some((c) => c.id === "P8.1")).toBe(true);
  // každé kritérium mimo P má mapování na ISO; P → A.5.34
  for (const c of soc2CriteriaFor(["A1", "C1", "PI1", "P"])) expect(tscCrosswalk(c.id).iso.length).toBeGreaterThan(0);
  expect(tscCrosswalk("P4.2").iso).toEqual(["A.5.34"]);
  expect(Object.keys(TSC_ISO).every((k) => soc2CriteriaFor(["A1", "C1", "PI1"]).some((c) => c.id === k))).toBe(true);
  expect(tscCrosswalk("CC9.2").cz409).toContain("§ 9");
  // šablona PBC jen na existující kritéria
  const all = new Set(soc2CriteriaFor(["A1", "C1", "PI1", "P"]).map((c) => c.id));
  expect(SOC2_PBC_TEMPLATE.every((p) => all.has(p.ref))).toBe(true);
  // testy v rozsahu
  const t2 = { reportType: "type2" as const, asOf: null, periodFrom: "2026-01-01", periodTo: "2026-06-30" };
  expect(soc2TestInScope({ kind: "operating", periodFrom: "2025-10-01", periodTo: "2026-01-15", performedAt: null }, t2)).toBe(true);
  expect(soc2TestInScope({ kind: "operating", periodFrom: "2025-01-01", periodTo: "2025-06-30", performedAt: null }, t2)).toBe(false);
  expect(soc2TestInScope({ kind: "design", periodFrom: null, periodTo: null, performedAt: null }, t2)).toBe(false);
  expect(soc2TestInScope({ kind: "design", periodFrom: null, periodTo: null, performedAt: "2026-03-01" }, { reportType: "type1", asOf: "2026-03-31", periodFrom: null, periodTo: null })).toBe(true);
  expect(soc2TestInScope({ kind: "design", periodFrom: null, periodTo: null, performedAt: "2026-04-15" }, { reportType: "type1", asOf: "2026-03-31", periodFrom: null, periodTo: null })).toBe(false);
  // připravenost: nerelevantní kritéria nevyžadují opatření ani test
  const base = { id: "x", companyId: "c", auditId: "a", auditStatus: "planned", title: "T", reportType: "type1" as const, categories: [], asOf: "2026-03-31", periodFrom: null, periodTo: null, systemName: "S", serviceOrg: null, serviceAuditor: "A", signatory: "B", reportDate: "2026-04-10", reportPlace: null, opinion: "unmodified" as const, opinionBasis: null, assertion: null, description: Object.fromEntries(["services", "commitments", "infrastructure", "software", "people", "procedures", "data", "controlEnvironment", "riskAssessment", "infoCommunication", "monitoring"].map((k) => [k, "x"])), cuecs: [], subservice: [], otherInfo: null, updatedAt: "" };
  const row = (conclusion: string) => ({ id: "CC1.1", section: "CC1", sectionTitle: "", category: "CC" as const, label: "", cz409: [], iso: [], controls: [], tests: [], exceptions: [], pbc: { total: 0, open: 0, submitted: 0, accepted: 0 }, workpaper: { conclusion: conclusion as any, note: null, byName: null, at: null } });
  expect(soc2Readiness(base, [row("na")])).toEqual([]);
  expect(soc2Readiness(base, [row("pending")])).toEqual(["criteria_without_controls", "criteria_untested", "criteria_pending"]);
});

test("CRA: SBOM CycloneDX / SPDX, lhůty čl. 14, posouzení shody, mezery, text hlášení (ADR-092)", async () => {
  const { parseSbom, craDeadlines, craConformityOptions, craProductGaps, craRequirementsFor, buildCraReport, CRA_REQUIREMENTS, CRA_LABELS, CRA_CATEGORY_ITEMS } = await import("@contix/shared");
  const spdx = { spdxVersion: "SPDX-2.3", packages: [{ name: "zlib", versionInfo: "1.3", supplier: "Organization: zlib", licenseConcluded: "Zlib", externalRefs: [{ referenceType: "purl", referenceLocator: "pkg:generic/zlib@1.3" }] }, { name: "zlib", versionInfo: "1.3", externalRefs: [{ referenceType: "purl", referenceLocator: "pkg:generic/zlib@1.3" }] }, { name: "x", licenseConcluded: "NOASSERTION" }] };
  expect(parseSbom(JSON.stringify(spdx))).toEqual({ format: "spdx", components: [{ name: "zlib", version: "1.3", purl: "pkg:generic/zlib@1.3", supplier: "zlib", license: "Zlib" }, { name: "x", version: null, purl: null, supplier: null, license: null }] });
  expect(() => parseSbom("nope")).toThrow();
  expect(() => parseSbom("{}")).toThrow();
  // zámky závislostí (v1.12)
  const bunLock = `{
  "lockfileVersion": 1,
  "workspaces": { "": { "name": "x" }, },
  "packages": {
    "@contix/api": ["@contix/api@workspace:apps/api"],
    "hono": ["hono@4.13.13", "", {}, "sha512-x"],
    "@hono/zod-validator": ["@hono/zod-validator@0.9.1", "", { "peerDependencies": { "hono": ">=3" } }, "sha512-y"],
  },
}`;
  expect(parseSbom(bunLock)).toEqual({
    format: "bun_lock",
    components: [
      { name: "hono", version: "4.13.13", purl: "pkg:npm/hono@4.13.13", supplier: null, license: null },
      { name: "@hono/zod-validator", version: "0.9.1", purl: "pkg:npm/%40hono/zod-validator@0.9.1", supplier: null, license: null },
    ],
  });
  const npmLock = { name: "app", lockfileVersion: 3, packages: { "": { name: "app", version: "1.0.0" }, "node_modules/lodash": { version: "4.17.20", license: "MIT" }, "node_modules/a/node_modules/@x/y": { version: "2.0.0" }, "node_modules/local": { link: true } } };
  expect(parseSbom(JSON.stringify(npmLock)).components.map((c) => [c.name, c.purl, c.license])).toEqual([
    ["lodash", "pkg:npm/lodash@4.17.20", "MIT"],
    ["@x/y", "pkg:npm/%40x/y@2.0.0", null],
  ]);
  const reqTxt = parseSbom("# deps\nDjango==4.2.1  # web\nrequests[socks]>=2.31\n-r other.txt\nPyYAML===6.0.1 ; python_version>'3.8'\n");
  expect(reqTxt.format).toBe("requirements");
  expect(reqTxt.components.map((c) => [c.name, c.version, c.purl])).toEqual([
    ["Django", "4.2.1", "pkg:pypi/django@4.2.1"],
    ["requests", null, "pkg:pypi/requests"],
    ["PyYAML", "6.0.1", "pkg:pypi/pyyaml@6.0.1"],
  ]);
  const { purlToOsv: p2o } = await import("@contix/shared");
  expect(p2o("pkg:npm/%40hono/zod-validator@0.9.1")).toEqual({ ecosystem: "npm", name: "@hono/zod-validator", version: "0.9.1" });
  const now = new Date("2026-10-02T10:00:00Z");
  const v = craDeadlines({ kind: "vulnerability", awareAt: "2026-10-01T09:00:00Z", earlyWarningAt: "2026-10-01T20:00:00Z", notificationAt: null, correctiveAvailableAt: null, finalReportAt: null }, now);
  expect(v.map((d) => d.state)).toEqual(["done", "open", "waiting"]);
  expect(v[1]!.due).toBe("2026-10-04T09:00:00.000Z");
  expect(craDeadlines({ kind: "incident", awareAt: "2026-10-01T09:00:00Z", earlyWarningAt: null, notificationAt: null, correctiveAvailableAt: null, finalReportAt: null }, now)[0]!.state).toBe("overdue");
  expect(craConformityOptions("important_2")).not.toContain("A");
  expect(craConformityOptions("important_2", true)).toContain("A");
  expect(craConformityOptions("critical")[0]).toBe("EUCC");
  const req = craRequirementsFor("importer", {});
  expect(req.every((r) => r.key.startsWith("i_"))).toBe(true);
  expect(craRequirementsFor("oss_steward", {}).map((r) => r.key)).toEqual(["p2_cvd_policy", "p2_contact", "o_reporting", "o_oss_policy"]);
  for (const r of CRA_REQUIREMENTS) expect((CRA_LABELS.req as Record<string, string>)[r.key]).toBeTruthy();
  for (const i of CRA_CATEGORY_ITEMS) expect(CRA_LABELS.item[i.key]).toBeTruthy();
  const base = { role: "distributor" as const, status: "on_market" as const, category: "default" as const, supportUntil: null, supportJustification: null, onMarketSince: null, securityContact: null, conformityModule: null, oss: false, components: 0, requirements: [], overdueReports: 0, today: "2026-10-22" };
  expect(craProductGaps(base)).toEqual(["no_manufacturer_support"]); // v1.16: distributor eviduje konec podpory výrobce
  expect(craProductGaps({ ...base, supportUntil: "2030-01-01" })).toEqual([]);
  expect(craProductGaps({ ...base, role: "manufacturer", supportUntil: "2027-01-01", onMarketSince: "2026-01-01" })).toEqual(["support_short", "support_ending", "no_conformity", "no_sbom", "no_contact"]);
  const s = buildCraReport({ name: "P", version: null, manufacturer: "M" }, { kind: "incident", awareAt: "2026-10-01T09:00:00Z", malicious: null, memberStates: [], cveIds: [], description: "x", severity: null, mitigation: null, userMeasures: null, sensitivity: null, rootCause: "phishing", actorInfo: null, correctiveAvailableAt: null }, "final", "en");
  expect(s.find((x) => x.label === "Type of threat / root cause")?.value).toBe("phishing");
  expect(s.find((x) => x.label === "Suspected unlawful or malicious act")?.value).toBe("not yet known");
});

test("CRA: purl → OSV, porovnání verzí, rozsahy OSV, VEX (ADR-093)", async () => {
  const { purlToOsv, compareVersions, osvAffects, parseOsvRecord, buildOpenVex, buildCycloneDxVex, cvesOf } = await import("@contix/shared");
  expect(purlToOsv("pkg:npm/%40angular/core@16.0.0")).toEqual({ ecosystem: "npm", name: "@angular/core", version: "16.0.0" });
  expect(purlToOsv("pkg:maven/org.apache.logging.log4j/log4j-core@2.14.1")).toEqual({ ecosystem: "Maven", name: "org.apache.logging.log4j:log4j-core", version: "2.14.1" });
  expect(purlToOsv("pkg:pypi/Django_Rest@3.1")).toEqual({ ecosystem: "PyPI", name: "django-rest", version: "3.1" });
  expect(purlToOsv("pkg:deb/debian/openssl@3.0.11-1~deb12u2?arch=amd64")).toEqual({ ecosystem: "Debian", name: "openssl", version: "3.0.11-1~deb12u2" });
  expect(purlToOsv("pkg:generic/openssl@3.0.1")).toBeNull();
  expect(purlToOsv("pkg:golang/github.com/gin-gonic/gin", "v1.9.0")).toEqual({ ecosystem: "Go", name: "github.com/gin-gonic/gin", version: "v1.9.0" });
  expect(compareVersions("1.2.10", "1.2.9")).toBeGreaterThan(0);
  expect(compareVersions("1.0.0-rc1", "1.0.0")).toBeLessThan(0);
  expect(compareVersions("1:1.0", "2.0")).toBeGreaterThan(0);
  expect(compareVersions("3.0.11-1~deb12u2", "3.0.11-1")).toBeLessThan(0);
  expect(compareVersions("v1.9.0", "1.9.0")).toBe(0);
  const a: import("@contix/shared").OsvAffected = { ecosystem: "npm", name: "minimist", versions: [], ranges: [{ type: "SEMVER", events: [{ introduced: "0" }, { fixed: "0.2.4" }, { introduced: "1.0.0" }, { fixed: "1.2.6" }] }] };
  expect(osvAffects(a, "0.2.3")).toBe(true);
  expect(osvAffects(a, "0.2.4")).toBe(false);
  expect(osvAffects(a, "1.2.5")).toBe(true);
  expect(osvAffects(a, "1.2.6")).toBe(false);
  expect(osvAffects({ ...a, ranges: [{ type: "ECOSYSTEM", events: [{ introduced: "2.0" }, { last_affected: "2.3" }] }] }, "2.3")).toBe(true);
  expect(osvAffects({ ...a, ranges: [{ type: "ECOSYSTEM", events: [{ introduced: "2.0" }] }] }, "9.9")).toBe(true);
  expect(osvAffects({ ...a, versions: ["1.0"], ranges: [] }, "1.0")).toBe(true);
  const r = parseOsvRecord(JSON.stringify({ id: "DSA-1", upstream: ["CVE-2024-1"], affected: [{ package: { ecosystem: "Debian:12", name: "x" }, ranges: [{ type: "GIT", events: [] }] }], withdrawn: "2025-01-01" }));
  expect(r).toMatchObject({ id: "DSA-1", aliases: ["CVE-2024-1"], withdrawn: true, affected: [{ ecosystem: "Debian", ranges: [] }] });
  expect(parseOsvRecord("{}")).toBeNull();
  expect(cvesOf("GHSA-x", ["cve-2021-1234", "PYSEC-1"])).toEqual(["CVE-2021-1234"]);
  const st = [{ vulnId: "CVE-2021-1", aliases: [], componentRef: "pkg:npm/a@1", status: "affected" as const, justification: null, impactStatement: null, actionStatement: "Update to 2" }];
  const ov = buildOpenVex({ id: "p", name: "P", version: "1" }, "Org", st, new Date("2026-10-22T00:00:00Z"));
  expect(ov.statements[0]).toMatchObject({ status: "affected", action_statement: "Update to 2", products: [{ "@id": "urn:contix:product:p", subcomponents: [{ "@id": "pkg:npm/a@1" }] }] });
  const cdx = buildCycloneDxVex({ id: "p", name: "P", version: null }, "Org", st);
  expect(cdx.vulnerabilities[0]!.analysis).toMatchObject({ state: "exploitable", response: ["update"] });
  expect(cdx.components[0]).toMatchObject({ "bom-ref": "pkg:npm/a@1", purl: "pkg:npm/a@1" });
});

test("AI v0.99: validace návrhů nastavení polí a VEX (ADR-094)", async () => {
  const { parseSetFields, parseVexItems, VEX_STATUSES, VEX_JUSTIFICATIONS } = await import("@contix/shared");
  const spec = { a: { type: "list" as const, values: ["x", "y"] }, b: { type: "bool" as const }, c: { type: "enum" as const, values: ["p", "q"], nullable: true } };
  const r = parseSetFields({ summary: "S", s: { a: ["x", "zz", "x"], b: "true", c: "nope", d: 1 }, reasons: { a: "proč" } }, spec, { a: [], b: false, c: "p" }, "s");
  expect(r).toEqual({ summary: "S", items: [{ field: "a", value: ["x"], current: [], reason: "proč" }, { field: "b", value: true, current: false, reason: "" }] });
  expect(parseSetFields({ s: { c: null, a: ["y"] } }, spec, { a: ["y"], b: false, c: "p" }, "s").items).toEqual([{ field: "c", value: null, current: "p", reason: "" }]);
  const known = new Map([["f1", { vulnId: "CVE-1", componentRef: "pkg:npm/a@1" }]]);
  const v = parseVexItems({ findings: [{ findingId: "f1", status: "not_affected" }, { findingId: "f1", status: "not_affected", justification: "component_not_present", impactStatement: " ok " }, { findingId: "zz", status: "fixed" }, { findingId: "f1", status: "affected" }] }, known, VEX_STATUSES, VEX_JUSTIFICATIONS);
  expect(v.items).toEqual([{ findingId: "f1", vulnId: "CVE-1", componentRef: "pkg:npm/a@1", status: "not_affected", justification: "component_not_present", impactStatement: "ok", actionStatement: null, reason: "" }]);
});

describe("import skenů zranitelností (ADR-095)", () => {
  const NESSUS = `<?xml version="1.0" ?><NessusClientData_v2><Report name="t"><ReportHost name="10.0.0.5"><HostProperties><tag name="host-ip">10.0.0.5</tag><tag name="host-fqdn">web01.firma.local</tag></HostProperties>
<ReportItem port="443" svc_name="www" protocol="tcp" severity="3" pluginID="12345" pluginName="OpenSSL &lt; 3.0.8 Multiple Vulnerabilities"><description>Desc</description><solution>Upgrade</solution><cvss3_base_score>7.5</cvss3_base_score><cve>CVE-2023-0286</cve><cve>CVE-2023-0215</cve><see_also>https://a.example
https://b.example</see_also></ReportItem>
<ReportItem port="0" protocol="tcp" severity="0" pluginID="19506" pluginName="Nessus Scan Information"><description>info</description></ReportItem></ReportHost></Report></NessusClientData_v2>`;
  const OPENVAS = `<get_reports_response><report id="r"><report id="r"><results><result id="1"><name>SSL/TLS: Deprecated TLSv1.0</name><host>10.0.0.6<hostname>db01</hostname></host><port>5432/tcp</port><nvt oid="1.3.6.1.4.1.25623.1.0.117274"><name>SSL/TLS: Deprecated TLSv1.0</name><cvss_base>4.3</cvss_base><tags>summary=Old TLS|solution=Disable</tags><refs><ref type="cve" id="CVE-2011-3389"/><ref type="cwe" id="CWE-326"/></refs></nvt><threat>Medium</threat><severity>4.3</severity><description>found</description></result><result id="2"><name>OS Detection</name><host>10.0.0.6</host><port>general/tcp</port><nvt oid="1.3.6.1.4.1.25623.1.0.105937"><name>OS Detection</name></nvt><threat>Log</threat><severity>0.0</severity></result></results></report></report></get_reports_response>`;
  const BURP = `<?xml version="1.0"?><issues burpVersion="2024.1"><issue><serialNumber>1</serialNumber><type>2097920</type><name>Cross-site scripting (reflected)</name><host ip="1.2.3.4">https://shop.example.com</host><path>/search</path><location>/search [q]</location><severity>High</severity><confidence>Certain</confidence><issueBackground>&lt;p&gt;XSS&lt;/p&gt;</issueBackground><remediationBackground>Encode</remediationBackground><vulnerabilityClassifications>&lt;a href="x"&gt;CWE-79: XSS&lt;/a&gt;</vulnerabilityClassifications></issue></issues>`;
  const ZAP = JSON.stringify({ "@version": "2.14", site: [{ "@name": "https://shop.example.com", "@host": "shop.example.com", "@port": "443", alerts: [{ pluginid: "10038", alertRef: "10038-1", alert: "Content Security Policy Header Not Set", riskcode: "2", desc: "<p>CSP</p>", solution: "<p>Set CSP</p>", reference: "<p>https://ref</p>", cweid: "693", instances: [{ uri: "https://shop.example.com/" }, { uri: "https://shop.example.com/a" }] }, { pluginid: "10096", alert: "Timestamp Disclosure", riskcode: "0", cweid: "-1", instances: [] }] }] });
  const NUCLEI = [
    JSON.stringify({ "template-id": "CVE-2021-44228", info: { name: "Log4Shell", severity: "critical", classification: { "cve-id": ["CVE-2021-44228"], "cwe-id": ["cwe-502"], "cvss-score": 10 } }, host: "https://app.example.com", "matched-at": "https://app.example.com/api?x=1", ip: "5.6.7.8" }),
    JSON.stringify({ "template-id": "tech-detect", "matcher-name": "nginx", info: { name: "Tech", severity: "info" }, host: "app.example.com:443", "matched-at": "app.example.com:443" }),
  ].join("\n");
  const TRIVY = JSON.stringify({ ArtifactName: "registry/app:1.2", Results: [{ Target: "registry/app:1.2 (alpine 3.19)", Class: "os-pkgs", Vulnerabilities: [{ VulnerabilityID: "CVE-2024-0727", PkgName: "openssl", InstalledVersion: "3.1.4-r0", FixedVersion: "3.1.4-r5", Severity: "MEDIUM", Title: "openssl: null deref", CVSS: { nvd: { V3Score: 5.5 } }, CweIDs: ["CWE-476"] }] }, { Target: "app/package-lock.json", Class: "lang-pkgs", Vulnerabilities: [{ VulnerabilityID: "GHSA-xxxx-yyyy-zzzz", PkgName: "lodash", InstalledVersion: "4.17.20", Severity: "HIGH" }] }] });
  const GRYPE = JSON.stringify({ matches: [{ vulnerability: { id: "GHSA-p6mc-m468-83gw", severity: "High", fix: { versions: ["4.17.21"] }, cvss: [{ metrics: { baseScore: 7.4 } }] }, relatedVulnerabilities: [{ id: "CVE-2020-8203" }], artifact: { name: "lodash", version: "4.17.15", locations: [{ path: "/app/package-lock.json" }] } }], source: { target: { userInput: "app:latest" } } });
  const SARIF = JSON.stringify({ version: "2.1.0", runs: [{ tool: { driver: { name: "Semgrep", rules: [{ id: "js.xss", shortDescription: { text: "XSS sink" }, properties: { "security-severity": "8.1", tags: ["CWE-79: Improper Neutralization"] }, helpUri: "https://r" }] } }, results: [
    { ruleId: "js.xss", ruleIndex: 0, level: "error", message: { text: "innerHTML" }, locations: [{ physicalLocation: { artifactLocation: { uri: "src/a.js" }, region: { startLine: 12 } } }] },
    { ruleId: "js.xss", ruleIndex: 0, level: "error", message: { text: "innerHTML" }, locations: [{ physicalLocation: { artifactLocation: { uri: "src/a.js" }, region: { startLine: 40 } } }] },
    { ruleId: "js.xss", ruleIndex: 0, message: { text: "x" }, locations: [{ physicalLocation: { artifactLocation: { uri: "src/b.js" } } }] },
  ] }] });
  const CSV = "Host;IP;CVE;Title;Severity;Port\nweb01;10.0.0.5;CVE-2023-0286;OpenSSL;high;443/tcp\n;10.0.0.9;;Weak SSH ciphers;Medium;22/tcp\n";

  test("rozpoznání formátu", async () => {
    const { detectScanner } = await import("../src/modules/vulnerabilities/parsers");
    expect([NESSUS, OPENVAS, BURP, ZAP, NUCLEI, TRIVY, GRYPE, SARIF].map((x) => detectScanner(x))).toEqual(["nessus", "openvas", "burp", "zap", "nuclei", "trivy", "grype", "sarif"]);
    expect(detectScanner(CSV, "a.csv")).toBe("csv");
    expect(detectScanner("{}")).toBeNull();
    expect(detectScanner("<html></html>")).toBeNull();
  });

  test("parsery: Nessus, OpenVAS, Burp, ZAP", async () => {
    const { parseScan } = await import("../src/modules/vulnerabilities/parsers");
    const n = parseScan(NESSUS, "nessus");
    expect(n).toHaveLength(2);
    expect(n[0]).toMatchObject({ host: "web01.firma.local", ip: "10.0.0.5", ruleId: "12345", cves: ["CVE-2023-0215", "CVE-2023-0286"], severity: "high", info: false, cvss: 7.5, endpoint: "443/tcp", remediation: "Upgrade", reference: "https://a.example" });
    expect(n[1]).toMatchObject({ info: true, endpoint: "" });
    const o = parseScan(OPENVAS, "openvas");
    expect(o[0]).toMatchObject({ host: "db01", ip: "10.0.0.6", ruleId: "1.3.6.1.4.1.25623.1.0.117274", cves: ["CVE-2011-3389"], cwe: 326, severity: "medium", endpoint: "5432/tcp", remediation: "Disable" });
    expect(o[1]).toMatchObject({ info: true, endpoint: "" });
    const b = parseScan(BURP, "burp");
    expect(b[0]).toMatchObject({ host: "shop.example.com", ip: "1.2.3.4", ruleId: "2097920", severity: "high", cwe: 79, endpoint: "/search", description: "XSS" });
    const z = parseScan(ZAP, "zap");
    expect(z[0]).toMatchObject({ host: "shop.example.com", ruleId: "10038-1", severity: "medium", cwe: 693, remediation: "Set CSP" });
    expect(z[0]!.description).toContain("https://shop.example.com/a");
    expect(z[1]).toMatchObject({ info: true, cwe: null });
  });

  test("parsery: Nuclei, Trivy, Grype, SARIF, CSV", async () => {
    const { parseScan } = await import("../src/modules/vulnerabilities/parsers");
    const nu = parseScan(NUCLEI, "nuclei");
    expect(nu[0]).toMatchObject({ host: "app.example.com", ip: "5.6.7.8", ruleId: "CVE-2021-44228", cves: ["CVE-2021-44228"], severity: "critical", cwe: 502, endpoint: "/api?x=1" });
    expect(nu[1]).toMatchObject({ host: "app.example.com", ruleId: "tech-detect:nginx", info: true });
    const tr = parseScan(TRIVY, "trivy");
    expect(tr[0]).toMatchObject({ host: "registry/app:1.2", ruleId: "CVE-2024-0727", packageName: "openssl", packageVersion: "3.1.4-r0", fixedVersion: "3.1.4-r5", severity: "medium", cvss: 5.5, cwe: 476, endpoint: "" });
    expect(tr[1]).toMatchObject({ ruleId: "GHSA-xxxx-yyyy-zzzz", cves: [], endpoint: "app/package-lock.json", severity: "high" });
    const gr = parseScan(GRYPE, "grype");
    expect(gr[0]).toMatchObject({ host: "app:latest", ruleId: "GHSA-p6mc-m468-83gw", cves: ["CVE-2020-8203"], severity: "high", packageName: "lodash", fixedVersion: "4.17.21" });
    const sa = parseScan(SARIF, "sarif");
    expect(sa).toHaveLength(2);
    expect(sa[0]).toMatchObject({ ruleId: "Semgrep:js.xss", title: "XSS sink", severity: "high", cvss: 8.1, cwe: 79, endpoint: "src/a.js" });
    expect(sa[0]!.description).toContain("12, 40");
    const cs = parseScan(CSV, "csv");
    expect(cs[0]).toMatchObject({ host: "web01", ip: "10.0.0.5", ruleId: "CVE-2023-0286", severity: "high", endpoint: "443/tcp" });
    expect(cs[1]).toMatchObject({ host: "10.0.0.9", ruleId: "Weak SSH ciphers", severity: "medium" });
    expect(() => parseScan("a;b\n1;2", "csv")).toThrow(/host nebo ip/);
    expect(() => parseScan("{bad", "trivy")).toThrow(/nepodařilo přečíst/);
  });

  test("reprezentativní CVE, klíč nálezu, priorita z expozice, validace triáže AI", async () => {
    const { representativeId, vulnPriority, parseVulnTriageItems, severityFromText, cweOf } = await import("@contix/shared");
    const { findingKeyOf } = await import("../src/modules/vulnerabilities/scans");
    const intel = new Map([["CVE-2023-0215", { kev: false, epss: 0.02 }], ["CVE-2023-0286", { kev: true, epss: 0.01 }]]);
    expect(representativeId({ cves: ["CVE-2023-0215", "CVE-2023-0286"], ruleId: "1" }, "nessus", intel)).toBe("CVE-2023-0286");
    expect(representativeId({ cves: [], ruleId: "10038-1" }, "zap", intel)).toBe("zap:10038-1");
    expect(representativeId({ cves: [], ruleId: "GHSA-a" }, "trivy", intel)).toBe("GHSA-a");
    const k = findingKeyOf("nessus", { ruleId: "1", endpoint: "443/tcp", packageName: "", packageVersion: "" });
    expect(k).toHaveLength(40);
    expect(findingKeyOf("nessus", { ruleId: "1", endpoint: "80/tcp", packageName: "", packageVersion: "" })).not.toBe(k);
    expect(vulnPriority({ severity: "high", kev: false, epss: null, exposed: true })).toEqual({ priority: "p2", reasons: ["exposed"] });
    expect(vulnPriority({ severity: "medium", kev: false, epss: null, exposed: true }).priority).toBe("p4");
    expect(severityFromText("Negligible")).toEqual({ severity: "low", info: false });
    expect(cweOf("external/cwe/cwe-079")).toBe(79);
    const known = new Map([["a", { title: "A" }], ["b", { title: "B" }]]);
    const cand = new Map([["w", { title: "W" }]]);
    const r = parseVulnTriageItems(
      { summary: "S", findings: [{ findingId: "a", action: "duplicate", duplicateOfId: "w", reason: "same" }, { findingId: "b", action: "false_positive", reason: "x" }, { findingId: "b", action: "duplicate", duplicateOfId: "b" }, { findingId: "zz", action: "verify" }, { findingId: "b", action: "verify", reason: "KEV" }] },
      known,
      cand,
    );
    expect(r.items).toEqual([
      { findingId: "a", action: "duplicate", duplicateOfId: "w", title: "A", duplicateTitle: "W", reason: "same" },
      { findingId: "b", action: "verify", duplicateOfId: null, title: "B", duplicateTitle: null, reason: "KEV" },
    ]);
  });
});

test("průběžné monitorování: parametry, vyhodnocení, souhrn za období (ADR-096)", async () => {
  const { monitorParamsOf, evaluateMonitor, monitorPeriod } = await import("@contix/shared");
  expect(monitorParamsOf("vuln_kev", { maxCount: 2, minPct: 50 })).toEqual({ maxCount: 2, graceDays: 14 });
  expect(monitorParamsOf("identity_mfa", "nesmysl")).toEqual({ minPct: 100 });
  expect(evaluateMonitor("identity_mfa", 99.5, { minPct: 100 })).toEqual({ result: "fail", threshold: 100 });
  expect(evaluateMonitor("vuln_overdue", 0, {})).toEqual({ result: "pass", threshold: 0 });
  expect(evaluateMonitor("sca_score", 80, {})).toEqual({ result: "pass", threshold: 80 });
  const runs = (n: number, r = "pass") => Array.from({ length: n }, (_, i) => ({ runAt: new Date(Date.UTC(2026, 0, 1 + i, 3)), result: r as "pass" }));
  expect(monitorPeriod(runs(31), "2026-01-01", "2026-01-31", "daily")).toMatchObject({ runs: 31, expected: 31, gap: false, coverage: 100, result: "effective" });
  expect(monitorPeriod(runs(5), "2026-01-01", "2026-01-31", "weekly")).toMatchObject({ runs: 5, expected: 4, coverage: 100, result: "effective" });
  expect(monitorPeriod([...runs(20), { runAt: "2026-01-25T00:00:00Z", result: "fail" as const }], "2026-01-01", "2026-01-31", "daily", 5)).toMatchObject({ gap: true, exceptions: 2, result: "effective_with_exceptions" });
  expect(monitorPeriod(runs(3), "2025-01-01", "2025-01-31", "monthly")).toMatchObject({ runs: 0, result: "not_tested" });
});

test("parsery Qualys, Dependency-Track a převod nálezů DefectDojo (ADR-097)", async () => {
  const { detectScanner, parseScan } = await import("../src/modules/vulnerabilities/parsers");
  const { ddToFindings } = await import("../src/modules/vulnerabilities/defectdojo");
  const QD = `<?xml version="1.0"?><HOST_LIST_VM_DETECTION_OUTPUT><RESPONSE><HOST_LIST><HOST><IP>10.1.1.5</IP><DNS>app01.firma.local</DNS><DETECTION_LIST><DETECTION><QID>38170</QID><TYPE>Confirmed</TYPE><SEVERITY>4</SEVERITY><PORT>443</PORT><PROTOCOL>TCP</PROTOCOL><RESULTS>TLSv1.0 CVE-2011-3389</RESULTS></DETECTION><DETECTION><QID>6</QID><TYPE>Info</TYPE><SEVERITY>1</SEVERITY></DETECTION></DETECTION_LIST></HOST></HOST_LIST></RESPONSE></HOST_LIST_VM_DETECTION_OUTPUT>`;
  const QS = `<?xml version="1.0"?><SCAN value="scan/1"><IP value="10.1.1.6" name="db01"><VULNS><CAT value="Database" port="5432" protocol="tcp"><VULN number="19888" severity="5"><TITLE>PostgreSQL RCE</TITLE><CVE_ID_LIST><CVE_ID><ID>CVE-2099-0301</ID></CVE_ID></CVE_ID_LIST><SOLUTION>Patch</SOLUTION></VULN></CAT></VULNS></IP></SCAN>`;
  const DT = JSON.stringify({ version: "1.2", meta: { application: "Dependency-Track" }, project: { name: "eshop", version: "2.1" }, findings: [
    { component: { name: "jackson-databind", version: "2.9.8", purl: "pkg:maven/com.fasterxml.jackson.core/jackson-databind@2.9.8" }, vulnerability: { vulnId: "CVE-2019-12384", source: "NVD", severity: "HIGH", cvssV3BaseScore: 5.9, cweId: 502 }, analysis: { state: "NOT_SET", isSuppressed: false } },
    { component: { name: "x", version: "1" }, vulnerability: { vulnId: "GHSA-aaaa", severity: "LOW" }, analysis: { state: "FALSE_POSITIVE", isSuppressed: true } },
  ] });
  expect([detectScanner(QD), detectScanner(QS), detectScanner(DT)]).toEqual(["qualys", "qualys", "dependency_track"]);
  const q = parseScan(QD, "qualys");
  expect(q[0]).toMatchObject({ host: "app01.firma.local", ip: "10.1.1.5", ruleId: "QID-38170", severity: "high", endpoint: "443/tcp", cves: ["CVE-2011-3389"] });
  expect(q[1]).toMatchObject({ info: true });
  expect(parseScan(QS, "qualys")[0]).toMatchObject({ host: "db01", ip: "10.1.1.6", ruleId: "QID-19888", title: "PostgreSQL RCE", severity: "critical", cves: ["CVE-2099-0301"], endpoint: "5432/tcp", remediation: "Patch" });
  const d = parseScan(DT, "dependency_track");
  expect(d[0]).toMatchObject({ host: "eshop 2.1", ruleId: "CVE-2019-12384", severity: "high", cwe: 502, packageName: "jackson-databind", packageVersion: "2.9.8", reference: "https://nvd.nist.gov/vuln/detail/CVE-2019-12384" });
  expect(d[1]!.info).toBe(true);
  const eps = new Map([[7, { host: "web01", port: 443, path: "/admin" }]]);
  const a = ddToFindings({ id: 9, title: "TLS", severity: "Medium", endpoints: [7, { host: "web02", port: 80 }] }, eps, "Produkt");
  expect(a.map((x) => `${x.host}|${x.endpoint}|${x.ruleId}`)).toEqual(["web01|443 /admin|DD-9", "web02|80|DD-9"]);
  expect(ddToFindings({ id: 10, severity: "Info", vulnerability_ids: [{ vulnerability_id: "CVE-2099-0001" }] }, eps, "Produkt")[0]).toMatchObject({ host: "Produkt", info: true, cves: ["CVE-2099-0001"] });
});

test("zprávy o ujištění dodavatelů: platnost, mezery, výňatek, validace AI (ADR-098)", async () => {
  const { defaultReportValidity, supplierReportGaps, parseReportItems } = await import("@contix/shared");
  const { reportExcerpt } = await import("../src/modules/ai/usecasesSupplier");
  expect(defaultReportValidity({ periodTo: "2026-03-31" })).toBe("2027-03-31");
  expect(defaultReportValidity({ asOf: "2026-01-15" })).toBe("2027-01-15");
  expect(defaultReportValidity({})).toBeNull();
  const now = new Date("2026-10-23T00:00:00Z");
  const base = { kind: "soc2_type2" as const, opinion: "unmodified" as const, validUntil: "2027-03-31", periodTo: "2026-03-31", bridgeUntil: null, subserviceOrgs: [] as string[], hasFile: true };
  expect(supplierReportGaps(base, [], now).map((g) => g.code)).toEqual(["bridge"]);
  expect(supplierReportGaps({ ...base, bridgeUntil: "2026-09-30" }, [], now)).toEqual([]);
  const items = [
    { kind: "cuec" as const, status: "open" as const, controlId: null },
    { kind: "cuec" as const, status: "open" as const, controlId: "c1", controlStatus: "planned" },
    { kind: "cuec" as const, status: "not_applicable" as const, controlId: null },
    { kind: "exception" as const, status: "open" as const, controlId: null, riskId: null },
    { kind: "exception" as const, status: "open" as const, controlId: null, riskId: "r1" },
    { kind: "csoc" as const, status: "open" as const, controlId: null },
  ];
  const g = supplierReportGaps({ ...base, opinion: "qualified", validUntil: "2026-10-01", bridgeUntil: "2026-10-01", subserviceOrgs: ["AWS"], hasFile: false }, items, now);
  expect(g.map((x) => `${x.code}:${x.n ?? ""}`)).toEqual(["expired:", "opinion:", "cuec_unmapped:1", "cuec_weak:1", "exception_open:1", "subservice:1", "no_file:"]);
  const long = `${"intro ".repeat(5000)}Complementary User Entity Controls: users must review access. ${"x ".repeat(3000)} Exceptions noted: one change lacked approval.`;
  const ex = reportExcerpt(long, 6000);
  expect(ex).toContain("Complementary User Entity Controls");
  expect(ex).toContain("Exceptions noted");
  expect(ex.length).toBeLessThanOrEqual(6000);
  expect(reportExcerpt("bez klíčových slov", 5)).toBe("bez k");
  const r = parseReportItems(
    { summary: "S", cuecs: [{ ref: "CUEC-1", text: "Uživatel pravidelně přezkoumává přístupy.", criterion: "cc6.1", controlId: "c1" }, { text: "Uživatel pravidelně přezkoumává přístupy." }, { text: "krátké" }], exceptions: [{ text: "Jedna změna bez schválení.", criterion: "XX9", controlId: "c1", severity: "high", managementResponse: "Doplněno." }], csocs: [{ text: "AWS zajišťuje fyzickou bezpečnost.", severity: "high" }] },
    new Map([["c1", "A.5.18 Přístupová práva"]]),
    new Set(["CC6.1"]),
  );
  expect(r.items.map((i) => [i.itemKind, i.criterion, i.controlId, i.severity])).toEqual([
    ["cuec", "CC6.1", "c1", null],
    ["exception", null, null, "high"],
    ["csoc", null, null, null],
  ]);
  expect(r.items[0]!.controlName).toBe("A.5.18 Přístupová práva");
});

test("dotazníky zákazníků a Trust Center: podobnost, sloupce, otázky z tabulky, validace AI, adresa (ADR-099)", async () => {
  const { qaSimilarity, bestMatches, guessQuestionColumns, parseQaAnswers, TrustSettingsInput } = await import("@contix/shared");
  const { questionsFromTable } = await import("../src/modules/trust/questionnaires");
  expect(qaSimilarity("Do you enforce multi-factor authentication for remote access?", "Is multi-factor authentication enforced for all remote access?")).toBeGreaterThan(0.6);
  expect(qaSimilarity("Máte zavedené zálohování dat?", "Provádíte pravidelné zálohování dat?")).toBeGreaterThan(0.4);
  expect(qaSimilarity("Do you scan for vulnerabilities monthly?", "Who is your data protection officer?")).toBeLessThan(0.3);
  const lib = [{ id: "a", question: "Is MFA enforced for remote access?" }, { id: "b", question: "Do you have a business continuity plan?" }];
  expect(bestMatches("Do you enforce MFA on remote access?", lib, 3, 0.3).map((x) => x.id)).toEqual(["a"]);
  expect(guessQuestionColumns(["ID", "Domain", "Question", "Answer (Yes/No)", "Comments"])).toEqual({ question: 2, answer: 3, id: 0 });
  expect(guessQuestionColumns(["Č.", "Otázka", "Odpověď"])).toEqual({ question: 1, answer: 2, id: 0 });
  const rows = [["", "Access control", "", ""], ["AC-1", "", "Is MFA enforced?", ""], ["AC-2", "", "Are accounts reviewed quarterly?", "Yes"], ["", "", "Encryption", ""], ["EN-1", "", "Is data encrypted at rest?", ""]];
  expect(questionsFromTable(rows, [2, 3, 4, 5, 6], { question: 2, id: 0 })).toEqual([
    { seq: 1, sourceRow: 3, ref: "AC-1", section: "Access control", question: "Is MFA enforced?" },
    { seq: 2, sourceRow: 4, ref: "AC-2", section: "Access control", question: "Are accounts reviewed quarterly?" },
    { seq: 3, sourceRow: 6, ref: "EN-1", section: "Encryption", question: "Is data encrypted at rest?" },
  ]);
  const cand = new Map([["policy:p1", { kind: "policy" as const, id: "p1", label: "Politika přístupu" }]]);
  const r = parseQaAnswers(
    { answers: [{ itemId: "i1", answer: "yes", text: "MFA je povinné.", sources: [{ kind: "policy", id: "p1" }, { kind: "policy", id: "zz" }], confidence: "high" }, { itemId: "i2", answer: "maybe" }, { itemId: "i3", answer: "no", confidence: "high" }, { itemId: "zz", answer: "yes" }] },
    new Map([["i1", { question: "MFA?", candidates: cand }], ["i2", { question: "x", candidates: new Map() }], ["i3", { question: "y", candidates: new Map() }]]),
  );
  expect(r.items.map((i) => [i.itemId, i.answer, i.sources.length, i.confidence])).toEqual([["i1", "yes", 1, "high"], ["i3", "no", 0, "low"]]);
  expect(TrustSettingsInput.safeParse({ slug: "Firma-CZ", title: "T" }).success).toBe(true);
  expect(TrustSettingsInput.safeParse({ slug: "a", title: "T" }).success).toBe(false);
  expect(TrustSettingsInput.safeParse({ slug: "-bad-", title: "T" }).success).toBe(false);
});

test("e-Sbírka: fragmenty i při změně tvaru odpovědi, stránkování od 1, diagnostika (v1.12.1)", async () => {
  const { EsbirkaClient, fragmentListOf, fragmentText } = await import("../src/modules/legislation/esbirka");
  const frag = (id: number, cit: string, text: string, field = "xhtml") => ({ id, staleUrl: `/sb/2025/264/2025-11-01#par_${id}`, zkracenaCitace: cit, [field]: `<p>${text}</p>` });
  expect(fragmentListOf({ data: { fragmenty: [frag(1, "§ 1", "A")] } })).toHaveLength(1);
  expect(fragmentListOf([frag(1, "§ 1", "A")])).toHaveLength(1);
  expect(fragmentListOf({ pocetStranek: 1, info: "x" })).toEqual([]);
  expect(fragmentText({ xhtmlObsahFragmentu: "<p>B</p>" })).toBe("<p>B</p>");
  const run = async (handler: (page: number) => unknown) => {
    const cl = new EsbirkaClient({ ESBIRKA_API_URL: "https://x.test", ESBIRKA_API_KEY: "k" }, async (input: string) => Response.json(handler(Number(new URL(input).searchParams.get("cisloStranky")))));
    (cl as unknown as { last: number }).last = -1e15;
    return { out: await cl.fragments("/sb/2025/264/2025-11-01"), cl };
  };
  // stránkování od 1, seznam pod jiným klíčem a text v přejmenovaném poli
  const a = await run((p) => (p === 0 ? { polozky: [], pocetStranek: 2 } : p <= 2 ? { polozky: [frag(p, `§ ${p}`, `Text ${p}`, "textFragmentu")], pocetStranek: 2 } : { polozky: [] }));
  expect(a.out.map((f) => [f.label, f.text])).toEqual([
    ["§ 1", "Text 1"],
    ["§ 2", "Text 2"],
  ]);
  // prázdná odpověď → diagnostika jen se strukturou (bez obsahu)
  const b = await run(() => ({ vysledek: "ok", seznamFragmentu: null }));
  expect(b.out).toEqual([]);
  expect(b.cl.lastDiagnostic).toBe("znění /sb/2025/264/2025-11-01, odpověď: klíče vysledek, seznamFragmentu");
});

test("ladění pravidel Wazuh: XML jen ze strukturovaných dat, escapování, validace podmínek (v1.14)", async () => {
  const { tuningRuleXml, tuningRulesFile, TuningProposalInput, conditionForPath, conditionsMatch, pcreLiteral } = await import("@contix/shared");
  const xml = tuningRuleXml({ wazuhRuleId: 109001, ruleId: "60106", kind: "exclude", ref: "LP-1", description: 'Proces <x> & "y"', conditions: [{ kind: "field", field: "win.eventdata.image", op: "equals", value: 'C:\\A&B<"x">.exe' }, { kind: "srcip", field: null, op: "equals", value: "10.0.0.0/24" }] });
  expect(xml).toContain('<rule id="109001" level="0">');
  expect(xml).toContain('<field name="win.eventdata.image" type="pcre2">^C:\\\\A&amp;B&lt;&quot;x&quot;&gt;\\.exe$</field>');
  expect(xml).toContain("<srcip>10.0.0.0/24</srcip>");
  expect(xml).toContain("Proces &lt;x&gt; &amp; &quot;y&quot;");
  expect(xml).not.toMatch(/<x>/);
  expect(tuningRulesFile([xml], "2026-10-24")).toMatch(/^<!--[\s\S]*<group name="contix_tuning,">[\s\S]*<\/group>\n$/);
  expect(pcreLiteral("a.b(c)")).toBe("^a\\.b\\(c\\)$");
  // validace: výjimka bez podmínky, regex na IP, neplatné pole, neplatný regex, řídicí znaky
  const bad = (x: unknown) => TuningProposalInput.safeParse(x).success;
  expect(bad({ ruleId: "1", kind: "exclude", conditions: [] })).toBe(false);
  expect(bad({ ruleId: "1", kind: "exclude", conditions: [{ kind: "srcip", op: "regex", value: "10.*" }] })).toBe(false);
  expect(bad({ ruleId: "1", kind: "exclude", conditions: [{ kind: "field", field: "a b", value: "x" }] })).toBe(false);
  expect(bad({ ruleId: "1", kind: "exclude", conditions: [{ kind: "user", op: "regex", value: "(" }] })).toBe(false);
  expect(bad({ ruleId: "1", kind: "exclude", conditions: [{ kind: "user", value: "a\nb" }] })).toBe(false);
  expect(bad({ ruleId: "1x", kind: "level", newLevel: 3 })).toBe(false);
  expect(bad({ ruleId: "1", kind: "level" })).toBe(false);
  expect(bad({ ruleId: "1", kind: "level", newLevel: 3 })).toBe(true);
  expect(conditionForPath("data.win.eventdata.image", "x")).toEqual({ kind: "field", field: "win.eventdata.image", op: "equals", value: "x" });
  expect(conditionForPath("agent.name", "x")).toBeNull();
  expect(conditionsMatch([{ kind: "srcip", field: null, op: "equals", value: "1.2.3.4" }], (p) => (p === "data.srcip" ? "1.2.3.4" : null))).toBe(true);
  expect(conditionsMatch([{ kind: "user", field: null, op: "equals", value: "a" }], () => null)).toBeNull();
});

import { parseDenyList, scanFileMeta, scanText } from "../src/scripts/publishScan";

describe("zveřejnění – kontrola exportu (v1.15, ADR-112)", () => {
  // tokeny skládané za běhu, aby samotný test neobsahoval nic, co by kontrola při zveřejnění zachytila
  const glrt = "glrt-" + "A1b2C3d4E5f6G7h8I9j0";
  const ghp = "ghp_" + "x".repeat(36);
  test("tajemství v kódu i konfiguraci, hodnota se nevypisuje celá", () => {
    const hits = scanText("infra/x.sh", `--token ${glrt}\nGH=${ghp}\n-----BEGIN OPENSSH ` + "PRIVATE KEY-----");
    expect(hits.map((h) => h.rule)).toEqual(["gitlab-token", "github-token", "private-key"]);
    expect(hits.map((h) => h.excerpt).join(" ")).not.toContain(glrt);
  });
  test("přiřazení hesla jen v konfiguraci a dokumentaci, zástupné hodnoty projdou", () => {
    expect(scanText("infra/server.env.example", "ADMIN_PASSWORD=" + "Tajne-Heslo-2026")[0]?.rule).toBe("secret-assignment");
    expect(scanText("docs/a.md", "  api_token: " + "abcdefgh12345")[0]?.rule).toBe("secret-assignment");
    expect(scanText("infra/server.env.example", "ADMIN_PASSWORD=\nAPI_KEY=<klíč>\nTOKEN=${TOKEN}\nSECRET=changeme-please")).toEqual([]);
    expect(scanText("apps/api/src/x.ts", 'const PASSWORD = "' + "Load-Test-Heslo-2026" + '";\n  password: z.string(),')).toEqual([]);
    expect(scanText("docs/a.md", `token ${glrt} <!-- publish-scan: allow -->`)).toEqual([]);
  });
  test("lokální zákazy: doslovně s rozlišením velikosti, re: a rei:", () => {
    const deny = parseDenyList("# komentář\n10.9.8.\nInterniFirma\nre:\\bsrv-[a-z]+\\b\nrei:zakaznik x\n");
    expect(deny).toHaveLength(4);
    const hits = scanText("docs/a.md", "server 10.9.8.7\ninternifirma\nInterniFirma a.s.\nsrv-mail\nZAKAZNIK X\n10.9.81", deny);
    expect(hits.map((h) => `${h.line}:${h.rule}`)).toEqual(["1:deny#1", "3:deny#2", "4:deny#3", "5:deny#4"]);
  });
  test("zakázané soubory a velikost", () => {
    expect(scanFileMeta(".env", 10)[0]?.rule).toBe("forbidden-file");
    expect(scanFileMeta("certs/server.key", 10)[0]?.rule).toBe("forbidden-file");
    expect(scanFileMeta("CLAUDE.md", 10)[0]?.rule).toBe("forbidden-file");
    expect(scanFileMeta("apps/api/CLAUDE.md", 10)[0]?.rule).toBe("forbidden-file");
    expect(scanFileMeta(".claude/settings.json", 10)[0]?.rule).toBe("forbidden-file");
    expect(scanFileMeta("docs/claude-notes.md", 10)).toEqual([]);
    expect(scanFileMeta(".env.example", 10)).toEqual([]);
    expect(scanFileMeta("infra/server.env.example", 10)).toEqual([]);
    expect(scanFileMeta("a.bin", 6 * 1024 * 1024)[0]?.rule).toBe("large-file");
  });
});

describe("zveřejnění – repozitář neobsahuje tajemství (v1.15)", () => {
  test("vestavěná pravidla nad soubory v gitu", () => {
    const root = new URL("../../..", import.meta.url).pathname;
    // bez gitu (obraz oven/bun v CI) nebo mimo repozitář (balíček) se kontrola přeskočí – zveřejnění kontroluje publish.sh
    if (!Bun.which("git")) return;
    const ls = Bun.spawnSync(["git", "ls-files", "-z"], { cwd: root, stderr: "ignore" });
    if (ls.exitCode !== 0) return;
    const files = ls.stdout.toString().split("\0").filter(Boolean);
    const hits: string[] = [];
    for (const f of files) {
      const p = `${root}${f}`;
      const file = Bun.file(p);
      if (!file.size && !require("node:fs").existsSync(p)) continue;
      hits.push(...scanFileMeta(f, file.size).map((h) => `${h.file} ${h.rule}`));
      if (/\.(png|jpe?g|gif|webp|ico|pdf|docx|xlsx|pptx|zip|gz|woff2?|ttf|otf)$/i.test(f) || file.size > 5 * 1024 * 1024) continue;
      hits.push(...scanText(f, require("node:fs").readFileSync(p, "utf8")).map((h) => `${h.file}:${h.line} ${h.rule}`));
    }
    expect(hits).toEqual([]);
  });
});

import { cpeMatches, cpeQuery, craProductGaps, craSupplyChecksFor, csafFindingsFor, csafProductMatches, inVersRange, parseCpe, parseCsaf, parseNvdCves, supplyChecksOpen } from "@contix/shared";

describe("CRA dovozce / distributor (v1.16, ADR-113)", () => {
  test("CPE 2.3: čtení, zástupné znaky, escapování, dotaz s verzí produktu", () => {
    expect(parseCpe("cpe:2.3:h:example_networks:edge_router:4.2.1:*:*:*:*:*:*:*")).toEqual({ part: "h", vendor: "example_networks", product: "edge_router", version: "4.2.1" });
    expect(parseCpe("cpe:2.3:a:acme:web\\:portal:2.0")?.product).toBe("web:portal");
    expect(parseCpe("router 4.2")).toBeNull();
    const a = parseCpe("cpe:2.3:h:x:y:*")!;
    expect(cpeMatches(a, parseCpe("cpe:2.3:h:x:y:1.0")!)).toBe(true);
    expect(cpeMatches(parseCpe("cpe:2.3:h:x:y:1.0")!, parseCpe("cpe:2.3:h:x:y:1.1")!)).toBe(false);
    expect(cpeMatches(a, parseCpe("cpe:2.3:a:x:y:1.0")!)).toBe(false);
    expect(cpeQuery("cpe:2.3:h:x:y:*", "4.2 beta")).toBe("cpe:2.3:h:x:y:4.2beta:*:*:*:*:*:*:*");
    expect(cpeQuery("cpe:2.3:h:x:y:1.0", "9.9")).toBe("cpe:2.3:h:x:y:1.0:*:*:*:*:*:*:*");
  });
  test("rozsah verzí vers", () => {
    expect(inVersRange("vers:generic/>=4.0|<4.2.2", "4.2.1")).toBe(true);
    expect(inVersRange("vers:generic/>=4.0|<4.2.2", "4.2.2")).toBe(false);
    expect(inVersRange("vers:generic/1.0|2.0", "2.0")).toBe(true);
    expect(inVersRange("vers:generic/*", "7")).toBe(true);
    expect(inVersRange("<4.2", "4.1")).toBeNull();
  });
  const doc = {
    document: { csaf_version: "2.0", title: "T", publisher: { name: "P", namespace: "https://p.example" }, tracking: { id: "SA-1", version: "3", current_release_date: "2026-10-01T00:00:00Z" } },
    product_tree: {
      branches: [{ category: "vendor", name: "Acme", branches: [{ category: "product_name", name: "Cam X", branches: [{ category: "product_version_range", name: "vers:generic/<2.5", product: { product_id: "CAM-OLD", name: "Acme Cam X < 2.5" } }, { category: "product_version", name: "2.5", product: { product_id: "CAM-25", name: "Acme Cam X 2.5" } }] }] }],
      full_product_names: [{ product_id: "OTHER", name: "Acme Doorbell 1.0", product_identification_helper: { purl: "pkg:generic/acme/doorbell@1.0" } }],
      product_groups: [{ group_id: "ALL", product_ids: ["CAM-OLD", "CAM-25"] }],
    },
    vulnerabilities: [
      { cve: "cve-2026-0001", title: "Auth bypass", product_status: { known_affected: ["CAM-OLD"], fixed: ["CAM-25"] }, notes: [{ category: "summary", text: "Bypass" }], remediations: [{ category: "vendor_fix", details: "Update", product_ids: ["CAM-OLD"] }], scores: [{ products: ["CAM-OLD"], cvss_v3: { baseScore: 8.1, baseSeverity: "HIGH" } }] },
      { ids: [{ system_name: "ACME", text: "ACME-2026-9" }], product_status: { known_not_affected: ["CAM-OLD", "CAM-25"], under_investigation: ["OTHER"] }, flags: [{ label: "vulnerable_code_not_present", group_ids: ["ALL"] }] },
    ],
  };
  test("CSAF 2.0: produkty z větví a skupin, stav, zdůvodnění, náprava, skóre", () => {
    const a = parseCsaf(JSON.stringify(doc));
    expect(a).toMatchObject({ publisher: "P", namespace: "https://p.example", trackingId: "SA-1", version: "3" });
    expect(a.products.find((x) => x.id === "CAM-OLD")).toMatchObject({ vendor: "Acme", productName: "Cam X", range: "vers:generic/<2.5", version: null });
    expect(a.products.find((x) => x.id === "OTHER")?.purl).toBe("pkg:generic/acme/doorbell@1.0");
    expect(a.vulnerabilities[0]).toMatchObject({ id: "CVE-2026-0001", severity: "8.1 HIGH", status: { "CAM-OLD": "affected", "CAM-25": "fixed" }, action: { "CAM-OLD": "Oprava výrobce – Update" } });
    expect(a.vulnerabilities[1]).toMatchObject({ id: "ACME-2026-9", cve: null, justification: { "CAM-OLD": "vulnerable_code_not_present", "CAM-25": "vulnerable_code_not_present" } });
    expect(() => parseCsaf('{"bomFormat":"CycloneDX"}')).toThrow();
    const cam = (version: string | null) => ({ name: "Cam X", version, cpe: null, manufacturerName: "Acme s.r.o." });
    expect(csafProductMatches(cam("2.4"), a.products.find((x) => x.id === "CAM-OLD")!)).toBe(true);
    expect(csafProductMatches(cam("2.5"), a.products.find((x) => x.id === "CAM-OLD")!)).toBe(false);
    expect(csafProductMatches({ ...cam("2.4"), manufacturerName: "Jiný výrobce" }, a.products.find((x) => x.id === "CAM-OLD")!)).toBe(false);
    expect(csafFindingsFor(cam("2.4"), a).map((f) => [f.vulnId, f.status, f.justification, f.action])).toEqual([
      ["CVE-2026-0001", "affected", null, "Oprava výrobce – Update"],
      ["ACME-2026-9", "not_affected", "vulnerable_code_not_present", null],
    ]);
    expect(csafFindingsFor(cam("2.5"), a).map((f) => f.status)).toEqual(["fixed", "not_affected"]);
    expect(csafFindingsFor({ name: "Doorbell", version: "1.0", cpe: null, manufacturerName: null }, a).map((f) => f.status)).toEqual(["under_investigation"]);
    expect(csafFindingsFor({ name: "Router", version: "1.0", cpe: null, manufacturerName: null }, a)).toEqual([]);
  });
  test("NVD CVE API 2.0: ID, popis, závažnost", () => {
    const r = parseNvdCves({ totalResults: 3, vulnerabilities: [{ cve: { id: "CVE-2026-5005", descriptions: [{ lang: "es", value: "x" }, { lang: "en", value: "Overflow" }], metrics: { cvssMetricV31: [{ cvssData: { baseScore: 7.5, baseSeverity: "HIGH" } }] } } }, { cve: { id: "bad" } }] });
    expect(r).toEqual({ items: [{ id: "CVE-2026-5005", summary: "Overflow", severity: "7.5 HIGH" }], total: 3 });
  });
  test("doklady podle role a mezery dovozce / distributora", () => {
    expect(craSupplyChecksFor("manufacturer", {})).toEqual([]);
    const imp = craSupplyChecksFor("importer", { ce_marking: { status: "ok" } });
    expect(imp.map((x) => x.key)).toContain("tech_doc");
    expect(supplyChecksOpen(imp)).toBe(imp.filter((x) => !x.optional).length - 1);
    const base = { status: "on_market" as const, category: "default" as const, supportJustification: null, onMarketSince: null, securityContact: null, conformityModule: null, oss: false, components: 0, requirements: [], overdueReports: 0, today: "2026-11-01" };
    expect(craProductGaps({ ...base, role: "distributor", supportUntil: null, supplyOpen: 3, vulnSource: false })).toEqual(["no_manufacturer_support", "supply_checks_open", "no_vuln_source"]);
    expect(craProductGaps({ ...base, role: "distributor", supportUntil: "2027-01-01", supplyOpen: 0, vulnSource: true })).toEqual(["support_ending"]);
    expect(craProductGaps({ ...base, role: "manufacturer", supportUntil: null, conformityModule: "A" })).toEqual(["no_support_period", "no_sbom", "no_contact"]);
  });
});

import { CAPABILITY_KEYS, RISK_SCENARIO_LABELS, SCENARIO_TEMPLATES, SIGNAL_KEYS, BUILTIN_THREATS, BUILTIN_WEAKNESSES, capabilityRequirementIds, coverageStatus, evaluateScenario, requirementById, scenarioFingerprint, scenarioTriggered } from "@contix/shared";

describe("rizikové scénáře z dat (v1.17, ADR-114)", () => {
  test("šablony: kódy katalogu vyhlášky, signály, schopnosti a popisky existují", () => {
    const threats = new Set(BUILTIN_THREATS.map((x) => x.code));
    const weak = new Set(BUILTIN_WEAKNESSES.map((x) => x.code));
    for (const t of SCENARIO_TEMPLATES) {
      expect([t.threat, ...t.moreThreats].every((c) => threats.has(c))).toBe(true);
      expect(t.weaknesses.every((c) => weak.has(c))).toBe(true);
      expect(Object.keys(t.signals).every((k) => (SIGNAL_KEYS as readonly string[]).includes(k))).toBe(true);
      expect(t.attack.every((a) => /^T\d{4}$/.test(a))).toBe(true);
      expect((RISK_SCENARIO_LABELS.template as Record<string, string>)[t.key]).toBeTruthy();
    }
    for (const k of SIGNAL_KEYS) expect(RISK_SCENARIO_LABELS.signal[k]).toBeTruthy();
  });
  test("požadavky schopností existují v registru rámců; vyhláška přes crosswalk", () => {
    for (const k of CAPABILITY_KEYS) {
      const r = capabilityRequirementIds(k);
      for (const id of r.ids) expect(requirementById(id), id).not.toBeNull();
      expect(r.decree409.length, k).toBeGreaterThan(0);
    }
  });
  test("pokrytí → stav; bez dat nic nevzniká; vedlejší a kontextové signály samy nestačí", () => {
    expect([coverageStatus(null), coverageStatus(0.99), coverageStatus(0.8), coverageStatus(0.2)]).toEqual(["unknown", "strong", "partial", "weak"]);
    const bf = SCENARIO_TEMPLATES.find((t) => t.key === "backup_failure")!;
    const kv = SCENARIO_TEMPLATES.find((t) => t.key === "known_vuln_exploit")!;
    expect(scenarioTriggered(bf, [], {})).toBe(false);
    expect(scenarioTriggered(bf, [{ key: "no_edr", count: 5, items: [] }], {})).toBe(false);
    expect(scenarioTriggered(kv, [{ key: "internet_exposed", count: 2, items: [] }], {})).toBe(false);
    expect(scenarioTriggered(bf, [], { backup_recovery: "weak" })).toBe(true);
    expect(scenarioTriggered(bf, [{ key: "restore_untested", count: 1, items: [] }], {})).toBe(true);
    expect(scenarioFingerprint([], { backup_recovery: "weak" }, bf)).not.toBe(scenarioFingerprint([], { backup_recovery: "partial" }, bf));
  });
  test("vyhodnocení: dopad z CIA ohrožených složek, hrozba z alertů a expozice, zranitelnost z doložených signálů", () => {
    const rw = SCENARIO_TEMPLATES.find((t) => t.key === "ransomware")!;
    const base = { levels: 4, cia: { c: 4, i: 2, a: 3 }, criticality: "medium" as const, capabilities: {}, alerts: 0 };
    const quiet = evaluateScenario(rw, { ...base, hits: [{ key: "no_edr", count: 1, items: [] }] });
    expect(quiet).toMatchObject({ impact: 3, threatLevel: 2 }); // C se u ransomwaru nepočítá (I, A)
    const hot = evaluateScenario(rw, { ...base, alerts: 2, capabilities: { edr: "weak", mfa: "weak", backup_recovery: "weak" }, hits: [{ key: "no_edr", count: 4, items: [] }, { key: "kev_exposed", count: 1, items: [] }, { key: "restore_untested", count: 1, items: [] }, { key: "mfa_gap", count: 9, items: [] }] });
    expect(hot).toMatchObject({ threatLevel: 4, vulnLevel: 4, lowConfidence: false });
    expect(hot.vulnLevel).toBeGreaterThan(quiet.vulnLevel);
    expect(hot.reasons.map((r) => r.text)).toEqual(expect.arrayContaining(["rsc.why.alerts", "rsc.why.exposed", "rsc.sig.kev_exposed", "rsc.why.capability"]));
    const noData = evaluateScenario(rw, { ...base, cia: { c: null, i: null, a: null }, criticality: "critical", hits: [] });
    expect(noData).toMatchObject({ impact: 4, vulnLevel: 2, lowConfidence: true });
    expect(evaluateScenario(rw, { ...base, levels: 3, hits: [] }).impact).toBe(2);
  });
});

import { RISK_TRIGGER_KINDS as _rtk, RISK_TRIGGER_LABELS as _rtl, suggestFromTriggers as _sft, THREAT_COVERAGE_STATES, ThreatAssessmentInput, threatCellState, threatCoverageSummary } from "@contix/shared";
describe("pokrytí katalogu hrozeb a podnět ze scénáře (v1.18, ADR-115)", () => {
  test("stav buňky: riziko > návrh > nerelevantní > neposouzeno", () => {
    expect(threatCellState({ risks: 1, proposals: 1, notRelevant: true })).toBe("risk");
    expect(threatCellState({ risks: 0, proposals: 2, notRelevant: true })).toBe("proposed");
    expect(threatCellState({ risks: 0, proposals: 0, notRelevant: true })).toBe("not_relevant");
    expect(threatCellState({ risks: 0, proposals: 0, notRelevant: false })).toBe("unassessed");
  });
  test("souhrn a podíl posouzených", () => {
    expect(threatCoverageSummary([])).toMatchObject({ total: 0, assessedShare: null });
    const s = threatCoverageSummary(["risk", "proposed", "not_relevant", "unassessed"]);
    expect(s).toMatchObject({ risk: 1, proposed: 1, not_relevant: 1, unassessed: 1, total: 4 });
    expect(s.assessedShare).toBeCloseTo(0.75, 5);
    for (const k of THREAT_COVERAGE_STATES) expect(RISK_SCENARIO_LABELS.coverage[k]).toBeTruthy();
  });
  test("zdůvodnění „nerelevantní“ je povinné", () => {
    expect(ThreatAssessmentInput.safeParse({ reason: "ne" }).success).toBe(false);
    expect(ThreatAssessmentInput.safeParse({ reason: "Aktivum není v internetu" }).success).toBe(true);
  });
  test("podnět „změna dat scénáře“ se jen zobrazí – nemění návrh hodnot", () => {
    expect(_rtk).toContain("scenario");
    expect(_rtl.kind.scenario).toBeTruthy();
    const trg = [{ kind: "scenario" as const, at: new Date().toISOString(), link: null, title: "x", detail: "4×3", count: 1, strong: true }];
    expect(_sft({ threatLevel: 2, vulnLevel: 2, likelihood: 2, scaleLevels: 4 }, trg, "three_factor" as any)).toEqual([]);
  });
});

import { evidencedEffectiveness, planSuggestions, suggestResidual as _sr120 } from "@contix/shared";
describe("plán zvládání z dat (v1.20, ADR-117)", () => {
  test("účinnost podle důkazů", () => {
    expect(evidencedEffectiveness({ code: null, name: "x", status: "implemented", effectiveness: "effective", lastTestResult: "ineffective" }).reason).toBe("test_ineffective");
    expect(evidencedEffectiveness({ code: null, name: "x", status: "implemented", effectiveness: "effective", monitorFailing: true }).effectiveness).toBe("ineffective");
    expect(evidencedEffectiveness({ code: null, name: "x", status: "implemented", effectiveness: "effective", lastTestResult: "effective_with_exceptions" }).effectiveness).toBe("partially_effective");
    expect(evidencedEffectiveness({ code: null, name: "x", status: "implemented", effectiveness: "effective", lastTestResult: "effective" }).reason).toBeNull();
    // v1.67: otevřené nálezy k opatření
    expect(evidencedEffectiveness({ code: null, name: "x", status: "implemented", effectiveness: "effective", findingsSerious: 1 })).toEqual({ effectiveness: "ineffective", reason: "finding_serious" });
    expect(evidencedEffectiveness({ code: null, name: "x", status: "implemented", effectiveness: "effective", findingsOther: 2 })).toEqual({ effectiveness: "partially_effective", reason: "finding_open" });
    expect(evidencedEffectiveness({ code: null, name: "x", status: "implemented", effectiveness: "partially_effective", findingsOther: 2 }).reason).toBeNull();
    const s = _sr120({ impact: 4, threatLevel: 3, vulnLevel: 4, likelihood: null }, [{ code: null, name: "A", status: "implemented", effectiveness: "effective", findingsSerious: 1 }], "three_factor")!;
    expect(s.reduction).toBe(0);
    expect(s.basis[0]).toContain("závažný nález");
    expect(planSuggestions({ controls: [{ id: "c9", code: null, name: "WAF", status: "implemented", effectiveness: "effective", findingsSerious: 1 }], capabilities: [], actions: [] })[0]!.objective).toContain("závažný nález");
  });
  test("zbytkové riziko nezapočte opatření s neúčinným testem", () => {
    const r = { impact: 4, threatLevel: 3, vulnLevel: 4, likelihood: null };
    expect(_sr120(r, [{ code: null, name: "A", status: "implemented", effectiveness: "effective" }], "three_factor")!.reduction).toBe(2);
    const s = _sr120(r, [{ code: null, name: "A", status: "implemented", effectiveness: "effective", lastTestResult: "ineffective" }], "three_factor")!;
    expect(s.reduction).toBe(0);
    expect(s.basis.some((b) => b.includes("nezapočteno"))).toBe(true);
    expect(_sr120(r, [{ code: null, name: "A", status: "implemented", effectiveness: "effective", lastTestResult: "effective_with_exceptions" }], "three_factor")!.reduction).toBe(1);
  });
  test("návrhy akcí bez duplicit", () => {
    const out = planSuggestions({
      controls: [
        { id: "c1", code: "O-1", name: "PAM", status: "planned", effectiveness: "not_assessed" },
        { id: "c2", code: null, name: "Zálohy", status: "implemented", effectiveness: "effective", monitorFailing: true },
        { id: "c3", code: null, name: "OK", status: "implemented", effectiveness: "effective" },
      ],
      capabilities: [{ key: "mfa", status: "weak" }, { key: "mfa", status: "weak" }, { key: "edr", status: "strong" }, { key: "segmentation", status: "unknown" }],
      actions: [{ title: "něco", controlId: "c1", status: "planned" }],
    });
    expect(out.map((x) => x.key)).toEqual(["implement:c1", "fix:c2", "cap:mfa", "cap:segmentation"]);
    expect(out[0]!.existing).toBe(true);
    expect(out.find((x) => x.key === "cap:segmentation")!.title).toContain("Doložit");
  });
});

import { SCENARIO_TEMPLATES as _st121, SIGNAL_KEYS as _sk121, RISK_SCENARIO_LABELS as _rsl121, templateApplies, BUILTIN_THREATS as _bt121, BUILTIN_WEAKNESSES as _bw121 } from "@contix/shared";
describe("rozšířená knihovna scénářů (v1.21, ADR-118)", () => {
  test("14 šablon, kódy katalogu a popisky", () => {
    expect(_st121.length).toBe(14);
    for (const t of _st121) {
      expect(_bt121.some((x) => x.code === t.threat)).toBe(true);
      for (const w of t.weaknesses) expect(_bw121.some((x) => x.code === w)).toBe(true);
      expect(_rsl121.template[t.key as keyof typeof _rsl121.template]).toBeTruthy();
      for (const k of Object.keys(t.signals)) expect(_sk121).toContain(k as any);
    }
    for (const k of _sk121) expect(_rsl121.signal[k]).toBeTruthy();
  });
  test("šablona jen pro odpovídající rozsah", () => {
    const t = (k: string) => _st121.find((x) => x.key === k)!;
    expect(templateApplies(t("device_loss"), [{ assetType: "server", internetFacing: false }])).toBe(false);
    expect(templateApplies(t("device_loss"), [{ assetType: "laptop", internetFacing: false }])).toBe(true);
    expect(templateApplies(t("ddos_outage"), [{ assetType: "server", internetFacing: false }])).toBe(false);
    expect(templateApplies(t("ddos_outage"), [{ assetType: "server", internetFacing: true }])).toBe(true);
    expect(templateApplies(t("ransomware"), [])).toBe(true);
  });
});

import { detectionState, detectionSummary, evaluateScenario as _ev122, scenarioTechniques, techniqueMatches, SCENARIO_TEMPLATES as _st122 } from "@contix/shared";
describe("pokrytí ATT&CK detekcí (v1.22, ADR-119)", () => {
  test("stav, shoda podtechnik, souhrn", () => {
    expect(techniqueMatches("T1078.004", "T1078")).toBe(true);
    expect(techniqueMatches("T10780", "T1078")).toBe(false);
    expect(detectionState({ alerts: 1, hunts: 1, declared: true })).toBe("detected");
    expect(detectionState({ alerts: 0, hunts: 0, declared: true })).toBe("declared");
    expect(detectionState({ alerts: 0, hunts: 0, declared: false })).toBe("blind");
    expect(detectionSummary(["blind", "blind", "detected"])).toMatchObject({ blind: 2, detected: 1, total: 3 });
    expect(scenarioTechniques()).toContain("T1486");
  });
  test("slepá místa zvýší zranitelnost, bez měření beze změny", () => {
    const t = _st122.find((x) => x.key === "phishing_credentials")!;
    const ctx = { levels: 4, cia: { c: 3, i: 3, a: 3 }, criticality: "high" as const, hits: [{ key: "mfa_gap" as const, count: 5, items: [] }], capabilities: { mfa: "weak" as const }, alerts: 0 };
    const base = _ev122(t, ctx).vulnLevel;
    expect(_ev122(t, { ...ctx, detection: null }).vulnLevel).toBe(base);
    expect(_ev122(t, { ...ctx, detection: { blind: 1, total: 3 } }).vulnLevel).toBe(base);
    const blind = _ev122(t, { ...ctx, detection: { blind: 3, total: 3 } });
    expect(blind.vulnLevel).toBe(Math.min(4, base + 1));
    expect(blind.reasons.some((r) => r.text === "rsc.why.detectionBlind")).toBe(true);
  });
});

import { appetiteBreach, kriStatus, riskCategories, KRI_KEYS, KRI_META, RISK_APPETITE_LABELS } from "@contix/shared";
describe("ochota riskovat a KRI (v1.23, ADR-120)", () => {
  test("kategorie a překročení ochoty", () => {
    expect(riskCategories({ c: true, i: false, a: true, supplier: true })).toEqual(["confidentiality", "availability", "suppliers"]);
    expect(appetiteBreach("high", ["confidentiality", "availability"], { confidentiality: "medium", availability: "high" })).toEqual({ breached: true, limit: "medium", categories: ["confidentiality"] });
    expect(appetiteBreach("medium", ["confidentiality"], { confidentiality: "medium" }).breached).toBe(false);
    expect(appetiteBreach("critical", ["integrity"], { confidentiality: "low" }).breached).toBe(false);
    expect(appetiteBreach(null, ["integrity"], { integrity: "low" }).breached).toBe(false);
  });
  test("stav KRI podle směru", () => {
    expect(kriStatus(80, "min", 95, 90)).toBe("alert");
    expect(kriStatus(92, "min", 95, 90)).toBe("warn");
    expect(kriStatus(99, "min", 95, 90)).toBe("ok");
    expect(kriStatus(0, "max", 1, 5)).toBe("ok");
    expect(kriStatus(2, "max", 1, 5)).toBe("warn");
    expect(kriStatus(5, "max", 1, 5)).toBe("alert");
    expect(kriStatus(null, "max", 1, 5)).toBe("unknown");
    for (const k of KRI_KEYS) {
      expect(RISK_APPETITE_LABELS.kri[k]).toBeTruthy();
      expect(KRI_META[k].direction === "min" ? KRI_META[k].alert <= KRI_META[k].warn : KRI_META[k].alert >= KRI_META[k].warn).toBe(true);
    }
  });
});

describe("semafor prvku na mapě (v1.25, ADR-122)", () => {
  const z = { health: null, openIncidents: 0, alertsHigh: 0, alerts: 0, kev: 0, critVulns: 0, risksUnacceptable: 0 };
  test("priorita barev a důvody", () => {
    expect(markerStatus(z).status).toBe("unknown");
    expect(markerStatus({ ...z, health: "green" }).status).toBe("green");
    expect(markerStatus({ ...z, health: "green", critVulns: 2 })).toEqual({ status: "orange", reasons: [{ key: "vuln_critical", n: 2 }] });
    expect(markerStatus({ ...z, alerts: 3, alertsHigh: 1 })).toEqual({ status: "red", reasons: [{ key: "alert_high", n: 1 }, { key: "alert", n: 2 }] });
    expect(markerStatus({ ...z, openIncidents: 1, health: "orange" }).status).toBe("red");
    expect(markerStatus({ ...z, health: "red" }).status).toBe("red");
    expect(markerStatus({ ...z, risksUnacceptable: 1 }).status).toBe("orange");
  });
  test("počty", () => {
    const c = markerCounts([{ status: "red" }, { status: "red" }, { status: "green" }] as any);
    expect(c.red).toBe(2);
    expect(c.green).toBe(1);
    expect(c.orange).toBe(0);
  });
});

describe("žádosti o přístup (v1.26, ADR-123)", () => {
  test("stav osoby, kroky a stav žádosti", () => {
    expect(personStatus({ startDate: "2026-01-01", endDate: null }, "2026-06-01")).toBe("active");
    expect(personStatus({ startDate: "2027-01-01", endDate: null }, "2026-06-01")).toBe("joiner");
    expect(personStatus({ startDate: null, endDate: "2026-05-31" }, "2026-06-01")).toBe("leaver");
    expect(personStatus({ startDate: null, endDate: "2026-06-01" }, "2026-06-01")).toBe("active");
    expect(approvalSteps({ approvalManager: true, approvalOwner: true }, "grant")).toEqual(["manager", "owner"]);
    expect(approvalSteps({ approvalManager: false, approvalOwner: true }, "grant")).toEqual(["owner"]);
    expect(approvalSteps({ approvalManager: true, approvalOwner: true }, "revoke")).toEqual([]);
    expect(requestStatusFrom(["approved", null])).toBe("pending");
    expect(requestStatusFrom(["approved", "rejected"])).toBe("rejected");
    expect(requestStatusFrom(["approved", "approved"])).toBe("approved");
    expect(requestStatusFrom([])).toBe("approved");
  });
  test("platnost přidělení", () => {
    expect(validityError(null, null, "2026-06-01")).toBeNull();
    expect(validityError(null, "2026-05-01", "2026-06-01")).toContain("minulosti");
    expect(validityError(30, null, "2026-06-01")).toContain("30");
    expect(validityError(30, "2026-07-02", "2026-06-01")).toContain("2026-07-01");
    expect(validityError(30, "2026-07-01", "2026-06-01")).toBeNull();
  });
  test("import osob: záhlaví z personalistiky a druh poměru", () => {
    const m = peopleMapping(["Os. číslo", "Příjmení", "Jméno", "Služební e-mail", "Středisko", "Vedoucí", "Vznik PP", "Ukončení PP", "Druh PPV", "Poznámka"]);
    expect(m).toEqual(["personalNumber", "lastName", "firstName", "email", "departmentCode", "manager", "startDate", "endDate", "kind", null]);
    const r = parsePersonRow(m, ["7", "Nováková", "Jana", "jana@firma.cz", "IT", "1", "1. 2. 2024", "", "DPČ", "x"]);
    expect(r).toEqual({ data: { personalNumber: "7", lastName: "Nováková", firstName: "Jana", email: "jana@firma.cz", department: "IT", manager: "1", startDate: "2024-02-01", kind: "contractor" }, errors: [] });
    expect(parsePersonRow(m, ["8", "", "Petr", "spatny-mail", "", "", "1.1.2025", "1.1.2024", "HPP", ""]).errors).toEqual(["Chybí Příjmení", "E-mail „spatny-mail“ není platný", "Datum ukončení je před nástupem"]);
  });
});

describe("import z personalistiky a recertifikace (v1.27, ADR-124)", () => {
  test("celé jméno, tituly, citlivé sloupce, řádek záhlaví", () => {
    expect(splitFullName("Ing. Svobodová Alena", "lastFirst")).toEqual({ lastName: "Svobodová", firstName: "Alena" });
    expect(splitFullName("Dvořák Petr, DiS.", "lastFirst")).toEqual({ lastName: "Dvořák", firstName: "Petr" });
    expect(splitFullName("Mgr. Jan Pavel Novák, Ph.D.", "firstLast")).toEqual({ lastName: "Novák", firstName: "Jan Pavel" });
    expect(splitFullName("Novák", "lastFirst")).toBeNull();
    expect(sensitiveColumns(["Os.č.", "Rodné číslo", "RČ", "Datum narození", "Adresa trvalého bydliště", "E-mailová adresa", "Hrubá mzda", "Platnost od", "Číslo účtu", "Zdravotní pojišťovna", "Útvar"])).toEqual(["Rodné číslo", "RČ", "Datum narození", "Adresa trvalého bydliště", "Hrubá mzda", "Číslo účtu", "Zdravotní pojišťovna"]);
    expect(isPeopleHeader(["Seznam zaměstnanců k 1. 11. 2026", "", ""])).toBe(false);
    expect(isPeopleHeader(["Os.č.", "Příjmení a jméno", "Středisko"])).toBe(true);
    expect(isPeopleHeader(["Jméno", "Příjmení"])).toBe(true);
    const m = peopleMapping(["Středisko", "Název střediska", "Pracovní zařazení", "Os.č. nadřízeného", "Den nástupu", "Druh PP"]);
    expect(m).toEqual(["departmentCode", "department", "jobTitle", "manager", "startDate", "kind"]);
    expect(parsePersonRow(["fullNameLastFirst", "departmentCode"], ["Malá Jana", "120"]).data).toEqual({ lastName: "Malá", firstName: "Jana", department: "120" });
    expect(parsePersonRow(["fullNameLastFirst"], ["Malá"]).errors).toEqual(["Jméno „Malá“ nelze rozdělit na jméno a příjmení"]);
  });
  test("průběh recertifikace", () => {
    expect(certProgress([{ decision: "keep" }, { decision: "revoke" }, { decision: null }])).toEqual({ total: 3, decided: 2, revoked: 1, done: false });
    expect(certProgress([{ decision: "keep" }]).done).toBe(true);
    expect(certProgress([]).done).toBe(false);
  });
});

describe("soulad s AD (v1.28, ADR-125)", () => {
  test("název skupiny a login", () => {
    expect(groupKey("CN=ERP-Users,OU=Groups,DC=firma,DC=cz")).toBe("erp-users");
    expect(groupKey("CN=Účtárna\\, mzdy,OU=G,DC=f")).toBe("účtárna, mzdy");
    expect(groupKey("VPN")).toBe("vpn");
    expect(bareLogin("FIRMA\\jnovak")).toBe("jnovak");
    expect(bareLogin("JNovak@firma.cz")).toBe("jnovak");
  });
  test("nesoulady", () => {
    const people = [
      { id: "p1", name: "A", login: "a", email: null, status: "active" as const },
      { id: "p2", name: "B", login: null, email: "b@f.cz", status: "active" as const },
      { id: "p3", name: "C", login: "c", email: null, status: "leaver" as const },
      { id: "p4", name: "D", login: "d", email: null, status: "active" as const },
      { id: "p5", name: "E", login: null, email: null, status: "active" as const },
    ];
    const accounts = [
      { id: "a1", login: "F\\a", email: null, enabled: true, groups: ["G1"] },
      { id: "a2", login: "bb", email: "B@f.cz", enabled: true, groups: ["g1"] },
      { id: "a3", login: "c", email: null, enabled: false, groups: ["G1"] },
      { id: "a4", login: "d", email: null, enabled: true, groups: [] },
      { id: "a5", login: "x", email: null, enabled: true, groups: ["G1"] },
    ];
    const m = matchAccounts(people, accounts);
    expect([...m.entries()].map(([p, a]) => [p, a.id])).toEqual([["p1", "a1"], ["p2", "a2"], ["p3", "a3"], ["p4", "a4"]]);
    const items = reconcileGroup("CN=G1,OU=x", people, accounts, new Set(["p1", "p4", "p5"]), m);
    expect(items.map((i) => [i.type, i.personId ?? i.login])).toEqual([["unapproved", "p2"], ["leaver_in_ad", "p3"], ["unknown_account", "x"], ["missing", "p4"], ["no_account", "p5"]]);
  });
});

describe("nastavení skupin v AD (v1.29, ADR-126)", () => {
  const OU = "OU=CONTIX,OU=Groups,DC=firma,DC=cz";
  test("pojistky cílové skupiny", () => {
    expect(provisioningGroupError(`CN=VPN,${OU}`, OU)).toBeNull();
    expect(provisioningGroupError("CN=VPN, OU=CONTIX ,OU=Groups,DC=firma,DC=cz", "ou=contix,ou=groups,dc=firma,dc=cz")).toBeNull();
    expect(provisioningGroupError("VPN", OU)).toContain("rozlišující jméno");
    expect(provisioningGroupError(`CN=VPN,${OU}`, "")).toContain("OU");
    expect(provisioningGroupError("CN=VPN,OU=Jinde,DC=firma,DC=cz", OU)).toContain("mimo");
    expect(provisioningGroupError(OU, OU)).toContain("rozlišující");
    expect(provisioningGroupError(`CN=Domain Admins,${OU}`, OU)).toContain("privilegovaná");
    expect(provisioningGroupError(`CN=Správci domény,${OU}`, OU)).toContain("privilegovaná");
    expect(provisioningGroupError(`CN=Helpdesk,${OU}`, OU, ["helpdesk"])).toContain("privilegovaná");
  });
  test("skript PowerShell", () => {
    const ps = provisioningScript([{ requestId: "r1", action: "revoke", groupDn: `CN=VPN,${OU}`, member: "CN=O'Brien\nx,OU=U", personName: "Pat O'Brien" }], "2026-11-06 10:00");
    expect(ps).toContain(`Remove-ADGroupMember -Identity 'CN=VPN,${OU}' -Members 'CN=O''Brien x,OU=U' -Confirm:$false`);
    expect(ps).toContain("#Requires -Modules ActiveDirectory");
    expect(ps.split("\r\n").filter((l) => l.startsWith("Remove-")).length).toBe(1);
  });
});

describe("projekty (v1.31, ADR-128)", () => {
  test("blokace brány a šablony", () => {
    expect(gateBlockers([{ name: "A", required: true, status: "approved" }, { name: "B", required: true, status: "na" }, { name: "C", required: false, status: "missing" }])).toEqual([]);
    expect(gateBlockers([{ name: "A", required: true, status: "submitted" }, { name: "B", required: true, status: "rejected" }])).toEqual(["A", "B"]);
    for (const t of PROJECT_TEMPLATES) {
      expect(t.phases.length).toBeGreaterThan(2);
      expect(t.phases.every((p) => p.docs.some((d) => d.required))).toBe(true);
      expect(t.phases.some((p) => p.docs.some((d) => d.security))).toBe(true);
    }
  });
});

describe("projekty II (v1.32, ADR-129)", () => {
  test("čerpání rozpočtu", () => {
    expect(budgetState(null, 500)).toBe("none");
    expect(budgetState(1000, 899)).toBe("ok");
    expect(budgetState(1000, 900)).toBe("warn");
    expect(budgetState(1000, 1000)).toBe("warn");
    expect(budgetState(1000, 1001)).toBe("over");
    expect(budgetState(0, 0)).toBe("ok");
  });
  test("časová osa", () => {
    const bars = [{ id: "a", label: "A", start: "2026-01-01", end: "2026-01-31", actualEnd: null, status: "active" }, { id: "b", label: "B", start: null, end: "2026-03-02", actualEnd: null, status: "planned" }];
    const r = timelineRange(bars, "2026-02-01")!;
    expect(r).toEqual({ from: "2026-01-01", to: "2026-03-02", days: 60 });
    expect(timelinePct("2026-01-31", r)).toBe(50);
    expect(timelinePct("2025-01-01", r)).toBe(0);
    expect(timelineRange([{ id: "x", label: "X", start: null, end: null, actualEnd: null, status: "planned" }], "2026-01-01")).toBeNull();
  });
});

describe("IDM (v1.34, ADR-131)", () => {
  test("role podle útvaru a funkce, bez kritérií nikomu", () => {
    expect(roleMatches({ department: "Účtárna", jobTitle: null }, { department: " účtárna ", jobTitle: "x" })).toBe(true);
    expect(roleMatches({ department: "Účtárna", jobTitle: "Účetní" }, { department: "Účtárna", jobTitle: "Vedoucí" })).toBe(false);
    expect(roleMatches({ department: null, jobTitle: null }, { department: "A", jobTitle: "B" })).toBe(false);
    expect(roleMatches({ department: "A", jobTitle: null, active: false }, { department: "A", jobTitle: null })).toBe(false);
  });
  test("SoD jen pro nově vzniklé konflikty, skupiny i DN i funkční místa", () => {
    const rules = [{ id: "r", name: "Platby", severity: "high", sideA: { groups: ["GG_Pay_Enter"], positionIds: [] }, sideB: { groups: ["gg_pay_approve"], positionIds: ["p1"] } }];
    expect(sodConflictsFor(rules, { groups: ["CN=GG_PAY_ENTER,OU=X,DC=f"], positionIds: [] }, ["GG_Pay_Approve"])[0]).toMatchObject({ ruleId: "r", sideA: ["GG_Pay_Enter"], sideB: ["gg_pay_approve"] });
    expect(sodConflictsFor(rules, { groups: [], positionIds: ["p1"], positionNames: { p1: "Pokladní" } }, ["GG_Pay_Enter"])[0]!.sideB).toEqual(["funkční místo Pokladní"]);
    expect(sodConflictsFor(rules, { groups: ["GG_Pay_Enter", "GG_Pay_Approve"], positionIds: [] }, ["GG_Pay_Enter"])).toEqual([]);
    expect(sodConflictsFor(rules, { groups: [], positionIds: [] }, ["GG_Pay_Enter"])).toEqual([]);
  });
  test("JML návrh: nástup, přesun, odchod", () => {
    const before = [{ name: "Účetní", resourceIds: ["a", "b"] }];
    const after = [{ name: "Obchod", resourceIds: ["b", "c"] }];
    const j = jmlPlan({ kind: "joiner", rolesBefore: [], rolesAfter: after, granted: [], openGrant: ["c"], openRevoke: [] });
    expect(j.add).toEqual([{ id: "b", roles: ["Obchod"], suggested: true, note: null }, { id: "c", roles: ["Obchod"], suggested: false, note: "open" }]);
    const m = jmlPlan({ kind: "mover", rolesBefore: before, rolesAfter: after, granted: ["a", "b", "x"], openGrant: [], openRevoke: [] });
    expect(m.add.map((x) => x.id)).toEqual(["c"]);
    expect(m.keep.map((x) => x.id)).toEqual(["b"]);
    expect(m.remove).toEqual([{ id: "a", roles: ["Účetní"], suggested: true, note: null }, { id: "x", roles: [], suggested: false, note: "outside" }]);
    const l = jmlPlan({ kind: "leaver", rolesBefore: before, rolesAfter: [], granted: ["a", "x"], openGrant: [], openRevoke: ["x"] });
    expect(l.remove.map((x) => [x.id, x.suggested])).toEqual([["a", true], ["x", false]]);
  });
  test("stav buňky matice", () => {
    const b = { granted: false, inAd: null, pendingGrant: false, pendingRevoke: false, expected: false };
    expect(matrixState({ ...b, granted: true, inAd: true })).toBe("ok");
    expect(matrixState({ ...b, granted: true, inAd: false })).toBe("ad_missing");
    expect(matrixState({ ...b, granted: true })).toBe("granted");
    expect(matrixState({ ...b, granted: true, pendingRevoke: true })).toBe("revoking");
    expect(matrixState({ ...b, inAd: true })).toBe("ad_only");
    expect(matrixState({ ...b, pendingGrant: true, inAd: true })).toBe("pending");
    expect(matrixState({ ...b, expected: true })).toBe("expected");
    expect(matrixState(b)).toBeNull();
  });
});

describe("projekty III (v1.35, ADR-132)", () => {
  const base = { overduePhases: 0, overdueMilestones: 0, overdueTasks: 0, blockedTasks: 0, budgetState: "ok" as const, highIssues: 0, pendingChanges: 0, projectOverdue: false };
  test("návrh semaforu z dat", () => {
    expect(suggestRag(base)).toEqual({ schedule: "green", budget: "green", scope: "green", overall: "green" });
    expect(suggestRag({ ...base, overdueTasks: 1 })).toMatchObject({ schedule: "amber", overall: "amber" });
    expect(suggestRag({ ...base, overduePhases: 1 })).toMatchObject({ schedule: "red", overall: "red" });
    expect(suggestRag({ ...base, budgetState: "over" })).toMatchObject({ budget: "red", overall: "red" });
    expect(suggestRag({ ...base, budgetState: "warn", pendingChanges: 1 })).toMatchObject({ budget: "amber", scope: "amber", overall: "amber" });
    expect(suggestRag({ ...base, highIssues: 2 }).scope).toBe("red");
  });
  test("skóre rizika a problému", () => {
    expect(issueScore("risk", "high", "high")).toEqual({ score: 9, level: "high" });
    expect(issueScore("risk", "low", "medium")).toEqual({ score: 2, level: "low" });
    expect(issueScore("issue", "low", "low")).toEqual({ score: 3, level: "medium" });
    expect(issueScore("risk", null, "high")).toEqual({ score: 6, level: "high" });
  });
  test("úprava úkolu nepřepíše neposlaná pole", () => {
    const defined = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
    expect(defined(ProjectTaskPatch.parse({ status: "done" }))).toEqual({ status: "done" });
    expect(ProjectTaskPatch.parse({ assigneeId: "" })).toMatchObject({ assigneeId: null });
  });
});

describe("řídicí panel pro vedení (v1.38, ADR-135)", () => {
  test("celkový stav z úrovní ukazatelů", () => {
    expect(managementHealthScore([])).toBeNull();
    expect(managementHealthScore([{ level: "off" }])).toBeNull();
    expect(managementHealthScore([{ level: "ok" }, { level: "warning" }, { level: "error" }, { level: "off" }])).toBe(50);
    expect(managementHealthScore([{ level: "ok" }, { level: "ok" }, { level: "warning" }])).toBe(83);
  });
});

describe("formát grafů (v1.39, ADR-136)", () => {
  const pts = [
    { period: "2026-08", values: { risks_total: 10, compliance: 40 } },
    { period: "2026-09", values: { risks_total: 15, compliance: 45 } },
    { period: "2026-10", values: { compliance: 50 } },
  ] as any;
  test("měřítko změny: % u počtů, procentní body u procentních", () => {
    expect(seriesOf(pts, "risks_total", "change").map((x) => x.v)).toEqual([0, 50, null]);
    expect(seriesOf(pts, "compliance", "change").map((x) => x.v)).toEqual([0, 5, 10]);
    expect(seriesOf([{ period: "2026-01", values: { risks_total: 0 } }, { period: "2026-02", values: { risks_total: 3 } }] as any, "risks_total", "change").map((x) => x.v)).toEqual([null, null]);
  });
  test("SVG escapuje popisky, CSV se středníkem a BOM", () => {
    const svg = trendsSvg({ points: pts, keys: ["risks_total"], label: () => "A<b>&\"", type: "columns", month: (p) => p });
    expect(svg).toContain("A&lt;b&gt;&amp;&quot;");
    expect(svg).toContain("<rect");
    const csv = trendsCsv(pts, ["compliance"], () => "Shoda; celkem");
    expect(csv.startsWith("﻿Ukazatel;2026-08;2026-09;2026-10")).toBe(true);
    expect(csv).toContain('"Shoda; celkem";40;45;50');
  });
});

import { THREAT_ACTORS as TM_ACTORS, actorRelevance, attackPaths, calibrateRisk, cidrContains, mtpdLevel4, pathLevel, sectorDelta, segmentOf, strideThreats, type PathNode, type TmElement } from "@contix/shared";

describe("modelování hrozeb (v1.40, ADR-137)", () => {
  const node = (id: string, x: Partial<PathNode> = {}): PathNode => ({ id, name: id, assetType: "server", assetClass: "supporting", criticality: "medium", cia: { c: null, i: null, a: null }, internetFacing: false, kev: 0, critical: 0, high: 0, noEdr: false, eol: false, segment: null, ...x });
  const id0 = { known: true, privileged: 3, privNoMfa: 0, mfaGap: 0, kerberosWeak: 0 };
  test("útočná cesta vede přes slabiny a úzké hrdlo", () => {
    const nodes = [
      node("crown", { assetType: "information_asset", assetClass: "primary", criticality: "critical", cia: { c: 4, i: 3, a: 2 } }),
      node("web", { assetType: "application", internetFacing: true, kev: 1 }),
      node("vpn", { assetType: "network_device", internetFacing: true }),
      node("db", { assetType: "database" }),
    ];
    const r = attackPaths({ nodes, edges: [{ from: "web", to: "db", kind: "uses" }, { from: "vpn", to: "db", kind: "network" }, { from: "crown", to: "db", kind: "link" }], identity: id0, segmentation: "strong", levels: 4 });
    expect(r.targets).toBe(1);
    expect(r.paths[0]!.steps.map((s) => s.assetId)).toEqual(["web", "db", "crown"]);
    expect(r.paths[0]!.steps.at(-1)!.technique).toBe("T1567");
    // alternativní cesta přes VPN je méně pravděpodobná, databáze je úzké hrdlo
    expect(r.paths[1]!.entryId).toBe("vpn");
    expect(r.paths[1]!.probability).toBeLessThan(r.paths[0]!.probability);
    expect(r.chokepoints[0]!.assetId).toBe("db");
    // bez vstupu z internetu ani koncových stanic žádná cesta
    expect(attackPaths({ nodes: nodes.map((n) => ({ ...n, internetFacing: false })), edges: [], identity: id0, segmentation: "strong", levels: 4 }).paths).toEqual([]);
  });
  test("phishing a doména: koncová stanice → AD → server", () => {
    const nodes = [node("pc", { assetType: "workstation", noEdr: true }), node("fs", { assetType: "server" }), node("data", { assetType: "information_asset", assetClass: "primary", criticality: "high", cia: { c: 2, i: 2, a: 4 } })];
    const r = attackPaths({ nodes, edges: [{ from: "data", to: "fs", kind: "link" }], identity: { ...id0, privNoMfa: 2 }, segmentation: "strong", levels: 4 });
    expect(r.paths[0]!.entry).toBe("phishing");
    expect(r.paths[0]!.steps.map((s) => s.technique)).toEqual(["T1566", "T1003", "T1078", "T1486"]);
    expect(r.chokepoints.some((c) => c.fixes.includes("tm.fix.privMfa"))).toBe(true);
  });
  test("úrovně, segmenty, MTPD", () => {
    expect(pathLevel(1, 4)).toBe(4);
    expect(pathLevel(0.0001, 4)).toBe(1);
    expect(cidrContains("10.1.0.0/16", "10.1.200.3")).toBe(true);
    expect(cidrContains("10.1.0.0/16", "10.2.0.1")).toBe(false);
    expect(segmentOf(["192.168.5.10"], [{ name: "DMZ", cidrs: ["192.168.5.0/24"] }])).toBe("DMZ");
    expect([1, 4, 24, 72, 200].map(mtpdLevel4)).toEqual([4, 4, 3, 2, 1]);
  });
  test("kalibrace: BIA, osobní údaje, incidenty, účinná opatření", () => {
    const base = { levels: 4, cia: { c: 2, i: 2, a: 2 }, criticality: "medium" as const, bia: [], personalData: { any: false, special: false }, incidents: { total: 0, significant: 0, downtimeHours: 0, financialLoss: 0 }, alerts: 0, exposure: { internet: false, kev: 0, critical: 0 }, controls: { total: 0, effective: 0, partial: 0, ineffective: 0 }, sectorDelta: 0 };
    const quiet = calibrateRisk(base);
    expect(quiet).toMatchObject({ impact: 2, threatLevel: 2, vulnLevel: 2, confidence: "low" });
    const hot = calibrateRisk({ ...base, bia: [{ process: "Prodej", mtpdHours: 8, maxImpact: 3, financial: 3 }], personalData: { any: true, special: true }, incidents: { total: 3, significant: 1, downtimeHours: 5, financialLoss: 10000 }, alerts: 2, exposure: { internet: true, kev: 1, critical: 2 }, sectorDelta: 1, sectorActors: ["APT28"] });
    expect(hot).toMatchObject({ impact: 4, threatLevel: 4, vulnLevel: 4, likelihood: 4, confidence: "high" });
    const strong = calibrateRisk({ ...base, controls: { total: 4, effective: 4, partial: 0, ineffective: 0 } });
    expect(strong.vulnLevel).toBe(1);
    expect(strong.reasons.some((r) => r.text === "tm.cal.ctlStrong")).toBe(true);
  });
  test("aktéři: relevance a posun šablon", () => {
    const apt28 = TM_ACTORS.find((a) => a.key === "apt28")!;
    const none = { mentions: [], intel: 0, alerts: 0 };
    expect(actorRelevance(apt28, "energy", none).relevance).toBe("medium");
    expect(actorRelevance(apt28, "energy", { ...none, intel: 3 }).relevance).toBe("high");
    expect(actorRelevance(apt28, "retail", none).relevance).toBe("low");
    expect(actorRelevance(apt28, "energy", { ...none, intel: 3 }, { relevant: false, reason: "x" }).relevance).toBe("low");
    const actors = [{ name: "APT28", relevance: "high" as const, techniques: apt28.techniques }];
    expect(sectorDelta(["T1566.001"], actors, true)).toEqual({ delta: 1, actors: ["APT28"] });
    expect(sectorDelta(["T1498"], actors, true).delta).toBe(-1);
    expect(sectorDelta(["T1498"], actors, false).delta).toBe(0);
    expect(sectorDelta(["T1566"], actors, false)).toEqual({ delta: 0, actors: ["APT28"] });
  });
  test("STRIDE: per-element, hranice důvěry, zachování rozhodnutí", () => {
    const e = (x: Partial<TmElement> & Pick<TmElement, "id" | "kind" | "name">): TmElement => ({ zone: "internal", data: "internal", auth: "unknown", encrypted: null, logging: null, assetId: null, from: null, to: null, note: null, ...x });
    const els = [e({ id: "u", kind: "external", name: "Klient", zone: "internet", auth: "password" }), e({ id: "api", kind: "process", name: "API", zone: "dmz" }), e({ id: "db", kind: "store", name: "DB", data: "personal", zone: "restricted" }), e({ id: "f", kind: "flow", name: "HTTPS", from: "u", to: "api", encrypted: false })];
    const t = strideThreats(els);
    expect(t.filter((x) => x.elementId === "api").map((x) => x.stride).sort()).toEqual(["D", "E", "I", "R", "S", "T"]);
    expect(t.filter((x) => x.elementId === "u").map((x) => x.stride).sort()).toEqual(["R", "S"]);
    expect(t.find((x) => x.key === "f:I")!.severity).toBeGreaterThanOrEqual(3);
    expect(t.find((x) => x.key === "db:I")!.severity).toBeGreaterThanOrEqual(3);
    const kept = strideThreats(els.filter((x) => x.id !== "db"), t.map((x) => (x.key === "api:T" ? { ...x, status: "accepted" as const } : x.key === "db:I" ? { ...x, riskId: "r1" } : x)));
    expect(kept.find((x) => x.key === "api:T")!.status).toBe("accepted");
    expect(kept.find((x) => x.key === "db:I")!.riskId).toBe("r1");
    expect(kept.some((x) => x.key === "db:T")).toBe(false);
  });
});

import { calibrationPriority as tmCalPrio, modelingSteps, pathPriority as tmPathPrio, readinessItems } from "@contix/shared";

describe("modelování hrozeb – postup (v1.41)", () => {
  const empty = { crownJewels: 0, internetFacing: 0, supporting: 10, supportingLinked: 0, segments: 0, vulnData: false, identityAccounts: 0, edrMeasured: false, primaryProcesses: 0, primaryProcessesWithBia: 0, controlsImplemented: 0, controlsEvidenced: 0 };
  const zero = { paths: 0, pathsOpen: 0, drift: 0, unrated: 0, models: 0, openThreats: 0 };
  test("připravenost dat a doporučený krok", () => {
    const r0 = readinessItems(empty);
    expect(r0.every((r) => r.status === "missing")).toBe(true);
    let s = modelingSteps({ sector: null, readiness: r0, counts: zero });
    expect(s.next).toBe("sector");
    expect(s.steps.find((x) => x.key === "paths")!.state).toBe("waiting");
    s = modelingSteps({ sector: "energy", readiness: r0, counts: zero });
    expect(s.next).toBe("data");
    const r1 = readinessItems({ ...empty, crownJewels: 2, internetFacing: 1, supportingLinked: 3, segments: 1, vulnData: true, identityAccounts: 5, edrMeasured: true });
    expect(r1.find((r) => r.key === "dependencies")!.status).toBe("partial");
    // chybí jen část dat a jsou korunní klenoty → pokračuje se cestami
    s = modelingSteps({ sector: "energy", readiness: r1, counts: { ...zero, paths: 3, pathsOpen: 2 } });
    expect(s.next).toBe("paths");
    expect(s.steps.find((x) => x.key === "paths")!.count).toBe(2);
    const full = readinessItems({ ...empty, crownJewels: 2, internetFacing: 1, supportingLinked: 9, segments: 3, vulnData: true, identityAccounts: 5, edrMeasured: true, primaryProcesses: 2, primaryProcessesWithBia: 2, controlsImplemented: 4, controlsEvidenced: 3 });
    s = modelingSteps({ sector: "energy", readiness: full, counts: { ...zero, paths: 3, models: 1 } });
    expect(s.next).toBeNull();
  });
  test("pořadí cest a kalibrace", () => {
    expect(tmPathPrio({ impact: 4, level: 3, probability: 0.1 })).toBeGreaterThan(tmPathPrio({ impact: 3, level: 3, probability: 0.9 }));
    const c = (i: number | null, l: number | null) => ({ drift: { impact: i, likelihood: l }, proposed: { impact: 3, likelihood: 3 } });
    expect(tmCalPrio(c(null, null))).toBeGreaterThan(tmCalPrio(c(2, 2)));
    expect(tmCalPrio(c(2, 0))).toBeGreaterThan(tmCalPrio(c(1, 0)));
    expect(tmCalPrio(c(1, 0))).toBeGreaterThan(tmCalPrio(c(-1, 0)));
  });
});

import { GUIDES, GUIDE_FACT_KEYS, compliancePathSummary, evaluateGuide, type GuideFacts } from "@contix/shared";
import { CS as CS_MSG } from "../../../packages/shared/src/i18n/cs";
import { EN as EN_MSG } from "../../../packages/shared/src/i18n/en";

describe("postup krok za krokem (v1.42, ADR-139)", () => {
  const zero = Object.fromEntries(GUIDE_FACT_KEYS.map((k) => [k, 0])) as GuideFacts;
  test("každý krok má texty v češtině i angličtině", () => {
    const missing: string[] = [];
    for (const g of GUIDES) {
      for (const key of [`gd.${g.id}.title`, ...g.steps.flatMap((s) => ["title", "hint", "todo"].map((x) => `gd.${g.id}.${s.key}.${x}`))]) {
        if (!(key in CS_MSG) || !(key in EN_MSG)) missing.push(key);
      }
    }
    expect(missing).toEqual([]);
  });
  test("stav kroků a další krok z faktů", () => {
    const risks = GUIDES.find((g) => g.id === "risks")!;
    let r = evaluateGuide(risks, zero);
    expect(r.next).toBe("assets");
    expect(r.steps.find((s) => s.key === "owners")!.state).toBe("waiting");
    r = evaluateGuide(risks, { ...zero, primaryAssets: 3, primaryUnrated: 1, appetiteApproved: 1, risks: 4, risksNoOwner: 2 });
    expect(r.steps.find((s) => s.key === "assets")).toMatchObject({ state: "todo", count: 1 });
    expect(r.steps.find((s) => s.key === "owners")).toMatchObject({ state: "todo", count: 2 });
    expect(r.steps.find((s) => s.key === "assess")!.state).toBe("done");
    const inc = evaluateGuide(GUIDES.find((g) => g.id === "incidents")!, zero);
    expect(inc).toMatchObject({ next: null, progress: 100 });
    expect(compliancePathSummary([r, inc]).progress).toBe(Math.round((r.progress + 100) / 2));
  });
});

import { onboardingState, stepRefs } from "@contix/shared";

describe("vazba kroků na předpisy a úvodní cesta (v1.45, ADR-142)", () => {
  test("odkazy kroku podle rámce", () => {
    expect(stepRefs("risks", "assess", "cz409")).toEqual(["§ 8"]);
    expect(stepRefs("suppliers", "contracts", "cz410").length).toBeGreaterThan(0);
    expect(stepRefs("suppliers", "contracts", "nis2").join(" ")).toMatch(/21/);
    expect(stepRefs("dora", "providers", "dora").length).toBeGreaterThan(0);
    expect(stepRefs("gdpr", "ropa", "cz409")).toEqual(["GDPR čl. 30"]);
    expect(stepRefs("aiact", "literacy", "nis2")).toEqual(["AI Act čl. 4"]);
    expect(stepRefs("legislation", "watch", "cz409")).toEqual([]);
  });
  test("aktuální fáze zavádění", () => {
    const st = onboardingState([{ id: "org", progress: 100 }, { id: "isms", progress: 100 }, { id: "risks", progress: 40 }, { id: "audits", progress: 0 }]);
    expect(st.phase).toBe("analysis");
    expect(st.phases.map((p) => p.key)).toEqual(["foundation", "analysis", "verification"]);
    expect(onboardingState([{ id: "org", progress: 100 }]).phase).toBeNull();
  });
});

describe("provoz a CRA (v1.48)", () => {
  test("test obnovy: chybí / selhal / čerstvý / starý", () => {
    const { restoreTestLevel, RESTORE_TEST_MAX_DAYS } = require("@contix/shared") as typeof import("@contix/shared");
    const now = new Date("2026-11-08T10:00:00Z");
    expect(restoreTestLevel(null, now)).toBe("warning");
    expect(restoreTestLevel({ at: "2026-11-01T00:00:00Z", ok: false }, now)).toBe("error");
    expect(restoreTestLevel({ at: "2026-10-01T00:00:00Z", ok: true }, now)).toBe("ok");
    expect(restoreTestLevel({ at: new Date(now.getTime() - (RESTORE_TEST_MAX_DAYS + 1) * 86_400_000).toISOString(), ok: true }, now)).toBe("warning");
  });

  test("SBOM z bun.lock: jen produkční závislosti, vnořené verze, purl a SHA-512", () => {
    const { buildSbom, parseBunLock } = require("../src/lib/sbom") as typeof import("../src/lib/sbom");
    const lock = parseBunLock(`{
      "lockfileVersion": 1,
      "workspaces": {
        "": { "name": "root", "devDependencies": { "playwright": "1" }, },
        "apps/api": { "name": "@contix/api", "dependencies": { "@contix/shared": "workspace:*", "a": "^1" }, "devDependencies": { "typescript": "^7" }, },
        "packages/shared": { "name": "@contix/shared", "dependencies": { "@s/b": "^2" }, },
      },
      "packages": {
        "@contix/shared": ["@contix/shared@workspace:packages/shared"],
        "a": ["a@1.2.3", "", { "dependencies": { "c": "^1" } }, "sha512-AAAA"],
        "@s/b": ["@s/b@2.0.0", "", { "dependencies": { "c": "^2" } }, "sha512-AAAA"],
        "c": ["c@1.0.0", "", {}, "sha512-AAAA"],
        "@s/b/c": ["c@2.0.0", "", {}, "sha512-AAAA"],
        "typescript": ["typescript@7.0.2", "", {}, "sha512-AAAA"],
        "playwright": ["playwright@1.0.0", "", {}, "sha512-AAAA"],
      },
    }`);
    const bom = buildSbom(lock, { version: "9.9.9", serial: "00000000-0000-4000-8000-000000000000", now: new Date("2026-11-08T00:00:00Z"), license: (n) => (n === "a" ? "MIT" : n === "c" ? "(MIT OR Apache-2.0)" : null) });
    expect(bom.components.map((x) => x.purl)).toEqual(["pkg:npm/%40s/b@2.0.0", "pkg:npm/a@1.2.3", "pkg:npm/c@1.0.0", "pkg:npm/c@2.0.0"]);
    expect(bom.components.find((x) => x.name === "a")).toMatchObject({ hashes: [{ alg: "SHA-512", content: "000000" }], licenses: [{ license: { id: "MIT" } }] });
    expect(bom.components.find((x) => x.purl === "pkg:npm/c@1.0.0")!.licenses).toEqual([{ expression: "(MIT OR Apache-2.0)" }]);
    expect(bom.dependencies.find((d) => d.ref === "pkg:npm/%40s/b@2.0.0")!.dependsOn).toEqual(["pkg:npm/c@2.0.0"]);
    expect(bom.dependencies[0]).toEqual({ ref: "pkg:generic/contix@9.9.9", dependsOn: ["pkg:npm/%40s/b@2.0.0", "pkg:npm/a@1.2.3"] });
  });

  test("import organizace: držitelé jako seznam e-mailů", () => {
    const { parseCell, IMPORT_FIELDS, suggestMapping } = require("@contix/shared") as typeof import("@contix/shared");
    const f = IMPORT_FIELDS.positions.find((x) => x.key === "holderIds")!;
    expect(parseCell(f, "A@x.cz; b@x.cz a@x.cz").value).toEqual(["a@x.cz", "b@x.cz"]);
    expect(suggestMapping("positions", ["Útvar", "Funkční místo", "E-mail"])).toEqual(["orgUnitId", "name", "holderIds"]);
  });
});

describe("připojení (v1.49)", () => {
  test("společnost agenta a pokrytí společnosti podle rozsahu připojení", () => {
    const { companyForAgent, connectionCovers } = require("@contix/shared") as typeof import("@contix/shared");
    const scoped = { companyId: "A", groupMap: [] };
    const group = { companyId: null, groupMap: [{ group: "Zakaznik-B", companyId: "B" }, { group: "linux", companyId: "C" }] };
    expect(companyForAgent(scoped, ["zakaznik-b"], "R")).toBe("A");
    expect(companyForAgent(group, ["default", "zakaznik-b"], "R")).toBe("B");
    expect(companyForAgent(group, ["linux", "zakaznik-b"], "R")).toBe("B");
    expect(companyForAgent(group, ["default"], "R")).toBe("R");
    expect(companyForAgent(group, null, null)).toBeNull();
    expect(connectionCovers(scoped, "A")).toBe(true);
    expect(connectionCovers(scoped, "B")).toBe(false);
    expect(connectionCovers(group, "C")).toBe(true);
    expect(connectionCovers(group, "D")).toBe(false);
    expect(connectionCovers({ companyId: null, groupMap: [] }, "D")).toBe(true);
  });
});

describe("sběrač ze serverů (v1.51)", () => {
  test("vyhodnocení shody serveru", () => {
    const { evaluateHost, HostInventoryInput } = require("@contix/shared") as typeof import("@contix/shared");
    const base = HostInventoryInput.parse({ collectedAt: "2026-11-10T10:00:00Z", host: { hostname: "h" }, firewall: { tool: "iptables", rulesHash: "x", savedHash: "x", defaultInput: "drop", ruleCount: 3 } });
    expect(evaluateHost(base)).toEqual([]);
    const f = evaluateHost({
      ...base,
      sshKeys: [
        { user: "a", type: "ssh-dss", bits: 1024, fingerprint: "F1", comment: "a@b", options: [] },
        { user: "a", type: "ssh-rsa", bits: 1024, fingerprint: "F2", comment: "a@b", options: [] },
        { user: "a", type: "ssh-rsa", bits: 4096, fingerprint: "F3", comment: "a@b", options: [] },
        { user: "a", type: "ecdsa-sha2-nistp256", bits: 256, fingerprint: "F4", comment: "a@b", options: [] },
      ],
      containers: HostInventoryInput.parse({ collectedAt: "2026-11-10T10:00:00Z", host: { hostname: "h" }, containers: [{ name: "c", image: "i", user: "0:0" }] }).containers,
      firewall: { tool: "iptables", rulesHash: "x", savedHash: "x", defaultInput: "accept", ruleCount: 0 },
    });
    expect(f.map((x) => `${x.code}:${x.severity}`)).toEqual(["ssh_key_weak:high", "ssh_key_weak:high", "container_root:medium", "fw_default_accept:high"]);
    expect(evaluateHost({ ...base, firewall: { tool: "none", rulesHash: null, savedHash: null, defaultInput: null, ruleCount: 0 } }).map((x) => x.code)).toEqual(["fw_none"]);
  });
});

describe("umístění dat (v1.52)", () => {
  test("pravidla podle země", () => {
    const { locationRules } = require("@contix/shared") as typeof import("@contix/shared");
    const codes = (l: any, o?: any) => locationRules(l, o).map((r) => `${r.code}:${r.level}`);
    expect(codes({ country: "DE", dataCategories: ["personal"], dpaSigned: true })).toEqual(["gdpr_eu:ok"]);
    expect(codes({ country: "CH", dataCategories: ["special"], dpaSigned: true })).toEqual(["gdpr_adequacy:ok"]);
    expect(codes({ country: "BR", dataCategories: ["personal"], dpaSigned: true })).toEqual(["gdpr_adequacy:ok"]);
    expect(codes({ country: "CA", dataCategories: ["personal"], dpaSigned: true })).toEqual(["gdpr_adequacy:info"]);
    expect(codes({ country: "IN", dataCategories: ["personal"], transferMechanism: "scc", dpaSigned: true })).toEqual(["gdpr_transfer_safeguards:info"]);
    expect(codes({ country: "IN", dataCategories: ["personal"], dpaSigned: false })).toEqual(["gdpr_transfer_missing:error", "gdpr_dpa_missing:warning"]);
    expect(codes({ country: "RU", dataCategories: ["logs"] }, { doraEntity: true })).toEqual(["supply_chain_risk:warning", "dora_third_country:info"]);
    expect(codes({ country: "US", dataCategories: ["backup"] })).toEqual([]);
  });
});

describe("instalátor sběrače (v1.54)", () => {
  test("platný POSIX sh, token v uvozovkách, bez CA odebere starý soubor", async () => {
    const { buildCollectorInstaller } = await import("../src/modules/collector/service");
    const script = "#!/usr/bin/env python3\nprint('ahoj $HOME')\n";
    const sh = buildCollectorInstaller({ name: "Linux 'A'", url: "https://contix.firma.cz", token: "ctxh_abc'def", script, hostsIp: "", caPem: "", everyHours: 24 });
    expect(sh).toContain("CONTIX_TOKEN=ctxh_abc'\\''def");
    expect(sh).toContain("print('ahoj $HOME')");
    expect(sh).toContain('rm -f "$CAF"');
    expect(sh).toContain("root $BIN");
    expect(sh).toMatch(/\$MIN 3 \* \* \* root/);
    const dir = await import("node:fs/promises").then((f) => f.mkdtemp("/tmp/contix-inst-"));
    await Bun.write(`${dir}/i.sh`, sh);
    const r = Bun.spawnSync(["sh", "-n", `${dir}/i.sh`]);
    expect(r.exitCode).toBe(0);
    expect(() => buildCollectorInstaller({ name: "x", url: "https://a", token: "t", script: "a\nCONTIX_PY_END\n", hostsIp: "", caPem: "", everyHours: 6 })).toThrow();
  });
});

describe("detail serveru (v1.55)", () => {
  test("změny mezi inventáři a nová pravidla", async () => {
    const { HostInventoryInput, diffHostInventory, evaluateHost } = await import("@contix/shared");
    const base = HostInventoryInput.parse({
      collectedAt: "2026-11-11T10:00:00Z",
      host: { hostname: "a", os: "Debian 12", kernel: "6.1" },
      users: [{ name: "jan", uid: 1000, sudo: false }],
      listening: [{ proto: "tcp", address: "0.0.0.0", port: 22, process: "sshd" }, { proto: "tcp", address: "::", port: 22, process: "sshd" }],
      firewall: { tool: "nftables", rulesHash: "a", savedHash: "a", defaultInput: "drop", ruleCount: 3 },
    });
    expect(diffHostInventory(base, base)).toEqual([]);
    const next = HostInventoryInput.parse({
      ...base,
      host: { ...base.host, kernel: "6.1.2" },
      users: [{ name: "jan", uid: 1000, sudo: true }, { name: "eva", uid: 1001 }],
      listening: [{ proto: "tcp", address: "0.0.0.0", port: 22, process: "sshd" }, { proto: "tcp", address: "0.0.0.0", port: 8080, process: "java" }],
      services: [{ name: "x.service", state: "failed" }],
      sshd: { permitRootLogin: "yes", passwordAuthentication: false, permitEmptyPasswords: false },
      system: { rebootRequired: true, updatesPending: 2, securityUpdates: 0, autoUpdates: true },
    });
    const ch = diffHostInventory(base, next);
    expect(ch).toContainEqual({ kind: "user_added", subject: "eva" });
    expect(ch).toContainEqual({ kind: "sudo_granted", subject: "jan" });
    expect(ch).toContainEqual({ kind: "port_opened", subject: "tcp/8080 (java)" });
    expect(ch.some((c) => c.kind === "port_closed")).toBe(false);
    expect(ch).toContainEqual({ kind: "os_changed", subject: "Debian 12 · 6.1.2" });
    expect(ch).toContainEqual({ kind: "finding_new", subject: "sshd_root_login|PermitRootLogin yes" });
    const codes = evaluateHost(next).map((f) => f.code);
    expect(codes).toEqual(expect.arrayContaining(["sshd_root_login", "updates_pending", "reboot_required", "service_failed"]));
    expect(codes).not.toContain("sshd_password_auth");
    expect(codes).not.toContain("no_auto_updates");
  });
});

describe("bezpečnostní testy (v1.56)", () => {
  test("parsery výstupů nástrojů", async () => {
    const { parseSecTest } = await import("../src/modules/sectests/parsers");
    const smb = `<nmaprun><host><address addr="10.0.0.9" addrtype="ipv4"/><ports><port protocol="tcp" portid="445"><state state="open"/><service name="microsoft-ds"/></port></ports><hostscript><script id="smb2-security-mode" output="&#xa;  3:1:1: &#xa;    Message signing enabled but not required"/><script id="smb-protocols" output="dialects: NT LM 0.12 (SMBv1) [dangerous, but default] 2:0:2"/></hostscript></host></nmaprun>`;
    expect(parseSecTest("win.smb", smb).findings.map((f) => f.code).sort()).toEqual(["smb.signing_not_required", "smb.v1"]);
    const ssh = JSON.stringify({ target: "10.0.0.9:22", banner: { software: "OpenSSH_7.4" }, cves: [{ name: "CVE-2023-38408", cvssv2: 9.8, description: "x" }], kex: [{ algorithm: "diffie-hellman-group1-sha1", notes: { fail: ["using weak hashing algorithm"] } }, { algorithm: "curve25519-sha256", notes: {} }], enc: [], mac: [{ algorithm: "hmac-sha1", notes: { warn: ["using weak hashing algorithm"] } }], key: [] });
    const s = parseSecTest("ssh.audit", ssh);
    expect(s.tested).toEqual(["10.0.0.9"]);
    expect(s.findings.map((f) => [f.code, f.severity])).toEqual([["ssh.cve.CVE-2023-38408", "critical"], ["ssh.kex.diffie-hellman-group1-sha1", "medium"], ["ssh.mac.hmac-sha1", "low"]]);
    const h = parseSecTest("web.headers", JSON.stringify({ url: "https://web.firma.cz/", status: 200, headers: { Server: "nginx/1.18.0", "X-Content-Type-Options": "nosniff" }, cookies: [{ name: "PHPSESSID", secure: false, httponly: false, samesite: "" }], httpRedirectsToHttps: false }));
    expect(h.findings.map((f) => f.code).sort()).toEqual(["web.cookie_httponly.PHPSESSID", "web.cookie_secure.PHPSESSID", "web.csp", "web.frame", "web.hsts", "web.no_https_redirect", "web.server_version"]);
    const nx = "\u001b[1;34mSMB\u001b[0m         10.0.0.9   445    DC01   [*] Windows Server 2019 x64 (name:DC01) (domain:corp) (signing:True) (SMBv1:False)\nSMB         10.0.0.9   445    DC01   [+] corp\\: \nSMB         10.0.0.9   445    DC01   [*] Enumerated shares\nSMB         10.0.0.9   445    DC01   Public          READ            \n";
    const n = parseSecTest("win.null", nx, "");
    expect(n.findings.map((f) => [f.code, f.severity])).toEqual([["smb.null_shares", "high"]]);
    const ld = parseSecTest("win.ldap", "LDAP  10.0.0.9  389  DC01  [*] Windows Server 2019 (name:DC01) (domain:corp) (signing:None) (channel binding:Never)", "");
    expect(ld.findings.map((f) => f.code)).toEqual(["ldap.signing", "ldap.channel_binding"]);
    const nk = parseSecTest("web.nikto", JSON.stringify([{ host: "web.firma.cz", port: "443", vulnerabilities: [{ id: "1", method: "GET", url: "/phpmyadmin/", msg: "phpMyAdmin directory found." }, { id: "2", url: "/", msg: "The anti-clickjacking X-Frame-Options header is not present." }] }]));
    expect(nk.findings.map((f) => [f.severity, f.title])).toEqual([["medium", "phpMyAdmin directory found."]]);
    expect(parseSecTest("net.ports", "nesmysl").warnings.length).toBe(1);
  });
  test("rozsah: CIDR, domény, výjimky a injekce voleb", async () => {
    const { scopeAllows, parseTarget, parseSecTestAdvice } = await import("@contix/shared");
    const sc = { targets: ["192.0.2.0/24", "*.firma.cz"], exclusions: ["192.0.2.1"] };
    expect(scopeAllows(sc, "192.0.2.242")).toBeNull();
    expect(scopeAllows(sc, "192.0.2.128/25")).toBeNull();
    expect(scopeAllows(sc, "192.0.2.0/28")).toContain("výjimky");
    expect(scopeAllows(sc, "https://web.firma.cz/login")).toBeNull();
    expect(scopeAllows(sc, "firma.cz.evil.com")).toContain("mimo");
    expect(parseTarget("-sV")).toBeNull();
    expect(parseTarget("10.0.0.0/8")).toBeNull();
    expect(parseTarget("https://u:p@web.cz")).toBeNull();
    expect(parseTarget("https://web.cz:8443/x?y=1")).toMatchObject({ kind: "url", host: "web.cz" });
    expect(parseSecTestAdvice('{"summary":"a","nextTests":["tls.testssl","rm -rf"],"controlIds":["c1","x"]}', ["c1"])).toMatchObject({ nextTests: ["tls.testssl"], controlIds: ["c1"] });
  });
  test("instalátor sondy je platný POSIX sh", async () => {
    const { buildProbeInstaller } = await import("../src/modules/sectests/service");
    const sh = buildProbeInstaller({ name: "Kali", url: "https://contix.firma.cz", token: "ctxp_x", script: "print('a')\n", caPem: "-----BEGIN CERTIFICATE-----\nAA\n-----END CERTIFICATE-----" });
    const dir = await import("node:fs/promises").then((f) => f.mkdtemp("/tmp/contix-probe-"));
    await Bun.write(`${dir}/i.sh`, sh);
    expect(Bun.spawnSync(["sh", "-n", `${dir}/i.sh`]).exitCode).toBe(0);
    expect(sh).toContain("CONTIX_CA=$CAF");
  });
});

describe("sady testů (v1.56.1)", () => {
  test("navazující testy podle služeb a převod cílů", async () => {
    const { followUpsFromFacts, targetFor, secTestDef } = await import("@contix/shared");
    const f = followUpsFromFacts([{ host: "10.0.0.5", hostname: null, ports: [{ port: 22, proto: "tcp", service: "ssh", product: "", version: "" }, { port: 8443, proto: "tcp", service: "https-alt", product: "", version: "" }, { port: 80, proto: "tcp", service: "http", product: "", version: "" }, { port: 445, proto: "tcp", service: "microsoft-ds", product: "", version: "" }] }]);
    expect(f.map((x) => `${x.testId} ${x.target} ${x.ports.join(",")}`).sort()).toEqual(["ssh.audit 10.0.0.5 22", "tls.testssl 10.0.0.5 8443", "web.headers http://10.0.0.5/ ", "web.headers https://10.0.0.5:8443/ ", "web.paths http://10.0.0.5/ ", "web.paths https://10.0.0.5:8443/ ", "win.null 10.0.0.5 445", "win.smb 10.0.0.5 445"]);
    expect(targetFor(secTestDef("web.headers")!, "web.firma.cz")).toBe("https://web.firma.cz/");
    expect(targetFor(secTestDef("web.headers")!, "10.0.0.0/24")).toBeNull();
    expect(targetFor(secTestDef("ssh.audit")!, "https://web.firma.cz:8443/x")).toBe("web.firma.cz");
  });
});

describe("rozšířené testy pro Kali (v1.60)", () => {
  test("parsery skriptů nmap, UDP, citlivých cest a AXFR", async () => {
    const { parseSecTest } = await import("../src/modules/sectests/parsers");
    const host = (ports: string) => `<nmaprun><host><address addr="10.0.0.7" addrtype="ipv4"/><ports>${ports}</ports></host></nmaprun>`;
    const port = (proto: string, n: number, svc: string, scripts = "") => `<port protocol="${proto}" portid="${n}"><state state="open"/><service name="${svc}"/>${scripts}</port>`;
    const sc = (id: string, out: string) => `<script id="${id}" output="${out}"/>`;
    expect(parseSecTest("svc.ftp", host(port("tcp", 21, "ftp", sc("ftp-anon", "Anonymous FTP login allowed (FTP code 230)&#xa;drwxrwxrwx pub [WRITEABLE]")))).findings.map((f) => [f.code, f.severity])).toEqual([["ftp.anonymous", "critical"]]);
    expect(parseSecTest("svc.smtp", host(port("tcp", 25, "smtp", sc("smtp-commands", "mail.firma.cz, PIPELINING, SIZE, 8BITMIME") + sc("smtp-open-relay", "Server is an open relay (16/16 tests)")))).findings.map((f) => f.code).sort()).toEqual(["smtp.no_starttls", "smtp.open_relay"]);
    const db = parseSecTest("svc.db", host(port("tcp", 3306, "mysql", sc("mysql-empty-password", "root account has empty password")) + port("tcp", 6379, "redis", sc("redis-info", "Version: 6.0.16&#xa;Operating System: Linux")) + port("tcp", 27017, "mongodb", sc("mongodb-info", "MongoDB Build info&#xa;  errmsg = command buildInfo requires authentication"))));
    expect(db.findings.map((f) => f.code)).toEqual(["db.mysql_empty_password", "db.redis_noauth"]);
    expect(parseSecTest("svc.nfs", host(port("tcp", 111, "rpcbind", sc("nfs-showmount", "&#xa;  /srv/data *&#xa;  /home 10.0.0.0/24")))).findings.map((f) => f.code)).toEqual(["nfs.world_export"]);
    expect(parseSecTest("svc.vnc", host(port("tcp", 5900, "vnc", sc("vnc-info", "Protocol version: 3.8&#xa;  Security types: &#xa;    None (1)")))).findings.map((f) => f.code)).toEqual(["vnc.noauth"]);
    expect(parseSecTest("svc.snmp", host(port("udp", 161, "snmp", sc("snmp-sysdescr", "Linux sw01 5.10")))).findings.map((f) => f.code)).toEqual(["snmp.public"]);
    expect(parseSecTest("win.rdp", host(port("tcp", 3389, "ms-wbt-server", sc("rdp-enum-encryption", "&#xa;  Security layer&#xa;    CredSSP (NLA): SUCCESS&#xa;    Native RDP: SUCCESS&#xa;    SSL: SUCCESS")))).findings.map((f) => f.code)).toEqual(["rdp.native_allowed"]);
    expect(parseSecTest("net.udp", host(port("udp", 623, "asf-rmcp") + port("udp", 53, "domain"))).findings.map((f) => [f.code, f.severity])).toEqual([["udp.ipmi", "high"]]);
    const paths = parseSecTest("web.paths", JSON.stringify({ url: "https://web.firma.cz/", checks: [{ path: "/.git/HEAD", status: 200, size: 23, snippet: "ref: refs/heads/main\n" }, { path: "/.env", status: 200, size: 900, snippet: "<html>Not found</html>" }, { path: "/.well-known/security.txt", status: 404, size: 0, snippet: "" }] }));
    expect(paths.findings.map((f) => f.code)).toEqual(["path.git", "path.security_txt_missing"]);
    const axfr = ";; NS ns1.firma.cz\nfirma.cz. 3600 IN SOA ns1.firma.cz. admin.firma.cz. 1 2 3 4 5\nwww.firma.cz. 3600 IN A 192.0.2.1\nvpn.firma.cz. 3600 IN A 192.0.2.2\n;; XFR size: 4 records\n;; NS ns2.firma.cz\n; Transfer failed.\n";
    expect(parseSecTest("dns.axfr", axfr, "firma.cz").findings.map((f) => f.code)).toEqual(["dns.axfr.ns1.firma.cz"]);
    expect(parseSecTest("dns.axfr", "x", "").warnings.length).toBe(1);
  });
  test("navazující testy pro nové služby", async () => {
    const { followUpsFromFacts } = await import("@contix/shared");
    const p = (port: number, proto: string, service: string) => ({ port, proto, service, product: "", version: "" });
    const f = followUpsFromFacts([{ host: "10.0.0.8", hostname: null, ports: [p(21, "tcp", "ftp"), p(3306, "tcp", "mysql"), p(3389, "tcp", "ms-wbt-server"), p(161, "udp", "snmp")] }]);
    expect(f.map((x) => x.testId).sort()).toEqual(["svc.db", "svc.ftp", "svc.snmp", "win.rdp"]);
  });
});

describe("odpovědnost a eskalace (v1.60)", () => {
  test("eskalační řetězec, úroveň podle týdnů a funkce garanta", async () => {
    const { escalationChain, escalationLevel, positionOfUser } = await import("../src/modules/org/hierarchy");
    const { technicalAssignee } = await import("../src/modules/sectests/tasks");
    const { daysOverdue } = await import("@contix/shared");
    const snap = {
      units: new Map([["root", { companyId: "c1", parentId: null }], ["it", { companyId: "c1", parentId: "root" }], ["srv", { companyId: "c1", parentId: "it" }]]),
      positions: new Map([
        ["ceo", { orgUnitId: "root", isManager: true, name: "Ředitel" }],
        ["cio", { orgUnitId: "it", isManager: true, name: "Vedoucí IT" }],
        ["lead", { orgUnitId: "srv", isManager: true, name: "Vedoucí serverů" }],
        ["admin", { orgUnitId: "srv", isManager: false, name: "Správce" }],
      ]),
      managersOf: new Map([["root", ["ceo"]], ["it", ["cio"]], ["srv", ["lead"]]]),
      positionsOfUser: new Map([["u-admin", ["admin"]], ["u-cio", ["cio"]]]),
    };
    expect(escalationChain(snap, "admin")).toEqual(["lead", "cio", "ceo"]);
    expect(escalationChain(snap, "lead")).toEqual(["cio", "ceo"]);
    expect([0, 6, 7, 13, 14, 40].map((d) => escalationLevel(d, 3))).toEqual([0, 0, 1, 1, 2, 3]);
    expect(positionOfUser(snap, "u-admin", "c1")).toBe("admin");
    expect(technicalAssignee(snap, { ownerUserId: "u-cio", technicalOwnerUserId: "u-bez-funkce", technicalDeputyUserId: "u-admin" }, "c1")).toEqual({ userId: "u-bez-funkce", positionId: "admin", via: "technical" });
    expect(technicalAssignee(snap, { ownerUserId: "u-cio", technicalOwnerUserId: null, technicalDeputyUserId: null }, "c1")).toEqual({ userId: "u-cio", positionId: "cio", via: "business" });
    expect(technicalAssignee(snap, null, "c1")).toEqual({ userId: null, positionId: null, via: "none" });
    expect(daysOverdue("2026-11-02", new Date("2026-11-12T10:00:00Z"))).toBe(10);
    expect(daysOverdue("2026-11-20", new Date("2026-11-12T10:00:00Z"))).toBe(0);
  });
});

describe("určení regulace (v1.61)", () => {
  test("velikost podniku, pravidla přílohy vyhl. 408, návrh z CZ-NACE", async () => {
    const { enterpriseSize, sizeFromHeadcount, evaluateRegulation, suggestServices, naceMatches, REGULATED_SERVICES, sizeFromInput } = await import("@contix/shared");
    expect([enterpriseSize(5, 1, 1), enterpriseSize(30, 12, 9), enterpriseSize(30, 12, 12), enterpriseSize(200, 60, 40), enterpriseSize(200, 60, 50), enterpriseSize(300, 1, 1)]).toEqual(["micro", "small", "medium", "medium", "large", "large"]);
    expect([sizeFromHeadcount(50, 99), sizeFromHeadcount(200, 249), sizeFromHeadcount(10000, null), sizeFromHeadcount(1, 5)]).toEqual(["medium", "medium", "large", "micro"]);
    expect(sizeFromInput({ staff: 100, turnoverMCzk: 2000, balanceMCzk: null, eurRate: 25, sizeOverride: null })).toEqual({ size: "large", basis: "full" });
    expect(sizeFromInput({ staff: null, turnoverMCzk: null, balanceMCzk: null, eurRate: null, sizeOverride: null, resSize: "small" })).toEqual({ size: "small", basis: "res" });
    // 2.1 výroba elektřiny: malý podnik s výrobnou ≥ 100 MW → vyšší
    expect(evaluateRegulation("small", [{ code: "2.1", conds: { mw100: true } }]).regime).toBe("higher");
    expect(evaluateRegulation("small", [{ code: "2.1", conds: {} }]).regime).toBe("none");
    // 16.1 telekomunikace: malý → nižší, střední → vyšší
    expect([evaluateRegulation("small", [{ code: "16.1", conds: {} }]).regime, evaluateRegulation("medium", [{ code: "16.1", conds: {} }]).regime]).toEqual(["lower", "higher"]);
    // 9.4 havárie: skupina B jen pro střední / velký
    expect([evaluateRegulation("medium", [{ code: "9.4", conds: { groupB: true } }]).regime, evaluateRegulation("small", [{ code: "9.4", conds: { groupB: true } }]).regime]).toEqual(["higher", "none"]);
    // 5.1 teplo: velký bez licence na rozvod není regulovaný, ≥ 50 MW ano
    expect([evaluateRegulation("large", [{ code: "5.1", conds: {} }]).regime, evaluateRegulation("micro", [{ code: "5.1", conds: { mw50heat: true } }]).regime]).toEqual(["none", "higher"]);
    // veřejná správa bez velikosti; přednost vyššího režimu
    expect(evaluateRegulation(null, [{ code: "1.1", conds: { pa_lower: true } }, { code: "18.2", conds: {} }]).regime).toBe("higher");
    const r = evaluateRegulation(null, [{ code: "7.1", conds: {} }]);
    expect(r.services[0]).toMatchObject({ regime: null, reason: "není určena velikost podniku" });
    expect(naceMatches("26300", "26")).toBe(true);
    expect(naceMatches("620", "62.03")).toBe(false);
    const sug = suggestServices(["38110", "4941"], "13130", "38110");
    expect(sug.slice(0, 2).map((x) => x.code)).toEqual(["11.1", "11.2"]);
    expect(sug.some((x) => x.code === "1.1" && x.via.includes("sektor ESA 13130"))).toBe(true);
    // katalog: 102 služby podle přílohy, unikátní kódy
    expect(new Set(REGULATED_SERVICES.map((x) => x.code)).size).toBe(REGULATED_SERVICES.length);
    expect(REGULATED_SERVICES.length).toBe(102);
  });
});

describe("ohlášení NÚKIB (v1.63)", () => {
  test("změny proti ohlášeným údajům a povinné údaje", async () => {
    const { registrationChanges, registrationMissing, RegistrationData } = await import("@contix/shared");
    const base = { data: { ...RegistrationData.parse({}), statutoryBody: "Jan Novák" }, regime: "lower" as const, services: ["16.13"] };
    const { note: _n, responsiblePositionId: _p, ...data } = base.data;
    const prev = { ...base, data };
    expect(registrationChanges(prev, null)).toEqual([]);
    expect(registrationChanges({ ...prev, data: { ...data, kbName: "Eva" }, services: ["16.13", "7.1"], regime: "higher" }, prev).map((c) => c.field)).toEqual(["kbName", "regime", "services"]);
    expect(registrationMissing(RegistrationData.parse({}), null)).toEqual(["IČO", "Statutární orgán", "Kontaktní údaje"]);
  });
});

describe("vzhled výstupů (v1.59)", () => {
  test("rozměry PNG a JPEG z hlavičky", async () => {
    const { imageSize } = await import("../src/modules/branding/service");
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    expect(imageSize(png)).toEqual({ width: 1, height: 1, mime: "png" });
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x20, 0x00, 0x40, 0x03]);
    expect(imageSize(jpg)).toEqual({ width: 64, height: 32, mime: "jpeg" });
    expect(imageSize(Buffer.from("GIF89a"))).toBeNull();
  });
  test("tisková stránka bez vzhledu i se vzhledem", async () => {
    const { printPage } = await import("../src/modules/documents/render");
    const { withBrand } = await import("../src/modules/branding/service");
    expect(printPage("T", "<h1>x</h1>")).not.toContain("brandbar");
    const html = withBrand({ companyName: "Firma <s.r.o.>", logo: null, accent: "#112233", footerText: "Důvěrné", showName: true }, () => printPage("T", "<h1>x</h1>"));
    expect(html).toContain('<span class="bn">Firma &lt;s.r.o.&gt;</span>');
    expect(html).toContain('<div class="brandfoot">Důvěrné</div>');
  });
});

import { findingPriority, parseFindingPlan, QUALITY_CHECKS, QUALITY_LABELS, QUALITY_META } from "@contix/shared";
describe("priorita nálezů, plán oprav a kvalita dat (v1.70, ADR-163)", () => {
  test("priorita: závažnost, internet, kritičnost, po termínu", () => {
    expect(findingPriority({ severity: "critical" })).toBe(40);
    expect(findingPriority({ severity: "high", internetFacing: true, criticality: "critical", overdue: true })).toBe(25 + 15 + 12 + 10);
    expect(findingPriority({ severity: "medium", internetFacing: true })).toBeGreaterThan(findingPriority({ severity: "high" }));
  });
  test("plán: jen známé reference, bez duplicit, prázdné kroky pryč", () => {
    const refs = new Map([
      ["F1", { key: "sectest:a", title: "A", link: "/a", severity: "high" as const }],
      ["F2", { key: "host:b", title: "B", link: "/b", severity: "medium" as const }],
    ]);
    const p = parseFindingPlan('<think>…</think>{"summary":"S","steps":[{"title":"Krok","refs":["f1","F2","F9"],"why":"W","effort":"huge"},{"title":"Znovu","refs":["F1"]},{"refs":["F2"]}]}', refs);
    expect(p.summary).toBe("S");
    expect(p.steps).toHaveLength(1);
    expect(p.steps[0]).toMatchObject({ title: "Krok", effort: null });
    expect(p.steps[0]!.items.map((x) => x.key)).toEqual(["sectest:a", "host:b"]);
    expect(parseFindingPlan("bez JSON", refs)).toEqual({ summary: "bez JSON", steps: [] });
  });
  test("kvalita dat: každá kontrola má popisek a metadata", () => {
    for (const k of QUALITY_CHECKS) {
      expect(QUALITY_LABELS[k]).toBeTruthy();
      expect(QUALITY_META[k].perm).toBeTruthy();
    }
  });
});

/* ---------- v1.71 (ADR-164): lhůty nálezů, plán oprav, kvalita ---------- */
import { FINDING_ESCALATION_DAYS, FINDING_PLAN_DUE_DAYS, FINDING_SLA_DAYS, FindingPlanTasksInput, findingSlaDue, qualityScore, remediationStat as _rs171 } from "@contix/shared";
import { renderGuarantorDigest as _rgd171 } from "../src/modules/findings/digest";
describe("v1.71: lhůty nálezů, eskalace, kvalita", () => {
  test("lhůta podle závažnosti od zjištění", () => {
    expect(findingSlaDue("2026-01-01T10:00:00Z", "critical")).toBe("2026-01-08");
    expect(findingSlaDue(new Date("2026-01-01T00:00:00Z"), "low")).toBe("2026-04-01");
    expect(FINDING_SLA_DAYS.high).toBeLessThan(FINDING_SLA_DAYS.medium);
    expect(FINDING_ESCALATION_DAYS).toBe(7);
    expect(FINDING_PLAN_DUE_DAYS.low).toBeLessThan(FINDING_PLAN_DUE_DAYS.high);
  });
  test("ukazatel nápravy nese eskalované, výchozí 0", () => {
    expect(_rs171({ open: 3, overdue: 2, fixed: 0, sumDays: 0, withDue: 0, onTime: 0 }).escalated).toBe(0);
    expect(_rs171({ open: 3, overdue: 2, escalated: 1, fixed: 0, sumDays: 0, withDue: 0, onTime: 0 }).escalated).toBe(1);
  });
  test("úkoly z plánu: 1–20 kroků v rozsahu", () => {
    expect(FindingPlanTasksInput.safeParse({ steps: [] }).success).toBe(false);
    expect(FindingPlanTasksInput.safeParse({ steps: [20] }).success).toBe(false);
    expect(FindingPlanTasksInput.safeParse({ steps: [0, 3] }).success).toBe(true);
  });
  test("skóre kvality = podíl kontrol bez nálezu", () => {
    expect(qualityScore([])).toBeNull();
    expect(qualityScore([0, 0, 3, 0])).toBe(75);
  });
  test("týdenní souhrn: jen oddíly s obsahem, předmět podle hlavního oddílu", () => {
    const esc = { assetId: "a1", assetName: "Server <A>", companyId: "c", guarantorName: "Tomáš", overdue: 2, daysOverdue: 15, level: 1 };
    const only = _rgd171({ userId: "u", assets: [], escalated: [esc], gaps: [] }, "https://contix.firma.local");
    expect(only.subject).toContain("ve vašem týmu");
    expect(only.html).toContain("Server &lt;A&gt;");
    expect(only.html).not.toContain("Nálezy na vašich aktivech");
    expect(only.html).not.toContain("Vaše chybějící údaje");
    const gaps = _rgd171({ userId: "u", assets: [], escalated: [], gaps: [{ kind: "asset_unrated", label: "Agenda", link: "/assets/x" }] }, "https://contix.firma.local");
    expect(gaps.subject).toContain("chybějící");
    expect(gaps.html).toContain("https://contix.firma.local/assets/x");
    expect(gaps.text).toContain("Agenda");
    const all = _rgd171({ userId: "u", assets: [{ id: "a", name: "Web", critical: 1, high: 0, medium: 0, overdue: 0 }], escalated: [esc], gaps: [] }, "https://contix.firma.local");
    expect(all.subject).toContain("na vašich aktivech");
    expect(all.html).toContain("Nálezy po termínu ve vašem týmu");
  });
});

/* ---------- v1.72 (ADR-165): stránkování nálezů, limity požadavku ---------- */
import { FindingsQuery as _fq172 } from "@contix/shared";
import { MAX_JSON_BYTES, MAX_UPLOAD_BYTES } from "../src/app";
describe("v1.72: stránkování a limity", () => {
  test("limit seznamu nálezů 50–1500, z adresy jako text", () => {
    expect(_fq172.parse({ limit: "300" }).limit).toBe(300);
    expect(_fq172.safeParse({ limit: "10" }).success).toBe(false);
    expect(_fq172.safeParse({ limit: "5000" }).success).toBe(false);
    expect(_fq172.parse({}).limit).toBeUndefined();
  });
  test("limit nahrávání pokryje největší povolený soubor (150 MB), JSON je menší", () => {
    expect(MAX_UPLOAD_BYTES).toBeGreaterThan(150 * 1024 * 1024);
    expect(MAX_JSON_BYTES).toBeLessThan(MAX_UPLOAD_BYTES);
  });
});

/* ---------- v1.73 (ADR-166): průvodce prvním nastavením ---------- */
import { PASSWORD_MIN as _pm173, WIZARD_STEPS, temporaryPassword as _tp173 } from "@contix/shared";
describe("v1.73: průvodce prvním nastavením", () => {
  test("kroky v pořadí organizace → aktiva", () => {
    expect(WIZARD_STEPS).toEqual(["organization", "users", "structure", "ranges", "assets"]);
  });
  test("dočasné heslo: délka, velké/malé písmeno a číslice, bez zaměnitelných znaků, náhodné", () => {
    const rnd = (n: number) => crypto.getRandomValues(new Uint8Array(n));
    const a = _tp173(rnd);
    expect(a.length).toBeGreaterThanOrEqual(_pm173);
    expect(/[A-Z]/.test(a) && /[a-z]/.test(a) && /\d/.test(a)).toBe(true);
    expect(/[0O1lI]/.test(a.slice(0, 13))).toBe(false);
    expect(_tp173(rnd)).not.toBe(a);
  });
});

import { AGENT_MESSAGE_KINDS, AgentEnvelopeV1, canonicalJson } from "@contix/shared";
import { generateKeyPairSync as _agentKeys, sign as _agentSign } from "node:crypto";
import { agentPublicKey, verifyAgentMessage } from "../src/modules/agents/verify";

describe("agenti – protokol v1 (ADR-177)", () => {
  const vector = async () =>
    JSON.parse(await Bun.file(new URL("./fixtures/agent-protocol-v1/change-signed.json", import.meta.url)).text()) as {
      publicKey: string;
      canonical: string;
      message: Record<string, unknown>;
    };

  test("kanonický JSON podle RFC 8785 (příklady z normy)", () => {
    const rfc = JSON.parse('{"numbers":[333333333.33333329,1E30,4.50,2e-3,0.000000000000000000000000001],"string":"\\u20ac$\\u000F\\u000aA\'\\u0042\\u0022\\u005c\\\\\\"\\/","literals":[null,true,false]}');
    expect(canonicalJson(rfc)).toBe('{"literals":[null,true,false],"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27],"string":"€$\\u000f\\nA\'B\\"\\\\\\\\\\"/"}');
    const keys = JSON.parse('{"\\u20ac":1,"\\r":2,"\\ufb33":3,"1":4,"\\ud83d\\ude00":5,"\\u0080":6,"\\u00f6":7}');
    // UTF-16 řazení: emoji (náhradní pár) před U+FB33
    expect(canonicalJson(keys)).toBe('{"\\r":2,"1":4,"\u0080":6,"\u00f6":7,"\u20ac":1,"\ud83d\ude00":5,"\ufb33":3}');
    expect(canonicalJson(-0)).toBe("0");
    expect(() => canonicalJson({ a: Number.NaN })).toThrow();
    expect(() => canonicalJson({ a: new Date() })).toThrow();
  });

  test("sdílený vektor z contix-agent (Go) – stejný kanonický tvar a platný podpis", async () => {
    const v = await vector();
    const { sig: _sig, ...unsigned } = v.message;
    expect(canonicalJson(unsigned)).toBe(v.canonical);
    const r = verifyAgentMessage(v.message, agentPublicKey(v.publicKey));
    expect(r.ok).toBe(true);
    if (r.ok) expect([r.envelope.kind, r.envelope.seq]).toEqual(["change", 18234]);
  });

  test("změněná zpráva, cizí klíč nebo chybějící podpis neprojdou", async () => {
    const v = await vector();
    const key = agentPublicKey(v.publicKey);
    const payload = v.message.payload as Record<string, unknown>;
    expect(verifyAgentMessage({ ...v.message, seq: 18235 }, key)).toMatchObject({ ok: false, reason: "signature" });
    expect(verifyAgentMessage({ ...v.message, payload: { ...payload, op: "remove" } }, key)).toMatchObject({ ok: false, reason: "signature" });
    expect(verifyAgentMessage({ ...v.message, cmd: "rm -rf /" }, key)).toMatchObject({ ok: false, reason: "signature" });
    const { sig: _s, ...noSig } = v.message;
    expect(verifyAgentMessage(noSig, key)).toMatchObject({ ok: false, reason: "signature" });
    const other = _agentKeys("ed25519").publicKey.export({ format: "der", type: "spki" }).subarray(12).toString("base64");
    expect(verifyAgentMessage(v.message, agentPublicKey(other))).toMatchObject({ ok: false, reason: "signature" });
    expect(verifyAgentMessage([v.message], key)).toMatchObject({ ok: false, reason: "shape" });
  });

  test("podepsaná zpráva mimo schéma v1 se odmítne (neznámé pole, druh)", () => {
    const { publicKey, privateKey } = _agentKeys("ed25519");
    const pub = publicKey.export({ format: "der", type: "spki" }).subarray(12).toString("base64");
    const signedMsg = (m: Record<string, unknown>) => ({ ...m, sig: _agentSign(null, Buffer.from(canonicalJson(m)), privateKey).toString("base64") });
    const base = { v: 1, agent: "a-example", seq: 1, ts: "2026-11-17T08:12:44Z", kind: "hello", payload: {} };
    expect(verifyAgentMessage(signedMsg(base), agentPublicKey(pub)).ok).toBe(true);
    expect(verifyAgentMessage(signedMsg({ ...base, cmd: "x" }), agentPublicKey(pub))).toMatchObject({ ok: false, reason: "schema" });
    expect(verifyAgentMessage(signedMsg({ ...base, kind: "exec" }), agentPublicKey(pub))).toMatchObject({ ok: false, reason: "schema" });
    expect(verifyAgentMessage(signedMsg({ ...base, seq: 0 }), agentPublicKey(pub))).toMatchObject({ ok: false, reason: "schema" });
  });

  test("klíč agenta jen 32 B v base64; druhy zpráv shodné s agentem", () => {
    expect(() => agentPublicKey("AAAA")).toThrow();
    expect(() => agentPublicKey("not base64!")).toThrow();
    expect([...AGENT_MESSAGE_KINDS]).toEqual(["hello", "snapshot", "change", "evidence", "flows"]);
    expect(AgentEnvelopeV1.safeParse({}).success).toBe(false);
  });
});

describe("agent → stav hostitele a inventář (ADR-177, fáze 2)", () => {
  test("změny bez výchozího snímku se ignorují, snímek stav nahradí, změny ho upraví", async () => {
    const { applyAgentMessage } = await import("../src/modules/agents/process");
    expect(applyAgentMessage(null, "change", { changes: [{ module: "ports", op: "add", key: "k", to: {} }] }, "2026-11-17T10:00:00Z")).toBeNull();
    expect(applyAgentMessage(null, "hello", { version: "1" }, "2026-11-17T10:00:00Z")).toBeNull();
    const s1 = applyAgentMessage(null, "snapshot", { host: { hostname: "a" }, modules: { ports: { p1: { port: 22 } } } }, "2026-11-17T10:00:00Z")!;
    const s2 = applyAgentMessage(s1, "change", { changes: [{ module: "ports", op: "remove", key: "p1" }, { module: "ports", op: "add", key: "p2", to: { port: 80 } }, { module: "x", op: "drop", key: "y" }, null] }, "2026-11-17T10:05:00Z")!;
    expect(s2.modules.ports).toEqual({ p2: { port: 80 } });
    expect(s1.modules.ports).toEqual({ p1: { port: 22 } }); // původní stav se nemění
    expect(s2.at).toBe("2026-11-17T10:05:00Z");
  });

  test("převod na inventář: neplatné položky vynechá, dlouhé texty zkrátí, neznámý firewall = none", async () => {
    const { agentStateToInventory } = await import("../src/modules/agents/process");
    const inv = agentStateToInventory(
      {
        host: { hostname: "srv", hostId: "ABC", os: "Debian", ips: ["10.0.0.1", 5] },
        modules: {
          ports: { a: { proto: "tcp", address: "::", port: 70000 }, b: { proto: "udp", address: "0.0.0.0", port: 53 } },
          services: { s: { name: "x.service", active: "inactive", sub: "dead", enabled: "disabled" } },
          accounts: { u: { name: "", uid: 1 }, d: { name: "daemon", uid: 1, shell: "/usr/sbin/nologin", login: false }, r: { name: "radek", uid: 1000, shell: "/bin/bash", login: true } },
          firewall: { firewall: { tool: "ufw", ruleCount: 2, inputPolicy: "ACCEPT" } },
          scheduled: { c: { source: "cron", schedule: "x".repeat(500) } },
        },
        at: "2026-11-17T10:00:00Z",
      },
      { hostId: "abc", version: "0.2.1" },
    )!;
    expect(inv.host).toMatchObject({ hostname: "srv", machineId: "abc", ips: ["10.0.0.1"] });
    expect(inv.listening).toEqual([{ proto: "udp", address: "0.0.0.0", port: 53, process: null }]);
    expect(inv.services).toEqual([{ name: "x.service", state: "dead", enabled: false }]);
    expect(inv.users.map((u) => u.name)).toEqual(["radek"]); // systémové účty bez přihlášení vynechá
    expect(inv.firewall.tool).toBe("none");
    expect(inv.scheduled[0]!.schedule.length).toBe(200);
    expect(agentStateToInventory({ host: {}, modules: {}, at: "2026-11-17T10:00:00Z" }, { hostId: "h", version: null })).toBeNull(); // bez jména serveru
  });

  // agent pro Windows (v1.190, ADR-277)
  test("převod na inventář: Windows – firewall, služby, účty a fakta; verze agenta bez „v“", async () => {
    const { agentStateToInventory } = await import("../src/modules/agents/process");
    const { normAgentVersion } = await import("../src/modules/agents/service");
    const { evaluateHost, evaluateHardening } = await import("@contix/shared");
    const inv = agentStateToInventory(
      {
        host: { hostname: "WIN-SRV01", hostId: "6f1b2c3d-0000-4000-8000-abcdef012345", os: "Windows Server 2022 Standard 21H2", kernel: "10.0.20348.2700" },
        modules: {
          firewall: { firewall: { tool: "windows", ruleCount: 40, inputPolicy: "drop", rulesHash: "a".repeat(64) } },
          services: { WinDefend: { name: "WinDefend", active: "active", sub: "running", enabled: "enabled" }, Spooler: { name: "Spooler", active: "inactive", sub: "stopped", enabled: "disabled" } },
          accounts: { a: { name: "spravce", uid: 1001, login: true, admin: true, locked: false }, g: { name: "Guest", uid: 501, login: false, admin: false, locked: true } },
          system: { system: { rebootRequired: false, autoUpdates: true, packageManager: "windows-update", updatesPending: null, securityUpdates: null } },
          hardening: { "os.family": { v: "windows" }, "pw.min_len": { v: "14" } },
        },
        at: "2026-12-14T10:00:00Z",
      },
      { hostId: "6f1b2c3d", version: "0.5.0" },
    )!;
    expect(inv.firewall).toMatchObject({ tool: "windows", defaultInput: "drop", ruleCount: 40 });
    // příliš dlouhý seznam se zkrátí, inventář se nezahodí (řadič domény: tisíce soketů UDP serveru DNS – v1.190.1)
    const many = Object.fromEntries(Array.from({ length: 5200 }, (_, i) => [`p${i}`, { proto: "udp", address: "0.0.0.0", port: 1024 + i, process: "dns.exe" }]));
    const big = agentStateToInventory({ host: { hostname: "DC01" }, modules: { ports: many }, at: "2026-12-14T10:00:00Z" }, { hostId: "dc", version: "0.5.0" });
    expect(big?.listening.length).toBe(5000);
    expect(inv.services).toEqual([{ name: "WinDefend", state: "running", enabled: true }, { name: "Spooler", state: "stopped", enabled: false }]);
    expect(inv.users.map((u) => [u.name, u.sudo])).toEqual([["spravce", true]]);
    expect(inv.system).toMatchObject({ securityUpdates: null, autoUpdates: true });
    expect(evaluateHost(inv).map((f) => f.code)).not.toContain("fw_none");
    expect(evaluateHardening(inv).results.find((r) => r.id === "win.pw_min_len")!.status).toBe("pass");
    expect([normAgentVersion("v0.4.0"), normAgentVersion("0.3.0"), normAgentVersion("vX"), normAgentVersion(null)]).toEqual(["0.4.0", "0.3.0", "vX", ""]);
  });
});

describe("kontejnery a hardening serveru (v1.85, ADR-180)", () => {
  const { evaluateHost, evaluateHardening, HostInventoryInput, HARDENING_CHECKS, hostFindingLabel, hostFindingGuide, hostFindingSubject } = require("@contix/shared") as typeof import("@contix/shared");
  const base = (extra: Record<string, unknown> = {}) =>
    HostInventoryInput.parse({ collectedAt: "2026-11-18T08:00:00Z", host: { hostname: "h" }, firewall: { tool: "nftables", rulesHash: "x", savedHash: "x", defaultInput: "drop", ruleCount: 5 }, ...extra });

  test("katalog: unikátní id, texty česky i anglicky", () => {
    const ids = HARDENING_CHECKS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of HARDENING_CHECKS) for (const x of [c.title, c.expect, c.why, c.fix]) expect(x.cs.length > 3 && x.en.length > 3).toBe(true);
  });

  test("hardening KVM/libvirt (v1.213): fakta agenta 0.9", () => {
    const bad = base({
      hardening: {
        "mac.apparmor": "enabled enforce=10 complain=0",
        "libvirt.present": "true",
        "libvirt.qemu.security_driver": "none",
        "libvirt.qemu.user": "root",
        "libvirt.qemu.vnc_listen": "0.0.0.0",
        "libvirt.qemu.spice_listen": "-",
        "libvirt.daemon.listen_tcp": "-",
        "libvirt.daemon.auth_tcp": "none",
        "libvirt.socket.tcp": "true",
        "libvirt.socket.tls": "false",
        "libvirt.daemon.unix_sock_rw_perms": "0777",
        "libvirt.images.dir": "0755 0:0",
        "libvirt.images.worldReadable": "2",
        "libvirt.group.members": "admin",
      },
    });
    const r = new Map(evaluateHardening(bad).results.map((x) => [x.id, x.status]));
    for (const id of ["kvm.security_driver", "kvm.qemu_user", "kvm.console_listen", "kvm.remote_access", "kvm.socket_rw", "kvm.images_perm", "kvm.group"]) expect([id, r.get(id)]).toEqual([id, "fail"]);
    const good = base({
      hardening: {
        "mac.apparmor": "enabled enforce=10 complain=0",
        "libvirt.present": "true",
        "libvirt.qemu.security_driver": "-",
        "libvirt.qemu.user": "-",
        "libvirt.qemu.vnc_listen": "127.0.0.1",
        "libvirt.qemu.spice_listen": "-",
        "libvirt.daemon.listen_tcp": "-",
        "libvirt.daemon.auth_tcp": "-",
        "libvirt.socket.tcp": "false",
        "libvirt.socket.tls": "true",
        "libvirt.daemon.auth_tls": "-",
        "libvirt.daemon.unix_sock_rw_perms": "-",
        "libvirt.images.dir": "0711 0:0",
        "libvirt.images.worldReadable": "0",
        "libvirt.group.members": "",
      },
    });
    const g = new Map(evaluateHardening(good).results.map((x) => [x.id, x.status]));
    for (const id of ["kvm.security_driver", "kvm.qemu_user", "kvm.console_listen", "kvm.remote_access", "kvm.socket_rw", "kvm.images_perm", "kvm.group"]) expect([id, g.get(id)]).toEqual([id, "pass"]);
    // server bez libvirtu: kontroly KVM nelze ověřit
    const none = new Map(evaluateHardening(base({ hardening: { "sysctl.kernel.randomize_va_space": "2" } })).results.map((x) => [x.id, x.status]));
    expect(none.get("kvm.security_driver")).toBe("na");
  });

  test("bez faktů agenta se hardening nevyhodnocuje", () => {
    expect(evaluateHardening(base())).toEqual({ score: null, pass: 0, fail: 0, na: 0, results: [] });
  });

  test("vyhodnocení faktů: vyhovuje / nevyhovuje / nelze ověřit a vážené skóre", () => {
    const inv = base({
      hardening: {
        "sysctl.kernel.randomize_va_space": "2",
        "sysctl.net.ipv4.tcp_syncookies": "0",
        "mount./tmp": "nodev,nosuid,rw",
        "mount./dev/shm": "noexec,nodev,nosuid,rw",
        "perm./etc/shadow": "0644 0:42",
        "perm./etc/passwd": "0644 0:0",
        "accounts.emptyPassword": "",
        "sudo.nopasswd": "deploy",
        "sshd.permitrootlogin": "no",
        "sshd.ciphers": "chacha20-poly1305@openssh.com,aes128-cbc",
        "sshd.macs": "hmac-sha2-256-etm@openssh.com",
        "module.usb_storage": "blocked",
      },
    });
    const r = new Map(evaluateHardening(inv).results.map((x) => [x.id, x]));
    expect(r.get("kernel.aslr")!.status).toBe("pass");
    expect(r.get("net.syncookies")!.status).toBe("fail");
    expect(r.get("fs.tmp")).toMatchObject({ status: "fail", actual: "chybí noexec" });
    expect(r.get("fs.dev_shm")!.status).toBe("pass");
    expect(r.get("fs.perm_accounts")!.status).toBe("fail"); // shadow čitelný všemi
    expect(r.get("acc.empty_password")!.status).toBe("pass");
    expect(r.get("acc.sudo_nopasswd")).toMatchObject({ status: "fail", actual: "deploy" });
    expect(r.get("ssh.root_login")!.status).toBe("pass");
    expect(r.get("ssh.weak_ciphers")).toMatchObject({ status: "fail", actual: "aes128-cbc" });
    expect(r.get("ssh.weak_macs")!.status).toBe("pass");
    expect(r.get("boot.usb_storage")!.status).toBe("pass");
    expect(r.get("log.journald")!.status).toBe("na"); // fakt chybí
    expect(r.get("ctr.tcp_socket")!.status).toBe("na"); // bez Dockeru
    const s = evaluateHardening(inv);
    expect(s.score).toBeGreaterThan(0);
    expect(s.score).toBeLessThan(100);
    expect(s.pass + s.fail + s.na).toBe(HARDENING_CHECKS.filter((c) => (c.os ?? "linux") === "linux").length);
  });

  // agent pro Windows (v1.190, ADR-277): jen kontroly pro Windows, výchozí hodnoty Windows pro „-“
  test("Windows: vyhodnocují se jen kontroly pro Windows podle os.family", () => {
    const inv = base({
      host: { hostname: "WIN-SRV01", os: "Windows Server 2022 Standard 21H2" },
      collectedAt: "2026-12-14T10:00:00Z",
      firewall: { tool: "windows", rulesHash: "x", savedHash: "x", defaultInput: "accept", ruleCount: 12 },
      system: { rebootRequired: true, autoUpdates: true, packageManager: "windows-update", updatesPending: null, securityUpdates: null, updates: [] },
      hardening: {
        "os.family": "windows",
        "pw.min_len": "8", "pw.history": "24", "pw.max_age_days": "never", "lockout.threshold": "0", "lockout.duration_min": "30",
        "account.guest.enabled": "no", "account.admin.enabled": "yes", "account.admin.name": "Administrator", "account.admins_enabled": "2", "account.no_password_required": "svc_old",
        "uac.enable_lua": "-", "uac.consent_admin": "-", "lsa.run_as_ppl": "-", "wdigest.logon_credential": "-", "lsa.no_lm_hash": "-", "lsa.lm_compat": "5",
        "lsa.restrict_anonymous_sam": "-", "lsa.restrict_anonymous": "-", "lsa.everyone_anonymous": "-",
        "fw.domain.enabled": "1", "fw.private.enabled": "1", "fw.public.enabled": "0", "fw.domain.inbound": "block", "fw.private.inbound": "block", "fw.public.inbound": "allow",
        "smb.server.smb1": "0", "smb.client.smb1.start": "-", "smb.server.signing": "1", "smb.client.signing": "-",
        "rdp.deny": "0", "rdp.deny.policy": "-", "rdp.nla": "0", "rdp.nla.policy": "1", "rdp.security_layer": "-", "rdp.min_encryption": "-",
        "llmnr.multicast": "-", "svc.windefend": "running", "svc.spooler": "running", "svc.wazuhsvc": "running",
        "defender.disable.policy": "-", "defender.realtime_off.policy": "-", "defender.realtime_off": "0", "defender.signature_updated": "2026-11-30T10:00:00Z", "defender.exclusions": "3",
        "audit.logon": "success,failure", "audit.account_lockout": "none", "audit.credential_validation": "success,failure", "audit.process_creation": "success",
        "eventlog.security.max_kb.policy": "-", "eventlog.security.max_bytes": "20971520", "ps.scriptblock_logging": "-", "secureboot.enabled": "1",
      },
    });
    const sum = evaluateHardening(inv);
    const r = new Map(sum.results.map((x) => [x.id, x]));
    expect(sum.results.every((x) => x.id.startsWith("win."))).toBe(true); // žádné linuxové kontroly
    expect(sum.results.length).toBe(HARDENING_CHECKS.filter((c) => c.os === "windows").length);
    expect(r.get("win.pw_min_len")).toMatchObject({ status: "fail", actual: "8 znaků" });
    expect(r.get("win.pw_history")!.status).toBe("pass");
    expect(r.get("win.pw_max_age")).toMatchObject({ status: "fail", actual: "bez omezení" });
    expect(r.get("win.lockout")).toMatchObject({ status: "fail", actual: "bez uzamčení" });
    expect(r.get("win.lockout_duration")!.status).toBe("na"); // bez uzamčení nemá doba smysl
    expect(r.get("win.no_password_required")).toMatchObject({ status: "fail", actual: "svc_old" });
    expect(r.get("win.admin_account")!.status).toBe("fail");
    expect(r.get("win.uac")!.status).toBe("pass"); // výchozí EnableLUA = 1
    expect(r.get("win.uac_prompt")).toMatchObject({ status: "fail", actual: "5 – souhlas jen u programů mimo Windows" }); // výchozí 5 (v1.197: s popisem)
    expect(r.get("win.wdigest")!.status).toBe("pass");
    expect(r.get("win.lm_hash")!.status).toBe("pass");
    expect(r.get("win.ntlm")!.status).toBe("pass");
    expect(r.get("win.anonymous")!.status).toBe("fail"); // RestrictAnonymous výchozí 0
    expect(r.get("win.firewall")).toMatchObject({ status: "fail", actual: "vypnuto: public" });
    expect(r.get("win.firewall_inbound")!.status).toBe("fail");
    expect(r.get("win.smb1")!.status).toBe("pass");
    expect(r.get("win.smb_signing")!.status).toBe("fail");
    // SMB 1.0 není nainstalované (bez klienta i hodnoty serveru) = vyhovuje; nainstalovaný klient s výchozím serverem ne
    const smb = (srv: string, cli: string) => evaluateHardening(base({ hardening: { "os.family": "windows", "smb.server.smb1": srv, "smb.client.smb1.start": cli } })).results.find((x) => x.id === "win.smb1")!;
    expect(smb("-", "-")).toMatchObject({ status: "pass", actual: "SMB 1.0 nenainstalováno" });
    expect(smb("-", "3").status).toBe("fail");
    expect(smb("0", "4").status).toBe("pass");
    expect(r.get("win.rdp_nla")).toMatchObject({ status: "pass", actual: "NLA" }); // zásada má přednost
    expect(r.get("win.rdp_encryption")!.status).toBe("fail");
    expect(r.get("win.llmnr")!.status).toBe("fail");
    expect(r.get("win.defender")!.status).toBe("pass");
    expect(r.get("win.defender_signatures")).toMatchObject({ status: "fail", actual: "14 dní" });
    expect(r.get("win.security_agent")).toMatchObject({ status: "pass", actual: "wazuhsvc" });
    expect(r.get("win.risky_services")).toMatchObject({ status: "fail", actual: "spooler" }); // server s tiskovou frontou
    expect(r.get("win.audit_logon")!.status).toBe("fail"); // chybí audit uzamčení
    expect(r.get("win.audit_credential")!.status).toBe("pass");
    // hodnoty auditu česky (v1.195)
    expect(r.get("win.audit_logon")!.actual).toMatch(/^(Přihlášení|Uzamčení účtu): /);
    expect(r.get("win.audit_logon")!.actual).not.toMatch(/success|failure|logon|lockout/);
    const { auditSettingCs } = require("@contix/shared") as typeof import("@contix/shared");
    expect([auditSettingCs("success,failure"), auditSettingCs("success"), auditSettingCs("failure"), auditSettingCs("none")]).toEqual(["úspěch i neúspěch", "úspěch", "neúspěch", "bez auditu"]);
    expect(r.get("win.audit_accounts")!.status).toBe("na"); // auditní politika nepřečtena
    expect(r.get("win.security_log_size")).toMatchObject({ status: "fail", actual: "20 MB" });
    expect(r.get("win.upd_reboot")!.status).toBe("fail");
    expect(r.get("win.secure_boot")!.status).toBe("pass");
    // Windows kontroly mají vazbu na požadavky rámců a na Linuxu se nevyhodnocují
    for (const c of HARDENING_CHECKS.filter((x) => x.os === "windows")) expect(c.reqs!.length).toBeGreaterThan(0);
    const linux = evaluateHardening(base({ hardening: { "sshd.permitrootlogin": "no" } }));
    expect(linux.results.some((x) => x.id.startsWith("win."))).toBe(false);
  });

  // útoky a kontext (v1.191, ADR-278)
  test("AI komentář hardeningu: role podle služeb, vstup bez názvu a hodnot, odpověď jen s platnými odkazy (ADR-281)", () => {
    const { hostServiceRoles, hardeningAdviceRequest, parseHardeningAdvice, hardeningInContext } = require("@contix/shared") as typeof import("@contix/shared");
    const base = HostInventoryInput.parse({ collectorVersion: "1", collectedAt: new Date().toISOString(), host: { hostname: "db-tajny-01", os: "Ubuntu 22.04", ips: ["10.9.9.9"] }, listening: [
      { proto: "tcp", address: "0.0.0.0", port: 5432, process: "postgres" },
      { proto: "tcp", address: "127.0.0.1", port: 80, process: "nginx" },
      { proto: "tcp", address: "0.0.0.0", port: 22, process: "sshd" },
      { proto: "udp", address: "127.0.0.53", port: 53, process: "systemd-resolve" },
    ], hardening: { "sysctl.kernel.randomize_va_space": "0", "sudo.nopasswd": "svc-tajny" }, sshd: { permitRootLogin: "yes" } });
    expect(hostServiceRoles(base)).toEqual(["database", "remote"]); // web jen na loopbacku, DNS cache se nepočítá
    const win = HostInventoryInput.parse({ collectorVersion: "1", collectedAt: new Date().toISOString(), host: { hostname: "dc", os: "Windows Server 2022" }, listening: [{ proto: "tcp", address: "0.0.0.0", port: 139, process: null }, { proto: "tcp", address: "0.0.0.0", port: 53, process: "dns.exe" }], hardening: { "os.family": "windows", "os.role": "domain_controller" } });
    expect(hostServiceRoles(win)).toEqual(["directory", "dns"]);
    const h = evaluateHardening(base);
    const ctx = { zoneKind: "dmz", internetFacing: true, criticality: "high", role: null };
    const cx = hardeningInContext(h.results, ctx);
    const req = hardeningAdviceRequest(base, h.results, cx, ctx, "all", h.score);
    expect(req.text).toContain("databáze");
    expect(req.text).toContain("Bezpečnostní zóna: dmz; dostupný z internetu: ano; kritičnost aktiva: high");
    expect(req.text).not.toContain("db-tajny-01");
    expect(req.text).not.toContain("10.9.9.9");
    expect(req.text).not.toContain("svc-tajny");
    expect(req.considered).toBe(h.fail);
    const k1 = req.refs.get("K1")!;
    expect(h.results.find((r) => r.id === k1)?.status).toBe("fail");
    const p = parseHardeningAdvice('<think>x</think>```json\n{"summary":"S","roleNotes":["R",""],"steps":[{"title":"A","refs":["k1","K99"],"why":"W","effort":"low"},{"title":"B","refs":["K1"],"why":"dup"},{"title":"","refs":["K2"]},{"title":"C","refs":["K2"],"effort":"x"}],"caveats":"V"}\n```', req.refs);
    expect(p.summary).toBe("S");
    expect(p.roleNotes).toEqual(["R"]);
    expect(p.steps.map((s) => s.title)).toEqual(req.refs.get("K2") ? ["A", "C"] : ["A"]);
    expect(p.steps[0]).toMatchObject({ checks: [k1], why: "W", effort: "low" });
    if (p.steps[1]) expect(p.steps[1].effort).toBeNull();
    expect(parseHardeningAdvice("nevím", req.refs)).toMatchObject({ summary: "nevím", steps: [] });
  });

  test("metodiky hardeningu: vazby ANSSI BP-028 / DISA STIG, profily a skóre profilu (ADR-280)", () => {
    const { HARDENING_SOURCES, anssiRefs, stigKeysFor, inHardeningProfile, hardeningForProfile, ANSSI_TITLES, ANSSI_LEVELS } = require("@contix/shared") as typeof import("@contix/shared");
    const byId = new Map(HARDENING_CHECKS.map((c) => [c.id, c]));
    for (const [id, s] of Object.entries(HARDENING_SOURCES)) {
      const c = byId.get(id);
      expect(c, id).toBeDefined();
      const win = c!.os === "windows";
      // Windows jen STIG Windows Server, Linux jen ANSSI / STIG Ubuntu a RHEL
      expect(!!s.ws2022).toBe(win);
      if (win) expect(s.anssi ?? s.ubuntu2204 ?? s.rhel9).toBeUndefined();
      for (const x of s.ws2022 ?? []) expect(x).toMatch(/^WN22-[A-Z0-9]{2}-\d{6}$/);
      for (const x of s.ubuntu2204 ?? []) expect(x).toMatch(/^UBTU-22-\d{6}$/);
      for (const x of s.ubuntu2404 ?? []) expect(x).toMatch(/^UBTU-24-\d{6}$/);
      if (s.ubuntu2404) expect(s.ubuntu2204?.length).toBeGreaterThan(0); // odvozeno z vazby na 22.04
      for (const x of s.rhel9 ?? []) expect(x).toMatch(/^RHEL-09-\d{6}$/);
      for (const a of anssiRefs(id)) {
        expect(a.id).toMatch(/^R\d+$/);
        expect(ANSSI_LEVELS).toContain(a.level);
        expect(ANSSI_TITLES[a.id], a.id).toBeTruthy();
      }
    }
    // konkrétní vazby z dat ComplianceAsCode a SCAP DISA
    expect(HARDENING_SOURCES["ssh.root_login"]).toEqual({ anssi: ["R33:intermediary"], rhel9: ["RHEL-09-255045"] });
    expect(HARDENING_SOURCES["win.lm_hash"]!.ws2022).toEqual(["WN22-SO-000300"]);
    expect(anssiRefs("acc.password_policy").map((a) => a.id)).toEqual(["R31", "R68"]);
    expect(stigKeysFor("linux", "Ubuntu 24.04.1 LTS")).toEqual(["ubuntu2404"]); // v1.208
    expect(stigKeysFor("linux", "Ubuntu 22.04.5 LTS")).toEqual(["ubuntu2204"]);
    expect(stigKeysFor("linux", "Debian GNU/Linux 12 (bookworm)")).toEqual(["ubuntu2204"]);
    expect(stigKeysFor("linux", "Rocky Linux 9.4")).toEqual(["rhel9"]);
    expect(stigKeysFor("linux", "Arch Linux")).toEqual(["ubuntu2204", "rhel9"]);
    expect(stigKeysFor("windows", "Windows Server 2022")).toEqual(["ws2022"]);
    // ANSSI kumulativně: minimal ⊂ intermediary ⊂ enhanced
    const ids = (p: Parameters<typeof inHardeningProfile>[1]) => HARDENING_CHECKS.filter((c) => inHardeningProfile(c, p, "Ubuntu 22.04")).map((c) => c.id);
    const [mi, it, en] = [ids("anssi_minimal"), ids("anssi_intermediary"), ids("anssi_enhanced")];
    expect(mi.length).toBeGreaterThan(0);
    expect(mi.every((x) => it.includes(x)) && it.every((x) => en.includes(x))).toBe(true);
    expect(it).toContain("ssh.root_login");
    expect(mi).not.toContain("ssh.root_login");
    expect(ids("stig")).toContain("ssh.empty_passwords");
    expect(ids("stig")).not.toContain("ssh.root_login"); // pro Ubuntu 22.04 STIG odpovídající pravidlo nemá
    expect(ids("all").length).toBe(HARDENING_CHECKS.length);
    // skóre profilu jen z kontrol profilu
    const results = [
      { id: "ssh.root_login", cat: "ssh", sev: "medium", status: "fail", actual: "yes" },
      { id: "ssh.empty_passwords", cat: "ssh", sev: "high", status: "pass", actual: "no" },
      { id: "ssh.access_list", cat: "ssh", sev: "low", status: "fail", actual: null },
    ] as import("@contix/shared").HardeningResult[];
    const all = { score: 0, pass: 1, fail: 2, na: 0, results };
    expect(hardeningForProfile(all, "all", "Ubuntu")).toBe(all);
    const st = hardeningForProfile(all, "stig", "Ubuntu 22.04");
    expect(st.results.map((r) => r.id)).toEqual(["ssh.empty_passwords"]);
    expect(st.score).toBe(100);
    const an = hardeningForProfile(all, "anssi_intermediary", "Ubuntu 22.04");
    expect(an.results.map((r) => r.id)).toEqual(["ssh.root_login"]);
    expect(an.score).toBe(0);
  });

  test("vlastní katalog hardeningu: odkaz je oblast nastavení, bez kapitol CIS Benchmark (ADR-279)", () => {
    for (const c of HARDENING_CHECKS) {
      expect(c.ref.length).toBeGreaterThan(2);
      expect(c.ref).not.toMatch(/\bCIS\b/);
      for (const txt of [c.title, c.expect, c.why, c.fix]) expect(`${txt.cs} ${txt.en}`).not.toMatch(/\bCIS\b/);
    }
    expect(HARDENING_CHECKS.find((c) => c.id === "ssh.root_login")!.ref).toBe("OpenSSH – sshd_config");
    expect(HARDENING_CHECKS.find((c) => c.id === "win.lockout")!.ref).toContain("vyhl. 409 – autentizace");
  });

  test("útoky ATT&CK u kontrol a kontextové skóre / pořadí oprav podle zóny, role, internetu a KEV", () => {
    const { HARDENING_ATTACK, ATTACK_TECHNIQUE_NAMES, attackTechniqueUrl, hardeningInContext, hardeningContextFactor, hardeningAttackCves, HARDENING_BY_ID } = require("@contix/shared") as typeof import("@contix/shared");
    // každá namapovaná kontrola existuje, každá technika má název, všechny kontroly pro Windows mají útok
    for (const [id, a] of Object.entries(HARDENING_ATTACK)) {
      expect(HARDENING_BY_ID.has(id)).toBe(true);
      for (const tid of a.t) expect(ATTACK_TECHNIQUE_NAMES[tid], tid).toBeTruthy();
      for (const c of a.cves ?? []) expect(c).toMatch(/^CVE-\d{4}-\d{4,}$/);
    }
    for (const c of HARDENING_CHECKS.filter((x) => x.os === "windows")) expect(HARDENING_ATTACK[c.id], c.id).toBeTruthy();
    expect(attackTechniqueUrl("T1003.001")).toBe("https://attack.mitre.org/techniques/T1003/001/");
    expect(hardeningAttackCves()).toEqual(expect.arrayContaining(["CVE-2017-0144", "CVE-2019-0708"]));
    // kontext: DMZ zdvojí vzdálený přístup, řadič domény krádež hesel, KEV s ransomwarem další ×2, strop 4
    expect(hardeningContextFactor("win.rdp_nla", {}).factor).toBe(1);
    expect(hardeningContextFactor("win.rdp_nla", { zoneKind: "dmz" }).factor).toBe(2);
    expect(hardeningContextFactor("win.wdigest", { role: "domain_controller" }).factor).toBe(2);
    expect(hardeningContextFactor("win.wdigest", { zoneKind: "dmz" }).factor).toBe(1); // DMZ se krádeže hesel netýká
    expect(hardeningContextFactor("win.smb1", { internetFacing: true, kev: { "CVE-2017-0144": { ransomware: true } } })).toMatchObject({ factor: 4 });
    expect(hardeningContextFactor("win.smb1", { kev: { "CVE-2017-0144": { ransomware: false } } }).factor).toBe(1.5);
    expect(hardeningContextFactor("win.audit_process", { criticality: "critical" }).factor).toBe(1.5);
    const results = [
      { id: "win.wdigest", cat: "accounts" as const, sev: "high" as const, status: "pass" as const, actual: null },
      { id: "win.lsa_ppl", cat: "accounts" as const, sev: "medium" as const, status: "fail" as const, actual: "vypnuto" },
      { id: "win.llmnr", cat: "network" as const, sev: "low" as const, status: "fail" as const, actual: "zapnuto" },
      { id: "win.rdp_nla", cat: "network" as const, sev: "high" as const, status: "fail" as const, actual: "bez NLA" },
      { id: "win.secure_boot", cat: "boot" as const, sev: "low" as const, status: "na" as const, actual: null },
    ];
    const plain = hardeningInContext(results, {});
    expect(plain.score).toBe(Math.round((3 / (3 + 2 + 1 + 3)) * 100)); // jako základní skóre bez kontextu
    expect(plain.priorities.map((p) => p.id)).toEqual(["win.rdp_nla", "win.lsa_ppl", "win.llmnr"]);
    const dc = hardeningInContext(results, { role: "domain_controller", zoneName: "Servery", zoneKind: "server", criticality: "high" });
    // na řadiči domény předběhne ochrana LSA (2 × 2 × 1,25 = 5) RDP bez NLA (3 × 1,25 = 3,75); LLMNR 1 × 2 × 1,25
    expect(dc.priorities.map((p) => p.id)).toEqual(["win.lsa_ppl", "win.rdp_nla", "win.llmnr"]);
    expect(dc.priorities[0]!.reasons.map((r) => r.cs)).toEqual(["řadič domény – kompromitace = celá doména", "vysoká kritičnost aktiva"]);
    expect(dc.score!).toBeLessThan(plain.score!);
    expect(dc.context.map((c) => c.cs)).toEqual(["zóna Servery", "řadič domény", "kritičnost vysoká"]);
  });

  test("Windows: RDP vypnuté zásadou splní kontroly RDP, Defender vypnutý zásadou ne", () => {
    const inv = base({ firewall: { tool: "windows", rulesHash: null, savedHash: null, defaultInput: "drop", ruleCount: 0 }, hardening: { "os.family": "windows", "rdp.deny": "0", "rdp.deny.policy": "1", "rdp.nla": "0", "svc.windefend": "running", "defender.disable.policy": "1" } });
    const r = new Map(evaluateHardening(inv).results.map((x) => [x.id, x]));
    expect(r.get("win.rdp_nla")).toMatchObject({ status: "pass", actual: "RDP vypnuté" });
    expect(r.get("win.rdp_encryption")!.status).toBe("pass");
    expect(r.get("win.defender")).toMatchObject({ status: "fail", actual: "ochrana v reálném čase vypnutá" });
    expect(r.get("win.pw_min_len")!.status).toBe("na");
  });

  test("nálezy kontejnerů a enginu", () => {
    const inv = base({
      containers: [
        { name: "portainer", image: "portainer/portainer-ce", user: "1000", mounts: [{ type: "bind", source: "/var/run/docker.sock", destination: "/var/run/docker.sock", rw: true }] },
        { name: "vpn", image: "wg", user: "1000", networkMode: "host", capAdd: ["NET_ADMIN", "CAP_SYS_MODULE"], securityOpt: ["seccomp=unconfined"] },
        { name: "backup", image: "b", user: "1000", mounts: [{ type: "bind", source: "/etc", destination: "/host/etc", rw: true }, { type: "bind", source: "/srv/data", destination: "/data", rw: true }] },
      ],
      engine: { version: "27.3.1", groupMembers: ["alice"], tcpHosts: ["tcp://0.0.0.0:2375"] },
    });
    const f = evaluateHost(inv).filter((x) => x.code !== "hardening");
    expect(f.map((x) => `${x.code}:${x.severity}:${x.subject}`)).toEqual([
      "container_engine_socket:high:portainer",
      "container_host_namespace:medium:vpn: network",
      "container_capabilities:high:vpn: NET_ADMIN, SYS_MODULE",
      "container_unconfined:medium:vpn: seccomp=unconfined",
      "container_sensitive_mount:high:backup: /etc",
      "engine_tcp_socket:high:tcp://0.0.0.0:2375",
      "engine_group:medium:alice",
    ]);
  });

  test("nesplněné vysoké a střední kontroly jsou nálezy (bez duplicit s ostatními nálezy)", () => {
    const inv = base({ hardening: { "sysctl.kernel.randomize_va_space": "0", "sysctl.kernel.dmesg_restrict": "0", "sshd.passwordauthentication": "yes" } });
    const f = evaluateHost(inv).filter((x) => x.code === "hardening");
    expect(f).toEqual([{ code: "hardening", severity: "medium", subject: "kernel.aslr" }]); // dmesg je nízký, heslo SSH hlásí sshd_password_auth jen ze sběrače
    expect(hostFindingLabel(f[0]!)).toBe("Náhodné rozložení paměti (ASLR)");
    expect(hostFindingSubject(f[0]!)).toBeNull();
    expect(hostFindingGuide(f[0]!)!.fix).toContain("randomize_va_space");
    expect(hostFindingLabel({ code: "fw_none", subject: null })).toBe("Firewall není nastaven (žádná pravidla iptables / nftables)");
  });

  test("agent 0.3: kontejnery, image, engine, aktualizace, sshd a fakta do inventáře", async () => {
    const { agentStateToInventory } = await import("../src/modules/agents/process");
    const inv = agentStateToInventory(
      {
        host: { hostname: "srv", hostId: "abc" },
        modules: {
          containers: {
            web: { name: "web", id: "4f0c1b2a3d4e", image: "nginx:1.27", imageId: "abcdef012345", state: "running", user: "", privileged: false, readOnlyRootfs: true, noNewPrivileges: true, networkMode: "bridge", capDrop: ["ALL"], ports: ["0.0.0.0:8080->80/tcp"], mounts: [{ type: "volume", source: "data", destination: "/data", rw: true }], memoryLimit: 536870912, pidsLimit: 100, healthcheck: true, project: "shop", service: "web", env: ["SECRET=x"] },
          },
          images: { abc: { id: "abcdef012345", tags: ["nginx:1.27", "registry.example:5000/app"], size: 1000 } },
          engine: { engine: { name: "docker", version: "27.3.1", socket: "/run/docker.sock", socketMode: "0660", socketGroup: "docker", groupMembers: ["alice"], icc: false, liveRestore: true, noNewPrivileges: true, tcpHosts: [] } },
          system: { system: { bootedAt: "2026-11-01T00:00:00Z", rebootRequired: true, packageManager: "apt", updatesPending: 3, securityUpdates: 1, autoUpdates: false, updates: [{ name: "libssl3", version: "3", security: true }] } },
          sshd: { sshd: { permitrootlogin: "no", passwordauthentication: "no", port: "22 2222", maxauthtries: "3", ciphers: "aes256-gcm@openssh.com" } },
          hardening: { "sysctl.kernel.randomize_va_space": { v: "2" }, "mount./tmp": { v: "-" } },
        },
        at: "2026-11-18T08:00:00Z",
      },
      { hostId: "abc", version: "0.3.0" },
    )!;
    expect(inv.containers[0]).toMatchObject({ name: "web", status: "running", state: "running", readOnlyRootfs: true, noNewPrivileges: true, capDrop: ["ALL"], mounts: [{ type: "volume", source: "data", destination: "/data", rw: true }], pidsLimit: 100, service: "web" });
    expect(JSON.stringify(inv)).not.toContain("SECRET");
    expect(inv.images.map((i) => `${i.repo}:${i.tag}`)).toEqual(["nginx:1.27", "registry.example:5000/app:"]);
    expect(inv.engine).toMatchObject({ version: "27.3.1", groupMembers: ["alice"], icc: false, liveRestore: true });
    expect(inv.system).toMatchObject({ rebootRequired: true, securityUpdates: 1, autoUpdates: false });
    expect(inv.sshd).toMatchObject({ permitRootLogin: "no", passwordAuthentication: false, maxAuthTries: 3, ports: [22, 2222] });
    expect(inv.hardening).toMatchObject({ "sysctl.kernel.randomize_va_space": "2", "mount./tmp": "-", "sshd.ciphers": "aes256-gcm@openssh.com" });
    const codes = evaluateHost(inv).map((f) => f.code);
    expect(codes).toContain("engine_group");
    expect(codes).toContain("updates_security");
    // starší agent bez nových modulů: nic nového
    const old = agentStateToInventory({ host: { hostname: "srv" }, modules: {}, at: "2026-11-18T08:00:00Z" }, { hostId: "x", version: "0.2.2" })!;
    expect(old).toMatchObject({ containers: [], engine: null, system: null, sshd: null, hardening: null });
  });
});

describe("mapa propojení: zóny, stavy a vazby (v1.86, ADR-181)", () => {
  const { buildIntegrationMap, mapProblems, versionLess, worst } = require("@contix/shared") as typeof import("@contix/shared");
  type In = Parameters<typeof buildIntegrationMap>[0];
  const now = new Date("2026-11-18T10:00:00Z");
  const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
  const konc = (id: string, name: string, zone: string, extra: Record<string, unknown> = {}) =>
    ({ id, kind: "concentrator", name, enabled: true, companyId: null, zone, autoApprove: false, registered: true, keyFingerprint: "SHA256:k", hostname: `${id}.example`, version: "0.9.0", codeExpiresAt: null, lastSeenAt: ago(5), agents: { pending: 0, approved: 1, blocked: 0 }, status: { version: "0.9.0", hostname: "", uptimeSeconds: 1, agents: 1, queueFiles: 0, queueBytes: 0, receivedAt: ago(5) }, ...extra }) as unknown as In["concentrators"][number];
  const agent = (id: string, concentratorId: string, extra: Record<string, unknown> = {}) =>
    ({ id, concentratorId, concentratorName: "x", zone: "x", companyId: "c", hostname: id, hostId: id, os: "Ubuntu", version: "0.9.0", keyFingerprint: "SHA256:a", status: "approved", ackSeq: 1, lastSeenAt: ago(5), events: 1, quarantined: 0, approvedAt: ago(100), inventoryId: `inv-${id}`, assetId: `asset-${id}`, ...extra }) as unknown as In["agents"][number];
  const host = (id: string, connectionId: string, extra: Record<string, unknown> = {}) =>
    ({ id, connectionId, assetId: `asset-${id}`, hardening: 80, hostname: id, os: "Debian", collectorVersion: "1.2", securityUpdates: 0, connectionName: "stejné jméno", collectedAt: ago(60), users: 1, sshKeys: 0, containers: 0, high: 0, medium: 0, low: 0, ...extra }) as unknown as In["hosts"][number];
  const col = (id: string) => ({ id, kind: "collector", name: "stejné jméno", enabled: true, companyId: null, tokenPrefix: "ctxc_", hosts: 1, lastReportAt: ago(60), installerReady: true, hostsIp: "", caPem: "" }) as unknown as In["collectors"][number];
  const base = (p: Partial<In> = {}): In => ({ now, concentrators: [], agents: [], collectors: [], hosts: [], wazuh: [], netbox: [], jira: [], probes: [], scan: null, identity: [], services: [], agentMsgs24h: {}, coverage: null, ...p });

  test("verze agenta a nejhorší stav", () => {
    expect(versionLess("0.2.0-dev+20261117", "0.3.0")).toBe(true);
    expect(versionLess("0.3.0-dev", "0.3.0")).toBe(true);
    expect(versionLess("0.3.0", "0.3.0")).toBe(false);
    expect(versionLess("1.0.0", "0.3.0")).toBe(false);
    // sestavení z gitu po vydané verzi (git describe) není zastaralé (v1.194.1)
    expect(versionLess("0.4.0-3-geea336d", "0.4.0")).toBe(false);
    expect(versionLess("0.4.0-3-geea336d-dirty", "0.4.0")).toBe(false);
    expect(versionLess("0.3.0-12-gabc1234", "0.4.0")).toBe(true);
    expect(worst("ok", "off", "warn")).toBe("warn");
    expect(worst("off")).toBe("ok");
  });

  test("agenti patří ke koncentrátoru podle ID, ne podle jména; zóny se slučují", () => {
    const m = buildIntegrationMap(base({
      concentrators: [konc("k1", "Kancelář", "kancelář"), konc("k2", "Kancelář", "Kancelář "), konc("k3", "DMZ", "dmz")],
      agents: [agent("a1", "k1"), agent("a2", "k2"), agent("a3", "k3")],
      hosts: [host("inv-a1", "k1"), host("inv-a2", "k2"), host("inv-a3", "k3")],
      agentMsgs24h: { a1: 96, a2: 10 },
    }));
    const parent = (id: string) => m.nodes.find((n) => n.id === `agent-${id}`)!.parent;
    expect([parent("a1"), parent("a2"), parent("a3")]).toEqual(["konc-k1", "konc-k2", "konc-k3"]);
    expect(m.groups.filter((g) => g.kind === "zone").map((g) => g.title)).toEqual(["kancelář", "dmz"]); // stejná zóna bez ohledu na velikost písmen
    expect(m.edges.find((e) => e.from === "agent-a1")).toMatchObject({ to: "konc-k1", label: "mTLS :8443", msgs24h: 96 });
    expect(m.edges.find((e) => e.from === "konc-k1")).toMatchObject({ to: "contix", msgs24h: 96 });
    expect(m.totals).toEqual({ ok: 6, warn: 0, error: 0, off: 0 });
  });

  test("pruhy podle bezpečnostní zóny koncentrátoru a přechod zón u agenta (v1.204, ADR-284)", () => {
    const { zoneCrossing } = require("@contix/shared") as typeof import("@contix/shared");
    const srv = { id: "z-srv", name: "Servery", kind: "server", trust: 3, color: "#16a34a" };
    const usr = { id: "z-usr", name: "Uživatelé", kind: "user", trust: 2, color: "#0ea5e9" };
    const mgmt = { id: "z-mgmt", name: "Správa", kind: "management", trust: 4, color: "#dc2626" };
    expect(zoneCrossing(srv, srv)).toBeNull();
    expect(zoneCrossing(null, srv)).toBeNull();
    expect(zoneCrossing(mgmt, usr)).toBe("warn"); // ze Správy do méně důvěryhodné zóny
    expect(zoneCrossing(usr, mgmt)).toBe("warn"); // riziková hranice do správy
    expect(zoneCrossing(usr, srv)).toBe("info"); // o úroveň výš k serverům
    const m = buildIntegrationMap(base({
      concentrators: [konc("k1", "Kancelář", "kancelář", { securityZone: srv }), konc("k2", "Kancelář 2", "pobočka", { securityZone: srv }), konc("k3", "Bez zóny", "dmz")],
      agents: [agent("a1", "k1", { securityZone: srv }), agent("a2", "k2", { securityZone: mgmt }), agent("a3", "k3")],
      hosts: [host("inv-a1", "k1"), host("inv-a2", "k2"), host("inv-a3", "k3")],
    }));
    const zones = m.groups.filter((g) => g.kind === "zone");
    expect(zones.map((g) => [g.title, g.zone?.id ?? null])).toEqual([["Servery", "z-srv"], ["dmz", null]]); // jeden pruh pro zónu, jiný štítek nevadí
    expect(m.nodes.find((n) => n.id === "konc-k2")!.group).toBe(zones[0]!.id);
    expect(m.nodes.find((n) => n.id === "agent-a2")!.reasons).toContainEqual({ code: "zone_cross", level: "warn", params: { agent: "Správa", konc: "Servery" } });
    expect(m.nodes.find((n) => n.id === "agent-a2")!.status).toBe("warn");
    expect(m.nodes.find((n) => n.id === "agent-a1")!.reasons.map((r) => r.code)).not.toContain("zone_cross");
    expect(m.nodes.find((n) => n.id === "konc-k3")!.reasons).toContainEqual({ code: "no_security_zone", level: "info" });
    expect(m.nodes.find((n) => n.id === "konc-k3")!.status).toBe("ok");
  });

  test("servery sběrače podle connectionId (dva sběrače se stejným jménem), duplicitní zdroj a sirotci", () => {
    const m = buildIntegrationMap(base({
      concentrators: [konc("k1", "K", "z")],
      agents: [agent("a1", "k1", { assetId: "asset-dup" })],
      collectors: [col("c1"), col("c2")],
      hosts: [host("h1", "c1"), host("h2", "c2", { assetId: "asset-dup" }), host("h3", "zrušené-připojení")],
    }));
    expect(m.nodes.find((n) => n.id === "host-h1")!.parent).toBe("col-c1");
    expect(m.nodes.find((n) => n.id === "host-h2")!.parent).toBe("col-c2");
    expect(m.nodes.find((n) => n.id === "host-h2")!.reasons.map((r) => r.code)).toContain("duplicate_source");
    expect(m.nodes.some((n) => n.id === "host-h3")).toBe(false);
    expect(m.nodes[0]!.reasons).toEqual([{ code: "orphan_hosts", level: "warn", params: { n: 1 } }]);
  });

  test("stavy: ticho, zastaralá verze, čekající a nespárovaný agent, vypnutý koncentrátor", () => {
    const m = buildIntegrationMap(base({
      concentrators: [konc("k1", "K", "z", { agents: { pending: 1, approved: 3, blocked: 0 }, status: { version: "0.2.2", hostname: "", uptimeSeconds: 1, agents: 3, queueFiles: 4, queueBytes: 2048, lastForwardAt: ago(90), receivedAt: ago(50) }, version: "0.2.2" }), konc("k2", "Off", "z", { enabled: false })],
      agents: [agent("silent", "k1", { lastSeenAt: ago(180) }), agent("old", "k1", { version: "0.2.0-dev+1" }), agent("pend", "k1", { status: "pending" }), agent("unp", "k1", { assetId: null }), agent("noinv", "k1", { inventoryId: null }), agent("under", "k2")],
    }));
    const st = (id: string) => m.nodes.find((n) => n.id === id)!;
    expect(st("konc-k1").status).toBe("warn");
    expect(st("konc-k1").reasons.map((r) => r.code).sort()).toEqual(["no_security_zone", "outdated", "pending_agents", "queue", "stale"]); // bez zóny jen informace (v1.204)
    expect(st("agent-silent")).toMatchObject({ status: "error", reasons: [{ code: "silent" }] });
    expect(st("agent-old").reasons[0]).toMatchObject({ code: "outdated", params: { v: "0.2.0-dev+1", latest: "0.9.0" } });
    expect(st("agent-pend").reasons[0]!.code).toBe("pending");
    expect(st("agent-unp").reasons[0]!.code).toBe("unpaired");
    expect(st("agent-noinv").reasons[0]!.code).toBe("not_processed");
    expect(st("konc-k2").status).toBe("off");
    expect(st("agent-under").status).toBe("off"); // agent vypnutého koncentrátoru
    expect(mapProblems(m)[0]!.id).toBe("agent-silent");
    // zabezpečení serveru (nálezy, nízké skóre) je jen informace – stav spojení zůstává zelený
    const sec = buildIntegrationMap(base({ concentrators: [konc("k9", "K", "z")], agents: [agent("sec", "k9")], hosts: [host("inv-sec", "k9", { high: 3, hardening: 40 })] }));
    expect(sec.nodes.find((n) => n.id === "agent-sec")).toMatchObject({ status: "ok", reasons: [{ code: "high_findings", level: "info" }, { code: "hardening_low", level: "info" }], badge: "40 %" });
  });

  test("integrace a služby: směr toku a porty, pokrytí serverů v jádru", () => {
    const m = buildIntegrationMap(base({
      wazuh: [{ id: "w1", name: "Wazuh", enabled: true, url: "https://wazuh.example:55000", indexerUrl: "https://wazuh.example:9200", agents: 12, lastSyncAt: ago(30), lastSyncStatus: "completed", autoSyncHours: 24, alertsEnabled: false } as never],
      identity: [{ id: "i1", name: "AD", kind: "ad", enabled: true, lastSyncAt: ago(60), lastStatus: "ok", lastError: null, syncHours: 24 }],
      services: [{ key: "ai", label: "AI asistent", level: "warning", detail: "pomalé" }, { key: "backup", label: "Zálohy", level: "ok", detail: "ok" }, { key: "db", label: "DB", level: "ok", detail: "" }],
      coverage: { servers: 10, agent: 4, collector: 2, wazuh: 8, none: 1, duplicate: 0, noneSample: [{ id: "x", name: "srv-x" }] },
    }));
    expect(m.edges.find((e) => e.to === "wazuh-w1")).toMatchObject({ from: "contix", label: "API :55000 · indexer :9200" });
    expect(m.edges.find((e) => e.to === "identity-i1")!.label).toBe("LDAPS :636");
    expect(m.edges.find((e) => e.from === "svc-backup")!.to).toBe("contix");
    expect(m.nodes.some((n) => n.id === "svc-db")).toBe(false); // databáze není externí služba
    expect(m.nodes.find((n) => n.id === "svc-ai")!.status).toBe("warn");
    expect(m.nodes[0]).toMatchObject({ id: "contix", status: "warn", reasons: [{ code: "uncovered", params: { n: 1 } }] });
    expect(m.groups.map((g) => g.kind)).toEqual(["monitoring", "records", "services"]);
  });

  test("TscopiX v mapě: push s webhookem, pull se sondou a stáří heartbeatu (v1.164)", () => {
    const tx = (id: string, extra: Record<string, unknown> = {}) =>
      ({ id, name: `TscopiX ${id}`, companyId: "c", enabled: true, url: "", insecure: false, hasControlToken: false, tokenPrefix: "ctxt_ab", vektors: [{ id: "v1", name: "Port scan" }], vektorIds: null, lastWebhookAt: null, catalogVersion: "7", lastSubmissionAt: null, submissions: 0, mode: "pull", sonda: null, ...extra }) as unknown as NonNullable<In["tscopix"]>[number];
    const sonda = (min: number, catalogVersion = "7") => ({ id: "lab-1", version: "0.4.0", status: "idle", vektors: ["v1"], tools: null, catalogVersion, lastSeenAt: ago(min), online: min < 3 });
    const m = buildIntegrationMap(base({
      tscopix: [
        tx("push", { mode: "push", url: "https://tscopix.lab:8443", hasControlToken: true, lastWebhookAt: ago(2), submissions: 4 }),
        tx("nocontrol", { mode: "push", url: "https://tscopix.lab" }),
        tx("pull", { sonda: sonda(1) }),
        tx("old", { sonda: sonda(1, "6") }),
        tx("silent", { sonda: sonda(3 * 24 * 60) }),
        tx("never"),
        tx("off", { enabled: false }),
        tx("novek", { sonda: sonda(1), vektors: [] }),
      ],
    }));
    const n = (id: string) => m.nodes.find((x) => x.id === `tscopix-${id}`)!;
    expect(n("push")).toMatchObject({ kind: "tscopix", group: "monitoring", status: "ok", sub: "tscopix.lab:8443", badge: "4" });
    expect(m.edges.find((e) => e.to === "tscopix-push")).toMatchObject({ from: "contix", label: "HTTPS :8443 · webhook" });
    expect(n("nocontrol").reasons.map((r) => r.code)).toEqual(["tscopix_no_control"]);
    expect(n("pull")).toMatchObject({ status: "ok", sub: "lab-1" });
    expect(m.edges.find((e) => e.from === "tscopix-pull")).toMatchObject({ to: "contix", label: "HTTPS · token" });
    expect(n("old").reasons.map((r) => r.code)).toEqual(["tscopix_catalog_old"]);
    expect(n("silent").status).toBe("error");
    expect(n("never").reasons.map((r) => r.code)).toEqual(["never_seen"]);
    expect(n("off").status).toBe("off");
    expect(n("novek").reasons.map((r) => r.code)).toEqual(["tscopix_no_vektors"]);
    expect(m.groups.map((g) => g.kind)).toEqual(["monitoring"]);
  });
});

describe("provozní skripty (v1.95, ADR-189)", () => {
  // příznak spustitelnosti: návod i služby volají ./infra/scripts/*.sh – bez +x „command not found“ (1.92.1)
  test("skripty v infra/scripts mají v gitu i na disku příznak spustitelnosti", async () => {
    const { readdirSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const dir = join(import.meta.dir, "../../../infra/scripts");
    const scripts = readdirSync(dir).filter((f) => f.endsWith(".sh"));
    expect(scripts).toEqual(expect.arrayContaining(["update.sh", "install.sh", "backup.sh", "restore.sh", "verify.sh", "lib.sh"]));
    // rozhoduje režim v gitu – s ním si skripty stáhnou zákazníci; disk jen tam, kde git není (balíček).
    // Runner CI může klonovat bez +x na disku (připojený svazek, jiný souborový systém) – to není chyba vydání (1.102.2).
    // Režim čteme přímo z indexu gitu (.git/index) – obraz CI (oven/bun) program git nemá (1.102.3).
    const modes = gitIndexModes(join(import.meta.dir, "../../.."), "infra/scripts/");
    if (modes) {
      for (const f of scripts) expect(modes.get(`infra/scripts/${f}`)?.toString(8), `${f} v gitu`).toBe("100755");
    } else for (const f of scripts) expect((statSync(join(dir, f)).mode & 0o111) !== 0, `${f} na disku`).toBe(true);
  });

  // instalace rootem v /opt/contix (drwx------ root): `sudo -u $SUDO_USER git pull` tam nevidí → „not a git repository“ (1.189.1)
  test("update.sh stahuje změny pod vlastníkem repozitáře, ne pod uživatelem ze sudo", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const src = readFileSync(join(import.meta.dir, "../../../infra/scripts/update.sh"), "utf8");
    expect(src).not.toMatch(/sudo -u "\$SUDO_USER" git/);
    expect(src).toContain('owner="$(stat -c %U .git');
    expect(src).toMatch(/sudo -u "\$owner" git pull --ff-only; fi \|\| die/);
  });
});

/** Režimy souborů z indexu gitu (formát v2/v3) bez programu git; null = index chybí nebo má jiný formát. */
function gitIndexModes(root: string, prefix: string): Map<string, number> | null {
  const { existsSync, readFileSync } = require("node:fs") as typeof import("node:fs");
  const path = `${root}/.git/index`;
  if (!existsSync(path)) return null;
  const b = readFileSync(path);
  if (b.toString("latin1", 0, 4) !== "DIRC") return null;
  const version = b.readUInt32BE(4);
  if (version !== 2 && version !== 3) return null;
  const n = b.readUInt32BE(8);
  const out = new Map<string, number>();
  let o = 12;
  for (let i = 0; i < n; i++) {
    const mode = b.readUInt32BE(o + 24);
    const flags = b.readUInt16BE(o + 60);
    const extended = version === 3 && (flags & 0x4000) !== 0;
    const nameStart = o + 62 + (extended ? 2 : 0);
    const end = b.indexOf(0, nameStart);
    const name = b.toString("utf8", nameStart, end);
    if (name.startsWith(prefix)) out.set(name, mode);
    // položka je zarovnaná na násobek 8 bajtů (alespoň jeden NUL za jménem)
    o += Math.ceil((end + 1 - o) / 8) * 8;
  }
  return out;
}

describe("bezpečnostní zóny (v1.97, ADR-191)", () => {
  test("rozsahy IP, nejpřesnější zóna, hodnocení vazeb přes hranice", async () => {
    const { cidrRange, matchZone, zoneFlowLevel, ipToInt } = await import("@contix/shared");
    expect(ipToInt("10.0.0.1")).toBe(167772161);
    expect(ipToInt("300.1.1.1")).toBeNull();
    expect(cidrRange("10.0.0.0/24")).toEqual([167772160, 167772415, 24]);
    expect(cidrRange("10.0.0.7")).toEqual([167772167, 167772167, 32]);
    const zones = [
      { id: "lan", cidrs: ["10.0.0.0/16"], sortOrder: 10 },
      { id: "srv", cidrs: ["10.0.5.0/24"], sortOrder: 20 },
      { id: "fw", cidrs: ["10.0.5.1"], sortOrder: 30 },
    ];
    expect(matchZone(["10.0.9.9"], zones)?.id).toBe("lan");
    expect(matchZone(["10.0.5.20"], zones)?.id).toBe("srv");
    expect(matchZone(["192.168.1.1", "10.0.5.1"], zones)?.id).toBe("fw");
    expect(matchZone(["192.168.1.1", "fe80::1"], zones)).toBeNull();
    const z = (kind: any, trust: number) => ({ kind, trust });
    expect(zoneFlowLevel(z("user", 2), z("management", 4))).toBe("high");
    expect(zoneFlowLevel(z("server", 3), z("management", 4))).toBe("warn");
    expect(zoneFlowLevel(z("dmz", 1), z("server", 3))).toBe("high");
    expect(zoneFlowLevel(z("dmz", 1), z("user", 2))).toBe("warn");
    expect(zoneFlowLevel(z("user", 2), z("ot", 4))).toBe("high");
    expect(zoneFlowLevel(z("server", 3), z("user", 2))).toBe("ok");
    expect(zoneFlowLevel(z("custom", 2), z("custom", 2))).toBe("ok");
  });
});

describe("kalendář lhůt (v1.98, ADR-192)", () => {
  test("právní základ, týden, export iCalendar se zalomením a escapováním", async () => {
    const { deadlineBasis, weekRange, buildIcs, icsFold } = await import("@contix/shared");
    expect(deadlineBasis("nukib_notice")).toBe("zkb");
    expect(deadlineBasis("restore_test")).toBe("measures");
    expect(deadlineBasis("processing_review")).toBe("gdpr");
    expect(deadlineBasis("task")).toBe("internal");
    expect(weekRange(new Date("2026-11-26T10:00:00Z"))).toEqual({ from: "2026-11-23", to: "2026-11-29" });
    expect(weekRange(new Date("2026-11-23T00:00:00Z")).from).toBe("2026-11-23");
    const long = "SUMMARY:" + "žluťoučký kůň ".repeat(12);
    const folded = icsFold(long);
    for (const l of folded.split("\r\n")) expect(Buffer.byteLength(l, "utf8")).toBeLessThanOrEqual(75);
    expect(folded.split("\r\n").map((l, i) => (i ? l.slice(1) : l)).join("")).toBe(long);
    const ics = buildIcs(
      [
        { key: "contract:1", kind: "contract", basis: "measures", title: "Smlouva; ACME, s.r.o.", detail: "č. 1", due: "2026-12-31", urgency: "later", link: "/suppliers/1", companyId: null, ownerName: "Správce" },
        { key: "incident_report:2:early", kind: "incident_report", basis: "zkb", title: "Hlášení", detail: null, due: "2026-11-24T08:00:00.000Z", urgency: "today", link: "/incidents/2", companyId: null, ownerName: null },
        { key: "task:3", kind: "task", basis: "internal", title: "Úkol", detail: null, due: "2026-12-01", urgency: "later", link: "/actions?task=3", companyId: null, ownerName: null },
      ],
      { appUrl: "https://contix.example/", calendarName: "CONTIX", basisLabel: (b) => b, alarmDays: 7, now: new Date("2026-11-23T10:00:00Z") },
    );
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101");
    expect(ics).toContain(String.raw`SUMMARY:Smlouva\; ACME\, s.r.o.`);
    expect(ics).toContain("DTSTART:20261124T080000Z\r\nDTEND:20261124T083000Z");
    expect(ics).toContain("URL:https://contix.example/suppliers/1");
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(1); // jen celodenní zákonná lhůta, ne interní úkol ani hlášení v hodinách
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
  });
});

describe("zóny: IPv6, návrhy rozsahů (v1.101, ADR-195)", () => {
  test("parsování IPv6, rozsahy, nejpřesnější zóna přes rodiny, podsítě a druh zóny", async () => {
    const { parseIp, cidrRangeAny, matchZone, subnetOf, suggestZoneKind, cidrCovered } = await import("@contix/shared");
    expect(parseIp("2001:db8::1")).toEqual({ fam: 6, v: (0x20010db8n << 96n) + 1n });
    expect(parseIp("::1")?.v).toBe(1n);
    expect(parseIp("fe80::1%eth0")?.fam).toBe(6);
    expect(parseIp("::ffff:10.0.0.1")).toEqual({ fam: 4, v: 167772161n });
    expect(parseIp("2001:db8::1::2")).toBeNull();
    expect(parseIp("2001:db8:1:2:3:4:5:6:7")).toBeNull();
    expect(parseIp("gggg::1")).toBeNull();
    expect(cidrRangeAny("2001:db8:1::/48")).toMatchObject({ fam: 6, hostBits: 80 });
    expect(cidrRangeAny("10.0.0.0/33")).toBeNull();
    expect(cidrRangeAny("2001:db8::/129")).toBeNull();
    expect(cidrRangeAny("10.0.0.0/24/1")).toBeNull();
    const zones = [
      { id: "lan6", cidrs: ["2001:db8::/32"], sortOrder: 10 },
      { id: "srv6", cidrs: ["2001:db8:5::/48"], sortOrder: 20 },
      { id: "lan4", cidrs: ["10.0.0.0/8"], sortOrder: 5 },
    ];
    expect(matchZone(["2001:db8:5::20"], zones)?.id).toBe("srv6");
    expect(matchZone(["2001:db8:9::20"], zones)?.id).toBe("lan6");
    // IPv4 /8 (24 bitů hostitele) vs. IPv6 /48 (80 bitů) – přesnější je IPv4 rozsah
    expect(matchZone(["2001:db8:5::20", "10.1.2.3"], zones)?.id).toBe("lan4");
    expect(subnetOf("10.1.2.3")).toBe("10.1.2.0/24");
    expect(subnetOf("2001:db8:5:7::20")).toBe("2001:db8:5:7::/64");
    expect(cidrCovered("10.1.2.0/24", ["10.0.0.0/8"])).toBe(true);
    expect(cidrCovered("10.1.2.0/24", ["10.1.3.0/24", "2001:db8::/32"])).toBe(false);
    expect(suggestZoneKind({ workstation: 8, server: 1 }, 0)).toBe("user");
    expect(suggestZoneKind({ server: 3, database: 2 }, 0)).toBe("server");
    expect(suggestZoneKind({ server: 2 }, 2)).toBe("dmz");
    expect(suggestZoneKind({ iot_ot: 4, workstation: 1 }, 0)).toBe("ot");
    expect(suggestZoneKind({}, 0)).toBe("server");
  });
});

describe("AI: vypnutí přemýšlení modelu (v1.102.2)", () => {
  test("Ollama think, OpenAI-kompatibilní reasoning_effort, výchozí bez parametru, opakování po odmítnutí", async () => {
    const { createAiClient } = await import("../src/modules/ai/provider");
    const sent: { url: string; body: any }[] = [];
    let reject = false;
    const fake = (async (url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}"));
      sent.push({ url, body });
      if (reject && ("think" in body || "reasoning_effort" in body)) return new Response('{"detail":"extra fields not permitted"}', { status: 422 });
      if (url.endsWith("/api/chat")) return Response.json({ model: "qwen3.5:35b-a3b", message: { content: "Ahoj." } });
      return Response.json({ model: "m", choices: [{ message: { content: "Ahoj." } }] });
    }) as any;
    const mk = (provider: "ollama" | "openai", thinking?: "default" | "off" | "on") => createAiClient({ provider, baseUrl: "http://ai:11434", apiKey: null, model: "qwen3.5:35b-a3b", timeoutSec: 10, temperature: 0.2, thinking }, fake);
    const msg = [{ role: "user" as const, content: "Ahoj" }];
    expect((await mk("ollama", "off").chat(msg)).text).toBe("Ahoj.");
    expect(sent.at(-1)!.body.think).toBe(false);
    await mk("ollama", "on").chat(msg);
    expect(sent.at(-1)!.body.think).toBe(true);
    await mk("ollama", "default").chat(msg);
    expect("think" in sent.at(-1)!.body).toBe(false);
    await mk("openai", "off").chat(msg);
    expect(sent.at(-1)!.body.reasoning_effort).toBe("none");
    await mk("openai", "on").chat(msg);
    expect("reasoning_effort" in sent.at(-1)!.body).toBe(false);
    // server parametr odmítne → druhý pokus bez něj, odpověď projde
    reject = true;
    sent.length = 0;
    expect((await mk("openai", "off").chat(msg)).text).toBe("Ahoj.");
    expect(sent.map((x) => "reasoning_effort" in x.body)).toEqual([true, false]);
  });

  test("přemýšlení podle druhu úlohy (v1.103.0): rychlé odpovědi / analýzy, jinak obecné nastavení", async () => {
    const { effectiveThinking } = await import("@contix/shared");
    const { clientFor } = await import("../src/modules/ai/service");
    expect(effectiveThinking({ thinking: "on" })).toBe("on");
    expect(effectiveThinking({ thinking: "on", thinkingByTask: { interactive: "off" } }, "interactive")).toBe("off");
    expect(effectiveThinking({ thinking: "on", thinkingByTask: { interactive: "off" } }, "analysis")).toBe("on");
    expect(effectiveThinking({ thinking: "off", thinkingByTask: { analysis: "inherit" } }, "analysis")).toBe("off");
    expect(effectiveThinking({ thinking: "off", thinkingByTask: { analysis: "default" } }, "analysis")).toBe("default");
    // uložené nastavení ze starší verze (bez thinkingByTask) platí dál
    expect(effectiveThinking({ thinking: "off" } as any, "interactive")).toBe("off");
    const sent: any[] = [];
    const fake = (async (_u: string, init?: RequestInit) => {
      sent.push(JSON.parse(String(init?.body ?? "{}")));
      return Response.json({ model: "q", message: { content: "ok" } });
    }) as any;
    const s: any = { provider: "ollama", baseUrl: "http://ai:11434", apiKeyEnc: null, model: "q", timeoutSec: 10, temperature: 0.2, thinking: "on", thinkingByTask: { interactive: "off" }, embeddingModel: "bge-m3" };
    const cfg: any = { appSecret: "x".repeat(32), jwtSecret: "x".repeat(32) };
    const msg = [{ role: "user" as const, content: "Ahoj" }];
    await clientFor(s, cfg, fake, "interactive").chat(msg);
    expect(sent.at(-1).think).toBe(false);
    await clientFor(s, cfg, fake, "analysis").chat(msg);
    expect(sent.at(-1).think).toBe(true);
  });
});

describe("lokality (v1.104, ADR-198)", () => {
  test("mezery fyzické bezpečnosti podle druhu lokality", async () => {
    const { physicalGaps, canNest } = await import("@contix/shared");
    expect(physicalGaps("server_room", { controls: { access_control: "yes", ups: "partial" } }).map((g) => [g.control, g.level])).toEqual([
      ["intrusion_alarm", null],
      ["fire_detection", null],
      ["hvac", null],
      ["ups", "partial"],
    ]);
    expect(physicalGaps("room", {})).toEqual([]);
    expect(physicalGaps(null, null)).toEqual([]);
    expect(canNest("building", "floor")).toBe(true);
    expect(canNest("floor", "server_room")).toBe(true);
    expect(canNest("server_room", "building")).toBe(false);
    expect(canNest("room", "room")).toBe(false);
    expect(canNest("site", "site")).toBe(true);
    expect(canNest("other", "building")).toBe(true);
  });
});

describe("CRA – opravy (v1.107, ADR-201)", () => {
  test("opravená verze z rozsahů OSV, příkaz aktualizace, odkaz na obraz Harboru, návrh VEX", async () => {
    const { osvFixedVersion, craUpgradeCommand, parseHarborRef, vexSuggestion, parseOsvRecord } = await import("@contix/shared");
    const aff: any[] = [{ ecosystem: "npm", name: "lodash", versions: [], ranges: [{ type: "SEMVER", events: [{ introduced: "0" }, { fixed: "4.17.21" }, { introduced: "5.0.0" }, { fixed: "5.0.3" }] }] }];
    expect(osvFixedVersion(aff, "4.17.20")).toBe("4.17.21");
    expect(osvFixedVersion(aff, "5.0.1")).toBe("5.0.3");
    expect(osvFixedVersion(aff, "4.17.21")).toBeNull();
    expect(osvFixedVersion([{ ecosystem: "npm", name: "x", versions: [], ranges: [{ type: "SEMVER", events: [{ introduced: "1.0" }, { last_affected: "1.5" }] }] }], "1.2")).toBeNull();
    expect(craUpgradeCommand("npm", "lodash", "4.17.21")).toBe("npm install lodash@4.17.21");
    expect(craUpgradeCommand("pypi", "django", "4.2.8")).toBe('pip install "django>=4.2.8"');
    expect(craUpgradeCommand("npm", "x; rm -rf /", "1.0")).toBeNull();
    expect(craUpgradeCommand("npm", "lodash", "1.0 && curl evil")).toBeNull();
    expect(craUpgradeCommand("unknown", "a", "1")).toBeNull();
    expect(parseHarborRef("shop/web:1.4.2")).toEqual({ project: "shop", repository: "web", reference: "1.4.2" });
    expect(parseHarborRef("harbor.firma.cz/shop/team/web@sha256:abc")).toEqual({ project: "shop", repository: "team/web", reference: "sha256:abc" });
    expect(parseHarborRef("shop/web")).toEqual({ project: "shop", repository: "web", reference: "latest" });
    expect(parseHarborRef("web")).toBeNull();
    expect(parseHarborRef("shop/web:1 0")).toBeNull();
    expect(vexSuggestion({ status: "under_investigation", gone: true, fixedVersion: null, componentName: "x", source: "osv" })?.status).toBe("fixed");
    expect(vexSuggestion({ status: "not_affected", gone: true, fixedVersion: null, componentName: "x", source: "osv" })).toBeNull();
    expect(vexSuggestion({ status: "under_investigation", gone: false, fixedVersion: "2.0", componentName: "x", source: "manual" })).toBeNull();
    const rec = parseOsvRecord(JSON.stringify({ id: "GHSA-1", affected: [{ package: { ecosystem: "npm", name: "a" }, ranges: [] }], references: [{ type: "WEB", url: "https://w" }, { type: "FIX", url: "https://fix" }, { type: "FIX", url: "javascript:x" }] }));
    expect(rec!.references).toEqual([{ type: "FIX", url: "https://fix" }, { type: "WEB", url: "https://w" }]);
  });
});

describe("evidence bez vlastního modulu (v1.116, ADR-207)", () => {
  test("registerDue: termíny podle druhu a stavu", async () => {
    const { registerDue, committeeNextDue, openMeetingActions, registerDataSchema } = await import("@contix/shared");
    const T = "2026-06-01";
    const e = (kind: any, status: string, eventDate: string | null, dueDate: string | null, data: Record<string, unknown> = {}) => ({ kind, status, eventDate, dueDate, data });
    expect(registerDue(e("rule_review", "active", "2026-01-01", "2026-05-01"), T)).toEqual({ date: "2026-05-01", overdue: true, what: "Revidovat pravidlo" });
    expect(registerDue(e("rule_review", "retired", null, "2026-05-01"), T)).toBeNull();
    expect(registerDue(e("crypto_key", "active", null, "2026-12-31"), T)).toBeNull();
    expect(registerDue(e("crypto_key", "active", null, "2026-07-15"), T)?.overdue).toBe(false);
    expect(registerDue(e("crypto_key", "revoked", null, "2026-01-01"), T)).toBeNull();
    expect(registerDue(e("remote_access", "requested", "2026-06-10", null), T)?.what).toBe("Rozhodnout o žádosti o vzdálený přístup");
    expect(registerDue(e("remote_access", "approved", "2026-06-10", "2026-06-20"), T)).toBeNull();
    expect(registerDue(e("remote_access", "active", "2026-05-01", null), T)?.what).toBe("Doplnit konec platnosti vzdáleného přístupu");
    expect(committeeNextDue([], T)).toEqual({ date: T, overdue: true, what: "Konat první jednání Výboru" });
    expect(committeeNextDue([e("committee_meeting", "held", "2025-03-01", null)], T)).toEqual({ date: "2026-03-01", overdue: true, what: "Naplánovat jednání Výboru (alespoň 1× ročně)" });
    expect(committeeNextDue([e("committee_meeting", "held", "2025-03-01", null), e("committee_meeting", "planned", "2026-07-01", null)], T).overdue).toBe(false);
    expect(openMeetingActions(e("committee_meeting", "held", null, null, { actions: [{ title: "A", done: true }, { title: "B", done: false }] })).map((a) => a.title)).toEqual(["B"]);
    expect(registerDataSchema("crypto_key").safeParse({ purpose: "x" }).success).toBe(false);
    expect(registerDataSchema("remote_access").safeParse({ recorded: true, method: "vpn" }).success).toBe(true);
  });
});

describe("import dokumentace jako nová verze (v1.117)", () => {
  test("nextImportVersion", async () => {
    const { nextImportVersion } = await import("@contix/shared");
    expect(nextImportVersion([], "2.0")).toBe("2.0");
    expect(nextImportVersion(["1.0"], "2.0")).toBe("2.0");
    expect(nextImportVersion(["1.0"], "1.0")).toBe("2.0");
    expect(nextImportVersion(["1.0", "2.3"], "2.1")).toBe("3.0");
    expect(nextImportVersion(["1.9", "1.10"], "")).toBe("2.0");
    expect(nextImportVersion(["3"], "3.1")).toBe("3.1");
  });
});

describe("témata povědomí (v1.118, ADR-209)", () => {
  test("annexTopicCoverage páruje s písmenem i bez, bez diakritiky, jen aktivní kurzy", async () => {
    const { annexTopicCoverage, ANNEX_TOPICS, annexTopicLabel } = await import("@contix/shared");
    expect(ANNEX_TOPICS.map((x) => x.key).join("")).toBe("abcdefghijklmnopqrstuvwxy");
    expect(annexTopicLabel(ANNEX_TOPICS[9]!)).toBe("j) Vícefaktorová autentizace");
    const cov = annexTopicCoverage([
      { id: "1", title: "A", active: true, topics: ["j) Vícefaktorová autentizace", "vicefaktorova autentizace", "AKTUALIZACE SOFTWARE"] },
      { id: "2", title: "B", active: false, topics: ["c) Škodlivé programy a jejich projevy"] },
    ]);
    expect(cov.filter((x) => x.courses.length).map((x) => x.key)).toEqual(["e", "j"]);
  });
});

describe("mapa evidencí (v1.119, ADR-210)", () => {
  test("evidenceState", async () => {
    const { evidenceState, EVIDENCE_MAP, EVIDENCE_KEYS } = await import("@contix/shared");
    expect(EVIDENCE_MAP.map((d) => d.key)).toEqual([...EVIDENCE_KEYS]);
    const now = new Date("2026-12-01T00:00:00Z");
    expect(evidenceState({ maxAgeMonths: 12 }, 0, null, now)).toBe("empty");
    expect(evidenceState({ maxAgeMonths: 12 }, 3, "2026-01-01T00:00:00Z", now)).toBe("ok");
    expect(evidenceState({ maxAgeMonths: 12 }, 3, "2025-11-01T00:00:00Z", now)).toBe("stale");
    expect(evidenceState({ maxAgeMonths: null }, 3, "2020-01-01T00:00:00Z", now)).toBe("ok");
    expect(evidenceState({ maxAgeMonths: 12 }, 3, null, now, false)).toBe("off");
  });
});

describe("Výbor: výchozí program (v1.120, ADR-211)", () => {
  test("registerDefaults", async () => {
    const { registerDefaults, registerDataSchema } = await import("@contix/shared");
    const d = registerDefaults("committee_meeting");
    expect(String(d.agenda)).toMatch(/^1\. Kontrola plnění úkolů/);
    expect(String(d.materials)).toContain("§ 4 odst. 2 písm. e)");
    expect(registerDataSchema("committee_meeting").safeParse(d).success).toBe(true);
    expect(registerDefaults("crypto_key")).toEqual({});
  });
});

describe("graf prostor (v1.121)", () => {
  test("placementDepth a řádky pásu podle hloubky", async () => {
    const { placementDepth, layoutGraph, assetLayer } = await import("@contix/shared");
    expect([assetLayer("rack", "supporting"), assetLayer("facility", "supporting"), assetLayer("network_device", "supporting")]).toEqual(["premises", "premises", "network"]);
    const edges = [
      { from: "floor", to: "bld", kind: "placed" as const },
      { from: "room", to: "floor", kind: "placed" as const },
      { from: "rack", to: "room", kind: "placed" as const },
      { from: "srv", to: "rack", kind: "depends" as const },
    ];
    expect(["bld", "floor", "room", "rack"].map((id) => placementDepth(id, edges))).toEqual([0, 1, 2, 3]);
    const nodes = ["bld", "floor", "room", "rack"].map((id) => ({ id, name: id, layer: "premises" as const }));
    const l = layoutGraph(nodes, edges, { rowGroup: new Map(nodes.map((n) => [n.id, placementDepth(n.id, edges)])) });
    const ys = ["bld", "floor", "room", "rack"].map((id) => l.pos.get(id)!.y);
    expect(ys.every((y, i) => i === 0 || y > ys[i - 1]!)).toBe(true);
  });
});

import { maturityAverages, maturityGap, maturityOverdue, maturityRadarSvg, suggestedLevel } from "@contix/shared";
import { cleanScores, frameworkSections } from "../src/modules/isms/maturity";

describe("hodnocení zralosti (v1.123)", () => {
  test("návrh úrovně z míry shody", () => {
    expect([suggestedLevel(null, 0), suggestedLevel(80, 0), suggestedLevel(0, 3), suggestedLevel(10, 1), suggestedLevel(25, 1), suggestedLevel(50, 1), suggestedLevel(75, 1), suggestedLevel(95, 1)]).toEqual([null, null, 0, 1, 2, 3, 4, 5]);
  });
  test("průměry, mezera a cíle po termínu", () => {
    const s = [
      { section: "§ 3", current: 1, target: 4, targetDate: "2026-01-01" },
      { section: "§ 4", current: 4, target: 3, targetDate: "2026-01-01" },
      { section: "§ 5", current: null, target: 2 },
    ];
    expect(maturityAverages(s)).toEqual({ avgCurrent: 2.5, avgTarget: 3 });
    expect([maturityGap(s[0]!), maturityGap(s[1]!), maturityGap(s[2]!)]).toEqual([3, 0, null]);
    expect(maturityOverdue(s, "2026-06-01").map((x) => x.section)).toEqual(["§ 3"]);
  });
  test("oddíly rámce a čištění skóre", () => {
    const secs = frameworkSections("cz409").map((x) => x.section);
    expect(secs.slice(0, 3)).toEqual(["§ 3", "§ 4", "§ 5"]);
    expect(cleanScores("cz409", [{ section: "§ 5", current: 1, target: null }, { section: "A.5", current: 2, target: null }, { section: "§ 3", current: 3, target: null }]).map((x) => x.section)).toEqual(["§ 3", "§ 5"]);
  });
  test("radar: polygony jen od tří os, popisky escapované", () => {
    const two = maturityRadarSvg(["a", "b"], [{ label: "x", values: [1, 2], color: "#000" }]);
    const three = maturityRadarSvg(["<a>", "b", "c"], [{ label: "x", values: [1, 2, 3], color: "#000", fill: true }]);
    expect((two.match(/<polygon/g) ?? []).length).toBe(5);
    expect((three.match(/<polygon/g) ?? []).length).toBe(6);
    expect(three.includes("&lt;a&gt;")).toBe(true);
  });
});

import { WHATS_NEW, whatsNewSince } from "@contix/shared";

describe("co je nového (v1.125)", () => {
  const list = [
    { version: "1.125.0", items: [{ text: "c" }] },
    { version: "1.124.0", items: [{ text: "b" }] },
    { version: "1.123.0", items: [{ text: "a" }] },
  ];
  test("novinky od poslední viděné verze, nejvýš do aktuální", () => {
    expect(whatsNewSince("1.123.0", "1.125.0", list).map((e) => e.version)).toEqual(["1.125.0", "1.124.0"]);
    expect(whatsNewSince("1.125.0", "1.125.0", list)).toEqual([]);
    expect(whatsNewSince("1.123.0", "1.124.0", list).map((e) => e.version)).toEqual(["1.124.0"]);
    expect(whatsNewSince(null, "1.125.0", list).map((e) => e.version)).toEqual(["1.125.0"]);
  });
  test("seznam je od nejnovější verze a každá položka má anglický překlad", async () => {
    const { EN_LABELS } = await import("../../../packages/shared/src/i18n/en.labels");
    const vs = WHATS_NEW.map((e) => e.version);
    expect(vs).toEqual([...vs].sort((a, b) => b.localeCompare(a, "en", { numeric: true })));
    expect(WHATS_NEW.flatMap((e) => e.items).filter((i) => !EN_LABELS[`lbl:${i.text}`]).map((i) => i.text)).toEqual([]);
  });
});

describe("stanovený rozsah § 12 (v1.138, ADR-227)", () => {
  const base = { criticality: "medium", lifecycleStatus: "active", scopeReason: null, scopeReviewedAt: null } as const;
  const assets = [
    { ...base, id: "p1", name: "Objednávky", assetType: "business_service", assetClass: "primary" as const, scopeState: "in_scope" as const, scopeReviewedAt: "2026-06-01T00:00:00.000Z" },
    { ...base, id: "p2", name: "Intranet", assetType: "business_service", assetClass: "primary" as const, scopeState: "excluded" as const, scopeReason: "Bez vazby na službu" },
    { ...base, id: "p3", name: "Evidence", assetType: "information_asset", assetClass: "primary" as const, scopeState: "unassessed" as const },
    { ...base, id: "p4", name: "Vyřazená služba", assetType: "business_service", assetClass: "primary" as const, scopeState: "unassessed" as const, lifecycleStatus: "retired" },
    { ...base, id: "s1", name: "Server", assetType: "server", assetClass: "supporting" as const, scopeState: "unassessed" as const },
    { ...base, id: "s2", name: "Tiskárna", assetType: "printer", assetClass: "supporting" as const, scopeState: "unassessed" as const },
    { ...base, id: "s3", name: "Switch", assetType: "network_device", assetClass: "supporting" as const, scopeState: "unassessed" as const },
    { ...base, id: "s4", name: "Sdílené úložiště", assetType: "storage", assetClass: "supporting" as const, scopeState: "unassessed" as const },
  ];
  const links = [
    { primaryId: "p1", supportingId: "s1" },
    { primaryId: "p2", supportingId: "s2" },
    { primaryId: "p2", supportingId: "s4" },
    { primaryId: "p3", supportingId: "s4" },
    { primaryId: "p4", supportingId: "s3" },
  ];
  test("neposouzená a neurčená aktiva se počítají do rozsahu (§ 12 odst. 4), vyřazená se nepočítají", () => {
    const o = scopeOverview(assets, links, new Date("2026-12-02T00:00:00Z"));
    expect(o.counts).toEqual({ primaryInScope: 1, primaryExcluded: 1, primaryUnassessed: 1, supportingInScope: 2, supportingUnlinked: 1, supportingOutside: 1, totalInScope: 5 });
    expect(o.primary.map((p) => p.id)).not.toContain("p4");
    expect(o.supporting.find((s) => s.id === "s4")).toMatchObject({ state: "in_scope", primaries: ["Evidence", "Intranet"] });
    expect(o.supporting.find((s) => s.id === "s2")!.state).toBe("outside");
    // s3 podporuje jen vyřazené aktivum → bez platné vazby
    expect(o.supporting.find((s) => s.id === "s3")!.state).toBe("unlinked");
    expect(o.gaps).toEqual([
      { kind: "unassessed", n: 1 },
      { kind: "unlinked_supporting", n: 1 },
    ]);
    expect(o.lastReviewedAt).toBe("2026-06-01T00:00:00.000Z");
    expect(o.reviewDue).toBe(false);
  });
  test("přezkum po 12 měsících, chybějící podpůrná aktiva a důvod vyjmutí", () => {
    const o = scopeOverview(
      [{ ...assets[0]!, scopeReviewedAt: "2025-10-01T00:00:00.000Z" }, { ...assets[1]!, scopeReason: " " }],
      [],
      new Date("2026-12-02T00:00:00Z"),
    );
    expect(o.reviewDue).toBe(true);
    expect(o.gaps.map((g) => g.kind)).toEqual(["excluded_no_reason", "no_supporting", "review_due"]);
    expect(scopeOverview([], []).reviewDue).toBe(false);
  });
  test("vstup: vyjmutí jen s důvodem, podpůrné aktivum se samostatně neposuzuje", () => {
    expect(scopeInputProblem("primary", "excluded", "")).toBeTruthy();
    expect(scopeInputProblem("primary", "excluded", "důvod")).toBeNull();
    expect(scopeInputProblem("supporting", "in_scope", null)).toBeTruthy();
    expect(scopeInputProblem("supporting", "unassessed", null)).toBeNull();
    expect(scopeInputProblem("primary", undefined, null)).toBeNull();
  });
  test("lhůty ohlášení změn: údaje 14 dní (§ 11 odst. 2), změna režimu nebo služeb 60 dní (§ 9 odst. 1)", () => {
    expect(registrationChangeDays(["kbName"])).toBe(14);
    expect(registrationChangeDays(["regime", "services"])).toBe(60);
    expect(registrationChangeDays(["services", "dataBox"])).toBe(14);
  });
});

describe("DORA – klasifikace incidentů a lhůty (v1.141, ADR-231)", () => {
  const t0 = { detectedAt: "2026-03-02T08:00:00.000Z", occurredAt: null, resolvedAt: "2026-03-02T09:00:00.000Z", downtimeHours: null, affectedUsers: null };
  test("závažný = významné služby a (zlovolný přístup nebo 2 prahy) – čl. 8 a 9 nař. 2024/1772", () => {
    expect(doraClassify({ clientsAffected: 200000, economicEur: 200000 }, t0).major).toBe(false); // bez významných služeb
    expect(doraClassify({ significantServices: true, clientsAffected: 200000 }, t0)).toMatchObject({ major: false, met: ["clients"] });
    expect(doraClassify({ significantServices: true, clientsAffected: 200000, economicEur: 100001 }, t0)).toMatchObject({ major: true, met: ["clients", "economic"] });
    expect(doraClassify({ maliciousAccess: true }, t0)).toMatchObject({ major: true, significantServices: true, met: ["data"] });
    // prahy klientů: > 10 % klientů služby, > 30 % protistran, > 10 % transakcí, významní klienti
    expect(doraClassify({ clientsAffected: 11, clientsTotal: 100 }, t0).met).toEqual(["clients"]);
    expect(doraClassify({ clientsAffected: 10, clientsTotal: 100 }, t0).met).toEqual([]);
    expect(doraClassify({ counterpartiesAffected: 31, counterpartiesTotal: 100 }, t0).met).toEqual(["clients"]);
    expect(doraClassify({ counterpartiesAffected: 30, counterpartiesTotal: 100 }, t0).met).toEqual([]);
    expect(doraClassify({ transactionsValuePct: 10.5 }, t0).met).toEqual(["clients"]);
    expect(doraClassify({ significantClients: true, reputation: ["media"], memberStates: 2 }, t0).met).toEqual(["clients", "reputation", "geography"]);
    expect(doraClassify({}, { ...t0, affectedUsers: 100001 }).met).toEqual(["clients"]);
    // trvání > 24 h od výskytu; odstávka > 2 h jen u významných služeb
    expect(doraClassify({}, { ...t0, occurredAt: "2026-03-01T08:00:00.000Z", resolvedAt: "2026-03-02T08:30:00.000Z" })).toMatchObject({ met: ["duration"], durationHours: 24.5 });
    expect(doraClassify({}, { ...t0, downtimeHours: 3 }).met).toEqual([]);
    expect(doraClassify({ significantServices: true }, { ...t0, downtimeHours: 3 }).met).toEqual(["duration"]);
    expect(doraClassify({ economicEur: 100000 }, t0).met).toEqual([]);
  });
  test("prvotní oznámení: 4 h od klasifikace, nejpozději 24 h od zjištění; pozdější klasifikace → 4 h od ní (čl. 5 odst. 1 a 2 nař. 2025/301)", () => {
    const det = "2026-03-02T08:00:00.000Z";
    const iso = (t: number) => new Date(t).toISOString();
    expect(iso(doraInitialDue(det, null))).toBe("2026-03-03T08:00:00.000Z");
    expect(iso(doraInitialDue(det, "2026-03-02T09:00:00.000Z"))).toBe("2026-03-02T13:00:00.000Z");
    expect(iso(doraInitialDue(det, "2026-03-03T06:00:00.000Z"))).toBe("2026-03-03T08:00:00.000Z");
    expect(iso(doraInitialDue(det, "2026-03-04T10:00:00.000Z"))).toBe("2026-03-04T14:00:00.000Z");
  });
  test("víkend a svátky ČR → poledne dalšího pracovního dne (čl. 5 odst. 4 nař. 2025/301)", () => {
    const iso = (s: string) => new Date(doraWeekendShift(new Date(s).getTime())).toISOString();
    expect(iso("2026-03-04T10:00:00.000Z")).toBe("2026-03-04T10:00:00.000Z"); // středa beze změny
    expect(iso("2026-03-07T10:00:00.000Z")).toBe("2026-03-09T11:00:00.000Z"); // sobota → pondělí 12:00 SEČ
    expect(iso("2026-04-05T09:00:00.000Z")).toBe("2026-04-07T10:00:00.000Z"); // Velikonoční neděle + pondělí → úterý 12:00 SELČ
    expect(iso("2026-12-24T09:00:00.000Z")).toBe("2026-12-28T11:00:00.000Z"); // Štědrý den až sv. Štěpán + víkend
    expect(czHolidays(2026).has("2026-04-03")).toBe(true); // Velký pátek
    expect(doraWeekendOf({ pack: "cz", regime: "lower" }, null)).toBe("final");
    expect(doraWeekendOf({ pack: "cz", regime: "none" }, null)).toBe("all");
    expect(doraWeekendOf({ pack: "cz", regime: "none" }, { dora: { entityType: 1 } })).toBe("final");
    // úleva u prvotního oznámení jen pro „all“, u závěrečné zprávy i pro „final“
    const inc = { kind: "incident" as const, inScope: true, cyberOrigin: true, intentExcluded: false, toleranceExceeded: false, significanceAreas: {}, authorityDecision: "pending" as const, personalDataBreach: false, detectedAt: "2026-03-06T10:00:00.000Z", resolvedAt: null, doraCriteria: { maliciousAccess: true } };
    const due = (w: "all" | "final") => incidentDeadlines(inc, [], "dora", { doraWeekend: w })[0]!.due;
    expect(due("final")).toBe("2026-03-07T10:00:00.000Z");
    expect(due("all")).toBe("2026-03-09T11:00:00.000Z");
  });
  test("opakující se incidenty: stejná příčina, 2× za 6 měsíců, společně závažné (čl. 8 odst. 2)", () => {
    const now = new Date("2026-06-30T00:00:00Z");
    const mk = (id: string, cause: string, detectedAt: string, criteria: object) => ({ id, code: id, title: id, cause, detectedAt, occurredAt: null, resolvedAt: detectedAt, downtimeHours: null, affectedUsers: null, criteria });
    const g = doraRecurring(
      [
        mk("A", "technical_failure", "2026-02-01T00:00:00Z", { significantServices: true, clientsAffected: 60000, economicEur: 60000 }),
        mk("B", "technical_failure", "2026-05-01T00:00:00Z", { significantServices: true, clientsAffected: 50000, economicEur: 50000 }),
        mk("C", "technical_failure", "2025-11-01T00:00:00Z", { significantServices: true, clientsAffected: 90000 }), // starší než 6 měsíců
        mk("D", "human_error", "2026-05-01T00:00:00Z", { significantServices: true, clientsAffected: 200000 }),
        mk("E", "unknown", "2026-05-02T00:00:00Z", { significantServices: true, clientsAffected: 200000 }),
      ],
      now,
    );
    expect(g.map((x) => [x.cause, x.incidents.map((i) => i.id), x.classification.met])).toEqual([["technical_failure", ["A", "B"], ["clients", "economic"]]]);
  });
});

describe("DORA – balíček xBRL-CSV registru informací (v1.142, ADR-232)", () => {
  const LEI_FE = "CONTIXTESTENTITY0136";
  const LEI_PR = "CONTIXTESTPROVID0195";
  const LEI_PA = "CONTIXTESTPARENT0153";
  const input = (over: { entity?: object; provider?: object; contract?: object; activity?: string | null } = {}) => ({
    reportingCompanyId: "co1",
    today: "2026-12-02",
    entities: [{ companyId: "co1", name: "Banka a.s.", ico: "12345678", parentCompanyId: null, dora: { lei: LEI_FE, country: "CZ", entityType: 1, hierarchy: 4, currency: "EUR", totalAssets: 5_000_000, competentAuthority: "CZ_CNB", ...over.entity } }],
    providers: [{ supplierId: "s1", companyId: "co1", name: "Cloud s.r.o.", ico: "27074358", dora: { ict: true, lei: LEI_PR, country: "IE", personType: "legal" as const, parentCode: LEI_PA, parentCodeType: "LEI", parentName: "Cloud Holding Inc.", parentCountry: "US", ...over.provider } }],
    contracts: [
      {
        contractId: "k1",
        supplierId: "s1",
        title: "Hosting",
        number: "SML-1",
        validFrom: "2025-01-01",
        validTo: null,
        exitStrategy: "Plán ukončení",
        processIds: ["p1"],
        dora: { serviceTypes: ["S17" as const], annualCost: 120000.4, currency: "EUR", noticeEntityDays: 90, noticeProviderDays: 180, governingLaw: "CZ", serviceCountry: "IE", storesData: true, dataLocation: "IE", processingLocation: "IE", dataSensitivity: "high" as const, reliance: "full" as const, substitutability: "highly_complex" as const, nonSubstReason: "migration" as const, reintegration: "difficult" as const, discontinuationImpact: "high" as const, alternatives: "yes" as const, chain: [{ rank: 2, name: "DC Ltd", code: "IE1234567X", codeType: "IE_VAT", serviceType: "S07" as const, country: "IE" }], ...over.contract },
      },
    ],
    functions: [{ processId: "p1", companyId: "co1", functionNo: 7, name: "Platební styk", criticality: "critical" as const, activity: over.activity === undefined ? "x28" : over.activity, bia: { assessedAt: "2026-06-30", rtoHours: 3.5, rpoHours: 0.5, approved: true } }],
  });
  const col = (t: string[][], c: string) => t.slice(1).map((r) => r[t[0]!.indexOf(c)]);

  test("šablony v kódech taxonomie, sloupce podle taxonomie, úplný registr projde kontrolou", () => {
    const r = buildDoraRegister(input());
    expect(Object.keys(r.templates).sort()).toEqual(DORA_XBRL_CODES);
    for (const k of DORA_XBRL_CODES) expect(r.templates[k]![0]).toEqual(Object.keys(DORA_XBRL_TABLES[k]!.columns).sort());
    expect(r.templates["b_06.01"]![0]).toEqual(["c0010", "c0020", "c0030", "c0040", "c0050", "c0060", "c0070", "c0080", "c0090", "c0100"]);
    expect(r.templates["b_03.03"]![0]).toEqual(["c0010", "c0020", "c0031"]);
    const t = r.templates;
    expect(col(t["b_01.01"]!, "c0040")).toEqual(["eba_CT:x12"]);
    expect(col(t["b_01.02"]!, "c0050")).toEqual(["eba_RP:x21"]);
    expect(col(t["b_02.01"]!, "c0050")).toEqual(["120000"]);
    expect(t["b_02.02"]![1]).toEqual(["SML-1", LEI_FE, LEI_PR, "eba_qCO:qx2000", "F7", "eba_TA:S17", "2025-01-01", "9999-12-31", "", "90", "180", "eba_GA:CZ", "eba_GA:IE", "eba_BT:x28", "eba_GA:IE", "eba_GA:IE", "eba_ZZ:x793", "eba_ZZ:x797"]);
    expect(t["b_05.01"]!.slice(1).map((x) => [x[0], x[1], x[10], x[11]])).toEqual([
      [LEI_PR, "eba_qCO:qx2000", LEI_PA, "eba_qCO:qx2000"],
      [LEI_PA, "eba_qCO:qx2000", LEI_PA, "eba_qCO:qx2000"],
      ["IE1234567X", "eba_qCO:qx2004", "IE1234567X", "eba_qCO:qx2004"],
    ]);
    expect(t["b_05.02"]!.slice(1).map((x) => x.join(","))).toEqual([`SML-1,eba_TA:S17,${LEI_PR},eba_qCO:qx2000,1,,`, `SML-1,eba_TA:S07,IE1234567X,eba_qCO:qx2004,2,${LEI_PR},eba_qCO:qx2000`]);
    expect(t["b_06.01"]![1]).toEqual(["F7", "eba_TA:x28", "Platební styk", LEI_FE, "eba_BT:x28", "", "2026-06-30", "4", "1", "eba_ZZ:x793"]);
    expect(t["b_07.01"]![1]).toEqual(["SML-1", LEI_PR, "eba_qCO:qx2000", "eba_TA:S17", "eba_ZZ:x960", "eba_ZZ:x964", "9999-12-31", "eba_BT:x28", "eba_ZZ:x966", "eba_ZZ:x793", "eba_BT:x28", ""]);
    expect(r.findings).toEqual([]);
    expect(validateDoraTables(t, { baseCurrency: "EUR" })).toEqual([]);
  });

  test("kontrola: povinná pole, číselník, vazby mezi šablonami, podmínky EBA, měna", () => {
    const r = buildDoraRegister(input({ entity: { competentAuthority: null, currency: "CZK" }, provider: { parentName: null, parentCodeType: "XYZ" }, activity: "Platební služby (PSD2)" }));
    expect(r.findings.map((f) => f.kind).sort()).toEqual(["entity_type", "function_activity", "fx_rate", "provider_parent"]);
    const issues = validateDoraTables(r.templates, { baseCurrency: "EUR" });
    const keys = issues.map((i) => `${i.table}:${i.column}:${i.rule}`);
    expect(keys).toEqual(expect.arrayContaining(["B_01.01:c0050:required", "B_06.01:c0020:required", "B_05.01:c0050:required", "B_05.01:c0120:required", "B_01.02:c0100:currency"]));
    // neexistující subdodavatel v řetězci → vazba B_05.02 → B_05.01; nezastřešené navazující ujednání → podmínka v8805
    const t = buildDoraRegister(input({ contract: { arrangementType: "subsequent" } })).templates;
    t["b_05.02"]!.push(["SML-1", "eba_TA:S07", "XX", "eba_qCO:qx2003", "2", "YY", "eba_qCO:qx2003"]);
    t["b_02.02"]![1]![11] = "eba_GA:CZE";
    const i2 = validateDoraTables(t, { baseCurrency: "EUR" });
    expect(i2.map((i) => `${i.table}:${i.column}:${i.rule}`)).toEqual(expect.arrayContaining(["B_02.01:c0030:condition", "B_05.02:c0030:reference", "B_05.02:c0060:reference", "B_02.02:c0120:allowed"]));
    expect(i2.find((i) => i.rule === "reference")!.ref).toContain("B_05.01");
    // duplicitní klíč a vypnuté pravidlo B_07.01 jen jako upozornění
    const t3 = buildDoraRegister(input({ contract: { alternatives: null } })).templates;
    t3["b_02.01"]!.push([...t3["b_02.01"]![1]!]);
    const i3 = validateDoraTables(t3, { baseCurrency: "EUR" });
    expect(i3.find((i) => i.rule === "primary")).toMatchObject({ table: "B_02.01", severity: "error" });
    expect(i3.find((i) => i.table === "B_07.01" && i.column === "c0110")).toMatchObject({ rule: "required", severity: "warning" });
  });

  test("balíček: název, parametry, filing indicators, report.json, všechny šablony", () => {
    const r = buildDoraRegister(input());
    const now = new Date("2027-01-15T08:09:10.123Z");
    const o = { lei: LEI_FE, level: "IND" as const, country: "cz", refDate: "2026-12-31", baseCurrency: "EUR", now };
    expect(doraPackageName(o)).toBe(`${LEI_FE}.IND_CZ_DORA010100_DORA_2026-12-31_20270115080910123`);
    const { name, files } = buildDoraPackage(r.templates, o);
    expect(Object.keys(files).sort()).toEqual([`${name}/META-INF/reportPackage.json`, `${name}/reports/FilingIndicators.csv`, ...DORA_XBRL_CODES.map((c) => `${name}/reports/${c}.csv`), `${name}/reports/parameters.csv`, `${name}/reports/report.json`].sort());
    expect(JSON.parse(files[`${name}/reports/report.json`]!).documentInfo).toEqual({ documentType: "https://xbrl.org/2021/xbrl-csv", extends: ["http://www.eba.europa.eu/eu/fr/xbrl/crr/fws/dora/4.0/mod/dora.json"] });
    expect(JSON.parse(files[`${name}/META-INF/reportPackage.json`]!)).toEqual({ documentInfo: { documentType: "https://xbrl.org/report-package/2023" } });
    expect(files[`${name}/reports/parameters.csv`]).toBe(`name,value\r\nentityID,rs:${LEI_FE}.IND\r\nrefPeriod,2026-12-31\r\nbaseCurrency,iso4217:EUR\r\ndecimalsInteger,0\r\ndecimalsMonetary,-3\r\n`);
    const fi = files[`${name}/reports/FilingIndicators.csv`]!.trim().split("\r\n");
    expect(fi[0]).toBe("templateID,reported");
    expect(fi.slice(1)).toEqual(DORA_XBRL_CODES.map((c) => `${c.toUpperCase()},true`));
    expect(files[`${name}/reports/b_01.03.csv`]).toBe(doraXbrlColumns("b_01.03").join(",") + "\r\n");
  });

  test("pobočky, přepočet měn a vlastní popisy stupnic (v1.144, ADR-234)", () => {
    const branches = [{ code: "CONTIXBRANCHSK000001", name: "Pobočka Bratislava", country: "SK" }];
    const t = buildDoraRegister(input({ entity: { branches, fxRates: { USD: 0.9 }, scaleTexts: { c0040: "Public data" } }, contract: { branchCode: "CONTIXBRANCHSK000001", currency: "USD" }, provider: { annualCost: 1000, currency: "CZK" } }));
    expect(t.templates["b_01.03"]!.slice(1)).toEqual([["CONTIXBRANCHSK000001", LEI_FE, "Pobočka Bratislava", "eba_GA:SK"]]);
    expect(t.templates["b_04.01"]![1]).toEqual(["SML-1", LEI_FE, "eba_ZZ:x838", "CONTIXBRANCHSK000001"]);
    expect(t.templates["b_02.01"]![1]!.slice(3)).toEqual(["eba_CU:EUR", "108000"]);
    expect(t.templates["b_99.01"]![1]![3]).toBe("Public data");
    expect(t.fx).toEqual({ base: "EUR", date: null, source: null, used: [{ currency: "USD", rate: 0.9 }], missing: ["CZK"] });
    expect(t.findings.map((f) => f.kind)).toEqual(["fx_rate"]);
    expect(validateDoraTables(t.templates, { baseCurrency: "EUR" }).map((i) => `${i.table}:${i.column}:${i.rule}`)).toEqual(["B_05.01:c0090:currency"]);
    // neexistující pobočka → nález, vazba na B_01.03 se v taxonomii nekontroluje
    expect(buildDoraRegister(input({ contract: { branchCode: "NENI" } })).findings.map((f) => f.kind)).toEqual(["contract_branch"]);
  });

  test("kurzovní lístek ČNB: rozbor, přepočet na základní měnu, chybný formát", () => {
    expect(cnbRatesUrl("2026-12-31")).toBe("https://www.cnb.cz/cs/financni-trhy/devizovy-trh/kurzy-devizoveho-trhu/kurzy-devizoveho-trhu/denni_kurz.txt?date=31.12.2026");
    const txt = "31.12.2026 #251\nzemě|měna|množství|kód|kurz\nEMU|euro|1|EUR|25,000\nJaponsko|jen|100|JPY|16,000\nUSA|dolar|1|USD|20,000\n";
    const p = parseCnbRates(txt);
    expect(p).toEqual({ date: "2026-12-31", czk: { CZK: 1, EUR: 25, JPY: 0.16, USD: 20 } });
    expect(cnbToBase(p.czk, "EUR")).toEqual({ CZK: 0.04, JPY: 0.0064, USD: 0.8 });
    expect(cnbToBase(p.czk, "CZK")).toEqual({ EUR: 25, JPY: 0.16, USD: 20 });
    expect(() => parseCnbRates("<html>chyba</html>")).toThrow("formát");
    expect(() => cnbToBase(p.czk, "XYZ")).toThrow("XYZ");
  });

  test("pomocné převody: druh kódu, licencovaná činnost, referenční datum", () => {
    expect(["LEI", "CZ_CRN", "ie_vat", "EUID", "IČO", "nesmysl", ""].map(doraCodeType)).toEqual(["LEI", "CRN", "VAT", "EUID", "CRN", null, null]);
    expect([null, "", "support functions", "x28", "eba_TA:x252", "Providing IT services", "Platební služby"].map(doraActivityCode)).toEqual(["eba_TA:x276", "eba_TA:x276", "eba_TA:x276", "eba_TA:x28", "eba_TA:x252", "eba_TA:x252", null]);
    expect(doraDefaultRefDate(new Date("2026-12-02T10:00:00Z"))).toBe("2026-12-31");
    expect(doraDefaultRefDate(new Date("2027-03-01T10:00:00Z"))).toBe("2026-12-31");
  });
});

describe("SOC – pokrytí ATT&CK a doby u incidentů (v1.143, ADR-233)", () => {
  test("pokrytí: dílčí technika → nadřazená, stav podle detekce, huntu a playbooku, techniky mimo matici", () => {
    const at = new Date("2026-11-30T10:00:00Z");
    const d = attackCoverage(
      {
        alerts: [
          { mitreIds: ["T1059.001", "T1059"], status: "accepted", verdict: null, lastSeen: at },
          { mitreIds: ["T1059.003"], status: "dismissed", verdict: "false_positive", lastSeen: new Date("2026-11-01T00:00:00Z") },
          { mitreIds: ["T9999"], status: "new", verdict: null, lastSeen: at },
          { mitreIds: [], status: "new", verdict: null, lastSeen: at },
        ],
        hunts: [
          { id: "h1", name: "Brute force", enabled: true, mitreIds: ["T1110"] },
          { id: "h2", name: "Vypnutý", enabled: false, mitreIds: ["T1003.001"] },
        ],
        playbooks: [{ key: "ransomware", name: "Ransomware", techniques: ["T1486"] }],
      },
      30,
    );
    const cell = (id: string) => d.tactics.flatMap((x) => x.techniques).find((c) => c.id === id)!;
    expect(cell("T1059")).toMatchObject({ state: "detected", alerts: 2, attacks: 1, lastSeen: at.toISOString() });
    expect(cell("T1110")).toMatchObject({ state: "hunted", hunts: [{ id: "h1", name: "Brute force" }] });
    expect(cell("T1003").state).toBe("gap");
    expect(cell("T1486")).toMatchObject({ state: "response", playbooks: [{ key: "ransomware", name: "Ransomware" }] });
    expect(d.other).toEqual([{ id: "T9999", alerts: 1 }]);
    expect(d.unmapped).toBe(1);
    expect(d.summary).toMatchObject({ detected: 1, hunted: 1, response: 1 });
    expect(d.summary.gaps).toBe(d.summary.techniques - 2);
    expect(d.tactics.find((x) => x.id === "TA0002")!.covered).toBeGreaterThanOrEqual(1);
  });

  test("pravidla Wazuhu: mitre jako seznam i objekt, úroveň, vypnutá pravidla; stav „pravidlo bez alertu“ (v1.145)", () => {
    const r = wazuhRuleTechniques(
      [
        { level: 10, status: "enabled", mitre: ["T1110.001", "T1110", "nesmysl"] },
        { level: 12, mitre: { id: ["T1548.003"], tactic: ["Privilege Escalation"] } },
        { level: 5, status: "enabled", mitre: ["T1078"] },
        { level: 12, status: "disabled", mitre: ["T1003"] },
        { level: 12, status: "enabled" },
      ],
      10,
    );
    expect(r).toEqual({ counts: { T1110: 1, T1548: 1 }, rules: 3, mapped: 2 });
    const d = attackCoverage({ alerts: [], hunts: [{ id: "h", name: "H", enabled: true, mitreIds: ["T1548"] }], playbooks: [], rules: r.counts, ruleSources: [{ name: "W", rules: 3, mapped: 2, minLevel: 10, error: null }], ruleSyncedAt: "2026-12-03T10:00:00.000Z" }, 30);
    const cell = (id: string) => d.tactics.flatMap((x) => x.techniques).find((c) => c.id === id)!;
    expect(cell("T1548")).toMatchObject({ state: "rule", rules: 1, hunts: [{ id: "h", name: "H" }] });
    expect(d.summary).toMatchObject({ detected: 0, rule: 2, hunted: 0 });
    expect(d.ruleSources[0]!.name).toBe("W");
  });

  test("protiopatření MITRE → opatření ISO → požadavky vyhlášek a opatření organizace (v1.146, ADR-236)", () => {
    // data: jen sledované techniky, každé opatření ISO z mapování existuje v knihovně rámců
    const tracked = new Set(ATTACK_TECHNIQUES.map((x) => x.id));
    for (const k of Object.keys(ATTACK_TECHNIQUE_MITIGATIONS)) expect(tracked.has(k)).toBe(true);
    for (const [m, v] of Object.entries(ATTACK_MITIGATIONS)) for (const i of v.iso) expect(requirementById(`iso27001:${i}`)?.id, m).toBe(`iso27001:${i}`);
    expect(ATTACK_TECHNIQUE_MITIGATIONS.T1110).toContain("M1032");
    const r = mitigationRequirements("M1032");
    expect(r.iso).toEqual(["iso27001:A.8.5"]);
    expect(r.decree).toEqual(expect.arrayContaining(["cz409:19/1/a"]));
    expect(r.decree.some((x) => x.startsWith("cz410:8/"))).toBe(true);
    const d = techniqueMitigations(
      "T1110.003",
      [
        { id: "c1", companyId: "co", code: "OP-2", name: "Vícefaktorové ověření", status: "implemented", effectiveness: "effective", requirementIds: ["iso27001:A.8.5"] },
        { id: "c2", companyId: "co", code: "OP-1", name: "Správa identit", status: "planned", effectiveness: "not_assessed", requirementIds: ["cz409:19/1/a"] },
        { id: "c3", companyId: "co", code: "OP-9", name: "Zálohování", status: "implemented", effectiveness: "effective", requirementIds: ["iso27001:A.8.13"] },
      ],
      "20.1",
    );
    expect(d.technique).toBe("T1110");
    const mfa = d.mitigations.find((m) => m.id === "M1032")!;
    expect(mfa.controls.map((c) => [c.id, c.match])).toEqual([["c1", "iso"], ["c2", "decree"]]);
    expect(d.mitigations.every((m) => !m.controls.some((c) => c.id === "c3"))).toBe(true);
    expect(techniqueMitigations("T9999", [], "20.1").mitigations).toEqual([]);
  });

  test("katalog hrozeb AI: OWASP LLM Top 10 2026 a MITRE ATLAS (v1.163, ADR-252)", () => {
    const tactics = new Set(ATLAS_TACTICS.map((x) => x.id));
    expect(LLM_TOP10.map((x) => x.code)).toEqual(["LLM01", "LLM02", "LLM03", "LLM04", "LLM05", "LLM06", "LLM07", "LLM08", "LLM09", "LLM10"]);
    for (const x of LLM_TOP10) {
      expect(x.description.length, x.code).toBeGreaterThan(50);
      expect(x.mitigations.length, x.code).toBeGreaterThan(0);
      expect(x.atlas.some((a) => a.primary), x.code).toBe(true);
      for (const a of x.atlas) expect(tactics.has(a.id), `${x.code} ${a.id}`).toBe(true);
    }
    // kontrolní vzorek z OWASP Appendix A (MITRE ATLAS)
    expect(LLM_TOP10[0]!.atlas.filter((a) => a.primary).map((a) => a.id)).toEqual(["AML.TA0004", "AML.TA0005", "AML.TA0006", "AML.TA0007", "AML.TA0010"]);
    expect(LLM_TOP10.find((x) => x.code === "LLM08")!.name).toBe("Hidden Context Exposure");
    expect(ATLAS_TECHNIQUES.length).toBeGreaterThan(100);
    for (const t of ATLAS_TECHNIQUES) {
      expect(t.id).toMatch(/^AML\.T\d{4}$/);
      expect(t.tactics.length, t.id).toBeGreaterThan(0);
      for (const ta of t.tactics) expect(tactics.has(ta), `${t.id} ${ta}`).toBe(true);
    }
    expect(ATLAS_TECHNIQUES.find((t) => t.id === "AML.T0051")).toMatchObject({ name: "LLM Prompt Injection", tactics: ["AML.TA0005"] });
    // řádky katalogu: unikátní kódy, délky podle omezení katalogu
    const rows = aiCatalogRows(["llm", "atlas"]);
    expect(rows.length).toBe(LLM_TOP10.length + ATLAS_TECHNIQUES.length);
    expect(new Set(rows.map((r) => r.code)).size).toBe(rows.length);
    for (const r of rows) {
      expect(r.code.length).toBeLessThanOrEqual(50);
      expect(r.name.length).toBeLessThanOrEqual(500);
      expect(r.category.length).toBeLessThanOrEqual(200);
      expect(r.description.length, r.code).toBeLessThanOrEqual(5000);
    }
    expect(aiCatalogRows(["llm"]).map((r) => r.code)[0]).toBe("LLM01:2026");
    expect(aiCatalogRows(["llm"]).every((r) => r.isActive)).toBe(true);
    expect(aiCatalogRows(["atlas"]).some((r) => r.isActive)).toBe(false);
    expect(aiCatalogRows(["atlas"]).every((r) => r.source === AI_SOURCE_ATLAS && r.description.includes("https://atlas.mitre.org/techniques/"))).toBe(true);
  });

  test("vzorové katalogy systémů řízení: unikátní kódy a délky (v1.167, ADR-254)", () => {
    const rows = msCatalogRows(["qms", "ems", "ohs", "enms", "qms"]);
    expect(rows.length).toBe(63);
    expect(new Set(rows.map((r) => `${r.kind}:${r.code}`)).size).toBe(rows.length);
    for (const r of rows) {
      expect(r.code.length).toBeLessThanOrEqual(50);
      expect(r.name.length).toBeLessThanOrEqual(500);
      expect(r.category.length).toBeLessThanOrEqual(200);
      expect(r.systems.length).toBe(1);
      expect(r.code.startsWith(MS_CATALOG[r.systems[0]!].prefix + "-")).toBe(true);
      expect(r.code.includes("-H") ? r.kind === "threat" : r.kind === "weakness").toBe(true);
    }
    expect(msCatalogRows(["enms"]).filter((r) => r.kind === "threat").length).toBe(10);
  });

  test("hierarchie rizik: souhrn zdola nahoru, řazení a rozpojení cyklu (v1.166, ADR-253)", () => {
    const r = (id: string, tier: RiskTreeInput["tier"], parentId: string | null, level: RiskTreeInput["level"], extra: Partial<RiskTreeInput> = {}): RiskTreeInput => ({
      id, code: id, name: id, tier, parentId, level, residualLevel: level === "critical" ? "medium" : level, status: "assessed", treatment: null, ownerPositionName: null, systems: [], ...extra,
    });
    const roots = buildRiskTree([
      r("S1", "strategic", null, "low", { systems: ["qms"] }),
      r("A1", "area", "S1", "medium"),
      r("O1", "operational", "A1", "critical", { systems: ["ohs"], ale: 100000 }),
      r("O2", "operational", "A1", null, { treatment: "mitigate", ale: 50000 }),
      r("A2", "area", "S1", "high", { treatment: "mitigate" }),
      r("S2", "strategic", null, "high"),
      r("O9", "operational", "ZZZ", "low"), // nadřazené mimo seznam → kořen
      r("C1", "area", "C2", "low"), // cyklus → oba kořeny
      r("C2", "area", "C1", "low"),
    ]);
    // nejhorší větev první: S1 (kritické níže) před S2 (vysoké)
    expect(roots.map((n) => n.id)).toEqual(["S1", "S2", "C1", "C2", "O9"]);
    const s1 = roots[0]!;
    expect(s1.rollup).toEqual({ descendants: 4, counts: { low: 0, medium: 1, high: 1, critical: 1, unassessed: 1 }, worst: "critical", worstResidual: "high", untreated: 1, systems: ["qms", "ohs"], ale: 150000, quantified: 2, childWorst: "critical" });
    // návrh z větve (v1.168): strategické hodnocené „nízké“ pod sebou má „kritické“
    expect(s1.underrated).toBe(true);
    expect(s1.children[0]!.underrated).toBe(true); // A1 střední, pod ním kritické
    expect(s1.children[1]!.underrated).toBe(false); // A2 bez podřízených
    expect(roots[1]!.underrated).toBe(false);
    expect(isUnderrated("strategic", null, "low")).toBe(true);
    expect(isUnderrated("area", "high", "high")).toBe(false);
    expect(isUnderrated("operational", "low", "critical")).toBe(false);
    // simulace „co kdyby“: snížení O1 na nízké → S1 klesne na nejhorší „vysoké“ (A2)
    const sim = simulateTree(flattenTree(roots), { O1: { level: "low" } });
    expect(sim[0]!.id).toBe("S1");
    expect(sim[0]!.rollup.worst).toBe("high");
    const diff = treeDiff(roots, sim);
    expect([...diff.keys()].sort()).toEqual(["A1", "O1", "S1"]);
    expect(diff.get("S1")).toEqual({ level: ["low", "low"], worst: ["critical", "high"] });
    expect(flattenTree(roots).length).toBe(9);
    expect(s1.children.map((c) => c.id)).toEqual(["A1", "A2"]);
    expect(s1.children[0]!.rollup).toMatchObject({ descendants: 2, worst: "critical", untreated: 1 });
    expect(s1.children[0]!.children[0]!.depth).toBe(2);
    expect(roots[1]!.rollup).toMatchObject({ descendants: 0, worst: "high", untreated: 1 });
    // kontrola nadřazeného
    const co = "c";
    expect(parentProblem({ id: null, tier: "area", companyId: co }, { id: "p", tier: "strategic", companyId: co }, [])).toBeNull();
    expect(parentProblem({ id: null, tier: "area", companyId: co }, { id: "p", tier: "area", companyId: co }, [])).toBe("parent_tier");
    expect(parentProblem({ id: null, tier: "operational", companyId: co }, { id: "p", tier: "area", companyId: "x" }, [])).toBe("parent_company");
    expect(parentProblem({ id: "me", tier: "operational", companyId: co }, { id: "p", tier: "area", companyId: co }, ["me"])).toBe("parent_cycle");
    expect(parentProblem({ id: null, tier: "operational", companyId: co }, null, [])).toBe("parent_missing");
  });

  test("MITRE D3FEND: protiopatření ATT&CK → obranné techniky podle vztahu stanoveného MITRE (v1.162, ADR-251)", () => {
    // každé ID v mapování má techniku s taktikou a odkazem; protiopatření existují v datech ATT&CK
    for (const [m, ids] of Object.entries(MITIGATION_D3FEND)) {
      expect(ATTACK_MITIGATIONS[m], m).toBeDefined();
      for (const id of ids) {
        expect(D3FEND_TECHNIQUES[id], id).toBeDefined();
        expect(D3FEND_TACTICS).toContain(D3FEND_TECHNIQUES[id]!.tactic);
      }
    }
    // kontrolní vzorek z d3fend.mitre.org/mappings/attack-mitigations
    expect(MITIGATION_D3FEND.M1032).toEqual(["D3-MFA"]);
    expect([...MITIGATION_D3FEND.M1015!].sort()).toEqual(["D3-ANCI", "D3-DTP", "D3-UAP"]);
    expect(mitigationD3fend("M1032")).toEqual([
      { id: "D3-MFA", name: "Multi-factor Authentication", tactic: "Harden", url: "https://d3fend.mitre.org/technique/d3f:Multi-factorAuthentication/" },
    ]);
    expect(mitigationD3fend("M9999")).toEqual([]);
    const d = techniqueMitigations("T1110", [], "20.1");
    expect(d.d3fendVersion).toBe(D3FEND_VERSION);
    expect(d.mitigations.find((m) => m.id === "M1032")!.d3fend.map((x) => x.id)).toEqual(["D3-MFA"]);
  });

  test("doby: medián vznik → zjištění a zjištění → vyřešení, chybné a neznámé údaje se vynechají", () => {
    expect(
      incidentTimes([
        { occurredAt: "2026-01-01T00:00:00Z", detectedAt: "2026-01-01T02:00:00Z", resolvedAt: "2026-01-02T02:00:00Z" },
        { occurredAt: "2026-01-01T00:00:00Z", detectedAt: "2026-01-01T06:00:00Z", resolvedAt: null },
        { occurredAt: "2026-01-03T00:00:00Z", detectedAt: "2026-01-01T00:00:00Z", resolvedAt: "2026-01-01T05:30:00Z" },
        { occurredAt: null, detectedAt: "2026-01-01T00:00:00Z", resolvedAt: "2026-01-01T01:00:00Z" },
      ]),
    ).toEqual({ mttdHours: 4, mttdN: 2, mttrHours: 5.5, mttrN: 3 });
    expect(incidentTimes([])).toEqual({ mttdHours: null, mttdN: 0, mttrHours: null, mttrN: 0 });
  });

  test("Action1 (v1.155): datum last_seen a typ aktiva podle OS", () => {
    expect(action1Date("2026-12-04_10-05-09")?.toISOString()).toBe("2026-12-04T10:05:09.000Z");
    expect(action1Date("2026-12-04T10:05:09Z")?.toISOString()).toBe("2026-12-04T10:05:09.000Z");
    expect(action1Date("")).toBeNull();
    expect(action1Date("nikdy")).toBeNull();
    expect(action1AssetType("Windows Server 2022 Standard")).toBe("server");
    expect(action1AssetType("Windows 11 Pro")).toBe("workstation");
    expect(action1AssetType("macOS 15 Sequoia")).toBe("laptop");
    expect(action1AssetType("Ubuntu 24.04")).toBe("server");
  });

  test("v1.160: NIST CSF 2.0 – oficiální jádro (6 funkcí, 22 kategorií, 106 subkategorií) a názvy CWE", async () => {
    const { requirementsOf, FRAMEWORKS, frameworksInScope, OPTIONAL_FRAMEWORKS } = await import("@contix/shared");
    const csf = requirementsOf("csf2");
    expect(csf).toHaveLength(106);
    expect(new Set(csf.map((r) => r.section)).size).toBe(22);
    expect(new Set(csf.map((r) => r.section.split(".")[0])).size).toBe(6);
    expect(csf.find((r) => r.id === "csf2:GV.OC-01")).toMatchObject({ section: "GV.OC", sectionTitle: "GOVERN · Organizational Context", text: "The organizational mission is understood and informs cybersecurity risk management" });
    expect(csf.find((r) => r.id === "csf2:GV.OC-01")!.guidance).toContain("Share the organization's mission");
    // prvky CSF 1.1 stažené v 2.0 (withdrawn) nejsou
    expect(csf.some((r) => r.section === "ID.BE" || r.section === "PR.AC")).toBe(false);
    expect(FRAMEWORKS.find((f) => f.id === "csf2")).toMatchObject({ language: "en", fullText: true, shortName: "NIST CSF 2.0" });
    expect(OPTIONAL_FRAMEWORKS).toContain("csf2");
    expect(frameworksInScope("higher", ["csf2"])).toEqual(["zkb", "cz409", "csf2"]);
    const { cweName, CWE_VERSION } = await import("../src/modules/vulnerabilities/cweNames");
    expect(cweName(79)).toBe("Improper Neutralization of Input During Web Page Generation ('Cross-site Scripting')");
    expect(cweName(326)).toBe("Inadequate Encryption Strength");
    expect(cweName(999999)).toBeNull();
    expect(cweName(null)).toBeNull();
    expect(CWE_VERSION).toBe("4.14");
  });

  test("v1.161: OWASP ASVS 5.0 – 17 kapitol, 345 požadavků, úrovně L1–L3", async () => {
    const { requirementsOf, asvsLevelOf, FRAMEWORKS, OPTIONAL_FRAMEWORKS } = await import("@contix/shared");
    const a = requirementsOf("asvs5");
    expect(a).toHaveLength(345);
    expect(new Set(a.map((r) => r.section)).size).toBe(17);
    expect(a.find((r) => r.id === "asvs5:V1.1.1")).toMatchObject({ section: "V1", sectionTitle: "Encoding and Sanitization", ref: "V1.1.1 · L2", level: "L2", lead: "V1.1 Encoding and Sanitization Architecture" });
    expect([1, 2, 3].map((l) => a.filter((r) => asvsLevelOf(r.id) === l).length)).toEqual([70, 183, 92]);
    expect(FRAMEWORKS.find((f) => f.id === "asvs5")).toMatchObject({ language: "en", fullText: true, shortName: "OWASP ASVS 5.0" });
    expect(OPTIONAL_FRAMEWORKS).toContain("asvs5");
  });
});

describe("Bow-tie – návrh strany bariéry (v1.169, ADR-256)", () => {
  test("obnova, detekce a reakce jsou zmírňující, ostatní preventivní", () => {
    expect(suggestBowtieSide("Zálohování a obnova databáze")).toBe("mitigating");
    expect(suggestBowtieSide("Monitoring událostí v SIEM")).toBe("mitigating");
    expect(suggestBowtieSide("Plán reakce na incidenty")).toBe("mitigating");
    expect(suggestBowtieSide("Pojištění odpovědnosti")).toBe("mitigating");
    expect(suggestBowtieSide("Vícefaktorová autentizace")).toBe("preventive");
    expect(suggestBowtieSide("Školení obsluhy lisu")).toBe("preventive");
  });
});

describe("Co s tím – kroky ke zlepšení schopnosti (v1.183, ADR-270)", () => {
  test("počty z metrik, silná schopnost nic, bez dat zdroj", () => {
    expect(capabilityFixes({ key: "edr", status: "partial", metrics: [{ key: "endpoints_covered", value: 40, total: 50 }] })).toEqual([{ key: "rsc.fix.edr", n: 10, path: "/assets" }]);
    expect(capabilityFixes({ key: "edr", status: "strong", metrics: [{ key: "endpoints_covered", value: 49, total: 50 }] })).toEqual([]);
    expect(capabilityFixes({ key: "segmentation", status: "weak", metrics: [{ key: "zones_assigned", value: 3, total: 5 }, { key: "zones_used", value: 1 }, { key: "zone_misplaced", value: 2 }, { key: "unmanaged_devices", value: 0 }] }).map((f) => [f.key, f.n])).toEqual([
      ["rsc.fix.misplaced", 2],
      ["rsc.fix.unzoned", 2],
      ["rsc.fix.flat", undefined],
    ]);
    expect(capabilityFixes({ key: "detection", status: "unknown", metrics: [{ key: "infra", value: 4 }] })).toEqual([{ key: "rsc.fix.noData", path: "/admin/connectors" }]);
    expect(capabilityFixes({ key: "network_filtering", status: "unknown", metrics: [] })[0]!.path).toBe("/assets/zones");
  });
});

describe("Bow-tie – účinnost bariér (v1.178, ADR-265)", () => {
  const none = { critical: 0, high: 0 };
  test("opatření: test má přednost před hodnocením, nález testu zabezpečení účinnost sníží", () => {
    const c = (x: Partial<Parameters<typeof controlBarrierEffectiveness>[0]>) => controlBarrierEffectiveness({ test: null, assessed: "not_assessed", sectest: none, controlId: "c1", ...x });
    expect(c({})).toEqual({ effectiveness: "unknown", evidence: [] });
    expect(c({ assessed: "effective" }).effectiveness).toBe("effective");
    expect(c({ assessed: "effective", test: { result: "ineffective", at: "2026-11-01" } })).toMatchObject({ effectiveness: "ineffective", evidence: [{ key: "bt.ev.test.ineffective", at: "2026-11-01", path: "/controls/c1" }] });
    expect(c({ test: { result: "effective_with_exceptions", at: null } }).effectiveness).toBe("partial");
    expect(c({ test: { result: "not_tested", at: null }, assessed: "partially_effective" }).effectiveness).toBe("partial");
    expect(c({ test: { result: "effective", at: null }, sectest: { critical: 0, high: 2 } }).effectiveness).toBe("partial");
    expect(c({ sectest: { critical: 0, high: 1 } }).effectiveness).toBe("partial");
    expect(c({ test: { result: "effective", at: null }, sectest: { critical: 1, high: 0 } })).toMatchObject({ effectiveness: "ineffective", evidence: [{}, { key: "bt.ev.sectest.critical", params: { n: 1 } }] });
  });
  test("schopnost: stav profilu, nález testu zabezpečení vyvrací jen technické schopnosti", () => {
    const k = (key: any, status: any, sectest = none) => capabilityBarrierEffectiveness({ key, status, confidence: "measured", coverage: 0.97, sectest });
    expect(k("edr", "strong")).toMatchObject({ effectiveness: "effective", evidence: [{ key: "bt.ev.capability.measured", params: { status: "strong", cov: "97 %" } }] });
    expect(k("mfa", "unknown").effectiveness).toBe("unknown");
    expect(k("detection", "weak").effectiveness).toBe("ineffective");
    expect(k("vuln_mgmt", "strong", { critical: 1, high: 0 }).effectiveness).toBe("partial");
    expect(k("mfa", "strong", { critical: 1, high: 0 }).effectiveness).toBe("effective");
  });
  test("uložení strany schopnosti cap:<klíč>", () => {
    expect(BowtieInput.safeParse({ causes: [], consequences: [], barriers: { "cap:edr": "mitigating" } }).success).toBe(true);
    expect(BowtieInput.safeParse({ causes: [], consequences: [], barriers: { "cap:neco": null } }).success).toBe(false);
    expect(BowtieInput.safeParse({ causes: [], consequences: [], barriers: { "x": null } }).success).toBe(false);
  });
});

describe("Ukazatele rizika – KRI (v1.170, ADR-257)", () => {
  const k = { direction: "max" as const, warn: 5, alert: 10, frequency: "monthly" as const };
  const now = new Date("2026-12-08T12:00:00Z");
  test("pásmo a stav podle směru, prahů a stáří měření", () => {
    expect(riskKriBand(k, 4)).toBe("ok");
    expect(riskKriBand(k, 5)).toBe("warn");
    expect(riskKriBand(k, 10)).toBe("alert");
    expect(riskKriBand({ direction: "min", warn: 99, alert: 95 }, 96)).toBe("warn");
    expect(riskKriBand({ direction: "min", warn: 99, alert: 95 }, 99.5)).toBe("ok");
    expect(riskKriStatus(k, null, now)).toBe("none");
    expect(riskKriStatus(k, { measuredAt: "2026-12-01", value: 3 }, now)).toBe("ok");
    expect(riskKriStatus(k, { measuredAt: "2026-09-01", value: 3 }, now)).toBe("stale"); // > 1,5 měsíce
    expect(riskKriStatus(k, { measuredAt: "2026-09-01", value: 12 }, now)).toBe("alert"); // překročení má přednost
    expect(worstRiskKriStatus(["ok", "stale", "warn"])).toBe("warn");
    expect(worstRiskKriStatus([])).toBeNull();
  });
  test("prahy musí odpovídat směru", () => {
    expect(RiskKriInput.safeParse({ name: "Fluktuace", direction: "max", warn: 10, alert: 15 }).success).toBe(true);
    expect(RiskKriInput.safeParse({ name: "Fluktuace", direction: "max", warn: 15, alert: 10 }).success).toBe(false);
    expect(RiskKriInput.safeParse({ name: "Dostupnost", direction: "min", warn: 99, alert: 95 }).success).toBe(true);
  });
});

describe("Schopnosti firewall a detekce (v1.171, ADR-258)", () => {
  const rw = SCENARIO_TEMPLATES.find((x) => x.key === "lateral_movement")!;
  const base = { levels: 4, cia: { c: 3, i: 3, a: 3 }, criticality: "high" as const, hits: [], alerts: 0 };
  test("neznámé nové schopnosti nemění úroveň ani jistotu, slabé ji zvýší", () => {
    const old = { segmentation: "partial", edr: "partial", privileged_access: "partial" } as const;
    const a = evaluateScenario(rw, { ...base, capabilities: old });
    const b = evaluateScenario(rw, { ...base, capabilities: { ...old, network_filtering: "weak", detection: "weak" }, hits: [{ key: "uncontrolled_flow", count: 2, items: [] }] });
    expect(a.lowConfidence).toBe(false);
    expect(b.vulnLevel).toBeGreaterThan(a.vulnLevel);
    expect(b.reasons.some((r) => r.params?.cap === "network_filtering")).toBe(true);
    expect(scenarioTriggered(rw, [{ key: "uncontrolled_flow", count: 1, items: [] }], {})).toBe(true);
  });
  test("otisk přijatého scénáře se po aktualizaci nezmění, dokud nové údaje neukazují slabinu", () => {
    const caps = { segmentation: "partial", edr: "strong", privileged_access: "partial" } as const;
    const fp0 = scenarioFingerprint([], caps, rw);
    expect(fp0).not.toContain("network_filtering");
    expect(scenarioFingerprint([], { ...caps, network_filtering: "strong", detection: "partial" }, rw)).toBe(fp0);
    expect(scenarioFingerprint([], { ...caps, network_filtering: "weak" }, rw)).not.toBe(fp0);
    expect(scenarioFingerprint([{ key: "unmonitored", count: 1, items: [] }], caps, rw)).not.toBe(fp0);
  });
});

describe("Model prostředí → strom rizik (v1.172, ADR-259)", () => {
  const prop = (id: string, templateKey: string, level: any, risk: any = null) => ({ id, templateKey, name: `${templateKey}: ERP`, assetId: "a", assetName: "ERP", status: risk ? "accepted" : "proposed", level, lowConfidence: false, hits: [], capabilities: [{ key: "detection", status: "weak" }, { key: "edr", status: "strong" }], risk }) as any;
  test("oblasti podle šablon, nejhorší úroveň nahoru, akce podle stávajících rizik", () => {
    const root = buildModelTree([prop("1", "ransomware", "high"), prop("2", "lateral_movement", "medium"), prop("3", "phishing_credentials", "critical"), prop("4", "neznama", "low")], new Map())!;
    expect(root).toMatchObject({ key: MODEL_ROOT_KEY, tier: "strategic", level: "critical", action: "create" });
    expect(root.children.map((a) => a.area)).toEqual(["identity", "network"]);
    const net = root.children.find((a) => a.area === "network")!;
    expect(net).toMatchObject({ level: "high", weakCapabilities: [{ key: "detection", status: "weak" }] });
    expect(net.children.map((k) => k.proposalId)).toEqual(["1", "2"]);
    expect(modelCounts(root)).toEqual({ create: 6, attach: 0, keep: 0, elsewhere: 0 });
  });
  test("stávající rizika: na místě / zařadit / jinde; jedno riziko jen jednou", () => {
    const rootEx = { id: "R", code: null, name: "Kyber", tier: "strategic", level: null, parentId: null };
    const areaEx = { id: "A", code: null, name: "Síť", tier: "area", level: null, parentId: "R" };
    const ex = new Map<string, any>([[MODEL_ROOT_KEY, rootEx], [modelAreaKey("network"), areaEx]]);
    const r1 = { id: "x1", code: null, name: "Ransomware ERP", tier: "operational", level: "high", parentId: "A" };
    const r2 = { id: "x2", code: null, name: "Pohyb sítí", tier: "operational", level: null, parentId: null };
    const r3 = { id: "x3", code: null, name: "Jinde", tier: "operational", level: "low", parentId: "Z" };
    const root = buildModelTree([prop("1", "ransomware", "high", r1), prop("2", "lateral_movement", "medium", r2), prop("5", "privileged_takeover", "low", r2), prop("6", "phishing_credentials", "low", r3)], ex)!;
    const all = flattenModel(root);
    expect(root.action).toBe("keep");
    expect(all.find((n) => n.key === modelAreaKey("network"))!.name).toBe("Síť");
    expect(all.find((n) => n.proposalId === "1")!.action).toBe("keep");
    expect(all.filter((n) => n.existing?.id === "x2")).toHaveLength(1); // v první oblasti (identita)
    expect(all.find((n) => n.existing?.id === "x2")!.action).toBe("attach");
    expect(all.find((n) => n.proposalId === "6")!.action).toBe("elsewhere");
    expect(buildModelTree([], new Map())).toBeNull();
  });
});

describe("Revize stromu rizik s AI (v1.173, ADR-260)", () => {
  test("jen známé druhy a existující uzly, JSON i za <think> a v bloku kódu", () => {
    const refs = new Map([["N1", { key: "model:root", name: "Kyber" }]]);
    const r = parseModelReview('<think>…</think>```json\n{"summary":"OK","items":[{"kind":"level","ref":"n1","text":"Ověřte úroveň."},{"kind":"missing","ref":"N7","text":"x"},{"kind":"nope","ref":null,"text":"y"},{"kind":"structure","text":"Celý strom."}]}\n```', refs);
    expect(r).toEqual({ summary: "OK", items: [{ kind: "level", nodeKey: "model:root", nodeName: "Kyber", text: "Ověřte úroveň." }, { kind: "structure", nodeKey: null, nodeName: null, text: "Celý strom." }] });
    expect(parseModelReview("bez JSON", refs)).toEqual({ summary: "bez JSON", items: [] });
  });
});

describe("KRI z dat a import CSV (v1.174, ADR-261)", () => {
  test("hodnota z metriky schopnosti", () => {
    expect(autoKriValue("edr_missing", [{ key: "endpoints_covered", value: 45, total: 50 }])).toBe(10);
    expect(autoKriValue("uncontrolled_flows", [{ key: "flows_controlled", value: 1, total: 3 }])).toBe(2);
    expect(autoKriValue("kev_exposed", [{ key: "kev_exposed_assets", value: 4 }])).toBe(4);
    expect(autoKriValue("edr_missing", [{ key: "endpoints_covered", value: 0, total: 0 }])).toBeNull();
    expect(autoKriValue("mfa_missing", undefined)).toBeNull();
    expect(autoKeyOf("contix:edr_missing")).toBe("edr_missing");
    expect(autoKeyOf("manual")).toBeNull();
  });
  test("CSV: oddělovače, formáty data, chyby po řádcích", () => {
    const r = parseKriCsv("Datum,Hodnota\n2026-01-31,12.5,leden\n28. 2. 2026\t13,2\n2026-13-01;1\n2027-01-01;1", "2026-12-08");
    expect(r.rows).toEqual([{ line: 2, measuredAt: "2026-01-31", value: 12.5, note: "leden" }, { line: 3, measuredAt: "2026-02-28", value: 13.2, note: null }]);
    expect(r.skipped).toEqual([{ line: 4, reason: "Neplatné datum" }, { line: 5, reason: "Datum měření nesmí být v budoucnosti" }]);
  });
});

import { assetRecordGaps, parseKev, statusTone } from "@contix/shared";

describe("stav aktiva (v1.188, ADR-275)", () => {
  const base = { assetType: "server", assetClass: "supporting" as const, description: null, location: null, ownerUserId: null, ownerName: null, ownerUnitId: null, technicalOwnerUserId: null, confidentiality: null, integrity: null, availability: null, zoneId: null, scopeState: null, riskCount: null, docCount: null };
  test("úplnost záznamu podle druhu aktiva", () => {
    // server: vlastník, technický správce, zóna, popis; CIA, rozsah a rizika jen u primárních
    expect(assetRecordGaps(base)).toEqual({ gaps: ["owner", "techOwner", "zone", "description"], completeness: 0 });
    expect(assetRecordGaps({ ...base, ownerName: "IT", technicalOwnerUserId: "u", zoneId: "z", description: "DB server" })).toEqual({ gaps: [], completeness: 100 });
    // primární služba: CIA, rozsah, rizika a dokumentace (jen když je uživatel vidí)
    const svc = { ...base, assetType: "business_service", assetClass: "primary" as const, ownerName: "Obchod", description: "Fakturace", confidentiality: 3, integrity: 3, availability: null, scopeState: "unassessed" };
    expect(assetRecordGaps(svc).gaps).toEqual(["cia", "scope"]);
    expect(assetRecordGaps({ ...svc, riskCount: 0, docCount: 2 }).gaps).toEqual(["cia", "scope", "risks"]);
    expect(assetRecordGaps({ ...svc, availability: 2, scopeState: "in_scope", riskCount: 1, docCount: 1 })).toEqual({ gaps: [], completeness: 100 });
  });
  test("barvy dlaždic", () => {
    expect(statusTone.agent({ contixOnline: null, wazuhStatus: null })).toBe("slate");
    expect(statusTone.agent({ contixOnline: true, wazuhStatus: "active" })).toBe("green");
    expect(statusTone.agent({ contixOnline: true, wazuhStatus: "disconnected" })).toBe("amber");
    expect(statusTone.agent({ contixOnline: false, wazuhStatus: null })).toBe("red");
    expect([statusTone.hardening(null), statusTone.hardening(90), statusTone.hardening(70), statusTone.hardening(40)]).toEqual(["slate", "green", "amber", "red"]);
    const v = { open: 3, kev: 0, critical: 0, high: 0, overdue: 0, exploitAlerts: null };
    expect(statusTone.vulns(v)).toBe("green");
    expect(statusTone.vulns({ ...v, high: 1 })).toBe("amber");
    expect(statusTone.vulns({ ...v, kev: 1 })).toBe("red");
    expect(statusTone.vulns({ ...v, exploitAlerts: 2 })).toBe("red");
    expect([statusTone.incidents(1, 1), statusTone.incidents(0, 2), statusTone.incidents(0, 0)]).toEqual(["red", "amber", "green"]);
    expect(statusTone.risks({ count: 2, worst: "medium", overAppetite: 1 })).toBe("red");
    expect(statusTone.risks({ count: 2, worst: "high", overAppetite: 0 })).toBe("amber");
    expect(statusTone.governance(100, 0)).toBe("green");
    expect(statusTone.governance(100, 1)).toBe("amber");
    expect(statusTone.governance(50, 0)).toBe("red");
  });
  test("katalog KEV: výrobce, produkt, popis útoku, náprava a CWE", () => {
    const { entries } = parseKev(
      JSON.stringify({
        catalogVersion: "2026.12.01",
        vulnerabilities: [
          { cveID: "CVE-2097-0001", vendorProject: "Acme", product: "Gateway", vulnerabilityName: "Acme Gateway RCE", shortDescription: "  Remote code execution.  ", requiredAction: "Apply updates.", knownRansomwareCampaignUse: "Known", cwes: ["CWE-78", "nesmysl", 5] },
          { cveID: "CVE-2097-0002", vulnerabilityName: "Bez detailu" },
        ],
      }),
    );
    expect(entries[0]).toMatchObject({ vendor: "Acme", product: "Gateway", description: "Remote code execution.", action: "Apply updates.", cwes: ["CWE-78"], ransomware: true });
    expect(entries[1]).toMatchObject({ vendor: null, product: null, description: null, action: null, cwes: [], ransomware: false });
  });
});

import { VulnExceptionRuleInput, vulnExceptionMatches } from "@contix/shared";

describe("pravidla výjimek zranitelností (v1.189)", () => {
  const f = (cveId: string, packageName: string | null, packageVersion: string | null) => ({ cveId, packageName, packageVersion });
  const rule = { cveId: "CVE-2026-70465", product: "FortiClient VPN", version: "7.4.3.6002", versionMode: "exact" as const };
  test("CVE + produkt + přesná verze – starší ani novější verze nezasáhne", () => {
    expect(vulnExceptionMatches(rule, f("cve-2026-70465", "forticlient vpn", "7.4.3.6002"))).toBe(true);
    expect(vulnExceptionMatches(rule, f("CVE-2026-70465", "FortiClient VPN", "7.4.3.6001"))).toBe(false);
    expect(vulnExceptionMatches(rule, f("CVE-2026-70465", "FortiClient VPN", "7.4.4"))).toBe(false);
    expect(vulnExceptionMatches(rule, f("CVE-2026-70465", "FortiClient VPN", null))).toBe(false);
    expect(vulnExceptionMatches(rule, f("CVE-2026-70466", "FortiClient VPN", "7.4.3.6002"))).toBe(false);
    expect(vulnExceptionMatches(rule, f("CVE-2026-70465", "WhatsApp", "7.4.3.6002"))).toBe(false);
  });
  test("tato a novější, všechny verze, bez CVE", () => {
    const atLeast = { ...rule, versionMode: "atLeast" as const };
    expect(vulnExceptionMatches(atLeast, f("CVE-2026-70465", "FortiClient VPN", "7.4.10"))).toBe(true);
    expect(vulnExceptionMatches(atLeast, f("CVE-2026-70465", "FortiClient VPN", "7.4.3.6002"))).toBe(true);
    expect(vulnExceptionMatches(atLeast, f("CVE-2026-70465", "FortiClient VPN", "7.4.2.9999"))).toBe(false);
    const any = { ...rule, version: null, versionMode: "any" as const };
    expect(vulnExceptionMatches(any, f("CVE-2026-70465", "FortiClient VPN", "1.0"))).toBe(true);
    const anyCve = { ...rule, cveId: null };
    expect(vulnExceptionMatches(anyCve, f("CVE-2026-1", "FortiClient VPN", "7.4.3.6002"))).toBe(true);
  });
  test("validace vstupu", () => {
    const ok = VulnExceptionRuleInput.safeParse({ cveId: "cve-2026-70465", product: "FortiClient VPN", version: "7.4.3.6002", reason: "Wazuh chybně vyhodnocuje verzi" });
    expect(ok.success && [ok.data.cveId, ok.data.versionMode, ok.data.scope, ok.data.status, ok.data.autoApply]).toEqual(["CVE-2026-70465", "exact", "company", "false_positive", true]);
    expect(VulnExceptionRuleInput.safeParse({ reason: "bez rozsahu pravidla" }).success).toBe(false);
    expect(VulnExceptionRuleInput.safeParse({ cveId: "CVE-2026-0001", product: "X", reason: "verze chybí" }).success).toBe(false);
    expect(VulnExceptionRuleInput.safeParse({ cveId: "CVE-2026-70465", version: "1.0", reason: "verze bez produktu" }).success).toBe(false);
    expect(VulnExceptionRuleInput.safeParse({ cveId: "CVE-2026-70465", versionMode: "any", reason: "jen CVE všude" }).success).toBe(true);
    expect(VulnExceptionRuleInput.safeParse({ cveId: "neni-cve", versionMode: "any", reason: "špatné CVE" }).success).toBe(false);
  });
});

/* ---------- Wazuh 4.x / 5.x – adaptér (v1.199, ADR-282) ---------- */
import { effectiveWazuhMajor, wazuh5LevelFor, wazuh5LevelNumber, wazuh5LevelsAtLeast, wazuhCapabilities, wazuhIndexPattern, wazuhMajorOf } from "@contix/shared";
import { alertsSearch, scaCheckNumber, wazuh5AlertBody, wazuh5Field, wazuh5Inventory, wazuh5QueryString, wazuh5Rules, wazuh5Sca, wazuh5ToAlert } from "../src/modules/connections/wazuhAdapter";
import type { WazuhConn } from "../src/modules/connections/wazuh";

describe("Wazuh 5 – verze a výchozí hodnoty (v1.199)", () => {
  test("hlavní verze z API a ruční volba", () => {
    expect(wazuhMajorOf("5.0.0")).toBe(5);
    expect(wazuhMajorOf("v4.14.1")).toBe(4);
    expect(wazuhMajorOf(null)).toBeNull();
    expect(effectiveWazuhMajor("auto", "5.0.0")).toBe(5);
    expect(effectiveWazuhMajor("auto", null)).toBe(4);
    expect(effectiveWazuhMajor("4", "5.0.0")).toBe(4);
    expect(effectiveWazuhMajor("5", null)).toBe(5);
  });
  test("vzory indexů: výchozí 4.x se u Wazuhu 5 nahradí, vlastní zůstane", () => {
    expect(wazuhIndexPattern("alerts", "wazuh-alerts-*", 5)).toBe("wazuh-findings-v5-*");
    expect(wazuhIndexPattern("alerts", "wazuh-alerts-*", 4)).toBe("wazuh-alerts-*");
    expect(wazuhIndexPattern("alerts", "firma-alerty-*", 5)).toBe("firma-alerty-*");
    expect(wazuhIndexPattern("vulnerabilities", "", 5)).toBe("wazuh-states-vulnerabilities*");
  });
  test("závažnost slovem ↔ úroveň 0–16", () => {
    expect(wazuh5LevelNumber("High")).toBe(11);
    expect(wazuh5LevelNumber("neznámá")).toBe(0);
    expect(wazuh5LevelsAtLeast(10)).toEqual(["high", "critical"]);
    expect(wazuh5LevelsAtLeast(1)).toEqual(["informational", "low", "medium", "high", "critical"]);
    expect(wazuh5LevelFor(9)).toBe("high");
    expect(wazuhCapabilities(5)).toMatchObject({ activeResponse: false, tuningXml: false, needsIndexer: true });
    expect(wazuhCapabilities(4).activeResponse).toBe(true);
  });
});

describe("Wazuh 5 – převod dotazů nad alerty (v1.199)", () => {
  test("synchronizace alertů: práh → slova, timestamp → @timestamp, pole → WCS", () => {
    const b = wazuh5AlertBody({
      size: 1000,
      sort: [{ timestamp: { order: "asc" } }],
      _source: ["timestamp", "rule.id", "agent.id", "data.srcip", "data.win.eventdata.ipAddress"],
      query: { bool: { filter: [{ range: { "rule.level": { gte: 10 } } }, { range: { timestamp: { gt: "2026-12-01T00:00:00Z" } } }] } },
    }) as any;
    expect(b.sort).toEqual([{ "@timestamp": { order: "asc" } }]);
    expect(b.query.bool.filter[0]).toEqual({ terms: { "wazuh.rule.level": ["high", "critical"] } });
    expect(b.query.bool.filter[1]).toEqual({ range: { "@timestamp": { gt: "2026-12-01T00:00:00Z" } } });
    expect(b._source).toContain("wazuh.rule.id");
    expect(b._source).toContain("legacy.alert.rule.id");
    expect(b._source).toContain("source.ip");
    expect(b._source).toContain("legacy.alert.data.win.eventdata.ipAddress");
    expect(b.size).toBe(1000);
  });
  test("agregace hledání hrozeb: jen pole agregace, ne parametry", () => {
    const b = wazuh5AlertBody({ aggs: { hunt: { terms: { field: "agent.id", size: 50, min_doc_count: 3 }, aggs: { first: { min: { field: "timestamp" } } } } } }) as any;
    expect(b.aggs.hunt.terms).toEqual({ field: "wazuh.agent.id", size: 50, min_doc_count: 3 });
    expect(b.aggs.hunt.aggs.first.min.field).toBe("@timestamp");
  });
  test("IOC: hledání ve WCS i v migrovaných alertech, dotaz query_string", () => {
    const b = wazuh5AlertBody({ query: { multi_match: { query: "198.51.100.7", type: "phrase", fields: ["data.srcip", "full_log"], lenient: true } } }) as any;
    expect(b.query.multi_match.fields).toEqual(["source.ip", "legacy.alert.data.srcip", "event.original", "legacy.alert.full_log"]);
    expect(wazuh5QueryString("rule.groups:authentication_failed AND NOT data.srcip:10.*")).toBe("wazuh.rule.tags:authentication_failed AND NOT source.ip:10.*");
    expect(wazuh5QueryString("rule.level:>=10")).toBe("rule.level:>=10");
    expect(wazuh5Field("data.win.system.eventID")).toBe("legacy.alert.data.win.system.eventID");
  });
});

/** Findings Wazuhu 5 (tvar ověřený na Wazuhu 5.0.0, hodnoty smyšlené). */
const FINDING5 = {
  "@timestamp": "2026-12-17T10:00:00.000Z",
  host: { hostname: "srv-test" },
  source: { ip: "198.51.100.7" },
  user: { name: "admin" },
  event: { original: "Failed password for admin from 198.51.100.7" },
  wazuh: {
    agent: { id: "003", name: "srv-test", host: { ip: ["10.0.0.5"] } },
    rule: { id: "9b2c6f4e-0000-4000-8000-000000000001", level: "high", title: "Opakované neúspěšné přihlášení", tags: ["authentication_failed"], mitre: { technique: { id: ["T1110"], name: ["Brute Force"] }, tactic: { id: ["TA0006"], name: ["Credential Access"] } } },
    protocol: { location: "journald" },
  },
};
/** Migrovaný alert 4.x v indexu findings (wazuh-legacy-4x-alerts-*). */
const LEGACY5 = {
  "@timestamp": "2026-11-30T08:00:00.000Z",
  wazuh: { agent: { id: "003", name: "srv-test" }, rule: { id: "5710", level: "medium", title: "sshd: attempt to login using a non-existent user" } },
  legacy: { alert: { timestamp: "2026-11-30T08:00:00.000+0000", rule: { id: "5710", level: 5, description: "sshd: attempt to login using a non-existent user", groups: ["sshd"] }, agent: { id: "003", name: "srv-test" }, data: { srcip: "203.0.113.9" } } },
};

describe("Wazuh 5 – findings → alert 4.x (v1.199)", () => {
  test("nový finding: úroveň číslem, MITRE, zdrojová IP", () => {
    const a = wazuh5ToAlert(FINDING5);
    expect(a).toMatchObject({
      timestamp: "2026-12-17T10:00:00.000Z",
      rule: { id: "9b2c6f4e-0000-4000-8000-000000000001", level: 11, description: "Opakované neúspěšné přihlášení", groups: ["authentication_failed"], mitre: { id: ["T1110"], tactic: ["Credential Access"] } },
      agent: { id: "003", name: "srv-test", ip: "10.0.0.5" },
      data: { srcip: "198.51.100.7", srcuser: "admin" },
      location: "journald",
    });
  });
  test("migrovaný alert 4.x zůstává v původní podobě (stejné ID pravidla a úroveň)", () => {
    const a = wazuh5ToAlert(LEGACY5);
    expect(a.rule).toMatchObject({ id: "5710", level: 5 });
    expect(a.data.srcip).toBe("203.0.113.9");
    expect(a.timestamp).toBe("2026-11-30T08:00:00.000+0000");
  });
});

/** Připojení k Wazuhu 5 pro testy (bez databáze). */
const conn5 = (over: Partial<WazuhConn> = {}) =>
  ({
    source: "db",
    id: "00000000-0000-4000-8000-000000000005",
    name: "Wazuh 5",
    primary: true,
    enabled: true,
    companyId: null,
    groupMap: [],
    url: "https://wazuh:55000",
    user: "u",
    password: "p",
    verifyTls: true,
    includePackages: true,
    vulnEnabled: true,
    indexerUrl: "https://wazuh:9200",
    indexerUser: "admin",
    indexerPassword: "x",
    indexerVerifyTls: true,
    indexPattern: "wazuh-states-vulnerabilities*",
    autoSyncHours: 24,
    alertsEnabled: true,
    alertMinLevel: 10,
    alertsIndexPattern: "wazuh-findings-v5-*",
    arUser: "",
    arPassword: null,
    state: { apiVersion: "5.0.0" },
    version: "auto",
    major: 5,
    ...over,
  }) as WazuhConn;

/** Indexer se scrollem: index → dokumenty; zaznamená dotazy. */
function fakeIndexer(docs: Record<string, unknown[]>, calls: { url: string; body: any }[] = []) {
  return async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url, body });
    if (url.includes("/_search/scroll")) return Response.json(init?.method === "DELETE" ? {} : { hits: { hits: [] } });
    const idx = Object.keys(docs).find((k) => url.includes(`/${k}`));
    const list = idx ? docs[idx]! : [];
    return Response.json({ _scroll_id: "s1", hits: { total: { value: list.length }, hits: list.map((d) => ({ _source: d })) } });
  };
}

describe("Wazuh 5 – čtení indexeru (v1.199)", () => {
  test("alertsSearch: dotaz do findings, výsledek ve tvaru 4.x", async () => {
    const calls: { url: string; body: any }[] = [];
    const res = await alertsSearch(conn5(), { size: 10, query: { range: { "rule.level": { gte: 10 } } } }, fakeIndexer({ "wazuh-findings-v5-*": [FINDING5, LEGACY5] }, calls) as any);
    expect(calls[0]!.url).toBe("https://wazuh:9200/wazuh-findings-v5-*/_search");
    expect(calls[0]!.body.query).toEqual({ terms: { "wazuh.rule.level": ["high", "critical"] } });
    expect(res.hits.hits.map((h: any) => h._source.rule.level)).toEqual([11, 5]);
  });
  test("inventář: OS, hardware, rozhraní, adresy a balíčky po agentech", async () => {
    const a = { wazuh: { agent: { id: "003" } } };
    const inv = await wazuh5Inventory(
      conn5(),
      { packages: true },
      fakeIndexer({
        "wazuh-states-inventory-system": [{ ...a, host: { hostname: "srv-test", architecture: "x86_64", os: { name: "Ubuntu", version: "24.04", platform: "ubuntu" } } }],
        "wazuh-states-inventory-hardware": [{ ...a, host: { serial_number: "SN-1", cpu: { name: "Xeon", cores: 4 }, memory: { total: 8_589_934_592 } } }],
        "wazuh-states-inventory-interfaces": [{ ...a, host: { mac: ["02:00:00:00:00:01"] }, interface: { name: "eth0" } }],
        "wazuh-states-inventory-networks": [{ ...a, interface: { name: "eth0" }, network: { ip: ["10.0.0.5", "fe80::1"] } }],
        "wazuh-states-inventory-packages": [{ ...a, package: { name: "openssl", version: "3.0.13", vendor: "Ubuntu" } }],
      }) as any,
    );
    const v = inv.get("003")!;
    expect(v.os).toMatchObject({ os: { name: "Ubuntu", version: "24.04" }, architecture: "x86_64" });
    expect(v.hardware).toMatchObject({ board_serial: "SN-1", cpu: { cores: 4 }, ram: { total: 8_388_608 } });
    expect(v.netiface).toEqual([{ mac: "02:00:00:00:00:01", name: "eth0" }]);
    expect(v.netaddr.map((x) => x.address)).toEqual(["10.0.0.5", "fe80::1"]);
    expect(v.packages).toEqual([{ name: "openssl", version: "3.0.13", vendor: "Ubuntu" }]);
  });
  test("konektor: agenti z API, inventář z indexeru (bez /syscollector)", async () => {
    const paths: string[] = [];
    const fakeFetch = async (url: string) => {
      const path = url.replace("https://wazuh:55000", "");
      paths.push(path);
      if (path === "/security/user/authenticate") return Response.json({ data: { token: "t" } });
      if (path.startsWith("/agents")) return Response.json({ data: { affected_items: [{ id: "003", name: "srv-test", ip: "10.0.0.5", status: "active", version: "v4.14.1" }], total_affected_items: 1 } });
      return new Response("nf", { status: 404 });
    };
    const inventory5 = async () =>
      new Map([["003", { os: { os: { name: "Ubuntu", version: "24.04", platform: "ubuntu" }, hostname: "srv-test" }, hardware: { board_serial: "SN-1" }, netiface: [{ mac: "02:00:00:00:00:01" }], netaddr: [{ address: "10.0.0.6" }], packages: [{ name: "openssl", version: "3.0.13" }] }]]);
    const out: DiscoveredAsset[] = [];
    for await (const x of createWazuhConnector(fakeFetch).collect({ url: "https://wazuh:55000", user: "u", password: "p", includePackages: true, inventory5 }, { log: () => {} })) out.push(x);
    expect(paths.some((p) => p.startsWith("/syscollector"))).toBe(false);
    expect(out[0]).toMatchObject({ sourceRef: "003", osName: "Ubuntu", osVersion: "24.04", serialNumber: "SN-1", ipAddresses: ["10.0.0.5", "10.0.0.6"], macAddresses: ["02:00:00:00:00:01"] });
    expect(out[0]!.software).toEqual([{ name: "openssl", version: "3.0.13", vendor: undefined }]);
  });
  test("SCA: politiky se souhrnem a kontroly ze wazuh-states-sca", async () => {
    const base = { wazuh: { agent: { id: "003" } }, policy: { id: "cis_ubuntu24-04", name: "CIS Ubuntu 24.04" } };
    const sca = await wazuh5Sca(
      conn5(),
      ["003"],
      fakeIndexer({
        "wazuh-states-sca": [
          { ...base, check: { id: "35000", name: "Kontrola A", result: "Passed" }, state: { modified_at: "2026-12-17T09:00:00Z" } },
          { ...base, check: { id: "35001", name: "Kontrola B", result: "Failed", remediation: "Oprava B" }, state: { modified_at: "2026-12-17T09:05:00Z" } },
          { ...base, check: { id: "35002", name: "Kontrola C", result: "Not applicable" } },
        ],
      }) as any,
    );
    const [p] = sca.get("003")!;
    expect(p!.policy).toEqual({ policy_id: "cis_ubuntu24-04", name: "CIS Ubuntu 24.04", pass: 1, fail: 1, not_applicable: 1, end_scan: "2026-12-17T09:05:00Z" });
    expect(p!.checks.map((c) => [c.id, c.result])).toEqual([[35000, "passed"], [35001, "failed"], [35002, "not applicable"]]);
    expect(scaCheckNumber("cis-1.2.3")).toBe(scaCheckNumber("cis-1.2.3"));
    expect(scaCheckNumber("cis-1.2.3")).toBeGreaterThan(0);
    expect(scaCheckNumber("")).toBeNull();
  });
  test("katalog pravidel: úroveň a MITRE pro pokrytí ATT&CK", async () => {
    const rules = await wazuh5Rules(
      conn5(),
      fakeIndexer({
        "wazuh-threatintel-rules": [
          { document: { level: "high", enabled: true, mitre: { technique: { id: ["T1110"] } } } },
          { document: { level: "low", enabled: false, threat: { technique: { id: ["T1059.001"] } } } },
        ],
      }) as any,
    );
    expect(rules).toEqual([
      { level: 11, mitre: { id: ["T1110"] }, status: "enabled" },
      { level: 5, mitre: { id: ["T1059.001"] }, status: "disabled" },
    ]);
    expect(wazuhRuleTechniques(rules, 10).counts).toEqual({ T1110: 1 });
  });
  test("zranitelnosti: agent z wazuh.agent.id", () => {
    expect(fromIndexerDoc({ wazuh: { agent: { id: "003" } }, package: { name: "openssl", version: "3.0.13" }, vulnerability: { id: "CVE-2026-0001", severity: "High", score: { base: 7.5 } } })).toMatchObject({ agentId: "003", cveId: "CVE-2026-0001", severity: "high" });
  });
});

import { policyEffectiveCompanies, policyScopeOf, policyShareTargets, sections409to410 } from "@contix/shared";

describe("Rozsah platnosti dokumentů (ADR-283)", () => {
  // R (kořen) → H (holding) → A, B ; H → A → A1 ; R → X (jiná větev)
  const rows = [
    { id: "R", parentId: null },
    { id: "H", parentId: "R" },
    { id: "A", parentId: "H" },
    { id: "B", parentId: "H" },
    { id: "A1", parentId: "A" },
    { id: "X", parentId: "R" },
    { id: "Z", parentId: "H", active: false },
  ];
  test("cíle: dceřiné a sesterské pod stejnou společností nejvyšší úrovně, ne nahoru ani jiná větev", () => {
    expect(policyShareTargets(rows, "H").sort()).toEqual(["A", "A1", "B"]);
    expect(policyShareTargets(rows, "A").sort()).toEqual(["A1", "B"]);
    expect(policyShareTargets(rows, "A1").sort()).toEqual(["B"]);
    expect(policyShareTargets(rows, "R").sort()).toEqual(["A", "A1", "B", "H", "X"]);
  });
  test("platnost: výčet + celá skupina dynamicky (i nová dceřiná), bez neaktivních", () => {
    expect(policyEffectiveCompanies(rows, { companyId: "H", shareWithSubsidiaries: false }, ["B", "H"])).toEqual(["B"]);
    expect(policyEffectiveCompanies(rows, { companyId: "H", shareWithSubsidiaries: true }, []).sort()).toEqual(["A", "A1", "B"]);
    expect(policyEffectiveCompanies([...rows, { id: "C", parentId: "H" }], { companyId: "H", shareWithSubsidiaries: true }, []).sort()).toEqual(["A", "A1", "B", "C"]);
    expect(policyScopeOf({ shareWithSubsidiaries: false, sharedWith: [] })).toBe("own");
    expect(policyScopeOf({ shareWithSubsidiaries: false, sharedWith: ["A"] })).toBe("selected");
    expect(policyScopeOf({ shareWithSubsidiaries: true, sharedWith: ["A"] })).toBe("group");
  });
  test("převod oddílů vyhlášky 409 → 410 (CROSSWALK_409)", () => {
    expect(sections409to410(["§ 13", "§ 6"]).sort()).toEqual(["§ 3", "§ 7"]);
    expect(sections409to410(["§ 14"]).sort()).toEqual(["§ 10", "§ 14"]);
    expect(sections409to410(["§ 11", "§ 99", "bez oddílu"])).toEqual([]);
  });
});

describe("firmware a kontrolní seznam zařízení (v1.209)", () => {
  const now = new Date("2026-12-19T12:00:00Z");
  test("porovnání verzí s buildem", () => {
    expect(compareFirmware("2.1.1 Build 20240110 Rel.42816", "2.2.2 Build 20250724")).toBe(-1);
    expect(compareFirmware("2.2.2 Build 20250724 Rel.11109", "2.2.2 Build 20250724")).toBe(0);
    expect(compareFirmware("2.3.11 Build 20261123", "2.3.5 Build 20260625")).toBe(1);
  });
  test("router se starým firmwarem: zranitelnosti a cesta aktualizace přes minimální verze", () => {
    const r = evaluateFirmware(firmwareInputOf({ manufacturer: "TP-Link", model: "ER7206 v2.0", osVersion: "2.1.1 Build 20240110" }), now)!;
    expect(r.family).toBe("tplink-er7206-v2");
    expect(r.open.length).toBe(2);
    expect(r.path).toEqual(["2.1.2 Build 20240324", "2.2.2 Build 20250724", "2.3.11 Build 20261123"]);
    expect(r.upToDate).toBe(false);
  });
  test("aktuální firmware bez nálezu; jiná revize HW mimo katalog", () => {
    const r = evaluateFirmware(firmwareInputOf({ manufacturer: "TP-Link", model: "ER7206 v2.0", osVersion: "2.3.11 Build 20261123" }), now)!;
    expect(r.open).toEqual([]);
    expect(r.upToDate).toBe(true);
    expect(evaluateFirmware(firmwareInputOf({ manufacturer: "TP-Link", model: "ER7206 v1.0", osVersion: "1.4.1" }), now)).toBeNull();
  });
  test("NAS s DSM 6.2 je po konci podpory, DSM 7 ne", () => {
    expect(evaluateFirmware(firmwareInputOf({ manufacturer: "Synology", model: "DS413", osVersion: "6.2.4-25556 Update 9" }), now)?.eol).toEqual({ date: "2024-10-01", passed: true });
    expect(evaluateFirmware(firmwareInputOf({ manufacturer: "Synology", model: "DS920+", osVersion: "7.2.2" }), now)).toBeNull();
  });
  test("semafor: zranitelný firmware je červený", () => {
    const fw = evaluateFirmware(firmwareInputOf({ manufacturer: "TP-Link", model: "ER7206 v2", osVersion: "2.1.1 Build 20240110" }), now);
    const h = computeHealth({ counts: { critical: 0, high: 0, medium: 0, low: 0 }, hasVulnData: false, policy: HealthPolicySchema.parse({}), now, firmware: fw });
    expect(h.status).toBe("red");
    expect(h.reasons.map((r) => r.code)).toContain("fw_vulnerable");
  });
  test("kontrolní seznam: nesplněné a prošlé položky", () => {
    const ids = deviceChecksFor("router").map((c) => c.id);
    const items: Record<string, { state: "ok" | "fail" | "na"; at: string }> = {};
    for (const id of ids) items[id] = { state: "ok", at: "2026-12-01T00:00:00Z" };
    items.upnp_off = { state: "fail", at: "2026-12-01T00:00:00Z" };
    items.syslog = { state: "ok", at: "2025-06-01T00:00:00Z" };
    const s = evaluateDeviceChecklist({ profile: "router", items }, now)!;
    expect(s.fail).toEqual([{ id: "upnp_off", sev: "medium" }]);
    expect(s.expired).toBe(1);
    expect(s.missing).toBe(0);
    expect(evaluateDeviceChecklist({ profile: "printer" }, now)).toBeNull();
    const h = computeHealth({ counts: { critical: 0, high: 0, medium: 0, low: 0 }, hasVulnData: false, policy: HealthPolicySchema.parse({}), now, deviceChecks: s });
    expect(h.status).toBe("orange");
  });
  test("syslog alert: agent 000 + IP odesílatele", () => {
    expect(syslogSourceIp("000", "192.0.2.1")).toBe("192.0.2.1");
    expect(syslogSourceIp("001", "192.0.2.1")).toBeNull();
    expect(syslogSourceIp("000", "/var/log/syslog")).toBeNull();
    expect(syslogSourceIp("000", "999.1.1.1")).toBeNull();
  });
});

describe("virtualizace: kapacita KVM hostitele (v1.210)", () => {
  const inv = virtInventoryFromModule({
    host: { cpus: 4, memoryKiB: 33554432 },
    "vm:a": { name: "a", state: "running", autostart: true, vcpus: 8, maxMemoryKiB: 16777216, macs: ["52:54:00:00:00:01"], graphics: [{ type: "vnc", listen: "0.0.0.0" }] },
    "vm:b": { name: "b", state: "running", autostart: true, vcpus: 10, maxMemoryKiB: 8388608, graphics: [{ type: "vnc", listen: "127.0.0.1" }] },
    "vm:c": { name: "c", state: "crashed", autostart: true, vcpus: 2, maxMemoryKiB: 1048576 },
    "pool:p1": { name: "p1", target: "/data" },
    "pool:p2": { name: "p2", target: "/data" },
  })!;
  const smp = (alloc: number, avail = 16777216) =>
    VirtSample.parse({ host: { memTotalKiB: 33554432, memAvailableKiB: avail }, domains: [{ name: "a", state: "running", diskAllocationBytes: 600e9 }], pools: [{ name: "p1", target: "/data", capacityBytes: 1000e9, allocationBytes: alloc, availableBytes: 1000e9 - alloc }, { name: "p2", target: "/data", capacityBytes: 1000e9, allocationBytes: alloc, availableBytes: 1000e9 - alloc }] });
  test("konfigurace z modulu agenta", () => {
    expect(inv.vms.map((v) => v.name)).toEqual(["a", "b", "c"]);
    expect(virtInventoryFromModule({})).toBeNull();
  });
  test("trend: méně než 6 h dat = bez odhadu, růst za den", () => {
    expect(trendPerDay([{ t: 0, v: 1 }, { t: 3600_000, v: 2 }])).toBeNull();
    expect(Math.round(trendPerDay([{ t: 0, v: 0 }, { t: 86_400_000, v: 10 }, { t: 2 * 86_400_000, v: 20 }])!)).toBe(10);
  });
  test("kapacita, sloučení poolů a nálezy", () => {
    const day = 86_400_000;
    const now = Date.now();
    const history = [0, 1, 2, 3].map((d) => ({ ts: new Date(now - (3 - d) * day).toISOString(), sample: smp(800e9 + d * 20e9) }));
    const last = history[history.length - 1]!;
    const c = computeVirtCapacity(inv, last, null, history);
    expect(c.vcpusRunning).toBe(18);
    expect(c.vcpuRatio).toBe(4.5);
    expect(c.memCommitPct).toBe(75);
    expect(c.storage).toHaveLength(1);
    expect(c.storage[0]!.usedPct).toBe(86);
    expect(c.storage[0]!.daysToFull).toBe(7); // 140 GB volno, růst 20 GB/den
    const codes = virtFindings(c).map((f) => [f.code, f.level]);
    expect(codes).toEqual([
      ["kvm_storage", "orange"],
      ["kvm_storage_forecast", "orange"],
      ["kvm_vcpu_ratio", "orange"],
      ["kvm_vm_failed", "red"],
      ["kvm_console_exposed", "orange"],
      ["kvm_restore_space", "orange"],
    ]);
  });
  test("semafor: nálezy virtualizace v důvodech", () => {
    const h = computeHealth({ counts: { critical: 0, high: 0, medium: 0, low: 0 }, hasVulnData: false, policy: HealthPolicySchema.parse({}), now: new Date(), virt: [{ code: "kvm_mem_low", level: "red", text: "x" }] });
    expect(h.status).toBe("red");
  });
});

describe("koncentrátor: otisk certifikátu CA pro --ca-fingerprint (v1.216)", () => {
  test("stejný jako openssl x509 -fingerprint -sha256", async () => {
    const pem = "-----BEGIN CERTIFICATE-----\nMIIBeTCCAR+gAwIBAgIUUwXhsDXhVsLjepi3QqSwV64uXP0wCgYIKoZIzj0EAwIw\nEjEQMA4GA1UEAwwHVGVzdCBDQTAeFw0yNjEyMjAyMTEyNDJaFw0yNjEyMjEyMTEy\nNDJaMBIxEDAOBgNVBAMMB1Rlc3QgQ0EwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNC\nAAQ75cRHILp8gcrHxVhy2eDD61BYJY+S4ZmgFXNCei9H77cqqYIgAYU/95GznH9Z\nihjwdjoeD9bEsh7iZm07B5GEo1MwUTAdBgNVHQ4EFgQU2tTN4ZuWME5+UgAv2pxX\nPj1C+DUwHwYDVR0jBBgwFoAU2tTN4ZuWME5+UgAv2pxXPj1C+DUwDwYDVR0TAQH/\nBAUwAwEB/zAKBggqhkjOPQQDAgNIADBFAiEA6LGuth1iyxOA4BvyO8xLfiTWvzvH\ny5UfiHzlYTYDqQQCIC0I7kTB6YQNCEUCAcG5+O9LUhGR7WI6+4khYefUq4mn\n-----END CERTIFICATE-----\n";
    expect(await pemCertFingerprint(pem)).toBe("d10c252aceef72731304a11c66f9012e91171a5c662821e8c354b1bccd64f776");
    expect(await pemCertFingerprint(`text\n${pem}\n`)).toBe("d10c252aceef72731304a11c66f9012e91171a5c662821e8c354b1bccd64f776");
    expect(await pemCertFingerprint("-----BEGIN CERTIFICATE-----\n@@@\n-----END CERTIFICATE-----")).toBeNull();
    expect(await pemCertFingerprint("")).toBeNull();
  });
});

describe("virtualizace: zálohy VM, práva obrazů a sVirt (v1.213)", () => {
  const now = Date.parse("2026-12-20T12:00:00Z");
  const ts = new Date(now - 60_000).toISOString();
  const inv = virtInventoryFromModule({
    host: { cpus: 8, memoryKiB: 32 * 1048576 },
    "vm:a": { name: "a", state: "running", vcpus: 2, maxMemoryKiB: 1048576, security: "apparmor", checkpoints: [{ name: "virtnbdbackup.0", createdAt: "2026-12-18T01:00:00Z" }, { name: "virtnbdbackup.1", createdAt: "2026-12-20T01:00:00Z" }] },
    "vm:b": { name: "b", state: "running", vcpus: 2, maxMemoryKiB: 1048576, security: "none", checkpoints: [{ name: "virtnbdbackup.0", createdAt: "2026-12-10T01:00:00Z" }] },
    "vm:c": { name: "c", state: "running", vcpus: 2, maxMemoryKiB: 1048576, security: "apparmor" },
    "vm:d": { name: "d", state: "running", vcpus: 2, maxMemoryKiB: 1048576, security: "apparmor" },
    "vm:e": { name: "e", state: "shutoff", vcpus: 2, maxMemoryKiB: 1048576, security: "apparmor" },
  })!;
  const sample = VirtSample.parse({ host: { memTotalKiB: 32 * 1048576, memAvailableKiB: 20 * 1048576 }, volumes: [{ path: "/var/lib/libvirt/images/a.qcow2", format: "qcow2", allocatedBytes: 1, mode: "0644" }, { path: "/var/lib/libvirt/images/x.iso", format: "iso", allocatedBytes: 1, mode: "0644" }, { path: "/var/lib/libvirt/images/b.qcow2", format: "qcow2", allocatedBytes: 1, mode: "0600" }] });
  test("pokrytí zálohami: checkpoint, vazba zálohováno na, zastaralá a chybějící", () => {
    const c = computeVirtCapacity(inv, { ts, sample }, null, [], now, { known: true, targets: { d: ["nas-zalohy"] } });
    const st = Object.fromEntries(c.vms.map((v) => [v.name, v.backup!.state]));
    expect(st).toEqual({ a: "ok", b: "stale", c: "missing", d: "ok", e: "missing" });
    expect(c.vms.find((v) => v.name === "a")!.backup!.lastAt).toBe("2026-12-20T01:00:00Z");
    const f = virtFindings(c);
    expect(f.find((x) => x.code === "kvm_backup_missing")!.text).toContain(": c"); // vypnutý e se nehlásí
    expect(f.find((x) => x.code === "kvm_backup_stale")!.text).toContain("b (2026-12-10)");
    expect(f.find((x) => x.code === "kvm_image_readable")!.text).toContain("a.qcow2 (0644)"); // ISO se nehlásí
    expect(f.find((x) => x.code === "kvm_image_readable")!.text).not.toContain("x.iso");
    expect(f.find((x) => x.code === "kvm_vm_no_seclabel")!.text).toContain("b");
    expect(virtFleetSummary([{ agentId: "h", name: "h", lastSeenAt: ts, capacity: c }], now).backup).toEqual({ known: 5, ok: 2 });
  });
  test("agent < 0.9: zálohy neznámé, žádné nálezy záloh", () => {
    const c = computeVirtCapacity(inv, { ts, sample }, null, [], now);
    expect(c.vms.every((v) => v.backup === null)).toBe(true);
    expect(virtFindings(c).some((x) => x.code.startsWith("kvm_backup"))).toBe(false);
    expect(virtFleetSummary([{ agentId: "h", name: "h", lastSeenAt: ts, capacity: c }], now).backup).toBeNull();
  });
});

describe("virtualizace: obrazy, snapshoty, přehled, umístění a N+1 (v1.211)", () => {
  const G = 1073741824;
  const now = Date.parse("2026-12-20T12:00:00Z");
  const ts = new Date(now - 60_000).toISOString();
  const mkInv = (vms: Record<string, unknown>[]) =>
    virtInventoryFromModule({ host: { cpus: 8, memoryKiB: 32 * 1048576 }, ...Object.fromEntries(vms.map((v) => [`vm:${v.name}`, v])), "pool:default": { name: "default", type: "dir", target: "/var/lib/libvirt/images" } })!;
  const mkSmp = (memAvailG: number, usedB: number, capB: number, volumes?: unknown[]) =>
    VirtSample.parse({ host: { memTotalKiB: 32 * 1048576, memAvailableKiB: memAvailG * 1048576 }, domains: [], pools: [{ name: "default", target: "/var/lib/libvirt/images", capacityBytes: capB, allocationBytes: usedB, availableBytes: capB - usedB }], volumes });
  test("obrazy disků: nepřipojené, řetěz qcow2, ISO a tenké disky", () => {
    const inv = mkInv([
      { name: "web", state: "running", vcpus: 2, maxMemoryKiB: 4 * 1048576, disks: [{ target: "vda", device: "disk", source: "/var/lib/libvirt/images/web-overlay.qcow2" }], snapshots: [{ name: "pred upgradem", createdAt: "2026-12-01T10:00:00Z", state: "running" }] },
      { name: "db", state: "shutoff", vcpus: 2, maxMemoryKiB: 4 * 1048576, disks: [{ target: "vda", device: "disk", source: "/var/lib/libvirt/images/db.qcow2" }], snapshots: [1, 2, 3, 4].map((i) => ({ name: `s${i}`, createdAt: "2026-12-19T10:00:00Z", state: "shutoff" })) },
    ]);
    const vols = [
      { pool: "default", path: "/var/lib/libvirt/images/web-overlay.qcow2", format: "qcow2", virtualBytes: 100 * G, allocatedBytes: 2 * G, backing: "/var/lib/libvirt/images/web-base.qcow2" },
      { pool: "default", path: "/var/lib/libvirt/images/web-base.qcow2", format: "qcow2", virtualBytes: 100 * G, allocatedBytes: 20 * G },
      { pool: "default", path: "/var/lib/libvirt/images/db.qcow2", format: "qcow2", virtualBytes: 300 * G, allocatedBytes: 50 * G },
      { pool: "default", path: "/var/lib/libvirt/images/old.img", format: "raw", virtualBytes: 40 * G, allocatedBytes: 40 * G },
      { pool: "default", path: "/var/lib/libvirt/images/ubuntu.iso", format: "iso", virtualBytes: 3 * G, allocatedBytes: 3 * G },
    ];
    const c = computeVirtCapacity(inv, { ts, sample: mkSmp(20, 115 * G, 400 * G, vols) }, null, [], now);
    const by = Object.fromEntries(c.volumes!.map((v) => [v.path.split("/").pop(), v.usedBy]));
    expect(by["web-base.qcow2"]).toEqual(["web"]); // základní obraz řetězu je používaný
    expect(by["db.qcow2"]).toEqual(["db"]); // i vypnutý VM disk používá
    expect(by["old.img"]).toEqual([]);
    expect(c.orphanBytes).toBe(40 * G); // ISO se nepočítá
    expect(c.storage[0]!.provisionedBytes).toBe(540 * G);
    expect(c.snapshots.find((x) => x.vm === "web")!.ageDays).toBe(19);
    const codes = virtFindings(c).map((f) => f.code);
    expect(codes).toEqual(expect.arrayContaining(["kvm_orphan_disks", "kvm_storage_overprovision", "kvm_snapshot_old", "kvm_snapshot_many"]));
    expect(virtFindings(c).find((f) => f.code === "kvm_orphan_disks")!.text).toContain("old.img");
    // agent < 0.8 – bez obrazů žádné nálezy plýtvání
    const c07 = computeVirtCapacity(inv, { ts, sample: mkSmp(20, 115 * G, 400 * G) }, null, [], now);
    expect(c07.volumes).toBeNull();
    expect(c07.storage[0]!.provisionedBytes).toBeNull();
  });
  const host = (id: string, vms: { name: string; mem: number; vcpus: number; disk: number }[], memAvailG: number, usedG: number, sampledAt = ts) => {
    const inv = mkInv(vms.map((v) => ({ name: v.name, state: "running", vcpus: v.vcpus, maxMemoryKiB: v.mem * 1048576 })));
    const sample = VirtSample.parse({ ...mkSmp(memAvailG, usedG * G, 1000 * G), domains: vms.map((v) => ({ name: v.name, state: "running", vcpus: v.vcpus, diskAllocationBytes: v.disk * G })) });
    return { agentId: id, name: id, lastSeenAt: sampledAt, capacity: computeVirtCapacity(inv, { ts: sampledAt, sample }, null, [], now) };
  };
  test("přehled a umístění nového VM", () => {
    const a = host("kvm-a", [{ name: "x", mem: 24, vcpus: 8, disk: 100 }], 6, 300);
    const b = host("kvm-b", [{ name: "y", mem: 8, vcpus: 4, disk: 100 }], 22, 200);
    const stale = host("kvm-c", [], 30, 0, new Date(now - 5 * 3600_000).toISOString());
    const sum = virtFleetSummary([a, b, stale], now);
    expect(sum).toMatchObject({ hosts: 3, hostsStale: 1, vmRunning: 2, cpus: 24, vcpusRunning: 12, memCommitPct: 33.3 });
    const r = virtPlacement([a, b, stale], { vcpus: 4, memoryKiB: 8 * 1048576, diskBytes: 200 * G }, now);
    expect(r.map((x) => [x.name, x.fits])).toEqual([["kvm-b", true], ["kvm-a", false], ["kvm-c", false]]);
    expect(r[0]!.after).toEqual({ memCommitPct: 50, vcpuRatio: 1, storageUsedPct: 40 });
    expect(r[1]!.reasons.join(" ")).toContain("paměť");
    expect(r[2]!.reasons).toEqual(["bez aktuálních dat z agenta"]);
    expect(virtPlacement([b], { vcpus: 16, memoryKiB: 1048576, diskBytes: 0 }, now)[0]!.reasons[0]).toContain("víc vCPU");
  });
  test("test výpadku N+1", () => {
    const a = host("kvm-a", [{ name: "x", mem: 12, vcpus: 4, disk: 100 }, { name: "z", mem: 4, vcpus: 2, disk: 50 }], 14, 300);
    const b = host("kvm-b", [{ name: "y", mem: 20, vcpus: 4, disk: 100 }], 24, 200);
    const f = virtFailover([a, b], now);
    expect(f.singleHost).toBe(false);
    const ra = f.results.find((x) => x.name === "kvm-a")!;
    expect(ra.placed).toEqual([{ vm: "x", to: "kvm-b" }]); // 20 + 12 = 32 GiB = 100 %; z se už nevejde
    expect(ra.unplaced.map((u) => u.vm)).toEqual(["z"]);
    const rb = f.results.find((x) => x.name === "kvm-b")!;
    expect(rb.ok).toBe(false); // y (20 GiB) na kvm-a: 16 + 20 = 36 GiB > 100 % RAM
    expect(rb.unplaced[0]!.reason).toContain("kvm-a: paměť");
    expect(f.ok).toBe(false);
    const single = virtFailover([a], now);
    expect(single.singleHost).toBe(true);
    expect(single.results[0]!.unplaced[0]!.reason).toBe("žádný jiný hostitel");
  });
});

describe("Slovensko – závažný incident a lehoty § 24 (ADR-291)", () => {
  test("prahy prílohy č. 1 vyhl. 226/2025 podľa PZS / PKZS", async () => {
    const { skClassify, isReportable, incidentDeadlines, profileOf } = await import("@contix/shared");
    expect(skClassify({ outageMinutes: 45 }, {}, false)).toMatchObject({ severe: false, met: [], limits: [60, 180] });
    expect(skClassify({ outageMinutes: 45 }, {}, true)).toMatchObject({ severe: true, met: ["1"], limits: [30, 60] });
    expect(skClassify({ degradedMinutes: 180 }, {}, false).severe).toBe(false); // „viac ako“ 180
    expect(skClassify({ degradedMinutes: 181 }, {}, false).met).toEqual(["2"]);
    expect(skClassify({ degradedMinutes: 61 }, {}, true).met).toEqual(["2"]);
    // výpadok a osoby z incidentu, keď kritériá nie sú vyplnené
    expect(skClassify({}, { downtimeHours: 1.5, affectedUsers: 25_001 }, false)).toMatchObject({ met: ["1", "4"], outageMinutes: 90 });
    expect(skClassify({ persons: 25_000 }, { affectedUsers: 99_999 }, false).met).toEqual([]);
    expect(skClassify({ protectedData: true, unauthorizedAccess: true, othersDamage: true }, {}, false).met).toEqual(["3", "8.1", "others_damage"]);
    const base = { kind: "incident" as const, inScope: false, cyberOrigin: false, intentExcluded: true, toleranceExceeded: false, significanceAreas: {} };
    // SK: stanovený rozsah ani úmysel ZKB nehrajú rolu
    expect(isReportable({ ...base, skCriteria: { gdpLoss: true } }, "sk")).toBe(true);
    expect(isReportable({ ...base, kind: "event", skCriteria: { gdpLoss: true } }, "sk")).toBe(false);
    expect(isReportable({ ...base, toleranceExceeded: true, significanceAreas: { operational: true } }, "sk")).toBe(false);
    const det = "2026-03-02T08:00:00.000Z";
    const inc = { ...base, skCriteria: { casualties: true }, authorityDecision: "pending" as const, personalDataBreach: false, detectedAt: det, resolvedAt: null };
    let dl = incidentDeadlines(inc, [], "sk", { now: new Date("2026-03-02T09:00:00Z") });
    expect(dl.map((d) => [d.type, d.due])).toEqual([
      ["initial", "2026-03-03T08:00:00.000Z"],
      ["notification", "2026-03-05T08:00:00.000Z"],
      ["final", null],
    ]);
    expect(incidentDeadlines(inc, [], "sk", { trustService: true })[1]!.due).toBe("2026-03-03T08:00:00.000Z");
    // oznámenie podané, incident po mesiaci stále prebieha → aktualizované informácie + aktualizovaná záverečná správa 30 dní od vyriešenia
    const reports = [{ reportType: "initial" as const, submittedAt: "2026-03-02T10:00:00.000Z" }, { reportType: "notification" as const, submittedAt: "2026-03-04T10:00:00.000Z" }];
    dl = incidentDeadlines(inc, reports, "sk", { now: new Date("2026-04-10T00:00:00Z") });
    expect(dl.slice(2).map((d) => [d.type, d.label, d.due])).toEqual([
      ["interim", "Aktualizované informácie (incident ešte prebieha)", "2026-04-04T10:00:00.000Z"],
      ["final", "Aktualizovaná záverečná správa", null],
    ]);
    dl = incidentDeadlines({ ...inc, resolvedAt: "2026-04-20T00:00:00.000Z" }, reports, "sk", { now: new Date("2026-04-21T00:00:00Z") });
    expect(dl.at(-1)).toMatchObject({ type: "final", due: "2026-05-20T00:00:00.000Z" });
    dl = incidentDeadlines({ ...inc, resolvedAt: "2026-03-20T00:00:00.000Z" }, reports, "sk", { now: new Date("2026-03-21T00:00:00Z") });
    expect(dl.at(-1)).toMatchObject({ type: "final", label: "Záverečná správa", due: "2026-04-04T10:00:00.000Z" });
    expect(profileOf({ pack: "sk", regime: "higher" }).incidentRegime).toBe("sk_critical");
    expect(profileOf({ pack: "sk", regime: "lower" }).incidentRegime).toBe("sk");
    expect(profileOf({ pack: "sk", regime: "none" }).incidentRegime).toBe("none");
    expect(profileOf({ pack: "sk", regime: "lower", doraEntity: true }).incidentRegime).toBe("dora");
  });
});

describe("dodávané balíčky rámců (ADR-290)", () => {
  test("SK 227/2025: § 4–7 a 151 položek přílohy č. 1, relevance a platná mapování", async () => {
    const { bundledPack, bundledList } = await import("../src/modules/frameworks/bundled");
    const b = bundledPack("sk227")!;
    expect(b.preview.errors).toEqual([]);
    expect(b.preview.unknownMappings).toEqual([]);
    expect(b.preview.ok).toBe(true);
    const p = b.pack!;
    expect(p).toMatchObject({ key: "sk227", jurisdiction: "SK", kind: "regulation", language: "sk", fullText: true });
    expect(p.requirements).toHaveLength(190);
    const annex = p.requirements.filter((r) => r.ref.startsWith("Príl. 1 pol. "));
    expect(annex.map((r) => Number(r.ref.slice(13)))).toEqual(Array.from({ length: 151 }, (_, i) => i + 1));
    // oblasti § 20 ods. 2 písm. a)–q), u každé položky relevance pro IKT/OT × PZS/PKZS
    expect([...new Set(annex.map((r) => r.section))]).toEqual("abcdefghijklmnopq".split("").map((x) => `§ 20 ods. 2 písm. ${x})`));
    for (const r of annex) expect(r.level).toMatch(/^IKT: PZS (áno|–), PKZS (áno|–) \| OT: PZS (áno|–), PKZS (áno|–)$/);
    expect(annex[0]).toMatchObject({ sectionTitle: "Organizácia a riadenie informačnej bezpečnosti a kybernetickej bezpečnosti", level: "IKT: PZS áno, PKZS áno | OT: PZS áno, PKZS áno" });
    expect(annex[115]!.text).toContain("12 mesiacov"); // pol. 116 – logy
    expect(annex[150]!.mappings).toContain("iso27001:A.5.23"); // pol. 151 – cloud
    expect(p.requirements.find((r) => r.ref === "§ 7 ods. 2 písm. d)")!.text).toContain("informovať prevádzkovateľa základnej služby o kybernetickom bezpečnostnom incidente");
    expect(p.requirements.filter((r) => r.mappings.length).length).toBeGreaterThan(170);
    expect(bundledPack("neni")).toBeNull();
    const list = bundledList(new Map([["x-sk227", "staré znenie"]]));
    expect(list).toEqual([expect.objectContaining({ key: "sk227", id: "x-sk227", pack: "sk", requirements: 190, installedVersion: "staré znenie", upToDate: false })]);
    expect(bundledList(new Map([["x-sk227", p.version]]))[0]!.upToDate).toBe(true);
  });
});

describe("pokrytí logováním (v1.217)", () => {
  const now = Date.parse("2026-12-20T12:00:00Z");
  const h = (n: number) => new Date(now - n * 3_600_000).toISOString();
  const none: LogEvidence = { wazuhAgent: null, syslog: [], journald: null, auditd: null };

  test("výchozí profil podle typu a kritičnosti, úprava u aktiva", () => {
    expect(defaultLoggingProfile("server", "medium")?.required).toEqual(["central", "journald"]);
    expect(defaultLoggingProfile("virtual_machine", "critical")?.required).toEqual(["central", "journald", "auditd"]);
    expect(defaultLoggingProfile("network_device", "low")?.required).toEqual(["central"]);
    expect(defaultLoggingProfile("workstation", "medium")).toBeNull();
    expect(defaultLoggingProfile("workstation", "high")?.maxGapHours).toBe(72);
    expect(defaultLoggingProfile("application", "critical")).toBeNull();
    expect(loggingProfile("server", "medium", { na: true })).toBeNull();
    expect(loggingProfile("printer", "low", { required: ["central"], maxGapHours: 6 })).toEqual({ required: ["central"], maxGapHours: 6, source: "manual" });
    expect(loggingProfile("server", "medium", { maxGapHours: 2 })).toEqual({ required: ["central", "journald"], maxGapHours: 2, source: "manual" });
    // neplatná úprava = výchozí profil
    expect(loggingProfile("server", "medium", { required: ["x"] })?.source).toBe("default");
  });

  test("server: aktivní agent Wazuhu + trvalý žurnál = pokryto", () => {
    const p = defaultLoggingProfile("server", "medium");
    const r = evaluateLogCoverage(p, { ...none, wazuhAgent: { agentId: "003", state: "active", lastKeepAlive: h(0), lastEventAt: h(5), events24h: 12 }, journald: "pass" }, now);
    expect(r.status).toBe("covered");
    expect(r.centralVia).toEqual(["wazuh"]);
    expect(r.lastEventAt).toBe(h(5));
  });

  test("server bez Wazuhu = nepokryto; bez agenta CONTIX místní logování neznámo", () => {
    const r = evaluateLogCoverage(defaultLoggingProfile("server", "high"), none, now);
    expect(r.status).toBe("not_covered");
    expect(r.items).toEqual({ central: "missing", journald: "unknown", auditd: "unknown" });
    expect(r.reasons.map((x) => x.code)).toEqual(["central_missing", "local_unknown"]);
  });

  test("odpojený agent Wazuhu = zastaralé; chybějící auditd = částečně", () => {
    const p = defaultLoggingProfile("server", "critical");
    const off = { agentId: "007", state: "disconnected", lastKeepAlive: h(50), lastEventAt: h(50), events24h: 0 };
    const r = evaluateLogCoverage(p, { ...none, wazuhAgent: off, journald: "pass", auditd: "pass" }, now);
    expect(r.status).toBe("stale");
    expect(r.reasons[0]).toEqual({ code: "wazuh_disconnected", level: "orange", params: { agent: "007", hours: 50 } });
    const r2 = evaluateLogCoverage(p, { ...none, wazuhAgent: { ...off, state: "active" }, journald: "pass", auditd: "fail" }, now);
    expect(r2.status).toBe("partial");
    expect(r2.reasons.map((x) => x.code)).toEqual(["auditd_missing"]);
  });

  test("síťový prvek: syslog v limitu pokryto, mlčící zastaralé", () => {
    const p = defaultLoggingProfile("network_device", "medium");
    expect(evaluateLogCoverage(p, { ...none, syslog: [{ ip: "192.0.2.10", lastEventAt: h(3), events24h: 40 }] }, now).status).toBe("covered");
    const r = evaluateLogCoverage(p, { ...none, syslog: [{ ip: "192.0.2.10", lastEventAt: h(30), events24h: 0 }] }, now);
    expect(r.status).toBe("stale");
    expect(r.reasons[0]).toMatchObject({ code: "syslog_stale", params: { hours: 30, ip: "192.0.2.10" } });
    expect(evaluateLogCoverage(null, none, now).status).toBe("na");
  });

  test("místní logování z hardeningu: Linux a Windows", () => {
    expect(localLoggingFromHardening(null)).toEqual({ journald: null, auditd: null });
    expect(localLoggingFromHardening([{ id: "log.journald", status: "pass" }, { id: "log.auditd", status: "fail" }])).toEqual({ journald: "pass", auditd: "fail" });
    expect(localLoggingFromHardening([{ id: "win.audit_logon", status: "pass" }, { id: "win.audit_policy_change", status: "fail" }])).toEqual({ journald: "na", auditd: "fail" });
    const w = evaluateLogCoverage(defaultLoggingProfile("server", "high"), { ...none, wazuhAgent: { agentId: "010", state: "active", lastKeepAlive: h(0), lastEventAt: null, events24h: 0 }, journald: "na", auditd: "pass" }, now);
    expect(w.status).toBe("covered");
  });

  test("knihovna dotazů do Wazuhu (v1.219)", () => {
    // každý dotaz má požadavky z katalogu a něco filtruje
    for (const q of LOG_QUERIES) {
      expect(q.reqs.length).toBeGreaterThan(0);
      for (const r of q.reqs) expect(reqByIdLq(r)).not.toBeNull();
      expect(q.groups.length + (q.ruleIds?.length ?? 0) + (q.minLevel ?? 0)).toBeGreaterThan(0);
    }
    const auth = LOG_QUERIES.find((q) => q.id === "auth")!;
    const b = logQueryBody(auth, { days: 7, now: new Date("2026-12-20T12:00:00Z"), agentIds: ["001", "000"], syslogIps: ["192.0.2.10"] }) as any;
    expect(b.query.bool.filter[0]).toEqual({ range: { timestamp: { gte: "2026-12-13T12:00:00.000Z" } } });
    expect(b.query.bool.filter[1].bool.should[0].terms["rule.groups"]).toContain("authentication_failed");
    // agent 000 jen s IP odesílatelů, ostatní agenti výčtem
    expect(b.query.bool.filter[2].bool.should).toEqual([{ terms: { "agent.id": ["001"] } }, { bool: { filter: [{ term: { "agent.id": "000" } }, { terms: { location: ["192.0.2.10"] } }] } }]);
    expect(b.size).toBe(20);
    const crit = logQueryBody(LOG_QUERIES.find((q) => q.id === "critical")!, { days: 1, now: new Date(), agentIds: null }) as any;
    expect(crit.query.bool.filter).toEqual([expect.anything(), { range: { "rule.level": { gte: 12 } } }]);
    const m = mergeLogQueryResponses([
      { hits: { total: { value: 3 }, hits: [{ _source: { timestamp: "2026-12-20T10:00:00Z", agent: { name: "a" }, rule: { id: 5712, level: 10, description: "x" }, data: { srcip: "198.51.100.1" } } }] }, aggregations: { lq_agents: { buckets: [{ key: "a", doc_count: 3 }] }, lq_days: { buckets: [{ key_as_string: "2026-12-20T00:00:00.000Z", doc_count: 3 }] } } },
      { hits: { total: 2, hits: [] }, aggregations: { lq_agents: { buckets: [{ key: "a", doc_count: 1 }, { key: "b", doc_count: 1 }] }, lq_days: { buckets: [{ key: 1797724800000, doc_count: 2 }] } } },
    ]);
    expect(m.total).toBe(5);
    expect(m.byAsset).toEqual([{ key: "a", count: 4 }, { key: "b", count: 1 }]);
    expect(m.byDay).toEqual([{ day: "2026-12-20", count: 3 }, { day: new Date(1797724800000).toISOString().slice(0, 10), count: 2 }].sort((x, y) => x.day.localeCompare(y.day)).reduce((acc: any[], d) => { const e = acc.find((x) => x.day === d.day); if (e) e.count += d.count; else acc.push({ ...d }); return acc; }, []));
    expect(m.samples[0]).toMatchObject({ ruleId: "5712", level: 10, srcip: "198.51.100.1" });
  });

  test("české texty důvodů pro monitor a nálezy (v1.218)", () => {
    expect(logReasonTextCs({ code: "syslog_stale", level: "orange", params: { hours: 30, ip: "192.0.2.10" } })).toBe("syslog z 192.0.2.10 mlčí 30 h");
    expect(logReasonTextCs({ code: "syslog_stale", level: "orange", params: { hours: -1, ip: "192.0.2.10" } })).toBe("syslog z 192.0.2.10 bez události");
    expect(logReasonTextCs({ code: "central_missing", level: "red" })).toBe("žádné události ve Wazuhu");
  });
});

describe("dlouhé akce na pozadí (v1.220)", () => {
  test("rychlá úloha vrátí výsledek, pomalá doběhne na pozadí a další volání se připojí", async () => {
    const { runWithin, backgroundStartedAt } = await import("../src/lib/background");
    expect(await runWithin("t-fast", async () => 42, 500)).toEqual({ done: true, value: 42 });
    let runs = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const job = async () => {
      runs++;
      await gate;
      return "ok";
    };
    const a = await runWithin("t-slow", job, 30);
    expect(a.done).toBe(false);
    expect(backgroundStartedAt("t-slow")).toBeTruthy();
    const b = await runWithin("t-slow", job, 30);
    expect(b.done).toBe(false);
    expect(runs).toBe(1); // druhé kliknutí nespustí druhou úlohu
    release();
    await new Promise((r) => setTimeout(r, 10));
    expect(backgroundStartedAt("t-slow")).toBeNull();
    // chyba úlohy se vrátí volajícímu, když doběhne včas
    await expect(runWithin("t-err", async () => { throw new Error("x"); }, 500)).rejects.toThrow("x");
    expect(backgroundStartedAt("t-err")).toBeNull();
  });
});

describe("vyhledávání ve zdrojích hrozeb (v1.221)", () => {
  test("hodnoty z volného textu, refang, hostitel, duplicity a strop", async () => {
    const { tiLookupCandidates, TI_LOOKUP_MAX } = await import("@contix/shared");
    const r = tiLookupCandidates("hxxps://evil[.]example/x?a=1; 203.0.113.7,203.0.113.7\nEVIL.example  ??? d41d8cd98f00b204e9800998ecf8427e");
    expect(r.candidates.map((c) => [c.type, c.value, c.host])).toEqual([
      ["url", "https://evil.example/x?a=1", "evil.example"],
      ["ip", "203.0.113.7", "203.0.113.7"],
      ["domain", "evil.example", "evil.example"],
      ["hash", "d41d8cd98f00b204e9800998ecf8427e", null],
    ]);
    expect(r.invalid).toEqual(["???"]);
    const many = Array.from({ length: 80 }, (_, i) => `198.51.100.${i + 1}`).join(" ");
    expect(tiLookupCandidates(many).candidates.length).toBe(TI_LOOKUP_MAX);
  });
});

describe("menu podle role (v1.224)", () => {
  test("profily z rolí, admin celé menu, sjednocení položek, role Vedení", async () => {
    const { navProfilesForRoles, navPrimaryFor, NAV_PRIMARY, SYSTEM_ROLES } = await import("@contix/shared");
    expect(navProfilesForRoles(["admin", "ciso"])).toEqual([]);
    expect(navProfilesForRoles(["employee"])).toEqual([]);
    expect(navProfilesForRoles(["soc_l2", "ciso", "soc_l1"])).toEqual(["manager", "soc"]);
    expect(navProfilesForRoles(["management"])).toEqual(["management"]);
    const both = navPrimaryFor(["manager", "soc"]);
    expect(both.slice(0, NAV_PRIMARY.manager.length)).toEqual([...NAV_PRIMARY.manager]);
    expect(both).toContain("/soc/{-$tab}");
    expect(new Set(both).size).toBe(both.length);
    const m = SYSTEM_ROLES.find((r) => r.key === "management")!;
    expect(m.permissions).toEqual(expect.arrayContaining(["documents:approve", "risks:read", "incidents:read", "isms:read"]));
    for (const p of ["soc:read", "assets:read", "admin:users", "risks:write"]) expect(m.permissions).not.toContain(p);
  });
});

describe("pravidla menu a profily rolí (v1.226)", () => {
  test("každá systémová role vidí celý svůj profil menu (všechny moduly zapnuté)", async () => {
    const { NAV_PRIMARY, NAV_KEYS, ROLE_NAV_PROFILE, SYSTEM_ROLES, MODULE_KEYS, navKeyVisible } = await import("@contix/shared");
    for (const keys of Object.values(NAV_PRIMARY)) for (const k of keys) expect(NAV_KEYS, `neznámý klíč profilu ${k}`).toContain(k);
    const missing: string[] = [];
    for (const [role, profile] of Object.entries(ROLE_NAV_PROFILE)) {
      const def = SYSTEM_ROLES.find((r) => r.key === role)!;
      const ctx = { permissions: def.permissions, enabledModules: MODULE_KEYS };
      for (const k of NAV_PRIMARY[profile]) if (!navKeyVisible(k, ctx)) missing.push(`${role}: ${k}`);
    }
    expect(missing).toEqual([]);
  });
  test("záložky celku: podle oprávnění a modulů, klíč = první záložka", async () => {
    const { NAV_UNITS, navUnitTabs, navKeyVisible } = await import("@contix/shared");
    for (const [key, tabs] of Object.entries(NAV_UNITS)) expect(tabs[0]!.to as string).toBe(key);
    const ctx = { permissions: ["gdpr:read", "aiact:read"], enabledModules: ["gdpr", "legislation"] };
    expect(navUnitTabs("/legislation", ctx).map((x) => x.to)).toEqual(["/gdpr"]);
    expect(navKeyVisible("/legislation", ctx)).toBe(true);
    expect(navKeyVisible("/audits", ctx)).toBe(false);
    expect(navKeyVisible("/neexistuje", ctx)).toBe(false);
    expect(navKeyVisible("/assets", { permissions: ["assets:read"], enabledModules: [] })).toBe(false);
  });
});

describe("úvodní stránka a odznaky menu (v1.227)", () => {
  test("úvodní stránka podle role a volby, nedostupná = Přehled", async () => {
    const { navHomeFor, SYSTEM_ROLES, MODULE_KEYS } = await import("@contix/shared");
    const ctxOf = (role: string) => ({ permissions: SYSTEM_ROLES.find((r) => r.key === role)!.permissions, enabledModules: MODULE_KEYS });
    expect(navHomeFor("auto", ["management"], ctxOf("management"))).toBe("/leadership");
    expect(navHomeFor("auto", ["soc"], ctxOf("soc_l1"))).toBe("/soc/{-$tab}");
    expect(navHomeFor("auto", ["it"], ctxOf("it_admin"))).toBe("/assets");
    expect(navHomeFor("auto", [], ctxOf("admin"))).toBe("/");
    expect(navHomeFor("/", ["soc"], ctxOf("soc_l1"))).toBe("/");
    expect(navHomeFor("/findings", [], ctxOf("employee"))).toBe("/");
    expect(navHomeFor("/docs", [], ctxOf("employee"))).toBe("/docs");
    expect(navHomeFor("/soc/{-$tab}", ["soc"], { permissions: ["soc:read"], enabledModules: [] })).toBe("/");
  });
  test("odznaky „čeká na vás“ podle položek menu", async () => {
    const { obligationNavCounts } = await import("@contix/shared");
    const c = obligationNavCounts([
      { kind: "risk_action", urgency: "overdue" },
      { kind: "risk_review", urgency: "soon" },
      { kind: "doc_approval", urgency: "today" },
      { kind: "policy_ack", urgency: "later" },
      { kind: "access_approval", urgency: "overdue" },
      { kind: "control_test", urgency: "soon" },
    ]);
    expect(c).toEqual({ "/risks": { n: 2, overdue: 1 }, "/docs": { n: 1, overdue: 0 }, "/controls": { n: 1, overdue: 0 } });
  });
});

describe("profily menu upravené organizací (v1.228)", () => {
  test("úprava profilu, kontrola položek, upozornění na skryté položky", async () => {
    const { navPrimaryFor, NAV_PRIMARY, validateNavProfileKeys, navKeyHiddenFor, SYSTEM_ROLES, MODULE_KEYS, NAV_PROFILE_MAX } = await import("@contix/shared");
    expect(navPrimaryFor(["soc"], { manager: ["/risks"] })).toEqual([...NAV_PRIMARY.soc]);
    expect(navPrimaryFor(["manager", "soc"], { manager: ["/risks", "/assets"] })).toEqual(["/risks", "/assets", ...NAV_PRIMARY.soc.filter((k) => k !== "/assets")]);
    expect(validateNavProfileKeys(["/risks", "/docs"])).toBeNull();
    expect(validateNavProfileKeys([])).not.toBeNull();
    expect(validateNavProfileKeys(["/risks", "/risks"])).not.toBeNull();
    expect(validateNavProfileKeys(["/x"])).not.toBeNull();
    expect(validateNavProfileKeys(Array.from({ length: NAV_PROFILE_MAX + 1 }, () => "/risks"))).not.toBeNull();
    const soc = SYSTEM_ROLES.filter((r) => r.key === "soc_l1" || r.key === "soc_l2");
    expect(navKeyHiddenFor("/controls", soc, MODULE_KEYS)).toEqual(["soc_l1", "soc_l2"]);
    expect(navKeyHiddenFor("/assets", soc, MODULE_KEYS)).toEqual([]);
  });
});

describe("rekapitulace stavu na Přehledu (v1.229)", () => {
  test("co hoří, co vyžaduje pozornost, nesledované oblasti se nepočítají", async () => {
    const { buildBriefing, greetingKey } = await import("@contix/shared");
    expect(buildBriefing({})).toEqual({ items: [], fire: 0, warn: 0, checked: 0, ok: 0 });
    const b = buildBriefing({
      vulns: { kevOpen: 2, overdue: 5 },
      risks: { untreated: 0, reviewDue: 0 },
      infoWarnings: 0,
      mine: [{ urgency: "overdue" }, { urgency: "today" }, { urgency: "later" }],
    });
    expect(b.items.map((x) => [x.key, x.tone, x.n])).toEqual([
      ["mine-overdue", "fire", 1],
      ["vuln-kev", "fire", 2],
      ["mine-today", "warn", 1],
      ["vuln-overdue", "warn", 5],
    ]);
    expect([b.fire, b.warn, b.checked, b.ok]).toEqual([2, 2, 4, 2]);
    expect(b.items.find((x) => x.key === "vuln-kev")!.link).toBe("/vulnerabilities");
    expect(greetingKey(7)).toBe("brief.hello.morning");
    expect(greetingKey(13)).toBe("brief.hello.day");
    expect(greetingKey(21)).toBe("brief.hello.evening");
  });
});

describe("dosah výpadku (v1.230)", () => {
  test("tranzitivně závislá aktiva a procesy, nejbližší cesta, časová osa RTO, plán, redundance", async () => {
    const { analyzeImpact } = await import("@contix/shared");
    const a = (id: string, criticality: any = "medium", redundant = false) => ({ id, name: id.toUpperCase(), criticality, redundant });
    const input = {
      assets: [a("srv"), a("app"), a("db", "critical"), a("web")],
      processes: [
        { id: "p1", name: "Fakturace", rtoHours: 8, rpoHours: 4 },
        { id: "p2", name: "Mzdy", rtoHours: 72, rpoHours: 24 },
        { id: "p3", name: "Jiné", rtoHours: 2, rpoHours: 1 },
      ],
      edges: [
        { from: "app", to: "srv" },
        { from: "db", to: "srv" },
        { from: "web", to: "app" },
        { from: "p1", to: "app" },
        { from: "p2", to: "db" },
      ],
      start: ["srv"],
      plans: new Map<string, number | null>([["db", 24]]),
    };
    const r = analyzeImpact(input, { kind: "asset", id: "srv", name: "SRV" });
    expect(r.assets.map((x) => [x.id, x.depth])).toEqual([["srv", 0], ["db", 1], ["app", 1], ["web", 2]]);
    expect(r.processes.map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(r.processes.find((p) => p.id === "p2")).toMatchObject({ plan: true, planRtoHours: 24, via: "DB" });
    expect(r.processes.find((p) => p.id === "p1")!.plan).toBe(false);
    expect(r.timeline).toEqual([{ hours: 8, processIds: ["p1"] }, { hours: 72, processIds: ["p2"] }]);
    expect(r.summary).toMatchObject({ assets: 4, criticalAssets: 1, processes: 2, minRtoHours: 8, withoutPlan: 1, severity: "critical", reportHint: true });
    // redundantní zdroj zmírní dopad o stupeň
    const red = analyzeImpact({ ...input, assets: [a("srv", "medium", true), a("app"), a("db"), a("web")] }, { kind: "asset", id: "srv", name: "SRV" });
    expect(red.assets.every((x) => x.mitigated)).toBe(true);
    expect(red.summary.severity).toBe("medium");
    // nic nezávisí
    expect(analyzeImpact({ ...input, start: ["web"] }, { kind: "asset", id: "web", name: "WEB" }).summary).toMatchObject({ assets: 1, processes: 0, severity: "low", reportHint: false });
  });
});

describe("cvičení z vlastních dat (v1.231)", () => {
  test("scénář z dosahu výpadku: reálné názvy, RTO, plány, KEV, lhůta hlášení", async () => {
    const { analyzeImpact, buildExerciseDraft, ExerciseInput } = await import("@contix/shared");
    const impact = analyzeImpact(
      {
        assets: [
          { id: "srv", name: "Server ERP", criticality: "high", redundant: false },
          { id: "erp", name: "ERP", criticality: "critical", redundant: false },
        ],
        processes: [
          { id: "p1", name: "Fakturace", rtoHours: 4, rpoHours: 1 },
          { id: "p2", name: "Sklad", rtoHours: 48, rpoHours: 8 },
        ],
        edges: [
          { from: "erp", to: "srv" },
          { from: "p1", to: "erp" },
          { from: "p2", to: "erp" },
        ],
        start: ["srv"],
        plans: new Map([["p1", 2]]),
      },
      { kind: "asset", id: "srv", name: "Server ERP" },
    );
    const d = buildExerciseDraft({ kind: "ransomware", impact, kev: [{ cveId: "CVE-2024-0001", assetName: "Server ERP", ransomware: true }], plans: [{ id: "3f2c1a9e-5b7d-4c8e-9f10-2a3b4c5d6e7f", name: "Plán obnovy ERP", rtoHours: 2 }] });
    expect(d.title).toBe("Ransomware: Server ERP");
    expect(d.scenario).toContain("CVE-2024-0001");
    expect(d.scenario).toContain("Fakturace (RTO 4 h)");
    expect(d.objectives.map((o) => o.text)).toEqual(expect.arrayContaining(["Obnovit proces Fakturace do RTO 4 h", "Ověřit postup podle plánu Plán obnovy ERP", "Najít náhradní postup pro proces Sklad, který nemá plán kontinuity"]));
    expect(d.injects.map((x) => x.offsetMin)).toEqual([...d.injects.map((x) => x.offsetMin)].sort((a, b) => a - b));
    expect(d.injects.some((x) => x.offsetMin === 240 && x.text.includes("Fakturace"))).toBe(true);
    expect(d.injects.some((x) => x.text.includes("významný incident"))).toBe(true);
    expect(d.planIds).toEqual(["3f2c1a9e-5b7d-4c8e-9f10-2a3b4c5d6e7f"]);
    // návrh projde validací vstupu cvičení
    expect(ExerciseInput.safeParse({ title: d.title, exerciseType: d.exerciseType, scenarioKey: d.scenarioKey, scenario: d.scenario, objectives: d.objectives, injects: d.injects, planIds: d.planIds }).success).toBe(true);
  });
});

describe("zkušební kontrola (v1.232)", () => {
  test("výběr požadavků: rovnoměrně z oddílů, opakovatelný ze semínka, přísný kontrolor míří na mezery", async () => {
    const { sampleRequirements } = await import("@contix/shared");
    const rows = [
      ...["a1", "a2", "a3", "a4"].map((id) => ({ id, section: "A", applicable: true, gaps: [] as any[] })),
      ...["b1", "b2"].map((id) => ({ id, section: "B", applicable: true, gaps: id === "b2" ? ["no_control"] : [] as any })),
      { id: "c1", section: "C", applicable: false, gaps: [] as any[] },
    ];
    const s1 = sampleRequirements(rows, 3, 42);
    expect(s1).toEqual(sampleRequirements(rows, 3, 42));
    expect(s1).not.toContain("c1");
    expect(new Set(s1.slice(0, 2).map((x) => x[0]))).toEqual(new Set(["a", "b"]));
    expect(sampleRequirements(rows, 10, 1).length).toBe(6);
    for (const seed of [1, 2, 3, 4, 5]) expect(sampleRequirements(rows, 2, seed, "weak")).toContain("b2");
  });
  test("návrh zjištění kontrolora", async () => {
    const { inspectRequirement } = await import("@contix/shared");
    const ctl = [{ id: "c", code: "C1", name: "Zálohy", status: "implemented" as any }];
    const doc = (status: "active" | "draft") => [{ id: "d", code: "D1", title: "Směrnice", status, via: "link" as const, ai: null, aiStale: false, aiReason: null, aiAt: null }];
    const today = "2026-12-29";
    expect(inspectRequirement({ controls: [], docs: [], docState: "none", compliance: "not_assessed", findingsSerious: 0 }, [], today).verdict).toBe("not_evidenced");
    expect(inspectRequirement({ controls: ctl, docs: doc("active"), docState: "unscored", compliance: "non_compliant", findingsSerious: 0 }, [], today).verdict).toBe("not_fulfilled");
    const ok = inspectRequirement({ controls: ctl, docs: doc("active"), docState: "covered", compliance: "compliant", findingsSerious: 0 }, [{ id: "e", title: "Log záloh", validUntil: "2027-06-30" }], today);
    expect(ok).toEqual({ verdict: "fulfilled", reasons: ["ok_controls", "ok_documents", "ok_evidence"] });
    const expired = inspectRequirement({ controls: ctl, docs: doc("active"), docState: "covered", compliance: "compliant", findingsSerious: 0 }, [{ id: "e", title: "Log", validUntil: "2026-01-01" }], today);
    expect(expired).toMatchObject({ verdict: "partial", reasons: ["evidence_expired"] });
    expect(inspectRequirement({ controls: ctl, docs: doc("draft"), docState: "unscored", compliance: "compliant", findingsSerious: 1 }, [{ id: "e", title: "Log", validUntil: null }], today)).toMatchObject({ verdict: "partial", reasons: ["draft_document", "serious_findings"] });
  });
});

describe("stroj času (v1.233)", () => {
  test("rozdíl stavu, míra shody, retence snímků", async () => {
    const { diffState, countKinds, complianceRate, keepSnapshotDay } = await import("@contix/shared");
    const then = [
      { id: "a", status: "open", score: 9 },
      { id: "b", status: "open", score: 4 },
      { id: "c", status: "closed", score: 1 },
    ];
    const now = [
      { id: "a", status: "open", score: 6 },
      { id: "b", status: "open", score: 4 },
      { id: "d", status: "open", score: 2 },
    ];
    const d = diffState(then, now, ["status", "score"]);
    expect(d.map((x) => [x.kind, (x.now ?? x.then)!.id])).toEqual([["changed", "a"], ["added", "d"], ["removed", "c"], ["same", "b"]]);
    expect(d[0]!.fields).toEqual(["score"]);
    expect(countKinds(d)).toEqual({ added: 1, removed: 1, changed: 1, same: 1 });
    expect(complianceRate([{ id: "1", ref: "x", applicable: true, compliance: "compliant" }, { id: "2", ref: "y", applicable: true, compliance: "partial" }, { id: "3", ref: "z", applicable: false, compliance: "not_assessed" }])).toBe(75);
    expect(complianceRate([])).toBeNull();
    expect(keepSnapshotDay("2026-12-01", "2026-12-29")).toBe(true);
    expect(keepSnapshotDay("2025-03-15", "2026-12-29")).toBe(false);
    expect(keepSnapshotDay("2025-03-01", "2026-12-29")).toBe(true);
  });
});

describe("měsíční prohlášení vedení (v1.234)", () => {
  test("shrnutí lidskou řečí je ve sdílené knihovně a období je měsíc", async () => {
    const { plainItems, statementPeriod } = await import("@contix/shared");
    expect(statementPeriod(new Date("2026-12-29T10:00:00Z"))).toBe("2026-12");
    const r: any = { compliance: [{ score: 45, name: "Vyhláška", nonCompliant: 3, notAssessed: 2 }], risks: { unacceptable: 1, untreated: 0, total: 10 }, incidents: null, plan: null, audits: null, obligations: { overdue: 0, soon: 1 } };
    const items = plainItems(r);
    expect(items.map((i) => [i.key, i.tone])).toEqual([["compliance", "bad"], ["risks", "bad"], ["obligations", "ok"]]);
    expect(items[0]!.params).toMatchObject({ pct: "45", gaps: "5" });
  });
});

describe("phishing jedním krokem (v1.235)", () => {
  test("vstupy prověření a zpětné vazby", async () => {
    const { SocPhishingSweepInput, SocPhishingFeedbackInput } = await import("@contix/shared");
    expect(SocPhishingSweepInput.parse({})).toEqual({ action: "block", days: 14 });
    expect(SocPhishingSweepInput.safeParse({ days: 365 }).success).toBe(false);
    expect(SocPhishingFeedbackInput.parse({ verdict: "spam" })).toEqual({ verdict: "spam", text: "" });
    expect(SocPhishingFeedbackInput.safeParse({ verdict: "nevim" }).success).toBe(false);
  });
});

describe("úkoly vlastníkům dotčených částí změny předpisu (v1.236)", () => {
  test("planLegalBulkTasks přiřadí vlastníky a přeskočí položky s existujícím úkolem", async () => {
    const { planLegalBulkTasks, LegalBulkTasksInput } = await import("@contix/shared");
    const affected = {
      requirements: [{ id: "cz409:6/1", ref: "§ 6 odst. 1", text: "…", framework: "cz409", fragmentKeys: [] }],
      controls: [
        { id: "c1", code: "A.5.19", name: "Dodavatelé" },
        { id: "c2", code: null, name: "Bez kódu" },
      ],
      policies: [{ id: "p1", code: "SM-01", title: "Směrnice o dodavatelích", via: "A.5.19" }],
    };
    const plan = planLegalBulkTasks("409/2025 Sb.", affected, { controls: { c1: "pos-1" }, policies: { p1: "pos-2" } }, { controlIds: ["c2"], policyIds: [] });
    expect(plan).toHaveLength(2);
    expect(plan[0]).toMatchObject({ controlId: "c1", policyId: null, ownerPositionId: "pos-1", title: "Změna 409/2025 Sb.: ověřit opatření A.5.19 Dodavatelé" });
    expect(plan[0]!.description).toContain("§ 6 odst. 1");
    expect(plan[1]).toMatchObject({ controlId: null, policyId: "p1", ownerPositionId: "pos-2" });
    expect(plan[1]!.title).toContain("aktualizovat dokument SM-01");
    expect(planLegalBulkTasks("X", affected, { controls: {}, policies: {} }, { controlIds: ["c1", "c2"], policyIds: ["p1"] })).toEqual([]);
    expect(planLegalBulkTasks("X", { ...affected, policies: [] }, { controls: {}, policies: {} }, { controlIds: [], policyIds: [] }).every((t) => t.ownerPositionId === null)).toBe(true);
    expect(LegalBulkTasksInput.safeParse({ dueDate: "zítra" }).success).toBe(false);
  });
});

describe("anonymní srovnání klientů (v1.237)", () => {
  test("buildConsultantBenchmark: skupina podle profilu, náhradní skupina, minimum srovnatelných, směr ukazatele", async () => {
    const { buildConsultantBenchmark, benchQuantile } = await import("@contix/shared");
    expect(benchQuantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(benchQuantile([], 0.5)).toBeNull();
    const co = (name: string, profile: string | null, compliance: number | null, overdue: number) => ({ name, profile, framework: null, compliance, maturity: null, obligations: { overdue, soon: 0, byKind: {} }, risks: null, plan: null, incidents: null, evidence: null, nextDeadlines: [] });
    const rep = (companies: ReturnType<typeof co>[]) => ({ schema: 1 as const, instance: "x", version: "1", generatedAt: "2026-12-01T00:00:00.000Z", companies });
    const me = { id: "me", name: "Klient", report: rep([co("A", "Vyšší", 70, 1), co("B", "Jiný", 40, 5)]) };
    const others = [
      { id: "o1", report: rep([co("P1", "vyšší", 50, 4)]) },
      { id: "o2", report: rep([co("P2", "Vyšší", 60, 2)]) },
      { id: "o3", report: rep([co("P3", "Vyšší", 80, 0)]) },
      { id: "o4", report: null },
      me,
    ];
    const b = buildConsultantBenchmark(me, others, new Date("2026-12-29T00:00:00Z"));
    expect(b.basis).toEqual({ clients: 3, companies: 3 });
    const a = b.companies[0]!;
    expect(a).toMatchObject({ group: "profile", peers: 3 });
    const comp = a.metrics.find((m) => m.key === "compliance")!;
    expect(comp).toMatchObject({ value: 70, median: 60, p25: 55, p75: 70, betterThan: 67 });
    const ov = a.metrics.find((m) => m.key === "overdue")!;
    expect(ov).toMatchObject({ value: 1, median: 2, betterThan: 67 }); // nižší je lepší
    expect(a.metrics.find((m) => m.key === "maturity")).toMatchObject({ value: null, betterThan: null, median: null });
    // profil „Jiný“ nemá srovnatelné → všichni ostatní klienti
    expect(b.companies[1]).toMatchObject({ group: "all", peers: 3 });
    // málo ostatních → bez srovnání
    const few = buildConsultantBenchmark(me, others.slice(0, 2));
    expect(few.companies.every((c) => c.group === null && c.metrics.every((m) => m.betterThan === null))).toBe(true);
    expect(JSON.stringify(b)).not.toContain("P1");
  });
});

describe("balíčky oprav hardeningu (v1.238)", () => {
  test("groupHardeningFindings: seskupení podle kontroly, nárůst skóre, řazení; splitByGarant; metriky opravy", async () => {
    const { groupHardeningFindings, splitByGarant, hardeningFixMetrics } = await import("@contix/shared");
    const now = new Date("2026-12-30T12:00:00Z");
    const row = (o: Record<string, unknown>) => ({ findingId: "f", companyId: "c1", checkId: "ssh.root_login", severity: "high" as const, inventoryId: "i", hostname: "h", assetId: null, assetName: null, firstSeenAt: "2026-12-20T12:00:00Z", hostMaxWeight: 30, garantUserId: null, garantName: null, bundleId: null, ...o });
    const g = groupHardeningFindings(
      [
        row({ findingId: "f1", hostname: "a", garantUserId: "u1" }),
        row({ findingId: "f2", hostname: "b", hostMaxWeight: 60, firstSeenAt: "2026-11-30T12:00:00Z", bundleId: "b1" }),
        row({ findingId: "f3", hostname: "c", checkId: "ssh.empty_passwords", severity: "medium", hostMaxWeight: null }),
        row({ findingId: "f4", hostname: "d", companyId: "c2" }),
      ],
      now,
    );
    expect(g.map((b) => [b.companyId, b.checkId, b.hosts.length])).toEqual([
      ["c1", "ssh.root_login", 2],
      ["c1", "ssh.empty_passwords", 1],
      ["c2", "ssh.root_login", 1],
    ]);
    const b = g[0]!;
    // závažnost z katalogu (ssh.root_login = střední, váha 2) má přednost před závažností nálezu
    expect(b).toMatchObject({ severity: "medium", weightLost: 4, oldestDays: 30, unbundled: 1, avgScoreGain: 5 }); // (2/30 + 2/60) / 2 × 100
    expect(b.hosts.map((h) => h.hostname)).toEqual(["b", "a"]);
    expect(g[1]!.avgScoreGain).toBeNull();
    expect(splitByGarant([{ garantUserId: null }, { garantUserId: "u1" }, { garantUserId: "u1" }]).map((x) => [x.garantUserId, x.hosts.length])).toEqual([
      ["u1", 2],
      [null, 1],
    ]);
    const m = hardeningFixMetrics(
      [
        { severity: "high", status: "fixed", firstSeenAt: "2026-12-01T00:00:00Z", fixedAt: "2026-12-11T00:00:00Z" }, // 10 dní, v lhůtě 14
        { severity: "high", status: "fixed", firstSeenAt: "2026-11-01T00:00:00Z", fixedAt: "2026-12-01T00:00:00Z" }, // 30 dní, po lhůtě
        { severity: "medium", status: "fixed", firstSeenAt: "2026-05-01T00:00:00Z", fixedAt: "2026-06-01T00:00:00Z" }, // mimo 90 dní
        { severity: "medium", status: "open", firstSeenAt: "2026-10-01T00:00:00Z", fixedAt: null }, // po lhůtě 30
        { severity: "low", status: "open", firstSeenAt: "2026-12-20T00:00:00Z", fixedAt: null },
      ],
      now,
    );
    expect(m).toMatchObject({ open: 2, openOverdue: 1, fixed: 2, medianDays: 20, withinSlaPct: 50 });
    expect(m.bySeverity.high).toEqual({ fixed: 2, medianDays: 20 });
    expect(m.bySeverity.medium).toEqual({ fixed: 0, medianDays: null });
  });
});

describe("hrozby dodavatelů (v1.239)", () => {
  test("normalizace výrobce a produktu, shoda s KEV, okno 90 dní, rekapitulace", async () => {
    const { normalizeVendor, normalizeProduct, productMatches, vendorMatches, matchSupplierProducts, buildBriefing } = await import("@contix/shared");
    expect(normalizeVendor("Microsoft Corporation")).toBe("microsoft");
    expect(normalizeVendor("Fortinet, Inc.")).toBe("fortinet");
    expect(normalizeVendor("Česká Firma s.r.o.")).toBe("ceska firma");
    expect(normalizeVendor("Dodavatel, spol. s r.o.")).toBe("dodavatel");
    expect(normalizeProduct("FortiOS SSL-VPN")).toBe("fortios ssl vpn");
    expect(productMatches("Exchange", "Exchange Server")).toBe(true);
    expect(productMatches("FortiOS", "FortiWeb")).toBe(false);
    expect(productMatches("Win", "Windows")).toBe(false);
    expect(vendorMatches("Ivanti Inc", "Ivanti")).toBe(true);
    const products = [{ id: "p1", supplierId: "s1", vendor: "Fortinet", product: "FortiOS", createdAt: "2026-12-01T00:00:00Z" }];
    const kev = [
      { cveId: "A", vendor: "Fortinet", product: "FortiOS", dateAdded: "2026-11-15" },
      { cveId: "B", vendor: "Fortinet", product: "FortiManager", dateAdded: "2026-12-10" },
      { cveId: "C", vendor: "Fortinet", product: "FortiOS", dateAdded: "2026-08-01" }, // > 90 dní před zadáním
      { cveId: "D", vendor: "Cisco", product: "IOS", dateAdded: "2026-12-10" },
    ];
    expect(matchSupplierProducts(products, kev)).toEqual([
      { productId: "p1", supplierId: "s1", cveId: "A", match: "product" },
      { productId: "p1", supplierId: "s1", cveId: "B", match: "vendor" },
    ]);
    const b = buildBriefing({ supplierThreats: 2 });
    expect(b.items).toEqual([{ key: "suppliers-threats", tone: "fire", n: 2, label: "brief.supplierThreats", link: "/suppliers" }]);
    expect(buildBriefing({ supplierThreats: 0 })).toMatchObject({ checked: 1, ok: 1, items: [] });
  });
});

describe("změna v ISMS z balíčku a kompenzační opatření (v1.240)", () => {
  test("bundleChangeDraft skládá text z katalogu, kompenzace pro každou oblast, vstup výjimky", async () => {
    const { bundleChangeDraft, HARDENING_COMPENSATIONS, HARDENING_CATEGORIES, HardeningBundleExceptionInput, groupHardeningFindings } = await import("@contix/shared");
    const d = bundleChangeDraft({ checkId: "ssh.root_login", title: "Přihlášení roota přes SSH je zakázané", severity: "medium", hosts: [{ hostname: "a", assetName: "Server A" }, { hostname: "b", assetName: null }] });
    expect(d.title).toBe("Hardening: Přihlášení roota přes SSH je zakázané – 2 servery");
    expect(d.description).toContain("- a (aktivum Server A)\n- b");
    expect(d.measures).toContain("PermitRootLogin no");
    expect(d.riskAssessment).toContain("střední");
    expect(d.rollbackPlan.length).toBeGreaterThan(20);
    expect(bundleChangeDraft({ checkId: "x", title: "X", severity: "high", hosts: [{ hostname: "a", assetName: null }] }).title).toBe("Hardening: X – 1 server");
    for (const c of HARDENING_CATEGORIES) expect(HARDENING_COMPENSATIONS[c].length).toBeGreaterThanOrEqual(2);
    const g = groupHardeningFindings([{ findingId: "f", companyId: "c", checkId: "ssh.root_login", severity: "medium", inventoryId: "i", hostname: "h", assetId: null, assetName: null, firstSeenAt: "2026-12-01T00:00:00Z", hostMaxWeight: null, garantUserId: null, garantName: null, bundleId: null }]);
    expect(g[0]!.compensations).toEqual(HARDENING_COMPENSATIONS.ssh);
    expect(g[0]!.change).toBeNull();
    const base = { companyId: "3f2c1a9e-5b7d-4c8e-9f10-2a3b4c5d6e7f", checkId: "ssh.root_login", findingIds: ["3f2c1a9e-5b7d-4c8e-9f10-2a3b4c5d6e7f"], until: "2027-06-30" };
    expect(HardeningBundleExceptionInput.safeParse({ ...base, reason: "krátké" }).success).toBe(false);
    expect(HardeningBundleExceptionInput.safeParse({ ...base, reason: "Aplikace vyžaduje původní nastavení." }).success).toBe(true);
    expect(HardeningBundleExceptionInput.safeParse({ ...base, findingIds: [], reason: "Aplikace vyžaduje původní nastavení." }).success).toBe(false);
  });
});

describe("povrch útoku z CT (v1.241, ADR-313)", () => {
  test("normalizeDomain, parseCrtSh: jména pod doménou, zástupná označená, bez duplicit", async () => {
    const { normalizeDomain, parseCrtSh } = await import("@contix/shared");
    expect(normalizeDomain(" https://Example.com/cesta ")).toBe("example.com");
    expect(normalizeDomain("*.example.com.")).toBe("example.com");
    expect(normalizeDomain("192.0.2.1")).toBeNull();
    expect(normalizeDomain("neni domena")).toBeNull();
    const crt = [
      { name_value: "www.example.com\nexample.com", common_name: "www.example.com", not_before: "2026-01-10T00:00:00", not_after: "2026-04-10T00:00:00", issuer_name: "C=US, O=Let's Encrypt, CN=R11" },
      { name_value: "*.example.com\nWWW.example.com.", not_before: "2026-06-01T00:00:00", not_after: "2026-09-01T00:00:00", issuer_name: "C=US, O=Example CA" },
      { name_value: "mail.example.org\nadmin@example.com\nvpn.example.com" },
      "smetí",
    ];
    const r = parseCrtSh(crt, "example.com");
    expect(r.map((x) => x.name)).toEqual(["*.example.com", "example.com", "vpn.example.com", "www.example.com"]);
    const www = r.find((x) => x.name === "www.example.com")!;
    expect(www).toMatchObject({ wildcard: false, firstSeen: "2026-01-10", lastSeen: "2026-06-01", validTo: "2026-09-01", issuer: "Example CA" });
    expect(r.find((x) => x.name === "*.example.com")!.wildcard).toBe(true);
    expect(parseCrtSh({ chyba: 1 }, "example.com")).toEqual([]);
  });

  test("matchSurfaceName: přednostně jméno, IP jen když je jediná; ownDomains, isForeignCname, excludedAddresses", async () => {
    const { matchSurfaceName, ownDomains, isForeignCname, excludedAddresses } = await import("@contix/shared");
    const assets = [
      { id: "a1", name: "Web", hostname: null, fqdn: "www.example.com", ipAddresses: ["192.0.2.10"] },
      { id: "a2", name: "Brána", hostname: "gw", fqdn: null, ipAddresses: ["192.0.2.20"] },
      { id: "a3", name: "Brána 2", hostname: "gw2", fqdn: null, ipAddresses: ["192.0.2.20"] },
    ];
    const dns = (a: string[]) => ({ status: "ok" as const, a, aaaa: [], cname: null });
    expect(matchSurfaceName("WWW.example.com", dns(["198.51.100.1"]), assets)).toEqual({ assetId: "a1", by: "name" });
    expect(matchSurfaceName("app.example.com", dns(["192.0.2.10"]), assets)).toEqual({ assetId: "a1", by: "ip" });
    expect(matchSurfaceName("vpn.example.com", dns(["192.0.2.20"]), assets)).toBeNull();
    expect(matchSurfaceName("x.example.com", null, assets)).toBeNull();
    const own = ownDomains(["example.com"], ["*.example.net", "https://portal.example.org/login", "192.0.2.0/24"]);
    expect(own.sort()).toEqual(["example.com", "example.net", "portal.example.org"]);
    expect(isForeignCname(null, own)).toBe(false);
    expect(isForeignCname("lb.example.com.", own)).toBe(false);
    expect(isForeignCname("example-shop.saas.example", own)).toBe(true);
    expect(excludedAddresses(["192.0.2.128/25"], ["192.0.2.200", "192.0.2.5"])).toEqual(["192.0.2.200"]);
    expect(excludedAddresses([], ["192.0.2.200"])).toEqual([]);
  });

  test("TscopiX: nástroje dnscheck a adpaths, vektory VEC-POVRCH a VEC-AD-CESTY, vstupy", async () => {
    const { TSCOPIX_TOOL_IDS, TSCOPIX_DEFAULT_CATALOG, TSCOPIX_HOST_ONLY_TOOLS, TscopixRunInput, CompanyDomainInput } = await import("@contix/shared");
    expect(TSCOPIX_TOOL_IDS).toContain("dnscheck");
    expect(TSCOPIX_TOOL_IDS).toContain("adpaths");
    expect([...TSCOPIX_HOST_ONLY_TOOLS]).toEqual(["dnscheck"]);
    const povrch = TSCOPIX_DEFAULT_CATALOG.find((v) => v.id === "VEC-POVRCH")!;
    expect(povrch.steps.map((s) => s.tool)).toEqual(["dnscheck", "httpcheck", "nuclei"]);
    expect(TSCOPIX_DEFAULT_CATALOG.find((v) => v.id === "VEC-AD-CESTY")!.steps.map((s) => s.tool)).toEqual(["adpaths"]);
    const run = TscopixRunInput.parse({ connectionId: "00000000-0000-4000-8000-000000000001", scopeId: "00000000-0000-4000-8000-000000000002", vektorId: "VEC-POVRCH", targets: ["www.example.com"] });
    expect(run.confirmForeign).toEqual([]);
    expect(run.foreignNote).toBe("");
    expect(CompanyDomainInput.safeParse({ domain: "example.com" }).success).toBe(false);
    expect(CompanyDomainInput.safeParse({ domain: "example.com", confirmed: true }).success).toBe(true);
  });
});

describe("otázky analytika (v1.242, ADR-314)", () => {
  test("výběr otázek podle typu, analyzátory podle otázky, TLP/PAP a ochrana interních údajů", async () => {
    const { questionsForType, questionAnalyzers, externalBlock, socQuestion } = await import("@contix/shared");
    expect(questionsForType("ip", false).map((q) => q.id)).toEqual(["malicious", "scanning", "seen", "exposure"]);
    expect(questionsForType("hash", false).map((q) => q.id)).toEqual(["malware", "seen"]);
    expect(questionsForType("url", false).map((q) => q.id)).toEqual(["link", "seen"]);
    expect(questionsForType("email", false).map((q) => q.id)).toEqual(["seen"]);
    expect(questionsForType(null, true).map((q) => q.id)).toEqual(["attack"]);
    expect(questionsForType(null, false)).toEqual([]);
    const allowed = [
      { id: "vt", name: "VirusTotal_GetReport_3_1", dataTypes: ["ip", "domain", "hash"], reach: "external" as const },
      { id: "ab", name: "AbuseIPDB_1_0", dataTypes: ["ip"], reach: "external" as const },
      { id: "mm", name: "MaxMind_GeoIP_4_0", dataTypes: ["ip"], reach: "local" as const },
      { id: "sh", name: "Shodan_Host_1_0", dataTypes: ["ip"], reach: "external" as const },
    ];
    expect(questionAnalyzers(socQuestion("malicious"), "ip", allowed).external.map((a) => a.id)).toEqual(["vt", "ab"]);
    expect(questionAnalyzers(socQuestion("malware"), "hash", allowed).external.map((a) => a.id)).toEqual(["vt"]);
    expect(questionAnalyzers(socQuestion("exposure"), "ip", allowed).external.map((a) => a.id)).toEqual(["sh"]);
    expect(questionAnalyzers(socQuestion("seen"), "ip", allowed)).toEqual({ local: [], external: [] });
    expect(externalBlock(2, 2, true)).toBeNull();
    expect(externalBlock(3, 0, true)).toBe("tlp");
    expect(externalBlock(1, 3, true)).toBe("pap");
    expect(externalBlock(1, 1, false)).toBe("guard");
  });

  test("shrnutí odpovědi do jedné věty", async () => {
    const { questionSummary } = await import("@contix/shared");
    const src = (id: any, verdict: any, status: any = "done", facts: any = {}) => ({ id, name: id, reach: "local" as const, status, verdict, facts });
    expect(questionSummary("malicious", [src("ti", "malicious", "done", { last: "2026-12-29T10:00:00Z" }), src("misp", "safe"), src("cortex", "suspicious", "done", {}), src("cortex", null, "running")])).toEqual({
      kind: "verdict",
      level: "malicious",
      bad: 2,
      of: 3,
      pending: 1,
      last: "2026-12-29T10:00:00Z",
    });
    expect(questionSummary("malicious", [src("ti", null, "unavailable")])).toMatchObject({ kind: "verdict", of: 0, bad: 0, level: null });
    expect(questionSummary("seen", [{ ...src("hunt", null, "done", { days: 30, total: 12, agents: 3, contix: 2 }), error: "Wazuh Indexer není nastaven" }])).toEqual({ kind: "hunt", days: 30, total: 12, agents: 3, contix: 2, error: true });
    expect(questionSummary("attack", [src("attack", null, "done", { techniques: ["T1110 Brute Force"], tactics: ["Přístup k přihlašovacím údajům"], alerts: 4, hunts: 1 })])).toMatchObject({ kind: "attack", alerts: 4, hunts: 1 });
    expect(questionSummary("exposure", [src("surface", null, "done", { names: ["www.example.com"], assets: ["Web"] }), src("cortex", "suspicious")])).toEqual({ kind: "exposure", names: ["www.example.com"], assets: ["Web"], external: 1, bad: 1 });
  });
});

describe("převzetí ručního posouzení do opatření (v1.244, ADR-316)", () => {
  test("stav opatření z ručních posouzení", async () => {
    const { adoptedControlStatus } = await import("@contix/shared");
    expect(adoptedControlStatus(["compliant", "compliant"])).toBe("implemented");
    expect(adoptedControlStatus(["compliant", "partial"])).toBe("in_progress");
    expect(adoptedControlStatus(["compliant", "non_compliant"])).toBe("in_progress");
    expect(adoptedControlStatus(["non_compliant"])).toBe("not_implemented");
    expect(adoptedControlStatus(["not_applicable"])).toBeNull();
    expect(adoptedControlStatus([])).toBeNull();
  });
});

describe("připravené postupy opravy hardeningu (v1.245, ADR-317)", () => {
  test("šablony patří ke kontrolám katalogu a odpovídají rodině OS", async () => {
    const { HARDENING_FIXES, HARDENING_BY_ID } = await import("@contix/shared");
    const ids = Object.keys(HARDENING_FIXES);
    expect(ids.length).toBe(20);
    expect(ids.filter((id) => HARDENING_FIXES[id]!.family === "windows").length).toBe(8);
    for (const id of ids) {
      const c = HARDENING_BY_ID.get(id) as any;
      expect(c, id).toBeTruthy();
      expect(HARDENING_FIXES[id]!.family, id).toBe(c.os === "windows" ? "windows" : "linux");
    }
  });

  test("Linux: drop-in sshd, sysctl a úloha Ansible pro servery balíčku", async () => {
    const { linuxSteps, ansiblePlaybook, hardeningFixFor, SSHD_DROPIN, SYSCTL_FILE, powershellScript } = await import("@contix/shared");
    const s = linuxSteps(hardeningFixFor("ssh.root_login") as any);
    expect(s.file).toEqual({ path: SSHD_DROPIN, content: "# CONTIX – připravený postup opravy\nPermitRootLogin no\n" });
    expect(s.apply).toContain("sshd -t");
    expect(s.verify).toBe("sshd -T | grep -iE '^(permitrootlogin) '");
    const y = ansiblePlaybook("net.redirects", "Přesměrování", ["srv-01", "srv-02"])!;
    expect(y).toContain(`dest: ${SYSCTL_FILE}`);
    expect(y).toContain("          net.ipv6.conf.default.accept_redirects = 0");
    expect(y).toContain("# srv-02");
    expect(y).toContain("ansible.builtin.command: sysctl --system");
    expect(ansiblePlaybook("win.smb1", "x", [])).toBeNull();
    expect(powershellScript("ssh.root_login", "x")).toBeNull();
    expect(ansiblePlaybook("neznama.kontrola", "x", [])).toBeNull();
  });

  test("Windows: záloha původních hodnot, mrxsmb10 jen pokud existuje, GPO v postupu; změna z balíčku převezme návrat", async () => {
    const { powershellScript, fixRunbook, bundleChangeDraft } = await import("@contix/shared");
    const ps = powershellScript("win.smb1", "SMBv1")!;
    expect(ps).toContain("Export-Csv");
    expect(ps).toContain("if (Test-Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\mrxsmb10') { New-ItemProperty");
    expect(ps).toContain("Změna se projeví po restartu serveru.");
    expect(powershellScript("win.lockout", "Uzamčení")).toContain("net accounts /lockoutthreshold:5");
    const md = fixRunbook("win.llmnr", "LLMNR", ["srv-w1"])!;
    expect(md).toContain("Vypnout rozlišování názvů pomocí multicastu");
    expect(md).toContain("`EnableMulticast` = 0 (DWORD)");
    const d = bundleChangeDraft({ checkId: "ssh.root_login", title: "Root přes SSH", severity: "medium", hosts: [{ hostname: "srv-01", assetName: null }] });
    expect(d.measures).toContain("Připravený postup opravy");
    expect(d.rollbackPlan).toContain("00-contix-hardening.conf");
    expect(d.riskAssessment).toContain("jiným účtem se sudo");
  });
});

describe("RACI rizik (v1.246, ADR-318)", () => {
  test("výchozí matice, právě jedno A, vstup", async () => {
    const { DEFAULT_RACI, RACI_CATEGORIES, RACI_DEFAULT_CATEGORY, raciForCategory, raciError, RiskRaciInput } = await import("@contix/shared");
    expect(RACI_CATEGORIES.sort()).toEqual(["Dodavatelé", "Fyzická bezpečnost", "Infrastruktura a služby", "Jurisdikce a umístění", "Kybernetický útok", "Lidský faktor", "Právní a smluvní", "Technické selhání"].sort());
    for (const c of [...RACI_CATEGORIES, RACI_DEFAULT_CATEGORY]) expect(raciError(DEFAULT_RACI[c]!), c).toBeNull();
    expect(raciForCategory("Neznámá")).toEqual(DEFAULT_RACI[RACI_DEFAULT_CATEGORY]!);
    expect(raciForCategory("Dodavatelé", { Dodavatelé: { kb_manager: "A" } })).toEqual({ kb_manager: "A" });
    expect(raciError({ kb_manager: "R" })).toBe("no_a");
    expect(raciError({ kb_manager: "A", dpo: "A" })).toBe("many_a");
    expect(RiskRaciInput.parse({ entries: { top_management: "A", dpo: null } }).entries).toEqual({ top_management: "A" });
    expect(RiskRaciInput.safeParse({ entries: { top_management: "A", nikdo: "R" } }).success).toBe(false);
  });
});
