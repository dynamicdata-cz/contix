import type { AssetType, Criticality, Environment, SourceType } from "@contix/shared";

/** Normalizovaný výstup libovolného konektoru (Wazuh, nmap, CSV, …). */
export interface DiscoveredAsset {
  sourceType: SourceType;
  /** Stabilní ID ve zdrojovém systému (Wazuh agent ID, MAC/IP ze skenu, ID z importu). */
  sourceRef: string;
  /** Připojení, ze kterého položka pochází (Wazuh: ID agenta je jedinečné jen v něm) – v1.49, ADR-146. */
  connectionId?: string | null;
  /** Společnost nového aktiva podle rozsahu připojení (přednost před společností běhu). */
  companyId?: string | null;
  /** Párovat jen s aktivy této společnosti (stejný hostname u dvou zákazníků = dvě aktiva). */
  matchInCompany?: boolean;
  /** Párovat i podle IP adresy (sken sítě – zařízení bez MAC a jména), v1.103.1. */
  matchByIp?: boolean;
  /** false = bez shody aktivum nezakládat (`unmatched`, rozhodne správce) – agenti CONTIX, ADR-177. Výchozí true. */
  createIfMissing?: boolean;
  name: string;
  assetType: AssetType;
  hostname?: string | null;
  /**
   * Další jména téhož zařízení (Wazuh: hostname z inventáře OS, když se agent registroval pod jiným jménem), v1.203.2.
   * Samo nepáruje – jen dovolí shodu podle sériového čísla nebo MAC s aktivem, které má tento hostname.
   */
  altHostnames?: string[];
  /** Hlavní IP zařízení (Wazuh: IP agenta) – s altHostnames páruje se stejným zařízením z jiného zdroje i bez MAC, v1.203.3. */
  primaryIp?: string;
  fqdn?: string | null;
  ipAddresses?: string[];
  macAddresses?: string[];
  osName?: string | null;
  osVersion?: string | null;
  manufacturer?: string | null;
  model?: string | null;
  serialNumber?: string | null;
  attributes?: Record<string, unknown>;
  software?: { name: string; version?: string | null; vendor?: string | null }[];
  raw?: Record<string, unknown>;
  seenAt?: Date;
  /** Řídicí atributy – použijí se JEN při založení nového aktiva (např. z importu). */
  governance?: {
    description?: string | null;
    location?: string | null;
    ownerName?: string | null;
    criticality?: Criticality;
    environment?: Environment | null;
    tags?: string[];
  };
}

export interface ConnectorContext {
  log: (msg: string) => void;
}

/** Každý konektor je async generátor – streamuje položky, nemusí vše držet v paměti. */
export interface Connector<P = unknown> {
  id: string;
  collect(params: P, ctx: ConnectorContext): AsyncIterable<DiscoveredAsset>;
}
