import { CommandPalette, openCommandPalette } from "@/components/commandPalette";
import { useT } from "@/lib/i18n";
import { api } from "@/lib/api";
import { useCan, useMe, useModule } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { CompanySwitcher } from "@/components/company";
import { TopBar } from "@/components/topbar";
import { ContixMark, ContixWordmark } from "@/components/logo";
import { HelpWidget } from "@/components/help/Help";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { WhatsNewBanner } from "@/components/whatsNew";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { Children, createContext, isValidElement, useContext, useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { useNavProfiles } from "@/lib/navPresets";
import { rememberUnitTab, tabForPath, unitTarget } from "@/lib/unitTabs";
import { noteStartPath, resetStartRedirect, startRedirectDone } from "@/lib/homePage";
import { NAV_ITEMS, navRuleOk, obligationNavCounts, type NavItemKey } from "@contix/shared";
import { accessNav, auditNav, continuityNav, docsNav, findingsNav, regulationNav } from "@/components/moduleNav";
import { visibleTabs, type SubNavItem } from "@/components/ui";
import { riskNavItems } from "@/components/riskNav";
import { frameworkRegistryVersion, registerCustomFrameworks } from "@contix/shared";
import { Gauge, FileSpreadsheet, FileText, ListTodo, Building2, FileCheck2, ShieldOff, SearchCheck, ClipboardList, LifeBuoy, ClipboardCheck, GitBranch, LayoutDashboard, Presentation, Network, Tags, Radar, Server, Settings, ShieldAlert, Sparkles, Siren, Target, Truck, KeyRound, Scale, ChevronDown, Star, ListChecks, Fish, X, FolderKanban, Milestone, CalendarDays } from "lucide-react";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const linkCls = "flex items-center gap-3 rounded-lg px-3 py-[7px] text-[13.5px] text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300";
const activeCls = { className: "nav-active !bg-brand-50 !text-brand-700 font-medium" };

export function Layout() {
  const path = useRouterState({ select: (st) => st.location.pathname });
  // úvodní stránka po otevření (v1.227): přesměrovává jen Přehled hned po otevření
  noteStartPath(path);
  useEffect(() => startRedirectDone(path), [path]);
  const me = useMe();
  const can = useCan();
  const qc = useQueryClient();
  const logout = useMutation({
    mutationFn: api.auth.logout,
    onSuccess: () => {
      // nejdřív přepnout na přihlašovací obrazovku, pak zahodit data předchozího uživatele
      // (samotné qc.clear() aktivní dotaz /me znovu nenačte – uživatel zůstal „přihlášený“)
      resetStartRedirect();
      qc.setQueryData(["me"], null);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
    },
  });
  const mod = useModule();
  const t = useT();
  const obligations = useQuery({ queryKey: ["obligations", "mine"], queryFn: api.notifications.mine, enabled: can("obligations:self"), staleTime: 60_000 });
  const pending = (obligations.data ?? []).filter((o) => o.urgency !== "later").length;
  // „čeká na vás“ u položek menu (v1.227, ADR-299) – z téže fronty Moje práce, bez dalšího dotazu
  const ob = obligationNavCounts(obligations.data ?? []);
  const obBadge = (key: string) => {
    const c = ob[key];
    return c ? { n: c.n, tone: c.overdue > 0 ? ("red" as const) : ("amber" as const), title: c.overdue > 0 ? t("nav.waitingOverdue", { n: c.n, o: c.overdue }) : t("nav.waiting", { n: c.n }) } : undefined;
  };
  // neposouzená varování NÚKIB (ADR-087) – počet u položky menu
  const info = useQuery({ queryKey: ["infoservice"], queryFn: api.infoService.get, enabled: can("legislation:read") && mod("legislation"), staleTime: 300_000 });
  const warnings = info.data?.counts.warningsOpen ?? 0;
  const aiStatus = useQuery({ queryKey: ["ai", "status"], queryFn: api.ai.status, enabled: can("ai:use"), staleTime: 60_000 });
  // mobilní menu – zavřít po přechodu na jinou stránku
  const [drawer, setDrawer] = useState(false);
  useEffect(() => setDrawer(false), [path]);
  const showAdmin = can("admin:users", "admin:roles", "admin:settings", "audit_log:read");
  // vlastní rámce z knihovny do sdíleného registru (výběry požadavků, SoA, pokrytí…) – ADR-079
  const fwCatalog = useQuery({ queryKey: ["frameworks", "catalog"], queryFn: api.frameworks.catalog, staleTime: 5 * 60_000 });
  const fwRegistered = useRef<unknown>(null);
  // oblíbené položky menu (v1.36): jen pohodlí v prohlížeči; registr položek plní skupiny menu při vykreslení
  const fav = useFavorites();
  const reg = useRef(new Map<string, ReactElement>()).current;
  // menu podle role (v1.224, ADR-296): „Pro vaši roli“ nahoře, ostatní dostupné položky pod „Další“
  const navProfiles = useNavProfiles();
  const [moreOpen, setMoreOpen] = useState(() => {
    try {
      return localStorage.getItem("contix.nav.more") === "1";
    } catch {
      return false;
    }
  });
  const toggleMore = () => {
    setMoreOpen(!moreOpen);
    try {
      localStorage.setItem("contix.nav.more", moreOpen ? "0" : "1");
    } catch {
      /* úložiště nedostupné */
    }
  };
  // pracovní celky menu (v1.225, ADR-297): záložky viditelné pro uživatele (moduly + oprávnění)
  const vis = (tabs: SubNavItem[]) => visibleTabs(tabs, me);
  // samostatné položky menu: pravidla jen v NAV_ITEMS (shared/navItems.ts, v1.226)
  const show = (key: NavItemKey) => navRuleOk(NAV_ITEMS[key], me);
  const focus: NavFocus = { primary: new Set(navProfiles.primary), on: navProfiles.primary.length > 0, moreOpen };
  const accessSum = useQuery({ queryKey: ["access", "summary"], queryFn: api.access.summary, enabled: (can("access:request") || can("access:manage")) && mod("access"), staleTime: 60_000 });
  const toApprove = accessSum.data?.toApprove ?? 0;
  if (fwCatalog.data && fwRegistered.current !== fwCatalog.data) {
    registerCustomFrameworks(fwCatalog.data);
    fwRegistered.current = fwCatalog.data;
  }

  return (
    <div className="flex h-full">
      {/* mobilní menu (v1.06): stejný panel jako na počítači, vysouvací */}
      {drawer && <div className="fixed inset-0 z-30 bg-slate-900/40 md:hidden" onClick={() => setDrawer(false)} aria-hidden />}
      <aside
        className={cn(
          "app-sidebar w-60 shrink-0 flex-col border-r border-slate-200 bg-white md:static md:flex",
          drawer ? "fixed inset-y-0 left-0 z-40 flex shadow-xl" : "hidden",
        )}
      >
        <div className="flex h-14 shrink-0 items-center gap-2 border-b border-slate-100 px-5">
          <ContixMark className="h-9 w-9 shrink-0" />
          <div className="min-w-0 flex-1">
            <ContixWordmark className="block h-[15px] w-auto" />
            <div className="truncate text-[11px] text-slate-500">{me.organizationName}</div>
          </div>
          <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 md:hidden" onClick={() => setDrawer(false)} aria-label={t("common.close")}>
            <X size={18} />
          </button>
        </div>
        {/* na počítači je výběr společnosti v horní liště */}
        <div className="sm:hidden">
          <CompanySwitcher />
        </div>
        <NavFocusCtx.Provider value={focus}>
        <nav className="flex flex-1 flex-col overflow-y-auto p-3">
          <div className="order-1 space-y-0.5">
            <Link to="/" activeOptions={{ exact: true }} className={linkCls} activeProps={activeCls}>
              <LayoutDashboard size={17} /> {t("nav.overview")}
            </Link>
            {can("obligations:self") && (
              <Link to="/my" className={linkCls} activeProps={activeCls}>
                <ListTodo size={17} /> {t("nav.myObligations")}
                {pending > 0 && <span className="ml-auto rounded-full bg-red-600 px-1.5 text-[11px] font-semibold text-white">{pending}</span>}
              </Link>
            )}
            {can("obligations:self") && (
              <Link to="/calendar" className={linkCls} activeProps={activeCls} data-testid="nav-calendar">
                <CalendarDays size={17} /> {t("cal.title")}
              </Link>
            )}
            {(can("actions:read") || can("risks:read") || can("audits:read")) && (
              <Link to="/actions" className={linkCls} activeProps={activeCls}>
                <ListChecks size={17} /> {t("nav.actions")}
              </Link>
            )}
            {can("ai:use") && aiStatus.data?.enabled && (
              <Link to="/ask" className={linkCls} activeProps={activeCls}>
                <Sparkles size={17} /> {t("nav.askAi")}
              </Link>
            )}
          </div>
          <NavGroup id="manage" title={t("nav.group.manage")} reg={reg} fav={fav}>
            {show("/isms") && (
              <Link to="/isms" className={linkCls} activeProps={activeCls}>
                <Target size={17} /> {t("nav.isms")}
              </Link>
            )}
            {show("/compliance-path") && (
              <Link to="/compliance-path" className={linkCls} activeProps={activeCls}>
                <Milestone size={17} /> {t("nav.compliancePath")}
              </Link>
            )}
            {show("/quality") && (
              <Link to="/quality" className={linkCls} activeProps={activeCls}>
                <ClipboardList size={17} /> {t("nav.quality")}
              </Link>
            )}
            {show("/leadership") && (
              <Link to="/leadership" className={linkCls} activeProps={activeCls}>
                <Gauge size={17} /> {t("nav.leadership")}
              </Link>
            )}
            {show("/management") && (
              <Link to="/management" className={linkCls} activeProps={activeCls}>
                <Presentation size={17} /> {t("nav.managementReport")}
              </Link>
            )}
            {me.companies.length > 1 && (
              <Link to="/group" className={linkCls} activeProps={activeCls}>
                <Network size={17} /> {t("nav.groupOverview")}
              </Link>
            )}
            {show("/projects") && (
              <Link to="/projects" className={linkCls} activeProps={activeCls}>
                <FolderKanban size={17} /> {t("nav.projects")}
              </Link>
            )}
          </NavGroup>
          <NavGroup id="records" title={t("nav.group.records")} reg={reg} fav={fav}>
            {show("/organization") && (
              <Link to="/organization" className={linkCls} activeProps={activeCls}>
                <Building2 size={17} /> {t("nav.organization")}
              </Link>
            )}
            {show("/processes") && (
              <Link to="/processes" className={linkCls} activeProps={activeCls}>
                <GitBranch size={17} /> {t("nav.processes")}
              </Link>
            )}
            {show("/assets") && (
              <Link to="/assets" className={linkCls} activeProps={activeCls}>
                <Server size={17} /> {t("nav.assets")}
              </Link>
            )}
            {/* hardening zařízení, mapy, zóny a lokality jsou záložky Aktiv (v1.196, v1.198) */}
            {show("/suppliers") && (
              <Link to="/suppliers" className={linkCls} activeProps={activeCls}>
                <Truck size={17} /> {t("nav.suppliers")}
                <NavBadge b={obBadge("/suppliers")} />
              </Link>
            )}
            {show("/tags") && (
              <Link to="/tags" className={linkCls} activeProps={activeCls}>
                <Tags size={17} /> {t("nav.tags")}
              </Link>
            )}
          </NavGroup>
          <NavGroup id="riskfind" title={t("nav.group.riskFindings")} reg={reg} fav={fav}>
            {show("/risks") ? (
              <UnitLink to="/risks" tabs={[{ to: "/risks", label: "" }, ...vis(riskExceptionsTab(t))]} icon={<ShieldAlert size={17} />} label={t("nav.risks")} badge={obBadge("/risks")} />
            ) : (
              vis(riskExceptionsTab(t)).length > 0 && (
                <Link to="/exceptions" className={linkCls} activeProps={activeCls}>
                  <ShieldOff size={17} /> {t("nav.exceptions")}
                </Link>
              )
            )}
            {vis(findingsNav(t)).length > 0 && <UnitLink to="/findings" tabs={vis(findingsNav(t))} icon={<SearchCheck size={17} />} label={t("nav.findings")} badge={obBadge("/findings")} />}
          </NavGroup>
          <NavGroup id="compliance" title={t("nav.group.compliance")} reg={reg} fav={fav}>
            {show("/controls") && (
              <Link to="/controls" className={linkCls} activeProps={activeCls}>
                <FileCheck2 size={17} /> {t("nav.controls")}
                <NavBadge b={obBadge("/controls")} />
              </Link>
            )}
            {vis(auditNav(t)).length > 0 && <UnitLink to="/audits" tabs={vis(auditNav(t))} icon={<ClipboardCheck size={17} />} label={t("nav.auditsUnit")} badge={obBadge("/audits")} />}
            {can("audits:external") && !can("audits:read") && mod("audits") && (
              <Link to="/audit-portal" className={linkCls} activeProps={activeCls}>
                <ClipboardCheck size={17} /> {t("nav.auditPortal")}
              </Link>
            )}
          </NavGroup>
          <NavGroup id="operations" title={t("nav.group.operations")} reg={reg} fav={fav}>
            {show("/incidents") && <IncidentsLink to="/incidents" badge={obBadge("/incidents")} />}
            {show("/phishing") && (
              <Link to="/phishing" className={linkCls} activeProps={activeCls}>
                <Fish size={17} /> {t("nav.reportPhishing")}
              </Link>
            )}
            {show("/soc/{-$tab}") && (
              <Link to="/soc/{-$tab}" className={linkCls} activeProps={activeCls}>
                <Radar size={17} /> {t("nav.soc")}
                <NavBadge b={obBadge("/soc/{-$tab}")} />
              </Link>
            )}
            {vis(accessNav(t)).length > 0 && (
              <UnitLink
                to="/identity/{-$tab}"
                tabs={vis(accessNav(t))}
                icon={<KeyRound size={17} />}
                label={vis(accessNav(t))[0]!.to.startsWith("/identity") ? t("nav.identity") : t("nav.access")}
                badge={toApprove > 0 ? { n: toApprove, tone: "amber", title: t("acc.toApprove") } : undefined}
              />
            )}
            {show("/discovery") && (
              <Link to="/discovery" className={linkCls} activeProps={activeCls}>
                <Radar size={17} /> {t("nav.discovery")}
              </Link>
            )}
            {vis(continuityNav(t)).length > 0 && <UnitLink to="/bia" tabs={vis(continuityNav(t))} icon={<LifeBuoy size={17} />} label={t("nav.continuity")} badge={obBadge("/bia")} />}
          </NavGroup>
          <NavGroup id="docs" title={t("nav.group.docs")} reg={reg} fav={fav}>
            {vis(docsNav(t)).length > 0 && <UnitLink to="/docs" tabs={vis(docsNav(t))} icon={<FileText size={17} />} label={t("nav.docsUnit")} badge={obBadge("/docs")} />}
            {vis(regulationNav(t)).length > 0 && (
              <UnitLink
                to="/legislation"
                tabs={vis(regulationNav(t))}
                icon={<Scale size={17} />}
                label={t("nav.regulationUnit")}
                badge={warnings > 0 ? { n: warnings, tone: "red", title: t("ifs.kpi.warnings") } : undefined}
              />
            )}
          </NavGroup>
          <NavGroup id="tools" title={t("nav.group.tools")} reg={reg} fav={fav}>
            {show("/import") && (
              <Link to="/import" className={linkCls} activeProps={activeCls}>
                <FileSpreadsheet size={17} /> {t("nav.import")}
              </Link>
            )}
            {showAdmin && (
              <Link to="/admin" className={linkCls} activeProps={activeCls}>
                <Settings size={17} /> {t("nav.admin")}
              </Link>
            )}
          </NavGroup>
          {focus.on && (
            <button
              type="button"
              onClick={toggleMore}
              className="order-3 mt-5 flex w-full items-center gap-2 border-t border-slate-100 px-3 pt-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 hover:text-slate-700"
              aria-expanded={moreOpen}
              data-testid="nav-more"
            >
              <span className="flex-1">{t("nav.more")}</span>
              <ChevronDown size={13} className={cn("shrink-0 transition-transform", !moreOpen && "-rotate-90")} />
            </button>
          )}
          <RoleNav reg={reg} />
          <Favorites reg={reg} fav={fav} />
        </nav>
        </NavFocusCtx.Provider>
        <div className="border-t border-slate-100 px-3 py-2">
          <AboutLine />
        </div>
      </aside>
      {/* min-w-0: obsah se zúží na šířku okna (jinak ho roztáhne nejširší prvek, např. řádek záložek – v1.188.1) */}
      <main className="min-w-0 flex-1 overflow-y-auto">
        <TopBar onMenu={() => setDrawer(true)} pending={pending} onLogout={() => logout.mutate()} />
        <div className="app-main mx-auto max-w-7xl px-4 pb-24 pt-5 md:px-8">
          <WhatsNewBanner />
          <Breadcrumbs />
          {/* po načtení vlastních rámců se stránka vykreslí znovu (memoizované seznamy požadavků) */}
          {fwCatalog.isPending ? null : <Outlet key={frameworkRegistryVersion} />}
        </div>
      </main>
      <HelpWidget />
      <CommandPalette aiEnabled={!!aiStatus.data?.enabled} />
    </div>
  );
}

/** Sbalitelná skupina menu; prázdná (bez oprávnění / modulů) se nezobrazí. Stav sbalení si pamatuje prohlížeč. */
function NavGroup({ id, title, children, reg, fav }: { id: string; title: string; children: ReactNode; reg: Map<string, ReactElement>; fav: Fav }) {
  const t = useT();
  const focus = useContext(NavFocusCtx);
  const all = Children.toArray(children).filter(Boolean);
  for (const c of all) if (isValidElement<{ to?: string }>(c) && c.props.to) reg.set(c.props.to, c);
  // položky ze sekce „Pro vaši roli“ se ve skupinách neopakují (v1.224)
  const items = focus.on ? all.filter((c) => !(isValidElement<{ to?: string }>(c) && c.props.to && focus.primary.has(c.props.to))) : all;
  const key = `contix.nav.${id}`;
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(key) !== "0";
    } catch {
      return true;
    }
  });
  const path = useRouterState({ select: (st) => st.location.pathname });
  // u pracovního celku i jeho záložky (v1.225)
  const hrefs = items
    .flatMap((c) => (isValidElement<{ to?: string; tabs?: SubNavItem[] }>(c) ? (c.props.tabs?.map((x) => x.to) ?? [c.props.to]) : []))
    .filter((x): x is string => !!x)
    .map((h) => h.replace(/\/\{-\$\w+\}$/, ""));
  const containsActive = hrefs.some((h) => path === h || path.startsWith(`${h}/`));
  if (!items.length) return null;
  const shown = open || containsActive;
  const toggle = () => {
    setOpen(!shown);
    try {
      localStorage.setItem(key, shown ? "0" : "1");
    } catch {
      /* úložiště nedostupné */
    }
  };
  // s profilem role jsou skupiny pod „Další“ – sbalené skryté, ale v DOM (rychlé hledání); skupina s otevřenou stránkou je vidět
  const underMore = focus.on && !focus.moreOpen && !containsActive;
  return (
    <div className="order-3 mt-4" hidden={underMore}>
      <button onClick={toggle} className="flex w-full items-center gap-2 px-3 pb-1 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-600" aria-expanded={shown} title={title}>
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <ChevronDown size={13} className={cn("shrink-0 transition-transform", !shown && "-rotate-90")} />
      </button>
      {/* sbalená skupina zůstává v DOM (skrytá) – rychlé hledání z ní čte stránky */}
      <div className="space-y-0.5" hidden={!shown}>
        {items.map((c, i) => {
          const to = isValidElement<{ to?: string }>(c) ? c.props.to : undefined;
          const on = !!to && fav.list.includes(to);
          return (
            <div key={i} className="group/nav relative">
              {c}
              {to && (
                <button
                  type="button"
                  onClick={() => fav.toggle(to)}
                  className={cn(
                    "absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-white hover:text-amber-500 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300",
                    on ? "text-amber-500 opacity-0 group-hover/nav:opacity-100" : "opacity-0 group-hover/nav:opacity-100",
                  )}
                  aria-label={on ? t("nav.unpin") : t("nav.pin")}
                  title={on ? t("nav.unpin") : t("nav.pin")}
                >
                  <Star size={13} fill={on ? "currentColor" : "none"} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

type Fav = { list: string[]; toggle: (to: string) => void };
const FAV_KEY = "contix.nav.favorites";
function useFavorites(): Fav {
  const [list, setList] = useState<string[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]");
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 12) : [];
    } catch {
      return [];
    }
  });
  const toggle = (to: string) => {
    const next = list.includes(to) ? list.filter((x) => x !== to) : [...list, to].slice(-12);
    setList(next);
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(next));
    } catch {
      /* úložiště nedostupné */
    }
  };
  return { list, toggle };
}

/** Výjimky jako záložka celku Rizika – stejná podmínka jako v záložkách rizik (v1.225). */
const riskExceptionsTab = (t: ReturnType<typeof useT>): SubNavItem[] => riskNavItems(t).filter((x) => x.to === "/exceptions");

/**
 * Položka menu za pracovní celek (v1.225, ADR-297): vede na první dostupnou záložku a je aktivní na kterékoli z nich.
 * `to` je stálý klíč celku (oblíbené, menu podle role); skutečný cíl je první viditelná záložka.
 */
type Badge = { n: number; tone: "red" | "amber"; title: string };

/** Počet u položky menu (v1.225, v1.227). */
function NavBadge({ b }: { b?: Badge }) {
  if (!b) return null;
  return (
    <span className={cn("ml-auto rounded-full px-1.5 text-[11px] font-semibold", b.tone === "red" ? "bg-red-600 text-white" : "bg-amber-100 text-amber-800")} title={b.title}>
      {b.n}
    </span>
  );
}

function UnitLink({ to: unit, tabs, icon, label, badge }: { to: string; tabs: SubNavItem[]; icon: ReactNode; label: string; badge?: Badge }) {
  const path = useRouterState({ select: (st) => st.location.pathname });
  const current = tabForPath(tabs, path);
  const active = current != null;
  // poslední záložka celku (v1.226)
  useEffect(() => {
    if (current) rememberUnitTab(unit, current);
  }, [unit, current]);
  const target = current ?? unitTarget(unit, tabs);
  return (
    <Link to={target as never} className={cn(linkCls, active && activeCls.className)} aria-current={active ? "page" : undefined}>
      {icon} {label}
      <NavBadge b={badge} />
    </Link>
  );
}

/** Incidenty: stálý klíč „/incidents“ (profily, oblíbené); kdo jen hlásí, má „Nahlásit událost“ (v1.226). */
function IncidentsLink({ badge }: { to: "/incidents"; badge?: Badge }) {
  const t = useT();
  const can = useCan();
  const full = can("incidents:read");
  return (
    <Link to={full ? "/incidents" : "/incidents/new"} className={linkCls} activeProps={activeCls}>
      <Siren size={17} /> {full ? t("nav.incidents") : t("nav.reportEvent")}
      <NavBadge b={badge} />
    </Link>
  );
}

/** Oblíbené z dřívějších samostatných položek → jejich pracovní celek (v1.225). */
const FAV_ALIAS: Record<string, string> = {
  "/vulnerabilities": "/findings",
  "/security-tests": "/findings",
  "/exceptions": "/risks",
  "/controls/coverage": "/controls",
  "/controls/monitoring": "/controls",
  "/soc2": "/audits",
  "/trust/{-$tab}": "/audits",
  "/infoservice": "/legislation",
  "/gdpr": "/legislation",
  "/aiact": "/legislation",
  "/cra": "/legislation",
  "/policies": "/docs",
  "/knowledge": "/docs",
  "/awareness": "/docs",
  "/access": "/identity/{-$tab}",
  "/continuity/exercises": "/bia",
};

interface NavFocus {
  primary: Set<string>;
  on: boolean;
  moreOpen: boolean;
}
const NavFocusCtx = createContext<NavFocus>({ primary: new Set(), on: false, moreOpen: true });

/** Sekce „Pro vaši roli“ (v1.224) – položky profilu v pořadí, jen ty, které role smí (registr plní skupiny). */
function RoleNav({ reg }: { reg: Map<string, ReactElement> }) {
  const t = useT();
  const focus = useContext(NavFocusCtx);
  const items = [...focus.primary].map((to) => reg.get(to)).filter((x): x is ReactElement => !!x);
  if (!focus.on || !items.length) return null;
  return (
    <div className="order-2 mt-4" data-testid="nav-role">
      <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{t("nav.forRole")}</div>
      <div className="space-y-0.5">
        {items.map((c, i) => (
          <div key={i}>{c}</div>
        ))}
      </div>
    </div>
  );
}

/** Oblíbené (připnuté) položky – vykreslují se za skupinami (registr už je naplněný), zobrazí se nad nimi (CSS order). */
function Favorites({ reg, fav }: { reg: Map<string, ReactElement>; fav: Fav }) {
  const t = useT();
  const seen = new Set<ReactElement>();
  const items = fav.list
    .map((to) => reg.get(to) ?? reg.get(FAV_ALIAS[to] ?? ""))
    .filter((x): x is ReactElement => !!x && !seen.has(x) && (seen.add(x), true));
  if (!items.length) return null;
  return (
    <div className="order-2 mt-4" data-testid="nav-favorites">
      <div className="flex items-center gap-1.5 px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        <Star size={11} /> {t("nav.favorites")}
      </div>
      <div className="space-y-0.5">
        {items.map((c, i) => (
          <div key={i} className="group/nav relative">
            {c}
            <button
              type="button"
              onClick={() => fav.toggle((c.props as { to: string }).to)}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-amber-500 opacity-0 hover:bg-white focus-visible:opacity-100 group-hover/nav:opacity-100"
              aria-label={t("nav.unpin")}
              title={t("nav.unpin")}
            >
              <Star size={13} fill="currentColor" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Verze, licence a odkaz na zdrojový kód (AGPL-3.0 čl. 13, v1.15). */
function AboutLine() {
  const t = useT();
  const q = useQuery({ queryKey: ["health"], queryFn: api.health, staleTime: Infinity, retry: false });
  if (!q.data) return null;
  return (
    <p className="mt-1 px-3 text-[11px] leading-snug text-slate-400" data-testid="about-line">
      CONTIX {q.data.version} · {t("about.license", { license: q.data.license })}
      {q.data.sourceUrl && (
        <>
          {" · "}
          <a href={q.data.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline hover:text-slate-600">
            {t("about.source")}
          </a>
        </>
      )}
    </p>
  );
}
