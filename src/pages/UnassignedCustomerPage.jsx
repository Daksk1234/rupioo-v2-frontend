import React from "react";
import PageHeader from "../components/PageHeader.jsx";
import SalesBulkAssignment from "../components/SalesBulkAssignment.jsx";
export default function UnassignedCustomerPage(){return <><PageHeader title="Customer Assignment" description="Assign customers manually or auto assign using Sales Person pincode allotments." actions={false}/><SalesBulkAssignment/></>}
