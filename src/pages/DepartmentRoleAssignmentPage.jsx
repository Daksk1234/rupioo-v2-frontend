import React, {useEffect, useMemo, useState} from "react";
import {Building2, ChevronDown, ChevronUp, GitBranch, Pencil, Save, Search, ShieldCheck, Trash2, UsersRound, X} from "lucide-react";
import EditMasterLink from "../components/EditMasterLink.jsx";
import {api, getUser} from "../lib/api.js";
import {hierarchyError, moveRoleToRank, roleId} from "./departmentHierarchyRules.js";
import "./department-role-assignment.css";

const items = value => Array.isArray(value) ? value : value?.items || [];
const active = row => String(row.status || "ACTIVE").toUpperCase() === "ACTIVE";
const sortedRoles = rows => [...rows].sort((a, b) => Number(a.hierarchyOrder || 0) - Number(b.hierarchyOrder || 0));

function DepartmentDetails({department, canManage, onDeleted, onUpdated}) {
  const did = roleId(department);
  const [data, setData] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState([]);
  const [busy, setBusy] = useState(false);
  const [roleFilter, setRoleFilter] = useState(null);
  const [userSearch, setUserSearch] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError("");
    (async () => {
      try {
        const [assignment, departmentUsers] = await Promise.all([
          api(`/access/department-role-assignment/${did}`),
          (async () => {
            const all = [];
            let page = 1, pages = 1;
            do {
              const result = await api(`/access/users?departmentId=${encodeURIComponent(did)}&page=${page}&limit=200`);
              all.push(...items(result));
              pages = Math.max(1, Number(result?.meta?.pages || 1));
              page++;
            } while (page <= pages);
            return all.filter(user => roleId(user.departmentId) === did && user.status !== "DELETED");
          })()
        ]);
        if (!cancelled) {
          setData(assignment);
          setUsers(departmentUsers);
          setDraft(sortedRoles(assignment.assigned || []).map(roleId));
        }
      } catch (error) {
        if (!cancelled) setLoadError(error.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [did, reload]);

  const roles = data?.roles || [];
  const assigned = sortedRoles(data?.assigned || []);
  const draftRows = draft.map(id => roles.find(role => roleId(role) === id)).filter(Boolean);
  const available = roles.filter(role => active(role) && (!role.departmentId || roleId(role.departmentId) === did) && !draft.includes(roleId(role)));
  const byId = useMemo(() => new Map(users.map(user => [roleId(user), user])), [users]);
  const userHasRole = (user, role) => Boolean(role) && (roleId(user.roleId) === roleId(role) || (!user.roleId && user.role === role.code));
  const usersForRole = role => users.filter(user => userHasRole(user, role));
  const visibleUsers = users.filter(user => {
    const matchesRole = roleFilter === "all" || (roleFilter === "unranked" ? !assigned.some(role => userHasRole(user, role)) : userHasRole(user, assigned.find(role => roleId(role) === roleFilter)));
    return matchesRole && `${user.name || ""} ${user.mobile || ""} ${user.email || ""}`.toLowerCase().includes(userSearch.toLowerCase());
  });
  const canDelete = canManage && department.canDelete === true && department.isMasterTemplate === false;
  const changed = draft.join("|") !== assigned.map(roleId).join("|");

  const changeRank = (id, rank) => {
    const next = moveRoleToRank(draftRows, id, rank);
    if (next.findIndex(role => roleId(role) === id) !== rank - 1) return setNotice({error: true, text: "SALES_PERSON needs a rank immediately below it for CUSTOMER."});
    const error = hierarchyError(next, roles);
    if (error) return setNotice({error: true, text: error});
    setDraft(next.map(roleId));
    setNotice(null);
  };

  const addRole = id => {
    if (!id) return;
    const next = [...draftRows, roles.find(role => roleId(role) === id)];
    const add = code => {
      const required = roles.find(role => role.code === code && active(role));
      if (required && !next.some(role => roleId(role) === roleId(required)) && (!required.departmentId || roleId(required.departmentId) === did)) next.push(required);
    };
    if (next.some(role => role.code === "CUSTOMER")) add("SALES_PERSON");
    if (next.some(role => role.code === "SALES_PERSON")) { add("SALES_MANAGER"); add("CUSTOMER"); }
    const manager = next.find(role => role.code === "SALES_MANAGER");
    const salesperson = next.find(role => role.code === "SALES_PERSON");
    const customer = next.find(role => role.code === "CUSTOMER");
    if (manager && salesperson && next.indexOf(manager) > next.indexOf(salesperson)) {
      next.splice(next.indexOf(manager), 1); next.splice(next.indexOf(salesperson), 0, manager);
    }
    if (customer && salesperson) { next.splice(next.indexOf(customer), 1); next.splice(next.indexOf(salesperson) + 1, 0, customer); }
    const error = hierarchyError(next, roles);
    if (error) return setNotice({error: true, text: error});
    setDraft(next.map(roleId)); setNotice(null);
  };

  const save = async () => {
    const error = hierarchyError(draftRows, roles);
    if (error) return setNotice({error: true, text: error});
    setBusy(true); setNotice(null);
    try {
      const result = await api(`/access/department-role-assignment/${did}`, {method: "PUT", body: JSON.stringify({roleIds: draft})});
      setEditing(false);
      setRoleFilter(current => current === null || current === "all" || current === "unranked" || draft.includes(current) ? current : "all");
      setNotice({text: `Hierarchy saved. ${Number(result?.reportingAssignmentsChanged || 0)} reporting assignment(s) updated.${result?.permissionsRemoved ? ` ${result.permissionsRemoved} permission assignment(s) outside the department ceiling removed.` : ""}`});
      setReload(value => value + 1);
      onUpdated();
    } catch (error) { setNotice({error: true, text: error.message}); }
    finally { setBusy(false); }
  };

  const removeDepartment = async () => {
    setBusy(true); setNotice(null);
    try {
      await api(`/access/departments/${did}`, {method: "DELETE"});
      onDeleted(department);
    } catch (error) { setNotice({error: true, text: error.message}); }
    finally { setBusy(false); }
  };

  return <section id={`department-${did}`} className="dra-detail" aria-label={`${department.name} hierarchy`} aria-busy={loading}>
    <div className="dra-detail-head">
      <div><h2>{editing ? "Edit hierarchy" : "Role hierarchy"}</h2><p>{editing ? "Change the rank beside each role. Rank 1 is the highest." : "Highest to lowest rank."}</p></div>
      {!loading && !loadError && <div className="dra-actions">
        {!editing && <button type="button" className="btn ghost" onClick={() => {setRoleFilter(roleFilter === null ? "all" : null); setUserSearch("");}}><UsersRound size={16}/>{roleFilter === null ? "View users" : "Hide users"}</button>}
        {!editing && canManage && <button type="button" className="btn primary" onClick={() => {setDraft(assigned.map(roleId)); setEditing(true); setNotice(null); setConfirmDelete(false);}}><Pencil size={15}/>Edit hierarchy</button>}
        {!editing && canDelete && <button type="button" className="btn danger" disabled={busy} onClick={() => setConfirmDelete(true)}><Trash2 size={15}/>Delete</button>}
        {!editing && department.isMasterTemplate !== false && <span className="dra-protected" title="Departments created by MASTER cannot be deleted by a superadmin"><ShieldCheck size={15}/>MASTER department</span>}
      </div>}
    </div>
    {notice && <div className={`dra-notice ${notice.error ? "error" : "success"}`} role={notice.error ? "alert" : "status"}>{notice.text}</div>}
    {loading ? <div className="dra-empty" role="status">Loading hierarchy and users…</div> : loadError ? <div className="dra-empty"><p role="alert">{loadError}</p><button type="button" className="btn ghost" onClick={() => setReload(value => value + 1)}>Try again</button></div> : <>
      {confirmDelete && <div className="dra-delete-confirm" role="alert"><div><strong>Delete {department.name}?</strong><p>The department will be deactivated. Departments with users must be emptied first.</p></div><div className="dra-actions"><button type="button" className="btn ghost" disabled={busy} onClick={() => setConfirmDelete(false)}>Cancel</button><button type="button" className="btn danger" disabled={busy} onClick={removeDepartment}>{busy ? "Deleting…" : "Delete department"}</button></div></div>}
      {editing ? <div className="dra-editor">
        <div className="dra-edit-labels"><span>Role name</span><span>Rank</span></div>
        {draftRows.map((role, index) => <div className="dra-edit-row" key={roleId(role)}>
          <span>{role.name}</span>
          <select aria-label={`Rank for ${role.name}`} value={index + 1} disabled={busy} onChange={event => changeRank(roleId(role), Number(event.target.value))}>{draftRows.map((_, rank) => <option key={rank} value={rank + 1}>{rank + 1}</option>)}</select>
          <button type="button" className="dra-remove" aria-label={`Remove ${role.name}`} title={usersForRole(role).length ? "Roles with users cannot be removed" : "Remove role"} disabled={busy || usersForRole(role).length > 0} onClick={() => {setDraft(value => value.filter(id => id !== roleId(role))); setNotice(null);}}><X size={16}/></button>
        </div>)}
        {!draftRows.length && <div className="dra-empty">Add a role to start this department’s hierarchy.</div>}
        <label className="dra-add-role">Add role<select value="" disabled={busy || !available.length} onChange={event => addRole(event.target.value)}><option value="">{available.length ? "Select a role" : "No unassigned roles available"}</option>{available.map(role => <option key={roleId(role)} value={roleId(role)}>{role.name}</option>)}</select></label>
        <p className="dra-save-note">Users keep their roles and follow the new ranks. Reporting assignments update automatically when you save. An active user is required in each immediate parent role.</p>
        <div className="dra-actions dra-editor-actions"><button type="button" className="btn ghost" disabled={busy} onClick={() => {setEditing(false); setDraft(assigned.map(roleId)); setNotice(null);}}>Cancel</button><button type="button" className="btn primary" disabled={busy || !changed || !draft.length} onClick={save}><Save size={16}/>{busy ? "Saving…" : "Save hierarchy"}</button></div>
      </div> : <>
        {assigned.length ? <ol className="dra-hierarchy">{assigned.map((role, index) => <li key={roleId(role)}>
          <span className="dra-rank">{index + 1}</span><div className="dra-role-name"><strong>{role.name}</strong><span>{index === 0 ? "Highest rank" : `Reports to ${assigned[index - 1].name}`}</span></div>
          <button type="button" className={`dra-user-count ${roleFilter === roleId(role) ? "selected" : ""}`} aria-label={`View ${role.name} users`} onClick={() => {setRoleFilter(roleId(role)); setUserSearch("");}}><UsersRound size={16}/>{usersForRole(role).length}<span>users</span></button>
        </li>)}</ol> : <div className="dra-empty"><GitBranch size={26}/><strong>No roles assigned yet</strong><span>{canManage ? "Edit the hierarchy to add roles and set their ranks." : "A superadmin can add roles to this department."}</span></div>}
        {roleFilter !== null && <div className="dra-users">
          <div className="dra-users-head"><h3>Department users <span>{users.length}</span></h3><button type="button" className="dra-remove" aria-label="Close users" onClick={() => setRoleFilter(null)}><X size={18}/></button></div>
          <div className="dra-user-filters"><label>Role<select value={roleFilter} onChange={event => setRoleFilter(event.target.value)}><option value="all">All roles ({users.length})</option>{assigned.map(role => <option key={roleId(role)} value={roleId(role)}>{role.name} ({usersForRole(role).length})</option>)}<option value="unranked">Unranked roles</option></select></label><label className="dra-search"><Search size={17}/><input aria-label="Search department users" placeholder="Search name, mobile or email" value={userSearch} onChange={event => setUserSearch(event.target.value)}/></label></div>
          {visibleUsers.length ? <div className="dra-table-wrap"><table className="dra-user-table"><thead><tr><th>User</th><th>Role / rank</th><th>Reports to</th><th>Contact</th><th>Branch</th><th>Status</th></tr></thead><tbody>{visibleUsers.map(user => {
            const role = assigned.find(row => userHasRole(user, row));
            const parent = byId.get(roleId(user.assignedToUserId)) || user.assignedToUserId;
            return <tr key={roleId(user)}><td data-label="User"><EditMasterLink to="/dms/users" id={roleId(user)} resource="user">{user.name || "Unnamed user"}</EditMasterLink></td><td data-label="Role / rank"><span>{role?.name || user.roleId?.name || user.role || "—"}<small>{role ? `Rank ${assigned.indexOf(role) + 1}` : "Unranked"}</small></span></td><td data-label="Reports to">{parent?.name || "—"}</td><td data-label="Contact"><span>{user.mobile || "—"}<small>{user.email || ""}</small></span></td><td data-label="Branch">{user.branchId?.name || user.branch || "—"}</td><td data-label="Status"><span className={`dra-status ${active(user) ? "active" : ""}`}>{user.status || "ACTIVE"}</span></td></tr>;
          })}</tbody></table></div> : <div className="dra-empty">{userSearch ? "No users match your search." : "No users in this role yet."}</div>}
        </div>}
      </>}
    </>}
  </section>;
}

export default function DepartmentRoleAssignmentPage() {
  const [departments, setDepartments] = useState([]);
  const [expanded, setExpanded] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const canManage = getUser()?.role === "SUPERADMIN";
  const load = async () => {
    try {setDepartments(items(await api("/access/departments")).filter(active)); setError("");}
    catch (err) {setError(err.message);}
    finally {setLoading(false);}
  };
  useEffect(() => {load();}, []);
  const filtered = departments.filter(department => `${department.name} ${department.code || ""}`.toLowerCase().includes(search.toLowerCase()));

  return <div className="dra-page">
    <div className="dra-toolbar"><div><h1>Department role assignment</h1><p>Expand a department to view its hierarchy and manage role ranks.</p></div><label className="dra-search"><Search size={18}/><input aria-label="Search departments" placeholder="Search departments" value={search} onChange={event => setSearch(event.target.value)}/></label></div>
    {message && <div className="dra-notice success" role="status">{message}</div>}
    {error && <div className="dra-notice error" role="alert">{error} <button type="button" className="btn ghost" onClick={load}>Try again</button></div>}
    {loading ? <div className="dra-empty" role="status">Loading departments…</div> : !filtered.length ? <div className="dra-empty"><Building2 size={30}/><strong>{search ? "No matching departments" : "No active departments"}</strong><span>{search ? "Try a different department name." : "Departments will appear here when available."}</span></div> : <div className="dra-department-grid">{filtered.map(department => {
        const did = roleId(department), isOpen = expanded === did;
        return <article key={did} className={`dra-card ${isOpen ? "expanded" : ""}`}>
          <button type="button" className="dra-card-toggle" aria-expanded={isOpen} aria-controls={`department-${did}`} onClick={() => setExpanded(isOpen ? "" : did)}>
          <span className="dra-card-top"><span className="dra-department-icon"><Building2 size={22}/></span><span className="dra-owner">{department.isMasterTemplate === false ? "SUPERADMIN" : "MASTER"}</span></span>
          <strong>{department.name}</strong><span className="dra-card-description">{department.description || department.code || "Department hierarchy"}</span>
          <span className="dra-card-bottom"><span>{isOpen ? "Collapse hierarchy" : "Expand hierarchy"}</span>{isOpen ? <ChevronUp size={18}/> : <ChevronDown size={18}/>}</span>
          </button>
          {isOpen && <DepartmentDetails department={department} canManage={canManage} onUpdated={load} onDeleted={deleted => {setExpanded(""); setDepartments(value => value.filter(row => roleId(row) !== roleId(deleted))); setMessage(`${deleted.name} deleted.`);}}/>}
        </article>;
      })}</div>}
  </div>;
}
