import {productEditorAccess} from "../lib/productNavigation.js";
import React, { useEffect, useMemo, useRef, useState, Suspense } from "react";
import PageLoading from "./PageLoading.jsx";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Search,
  Sparkles,
  X,
  UserRound,
  CloudCog,
} from "lucide-react";
import Logo from "./Logo.jsx";
import UiPersonalizer from "./UiPersonalizer.jsx";
import ColumnStudio from "./ColumnStudio.jsx";
import { nav } from "../config/modules.js";
import { mayEditPostedVoucher } from "../lib/voucherEditPermissions.js";
import { CHEQUE_CONTROL_PATH, canDiscoverChequeControl } from "../lib/chequeControlNavigation.js";
import { configuredFinancialYear, financialYearOptions, normalizeFinancialYear } from "../lib/financialYear.js";
import {
  clearSession,
  getUser,
  api,
  updateSessionUser,
  replaceSessionToken,
} from "../lib/api.js";
import "../topnav.css";
import "../smart-ui.css";
import "../accessibility.css";

const MAX_DESKTOP_GROUPS = 7;
// Overview was removed; retain the remaining DMS administration links in More.
const MAX_DMS_DESKTOP_GROUPS = 6;
const PERMISSION_EXEMPT_PATHS = new Set(["/profile", "/no-access", "/storage-settings", "/master/storage-connection"]);
const SALES_WITH_PRODUCT_PATH = "/dms/list-of-sales-with-product";
const SALES_INVOICE_PATH = "/dms/sales-invoices";
const REPORT_CENTER_PATH = "/dms/reports";
const REPORT_CENTER_SUBTABS = [
  { key: "GST", label: "GST" },
  { key: "SALES", label: "SALES" },
  { key: "PURCHASES", label: "PURCHASES" },
  { key: "STOCK", label: "STOCK" },
  { key: "FINANCE", label: "FINANCE" },
  { key: "BOOKS", label: "BOOK OF ACCOUNTS" },
  { key: "CUSTOMER", label: "CUSTOMER" },
  { key: "MANAGEMENT", label: "MANAGEMENT" },
];

const TRANSACTION_CREATE_SUBPAGES = {
  "/dms/transactions/contra": "/dms/banking",
  "/dms/banking/add": "/dms/banking",
  "/dms/banking/statement-upload": "/dms/banking",
  "/dms/cashbook/add": "/dms/cashbook",
  "/dms/cashbook/bulk": "/dms/cashbook",
};

function canViewPath(pageAccess = {}, path = "", sessionUser = null) {
  const productAccess=productEditorAccess({...sessionUser,pageAccess},path);
  if(productAccess!==null)return productAccess;
  if (path === CHEQUE_CONTROL_PATH) return canDiscoverChequeControl(sessionUser);
  const editMatch = /^\/dms\/transactions\/edit\/(receipts|payments)\/[^/]+$/.exec(path);
  if (editMatch) return mayEditPostedVoucher(sessionUser, editMatch[1]);
  // Routed add/upload screens do not have a separate catalogue entry.
  // Read access is inherited from the parent; explicit create denial is honored.
  const parent = TRANSACTION_CREATE_SUBPAGES[path];
  if (parent) return canViewPath(pageAccess,parent) && pageAccess?.[parent]?.create !== false;
  if (pageAccess?.[path]?.view === true) return true;
  if (path === "/dms/cashbook") return ["/dms/cashier", "/dms/receipts", "/dms/payments"].some(p => pageAccess?.[p]?.view === true);
  if (path === "/dms/proposed-balance-sheet") return pageAccess?.["/dms/balance-sheet"]?.view === true;
  if (path === "/dms/all-reports") {
    return pageAccess?.["/dms/reports"]?.view === true;
  }
  // This report is a child view of Sales Invoices. Existing companies/plans
  // should not need a new permission assignment just to make the menu visible.
  if (path === SALES_WITH_PRODUCT_PATH) {
    return pageAccess?.[SALES_INVOICE_PATH]?.view === true;
  }
  return false;
}

export default function AppShell({ children, appKey }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [user, setUser] = useState(() => getUser());
  const navRef = useRef(null);

  const [openGroup, setOpenGroup] = useState(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [aiOpen, setAiOpen] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [liveBrief, setLiveBrief] = useState([]);
  const [globalFinancialYear, setGlobalFinancialYear] = useState(() => {
    const sessionUser = getUser();
    const stored = normalizeFinancialYear(
      typeof window !== "undefined" ? window.localStorage.getItem("rupioo.globalFinancialYear") : "",
    );
    return stored || configuredFinancialYear(sessionUser);
  });
  const [reportMonthlyExpandable, setReportMonthlyExpandable] = useState(() => {
    if (typeof window === "undefined") return true;
    return window.localStorage.getItem("rupioo.reportMonthlyExpandable") !== "false";
  });

  useEffect(() => {
    let active = true;
    if (user?.role === "MASTER") return () => { active = false; };

    api("/auth/me")
      .then((fresh) => {
        if (!active) return;

        if (fresh?.sessionToken) replaceSessionToken(fresh.sessionToken);
        const freshUser = { ...(fresh || {}) };
        delete freshUser.sessionToken;
        const merged = updateSessionUser({
          ...freshUser,
          apps: fresh?.apps || [],
          permissions: fresh?.permissions || [],
          pageAccess: fresh?.pageAccess || {},
          reportAccess: fresh?.reportAccess || {},
          homePath: fresh?.homePath || "/no-access",
          accessGroup: fresh?.accessGroup || null,
        });
        setUser(merged);

        // /profile is a protected account page, not a permission-catalogue DMS
        // screen. Do not send it back to the dashboard just because it has no
        // PAGE_PERMISSION_MAP entry.
        if (
          !PERMISSION_EXEMPT_PATHS.has(location.pathname) &&
          !canViewPath(fresh?.pageAccess || {}, location.pathname, merged)
        ) {
          navigate("/no-access", { replace: true });
        }
      })
      .catch(() => {});

    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const groups = useMemo(() => {
    if (user?.role === "MASTER") return nav.master || [];

    // Company accounts now use DMS only. HR and Production stay in source for
    // future re-enabling, but are intentionally not exposed in navigation.
    return nav.dms || [];
  }, [user?.role]);

  const visibleGroups = useMemo(() => {
    if (user?.role === "MASTER") return groups;
    const pageAccess = user?.pageAccess || {};

    // Both top-level tabs and their subtabs come strictly from the effective
    // View permissions inherited from Plan -> Group.
    return groups
      .map((group) => ({
        ...group,
        items: (group.items || []).filter(
          (item) => canViewPath(pageAccess, item.path, user)
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [groups, user]);

  const searchResults = useMemo(() => {
    const value = search.trim().toLowerCase();
    if (!value) return [];

    return visibleGroups
      .flatMap((group) =>
        group.items.filter(item => !item.navHidden && !(group.group === "Transaction" && item.bookChild)).map((item) => ({ ...item, group: group.group }))
      )
      .filter((item) =>
        `${item.label} ${item.description} ${item.group}`
          .toLowerCase()
          .includes(value)
      )
      .slice(0, 8);
  }, [visibleGroups, search]);

  const activeGroup = useMemo(
    () =>
      visibleGroups.find((group) =>
        group.items.some(
          (item) =>
            item.path === location.pathname ||
            location.pathname.startsWith(`${item.path}/`),
        ),
      )?.group,
    [visibleGroups, location.pathname],
  );

  const activeSubnavGroup = useMemo(
    () => visibleGroups.find((group) => group.group === activeGroup) || null,
    [visibleGroups, activeGroup],
  );

  const isTransactionGroup = activeSubnavGroup?.group === "Transaction";
  const bookItems = isTransactionGroup ? activeSubnavGroup.items.filter(item => item.bookChild) : [];
  const isBookPage = bookItems.some(item => item.path === location.pathname);
  const topSubtabs = isTransactionGroup
    ? activeSubnavGroup.items.filter(item => !item.navHidden && !item.bookChild)
    : (activeSubnavGroup?.items || []).filter(item => !item.navHidden);
  const isReportCenter = location.pathname === REPORT_CENTER_PATH;
  const activeReportCenterGroup = useMemo(() => {
    const requested = new URLSearchParams(location.search).get("group");
    const normalized = String(requested || "GST").toUpperCase();
    return REPORT_CENTER_SUBTABS.some((item) => item.key === normalized)
      ? normalized
      : "GST";
  }, [location.search]);

  const financialYears = useMemo(
    () => financialYearOptions(user, { count: 10, extra: [globalFinancialYear] }),
    [user, globalFinancialYear],
  );

  const changeGlobalFinancialYear = (value) => {
    const next = normalizeFinancialYear(value);
    if (!next) return;
    setGlobalFinancialYear(next);
    try {
      window.localStorage.setItem("rupioo.globalFinancialYear", next);
      window.dispatchEvent(
        new CustomEvent("rupioo:financial-year-change", {
          detail: { financialYear: next },
        }),
      );
    } catch {
      // The selector still works visually if browser storage is unavailable.
    }
  };

  const changeReportMonthlyExpandable = (checked) => {
    const next = Boolean(checked);
    setReportMonthlyExpandable(next);
    try {
      window.localStorage.setItem("rupioo.reportMonthlyExpandable", String(next));
      window.dispatchEvent(
        new CustomEvent("rupioo:report-monthly-expandable-change", {
          detail: { checked: next },
        }),
      );
    } catch {
      // Keep the control usable even if browser storage is unavailable.
    }
  };

  const desktopGroupLimit = user?.role === "MASTER" ? MAX_DESKTOP_GROUPS : MAX_DMS_DESKTOP_GROUPS;
  const primaryGroups = useMemo(
    () => visibleGroups.slice(0, desktopGroupLimit),
    [visibleGroups, desktopGroupLimit]
  );
  const overflowGroups = useMemo(
    () => visibleGroups.slice(desktopGroupLimit),
    [visibleGroups, desktopGroupLimit]
  );
  const overflowActive = overflowGroups.some(
    (group) => group.group === activeGroup
  );

  useEffect(() => {
    setOpenGroup(null);
    setUserMenuOpen(false);
    setMobileOpen(false);
    setSearchOpen(false);
    setSearch("");
    setAiOpen(false);
    setNoticeOpen(false);
  }, [location.pathname, appKey]);

  useEffect(() => {
    const closeMenus = (event) => {
      if (navRef.current && !navRef.current.contains(event.target)) {
        setOpenGroup(null);
        setUserMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", closeMenus);
    return () => document.removeEventListener("mousedown", closeMenus);
  }, []);

  const openAi = async () => {
    const next = !aiOpen;
    setAiOpen(next);
    setNoticeOpen(false);
    if (next) {
      try {
        const d = await api(`/dashboard?app=${appKey === "master" ? "dms" : appKey}`);
        setLiveBrief(d.insights || []);
      } catch {
        setLiveBrief([
          {
            severity: "medium",
            title: "AI brief unavailable",
            text: "Open the dashboard to review live metrics.",
          },
        ]);
      }
    }
  };

  const openNotices = async () => {
    const next = !noticeOpen;
    setNoticeOpen(next);
    setAiOpen(false);
    if (next && !liveBrief.length) {
      try {
        const d = await api(`/dashboard?app=${appKey === "master" ? "dms" : appKey}`);
        setLiveBrief(d.insights || []);
      } catch {
        // Keep an empty notification state.
      }
    }
  };

  const logout = () => {
    clearSession();
    navigate("/login", { replace: true });
  };

  return (
    <div className="appShell noSidebarShell">
      <header className="globalTopNav" ref={navRef}>
        <div className="topNavMain">
          <button
            className="mobileMenuButton"
            type="button"
            onClick={() => setMobileOpen((value) => !value)}
            aria-label="Open navigation"
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <button
            className="navBrandButton"
            type="button"
            onClick={() =>
              navigate(
                user?.role === "MASTER"
                  ? "/master/dashboard"
                  : user?.homePath || "/no-access"
              )
            }
          >
            <Logo />
          </button>

          <nav
            className="desktopModuleNav"
            aria-label={`${String(appKey || "").toUpperCase()} navigation`}
          >
            {primaryGroups.map((group) => (
              <div className="moduleMenu" key={group.group}>
                <button
                  type="button"
                  className={`moduleMenuButton ${
                    activeGroup === group.group ? "active" : ""
                  }`}
                  onClick={() =>
                    setOpenGroup((value) =>
                      value === group.group ? null : group.group
                    )
                  }
                >
                  {group.group}
                  <ChevronDown
                    size={13}
                    className={openGroup === group.group ? "rotateChevron" : ""}
                  />
                </button>

                {openGroup === group.group && (
                  <div className="topDropdown moduleDropdown animateMenu">
                    <div className="dropdownTitle">{group.group}</div>
                    {group.items.filter(item => !item.navHidden && !(group.group === "Transaction" && item.bookChild)).map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.path}
                          to={item.path}
                          className={({ isActive }) =>
                            `topModuleLink ${isActive ? "active" : ""}`
                          }
                        >
                          <span className="topModuleIcon">
                            <Icon size={17} />
                          </span>
                          <span>
                            <strong>{item.label}</strong>
                            <small>{item.description}</small>
                          </span>
                        </NavLink>
                      );
                    })}
                    {group.group === "Transaction" && group.items.some(item => item.bookChild) && (
                      <NavLink className="topModuleLink" to={group.items.find(item => item.bookChild).path}><span><strong>Books of Accounts</strong></span></NavLink>
                    )}
                  </div>
                )}
              </div>
            ))}

            {overflowGroups.length > 0 && (
              <div className="moduleMenu moreModuleMenu">
                <button
                  type="button"
                  className={`moduleMenuButton ${overflowActive ? "active" : ""}`}
                  onClick={() =>
                    setOpenGroup((value) =>
                      value === "__more__" ? null : "__more__"
                    )
                  }
                >
                  More
                  <span className="moreCount">{overflowGroups.length}</span>
                  <ChevronDown
                    size={13}
                    className={openGroup === "__more__" ? "rotateChevron" : ""}
                  />
                </button>

                {openGroup === "__more__" && (
                  <div className="topDropdown moreMenuDropdown animateMenu">
                    {overflowGroups.map((group) => (
                      <div className="moreDropdownGroup" key={group.group}>
                        <div className="dropdownTitle">{group.group}</div>
                        <div className="moreDropdownLinks">
                          {group.items.filter(item => !item.navHidden && !(group.group === "Transaction" && item.bookChild)).map((item) => {
                            const Icon = item.icon;
                            return (
                              <NavLink
                                key={item.path}
                                to={item.path}
                                className={({ isActive }) =>
                                  `topModuleLink ${isActive ? "active" : ""}`
                                }
                              >
                                <span className="topModuleIcon">
                                  <Icon size={17} />
                                </span>
                                <span>
                                  <strong>{item.label}</strong>
                                  <small>{item.description}</small>
                                </span>
                              </NavLink>
                            );
                          })}
                          {group.group === "Transaction" && group.items.some(item => item.bookChild) && (
                            <NavLink className="topModuleLink" to={group.items.find(item => item.bookChild).path}><span><strong>Books of Accounts</strong></span></NavLink>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </nav>

          <div className="topNavActions">
            <div className={`globalSearch ${searchOpen ? "open" : ""}`}>
              {searchOpen && (
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search DMS..."
                  autoFocus
                />
              )}
              <button
                className="topIconButton"
                type="button"
                onClick={() => setSearchOpen((value) => !value)}
                aria-label="Search"
              >
                <Search size={18} />
              </button>

              {searchOpen && search && (
                <div className="topDropdown searchDropdown animateMenu">
                  {searchResults.length ? (
                    searchResults.map((result) => (
                      <button
                        key={result.path}
                        type="button"
                        onClick={() => navigate(result.path)}
                      >
                        <result.icon size={16} />
                        <span>
                          <strong>{result.label}</strong>
                          <small>{result.group}</small>
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="searchEmpty">No matching page found</div>
                  )}
                </div>
              )}
            </div>

            <div style={{ position: "relative" }}>
              <button className="animatedAiButton" type="button" onClick={openAi}>
                <Sparkles size={16} />
                <span>AI</span>
              </button>
              {aiOpen && (
                <div
                  className="topDropdown userDropdown animateMenu"
                  style={{ right: 0, width: 330 }}
                >
                  <div className="dropdownTitle">Live AI / Rules Brief</div>
                  {liveBrief.length ? (
                    liveBrief.map((x, i) => (
                      <div
                        key={i}
                        style={{ padding: "9px 10px", borderBottom: "1px solid #eee" }}
                      >
                        <strong style={{ display: "block", fontSize: 10 }}>
                          {x.title}
                        </strong>
                        <small
                          style={{ fontSize: 8, color: "#777", lineHeight: 1.4 }}
                        >
                          {x.text}
                        </small>
                      </div>
                    ))
                  ) : (
                    <div className="searchEmpty">No alerts right now</div>
                  )}
                </div>
              )}
            </div>

            <UiPersonalizer />

            <div style={{ position: "relative" }}>
              <button
                className="topIconButton notificationButton"
                type="button"
                onClick={openNotices}
              >
                <Bell size={18} />
                {liveBrief.length > 0 && <span className="notificationDot" />}
              </button>
              {noticeOpen && (
                <div
                  className="topDropdown userDropdown animateMenu"
                  style={{ right: 0, width: 300 }}
                >
                  <div className="dropdownTitle">Notifications</div>
                  {liveBrief.length ? (
                    liveBrief.map((x, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => navigate(`/${appKey}/dashboard`)}
                      >
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: "50%",
                            background: "#f59e0b",
                            flex: "none",
                          }}
                        />
                        <span>
                          <strong>{x.title}</strong>
                          <small>{x.text}</small>
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="searchEmpty">No notifications</div>
                  )}
                </div>
              )}
            </div>

            <div className="topUserMenu">
              <button
                className="topUserButton"
                type="button"
                onClick={() => setUserMenuOpen((value) => !value)}
              >
                <span className="topAvatar">
                  {(user?.name || "R").slice(0, 1).toUpperCase()}
                </span>
                <span className="topUserText">
                  <strong>{user?.name || "Rupioo User"}</strong>
                  <small>{user?.role || "USER"}</small>
                </span>
                <ChevronDown
                  size={14}
                  className={userMenuOpen ? "rotateChevron" : ""}
                />
              </button>

              {userMenuOpen && (
                <div className="topDropdown userDropdown animateMenu">
                  <div className="userDropdownHeader">
                    <strong>{user?.name}</strong>
                    <span>{user?.email}</span>
                  </div>
                  {user?.role === "SUPERADMIN" && (
                    <button type="button" onClick={() => navigate("/profile")}>
                      <UserRound size={16} /> Profile
                    </button>
                  )}
                  {["SUPERADMIN", "MASTER"].includes(String(user?.role || "").toUpperCase()) && (
                    <button
                      type="button"
                      onClick={() =>
                        navigate(user?.role === "MASTER" ? "/master/storage-connection" : "/storage-settings")
                      }
                    >
                      <CloudCog size={16} /> Storage & Backup
                    </button>
                  )}
                  <button type="button" onClick={logout} className="logoutButton">
                    <LogOut size={16} /> Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {mobileOpen && (
          <div className="mobileNavPanel animateMenu">
            {visibleGroups.map((group) => (
              <div className="mobileNavGroup" key={group.group}>
                <div className="mobileNavTitle">{group.group}</div>
                <div className="mobileNavLinks">
                  {group.items.filter(item => !item.navHidden && !(group.group === "Transaction" && item.bookChild)).map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        className={({ isActive }) =>
                          `mobileNavLink ${isActive ? "active" : ""}`
                        }
                      >
                        <Icon size={16} />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                  {group.group === "Transaction" && group.items.some(item => item.bookChild) && (
                    <NavLink className="mobileNavLink" to={group.items.find(item => item.bookChild).path}>Books of Accounts</NavLink>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="globalSubHeader">
          <div className="globalSubHeaderInner">
            <div className="subHeaderGroupName">
              {activeSubnavGroup?.group || (appKey === "master" ? "MASTER" : "DMS")}
            </div>

            <nav className="subHeaderTabs" aria-label="Current module pages">
              {isReportCenter
                ? REPORT_CENTER_SUBTABS.map((item) => (
                    <NavLink
                      key={item.key}
                      to={`${REPORT_CENTER_PATH}?group=${encodeURIComponent(item.key)}`}
                      className={() =>
                        `subHeaderTab ${item.key === activeReportCenterGroup ? "active" : ""}`
                      }
                    >
                      {item.label}
                    </NavLink>
                  ))
                : topSubtabs.map((item) => (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      className={({ isActive }) =>
                        `subHeaderTab ${isActive ? "active" : ""}`
                      }
                    >
                      {item.label}
                    </NavLink>
                  ))}
              {isTransactionGroup && bookItems.length > 0 && (
                <NavLink to={bookItems[0].path} className={() => `subHeaderTab ${isBookPage ? "active" : ""}`}>Books of Accounts</NavLink>
              )}
              {!isReportCenter && !activeSubnavGroup && (
                <span className="subHeaderCurrentPage">
                  {location.pathname === "/profile"
                    ? "PROFILE"
                    : location.pathname.includes("storage")
                      ? "STORAGE & BACKUP"
                      : "CURRENT PAGE"}
                </span>
              )}
            </nav>

            {isBookPage && (
              <nav className="transactionBooksSubtabs" aria-label="Books of Accounts">
                {bookItems.map(item => <NavLink key={item.path} to={item.path} className={({isActive}) => `subHeaderTab ${isActive ? "active" : ""}`}>{item.label}</NavLink>)}
              </nav>
            )}
            {isReportCenter && (
              <label className="subHeaderReportToggle">
                <input
                  type="checkbox"
                  checked={reportMonthlyExpandable}
                  onChange={(event) => changeReportMonthlyExpandable(event.target.checked)}
                />
                <span>MONTHLY EXPANDABLE ROWS</span>
              </label>
            )}

            {appKey !== "master" && (
              <label className="subHeaderFinancialYear">
                <span>FINANCIAL YEAR</span>
                <select
                  value={globalFinancialYear}
                  onChange={(event) => changeGlobalFinancialYear(event.target.value)}
                >
                  {financialYears.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>
      </header>

      <main className="topNavContent">
        <div className="content"><Suspense fallback={<PageLoading />}>{children}</Suspense></div>
      </main>
      <ColumnStudio routeKey={location.pathname} />
    </div>
  );
}
