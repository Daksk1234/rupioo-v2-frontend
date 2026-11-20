import React from "react";
import { Navigate, Route, Routes, useParams } from "react-router-dom";
import LoginPage from "./pages/LoginPage.jsx";
import ForgotPasswordPage from "./pages/ForgotPasswordPage.jsx";
import ResetPasswordPage from "./pages/ResetPasswordPage.jsx";
import RegisterSuperadminPage from "./pages/RegisterSuperadminPage.jsx";
import VendorPortalPage from "./pages/VendorPortalPage.jsx";
import AppShell from "./components/AppShell.jsx";
import ModulePage from "./pages/ModulePage.jsx";
import TransactionEntryPage from "./pages/TransactionEntryDialog.jsx";
import CashbookBulkPage from "./pages/CashbookBulkPage.jsx";
import ContraEntryPage from "./pages/ContraEntryPage.jsx";
import VoucherEditPage from "./pages/VoucherEditPage.jsx";
import BankTransactionPage from "./pages/BankTransactionPage.jsx";
import NoAccessPage from "./pages/NoAccessPage.jsx";
import SuperadminProfilePage from "./pages/SuperadminProfilePage.jsx";
import StorageSettings from "./pages/StorageSettings.jsx";
import { allPages } from "./config/modules.js";
import { getUser, token } from "./lib/api.js";
import { mayEditPostedVoucher } from "./lib/voucherEditPermissions.js";
import ChequeControlAccessNotice from "./pages/ChequeControlAccessNotice.jsx";
import { CHEQUE_CONTROL_PATH, canDiscoverChequeControl, hasChequeControlView } from "./lib/chequeControlNavigation.js";


const SALES_WITH_PRODUCT_PATH = "/dms/list-of-sales-with-product";
const SALES_INVOICE_PATH = "/dms/sales-invoices";

function canViewPage(user, path) {
  if (path === CHEQUE_CONTROL_PATH) return canDiscoverChequeControl(user);
  if (user?.pageAccess?.[path]?.view === true) return true;
  if (path === "/dms/cashbook") return ["/dms/cashier", "/dms/receipts", "/dms/payments"].some(p => user?.pageAccess?.[p]?.view === true);
  if (path === "/dms/proposed-balance-sheet") return user?.pageAccess?.["/dms/balance-sheet"]?.view === true;
  if (path === SALES_WITH_PRODUCT_PATH) {
    return user?.pageAccess?.[SALES_INVOICE_PATH]?.view === true;
  }
  return false;
}

function homePath() {
  const user = getUser();
  if (user?.role === "MASTER") return "/master/dashboard";
  return user?.homePath || "/no-access";
}

function Protected({ page }) {
  if (!token()) return <Navigate to="/login" replace />;

  const user = getUser();

  // MASTER account is intentionally isolated to the MASTER panel.
  if (user?.role === "MASTER" && page.app !== "master") {
    return <Navigate to="/master/dashboard" replace />;
  }

  // Company/Superadmin users must never enter MASTER routes.
  if (user?.role !== "MASTER" && page.app === "master") {
    return <Navigate to={homePath()} replace />;
  }


  // Every other operational route is protected by the View permission inherited
  // from the Group attached to the selected Plan. Direct URL entry is blocked.
  if (user?.role !== "MASTER" && !canViewPage(user, page.path)) {
    return <Navigate to="/no-access" replace />;
  }

  // Discoverability never bypasses the standalone Cheque Control permission.
  if (page.path === CHEQUE_CONTROL_PATH && !hasChequeControlView(user)) {
    return <AppShell appKey={page.app}><ChequeControlAccessNotice /></AppShell>;
  }

  return (
    <AppShell appKey={page.app}>
      <ModulePage page={page} />
    </AppShell>
  );
}

function TransactionSubpageProtected({channel,mode}) {
  if(!token())return <Navigate to="/login" replace/>;
  const user=getUser(),parent=channel==="bank"?"/dms/banking":"/dms/cashbook";
  if(user?.role==="MASTER")return <Navigate to="/master/dashboard" replace/>;
  const rights=user?.pageAccess?.[parent];
  if(!canViewPage(user,parent)||rights?.create===false)return <Navigate to="/no-access" replace/>;
  return <AppShell appKey="dms">{channel==='cash'&&mode==='bulk'?<CashbookBulkPage/>:<TransactionEntryPage channel={channel} initialTab={mode}/>}</AppShell>;
}
function VoucherEditProtected(){
  const {kind} = useParams();
  if(!token())return <Navigate to="/login" replace/>;
  const user=getUser();
  if(user?.role==="MASTER")return <Navigate to="/master/dashboard" replace/>;
  // Require the dedicated Edit Posted Voucher screen AND a relevant Edit right;
  // no fallback to a different page's View permission.
  if(!mayEditPostedVoucher(user,kind))return <Navigate to="/no-access" replace/>;
  return <AppShell appKey="dms"><VoucherEditPage/></AppShell>;
}
function ContraProtected() {
  if (!token()) return <Navigate to="/login" replace/>;
  const user=getUser();
  if (user?.role==="MASTER") return <Navigate to="/master/dashboard" replace/>;
  if (!canViewPage(user,"/dms/banking") || !canViewPage(user,"/dms/cashbook") ||
      user?.pageAccess?.["/dms/banking"]?.create===false || user?.pageAccess?.["/dms/cashbook"]?.create===false)
    return <Navigate to="/no-access" replace/>;
  return <AppShell appKey="dms"><ContraEntryPage/></AppShell>;
}
function BankStatementUploadProtected(){
  if(!token())return <Navigate to="/login" replace/>;
  const user=getUser();
  if(user?.role==="MASTER")return <Navigate to="/master/dashboard" replace/>;
  if(!canViewPage(user,"/dms/banking")||user?.pageAccess?.["/dms/banking"]?.create===false)return <Navigate to="/no-access" replace/>;
  return <AppShell appKey="dms"><BankTransactionPage statementPage/></AppShell>;
}

function SuperadminProfileProtected() {
  if (!token()) return <Navigate to="/login" replace />;
  const user = getUser();
  if (user?.role === "MASTER") return <Navigate to="/master/dashboard" replace />;
  if (user?.role !== "SUPERADMIN") return <Navigate to={homePath()} replace />;
  return (
    <AppShell appKey="dms">
      <SuperadminProfilePage />
    </AppShell>
  );
}


function StorageSettingsProtected({ master = false }) {
  if (!token()) return <Navigate to="/login" replace />;
  const user = getUser();
  if (master) {
    if (user?.role !== "MASTER") return <Navigate to={homePath()} replace />;
    return (
      <AppShell appKey="master">
        <StorageSettings />
      </AppShell>
    );
  }
  if (user?.role === "MASTER") return <Navigate to="/master/storage-connection" replace />;
  if (user?.role !== "SUPERADMIN") return <Navigate to={homePath()} replace />;
  return (
    <AppShell appKey="dms">
      <StorageSettings />
    </AppShell>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterSuperadminPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/vendor/portal/:token" element={<VendorPortalPage />} />
      <Route path="/no-access" element={token() ? <NoAccessPage /> : <Navigate to="/login" replace />} />
      <Route path="/profile" element={<SuperadminProfileProtected />} />
      <Route path="/storage-settings" element={<StorageSettingsProtected />} />
      <Route path="/master/storage-connection" element={<StorageSettingsProtected master />} />

      <Route
        path="/"
        element={<Navigate to={token() ? homePath() : "/login"} replace />}
      />

      <Route path="/dms/transactions/contra" element={<ContraProtected/>}/>
      <Route path="/dms/transactions/edit/:kind/:id" element={<VoucherEditProtected/>}/>
      <Route path="/dms/banking/add" element={<TransactionSubpageProtected channel="bank" mode="single"/>}/>
      <Route path="/dms/cashbook/add" element={<TransactionSubpageProtected channel="cash" mode="single"/>}/>
      <Route path="/dms/cashbook/bulk" element={<TransactionSubpageProtected channel="cash" mode="bulk"/>}/>
      <Route path="/dms/banking/statement-upload" element={<BankStatementUploadProtected/>}/>

      {allPages.map((page) => (
        <Route
          key={page.path}
          path={page.path}
          element={<Protected page={page} />}
        />
      ))}

      <Route
        path="*"
        element={<Navigate to={token() ? homePath() : "/login"} replace />}
      />
    </Routes>
  );
}
